// Draws the visible part of a sheet on a canvas.
import { inBox, type Book, type Sheet, type Side, type Style } from "./book";
import { isDateFormat, isErr, show } from "./format";
import { colName, MAXC, MAXR, type Box } from "./parse";
import type { Look } from "./extras";

export const ROW = 24, COL = 100, HEADW = 46, HEADH = 26;
export type Geo = { rows: number; cols: number; H: number; W: number; top: (r: number) => number; left: (c: number) => number; h: (r: number) => number; w: (c: number) => number; rowAt: (y: number) => number; colAt: (x: number) => number };
const seek = (a: Float64Array, n: number, v: number) => { let lo = 0, hi = n - 1; while (lo < hi) { const m = (lo + hi + 1) >> 1; if (a[m] <= v) lo = m; else hi = m - 1; } return lo; };
export function geometry(sh: Sheet, rows: number, cols: number, z: number): Geo {
  rows = Math.min(rows, MAXR); cols = Math.min(cols, MAXC);
  const X = new Float64Array(cols + 1), w = (c: number) => (sh.hideC[c] ? 0 : Math.round((sh.w[c] ?? COL) * z));
  for (let c = 0; c < cols; c++) X[c + 1] = X[c] + w(c);
  let plain = true;
  for (const _ in sh.hts) { plain = false; break; }
  if (plain) for (const _ in sh.hideR) { plain = false; break; }
  if (plain) for (const _ in sh.out) { plain = false; break; }
  const D = Math.round(ROW * z), h = (r: number) => (r in sh.out || r in sh.hideR ? 0 : r in sh.hts ? Math.round(sh.hts[r] * z) : D);
  let Y: Float64Array | null = null;
  if (!plain) { Y = new Float64Array(rows + 1); for (let r = 0; r < rows; r++) Y[r + 1] = Y[r] + h(r); }
  return {
    rows, cols, W: X[cols], H: Y ? Y[rows] : rows * D, w, h,
    top: (r) => (Y ? Y[Math.min(r, rows)] : Math.min(r, rows) * D), left: (c) => X[Math.min(c, cols)],
    rowAt: (y) => { if (!Y) return Math.max(0, Math.min(rows - 1, Math.floor(y / D))); let r = seek(Y, rows, Math.max(0, y)); while (r > 0 && !h(r)) r--; return r; },
    colAt: (x) => { let c = seek(X, cols, Math.max(0, x)); while (c > 0 && !w(c)) c--; return c; },
  };
}
export type Theme = { bg: string; fg: string; muted: string; line: string; strong: string; head: string; brand: string; bad: string; font: string; dark: boolean };
export function readTheme(el: HTMLElement): Theme {
  const s = getComputedStyle(el), g = (n: string) => s.getPropertyValue(n).trim(), c = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const hex = (v: string, under = "#ffffff") => { c.canvas.width = c.canvas.height = 1; c.fillStyle = under; c.fillRect(0, 0, 1, 1); c.fillStyle = v || "#888"; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return "#" + [d[0], d[1], d[2]].map((x) => x.toString(16).padStart(2, "0")).join(""); };
  const bg = hex(g("--card"));
  return { bg, fg: hex(g("--fg"), bg), muted: hex(g("--muted"), bg), line: hex(g("--line"), bg), strong: hex(g("--line-strong"), bg), head: hex(g("--side"), bg), brand: hex(g("--color-brand-500"), bg), bad: hex(g("--bad"), bg), font: s.fontFamily, dark: lum(bg) < 0.3 };
}
const lin = (x: number) => ((x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
const lum = (h: string) => 0.2126 * lin(parseInt(h.slice(1, 3), 16)) + 0.7152 * lin(parseInt(h.slice(3, 5), 16)) + 0.0722 * lin(parseInt(h.slice(5, 7), 16));
const inks = new Map<string, string>();
/** The chosen ink, made lighter or darker only when it could not be read on this background. */
export function ink(c: string | undefined, bg: string, t: Theme): string {
  const k = `${c}|${bg}|${t.fg}`, o = inks.get(k);
  if (o) return o;
  const B = lum(bg), ratio = (x: string) => { const l = lum(x); return (Math.max(l, B) + 0.05) / (Math.min(l, B) + 0.05); };
  let out = c ?? t.fg;
  if (!c) { if (ratio(out) < 4.5) out = B > 0.35 ? "#1b1b1b" : "#f5f5f5"; }
  else if (ratio(out) < 2.6) { const to = B > 0.35 ? 0 : 255; for (let i = 1; i <= 8 && ratio(out) < 4; i++) out = "#" + [1, 3, 5].map((j) => Math.round(parseInt(c.slice(j, j + 2), 16) * (1 - i / 8) + (to * i) / 8).toString(16).padStart(2, "0")).join(""); }
  if (inks.size > 3000) inks.clear();
  inks.set(k, out);
  return out;
}
export const fontOf = (s: Style, z: number, t: Theme) => `${s.i ? "italic " : ""}${s.b ? "600 " : ""}${Math.max(6, (s.z ?? 11) * 1.18 * z).toFixed(1)}px ${s.ff ? `"${s.ff}", ` : ""}${t.font}`;
export function wrapText(c: CanvasRenderingContext2D, s: string, w: number): string[] {
  const out: string[] = [];
  for (const para of s.split("\n")) {
    let line = "";
    for (const word of para.split(/(?<=\s)/)) {
      if (c.measureText(line + word.trimEnd()).width <= w || !line) { line += word; while (c.measureText(line.trimEnd()).width > w && line.length > 1) { let n = line.length - 1; while (n > 1 && c.measureText(line.slice(0, n)).width > w) n--; out.push(line.slice(0, n)); line = line.slice(n); } }
      else { out.push(line.trimEnd()); line = word; }
    }
    out.push(line.trimEnd());
    if (out.length > 200) break;
  }
  return out;
}
export type Mark = { box: Box; color: string };
export type Paint = {
  b: Book; sh: Sheet; geo: Geo; W: number; H: number; sx: number; sy: number; z: number; dpr: number; t: Theme; sel: Box | null; at: [number, number] | null; looks: ((r: number, c: number) => Look | null) | null;
  marks: Mark[]; hits: Set<number> | null; hit: number; dash: Box | null; ghost: Box | null; hideText: [number, number] | null; heads: boolean; grid: boolean; pulse: number;
};
export function paint(x: CanvasRenderingContext2D, p: Paint) {
  const { b, sh, geo: G, t, z } = p, HW = p.heads ? HEADW : 0, HH = p.heads ? HEADH : 0;
  x.setTransform(p.dpr, 0, 0, p.dpr, 0, 0);
  x.fillStyle = t.bg;
  x.fillRect(0, 0, p.W, p.H);
  const fw = G.left(sh.fc), fh = G.top(sh.fr), bodyW = p.W - HW, bodyH = p.H - HH;
  const c0 = G.colAt(p.sx + fw), r0 = G.rowAt(p.sy + fh), c1 = G.colAt(p.sx + bodyW), r1 = G.rowAt(p.sy + bodyH);
  const span = (a: number, z0: number, size: (i: number) => number) => { const o: number[] = []; for (let i = a; i <= z0; i++) if (size(i)) o.push(i); return o; };
  const C = [span(0, sh.fc - 1, G.w), span(Math.max(sh.fc, c0), c1, G.w)], R = [span(0, sh.fr - 1, G.h), span(Math.max(sh.fr, r0), r1, G.h)];
  const X = (c: number) => HW + G.left(c) - (c >= sh.fc ? p.sx : 0), Y = (r: number) => HH + G.top(r) - (r >= sh.fr ? p.sy : 0);
  const merged = sh.merges.filter((m) => m.r2 >= 0);
  const mergeAt = (r: number, c: number) => { for (const m of merged) if (inBox(m, r, c)) return m; return null; };
  x.textBaseline = "alphabetic";
  for (const [ri, rows] of R.entries()) for (const [ci, cols] of C.entries()) {
    if (!rows.length || !cols.length) continue;
    const L = HW + (ci ? fw : 0), T = HH + (ri ? fh : 0);
    x.save();
    x.beginPath();
    x.rect(L, T, ci ? p.W - L : fw, ri ? p.H - T : fh);
    x.clip();
    const seen = new Set<Box>(), over: (() => void)[] = [];
    /* backgrounds and lines first, so text can run into empty cells beside it */
    if (p.grid) {
      x.strokeStyle = t.line; x.lineWidth = 1; x.beginPath();
      for (const r of rows) { const y = Y(r) + G.h(r) - 0.5; x.moveTo(L, y); x.lineTo(X(cols[cols.length - 1]) + G.w(cols[cols.length - 1]), y); }
      for (const c of cols) { const q = X(c) + G.w(c) - 0.5; x.moveTo(q, T); x.lineTo(q, Y(rows[rows.length - 1]) + G.h(rows[rows.length - 1])); }
      x.stroke();
    }
    const cell = (r: number, c: number, w: number, h: number, m: Box | null) => {
      const px = X(c), py = Y(r), base = b.style(sh, r, c), lk = p.looks?.(r, c), s: Style = lk?.style ? { ...base, ...lk.style } : base, bg = s.g ?? t.bg;
      if (s.g || m) { x.fillStyle = bg; x.fillRect(px, py, w - (s.g ? 0 : 1), h - (s.g ? 0 : 1)); }
      if (p.hits?.has(r * MAXC + c)) { x.fillStyle = r * MAXC + c === p.hit ? "#f59e0b88" : "#facc1555"; x.fillRect(px, py, w - 1, h - 1); }
      if (lk?.bar) { x.fillStyle = lk.bar.color + "66"; x.fillRect(px + 2 + (w - 5) * lk.bar.from, py + 2, Math.max(1, (w - 5) * (lk.bar.to - lk.bar.from)), h - 5); }
      if (s.bt || s.bb || s.bl || s.br) over.push(() => { edge(x, s.bt, px - 1, py - 0.5, px + w, py - 0.5, t, bg); edge(x, s.bb, px - 1, py + h - 0.5, px + w, py + h - 0.5, t, bg); edge(x, s.bl, px - 0.5, py - 1, px - 0.5, py + h, t, bg); edge(x, s.br, px + w - 0.5, py - 1, px + w - 0.5, py + h, t, bg); });
      const v = b.get(sh, r, c);
      if (v === null || (p.hideText && p.hideText[0] === r && p.hideText[1] === c)) return;
      over.push(() => text(r, c, px, py, w, h, s, bg, m));
    };
    const text = (r: number, c: number, px: number, py: number, w: number, h: number, s: Style, bg: string, m: Box | null) => {
      const v = b.get(sh, r, c), q = show(v, s.n), pad = 5 * z, size = (s.z ?? 11) * 1.18 * z, isN = typeof v === "number";
      if (!q.t) return;
      x.font = fontOf(s, z, t);
      const err = isErr(v), al = s.h ?? (isN ? "r" : err || typeof v === "boolean" ? "c" : "l");
      x.fillStyle = err ? ink(t.bad, bg, t) : ink(q.color ?? s.c, bg, t);
      const lines = s.w && !isN ? wrapText(x, q.t, w - pad * 2) : [q.t.replace(/\r?\n/g, " ")], lh = size * 1.32;
      let tx = q.t, tw = lines.length === 1 ? x.measureText(lines[0]).width : 0, left = px, right = px + w;
      if (isN && tw > w - pad * 1.2) {
        if (!s.n && !Number.isInteger(v)) { for (let k = 10; k >= 3 && tw > w - pad * 1.2; k--) { tx = show(v, undefined, k).t; tw = x.measureText(tx).width; } }
        if (tw > w - pad * 1.2) { tx = "#".repeat(Math.max(1, Math.floor((w - pad) / x.measureText("#").width))); tw = x.measureText(tx).width; }
        lines[0] = tx;
      } else if (!isN && !s.w && !m && tw > w - pad * 2) {
        // Long words run on over empty neighbours, as in every spreadsheet.
        const need = tw + pad * 2, free = (k: number) => k >= 0 && k < G.cols && b.get(sh, r, k) === null && !b.formula(sh, r, k) && !mergeAt(r, k);
        if (al !== "r") for (let k = c + 1; right - left < need + (al === "c" ? tw / 2 : 0) && free(k); k++) right += G.w(k);
        if (al !== "l") for (let k = c - 1; right - left < need + (al === "c" ? tw / 2 : 0) && free(k); k--) left -= G.w(k);
      }
      x.save();
      x.beginPath();
      x.rect(left, py, right - left - 1, h - 1);
      x.clip();
      x.textAlign = al === "r" ? "right" : al === "c" ? "center" : "left";
      const ax = al === "r" ? px + w - pad : al === "c" ? px + w / 2 : px + pad, all = lines.length * lh;
      let ay = s.v === "t" || (all > h && lines.length > 1) ? py + size * 1.1 : s.v === "m" || !s.v && h > ROW * z * 1.6 && !s.w ? py + (h - all) / 2 + size : py + h - all + lh - size * 0.42;
      if (!s.v && h <= ROW * z * 1.6) ay = py + h / 2 + size * 0.36 - ((lines.length - 1) * lh) / 2;
      for (const l of lines) {
        x.fillText(l, ax, ay);
        if (s.u || s.k) { const lw = x.measureText(l).width, a0 = al === "r" ? ax - lw : al === "c" ? ax - lw / 2 : ax; if (s.u) x.fillRect(a0, ay + size * 0.12, lw, Math.max(1, z)); if (s.k) x.fillRect(a0, ay - size * 0.3, lw, Math.max(1, z)); }
        ay += lh;
      }
      x.restore();
    };
    for (const r of rows) {
      // Words that start left of the visible part may still reach into it.
      if (ci) for (let k = cols[0] - 1, n = 0; k >= sh.fc && n < 12; k--, n++) { const v = b.get(sh, r, k); if (v !== null) { if (typeof v === "string" && !mergeAt(r, k) && !b.style(sh, r, k).w) { const k0 = k; over.push(() => { const s = b.style(sh, r, k0); text(r, k0, X(k0), Y(r), G.w(k0), G.h(r), p.looks?.(r, k0)?.style ? { ...s, ...p.looks(r, k0)!.style } : s, t.bg, null); }); } break; } }
      for (const c of cols) {
        const m = merged.length ? mergeAt(r, c) : null;
        if (m) { if (!seen.has(m)) { seen.add(m); cell(m.r1, m.c1, G.left(m.c2 + 1) - G.left(m.c1), G.top(m.r2 + 1) - G.top(m.r1), m); } } else cell(r, c, G.w(c), G.h(r), null);
      }
    }
    over.forEach((f) => f());
    /* filter buttons */
    if (sh.filter && rows.includes(sh.filter.r1)) for (const c of cols) if (c >= sh.filter.c1 && c <= sh.filter.c2) { const q = 17 * z, bx = X(c) + G.w(c) - q - 3, by = Y(sh.filter.r1) + (G.h(sh.filter.r1) - q) / 2, on = !!sh.filter.on[c]; x.fillStyle = on ? t.brand : t.bg; x.strokeStyle = on ? t.brand : t.strong; x.lineWidth = 1; round(x, bx, by, q, q, 4); x.fill(); x.stroke(); x.fillStyle = on ? ink(undefined, t.brand, t) : t.muted; x.beginPath(); x.moveTo(bx + q * 0.28, by + q * 0.4); x.lineTo(bx + q * 0.72, by + q * 0.4); x.lineTo(bx + q * 0.5, by + q * 0.66); x.fill(); }
    /* selection */
    const rect = (q: Box) => { const a = X(q.c1), d = Y(q.r1), e = Math.min(q.c2, G.cols - 1), f = Math.min(q.r2, G.rows - 1); return [a, d, X(e) + G.w(e) - a, Y(f) + G.h(f) - d] as const; };
    if (p.sel) {
      const [a, d, w, h] = rect(p.sel), many = p.sel.r1 !== p.sel.r2 || p.sel.c1 !== p.sel.c2;
      if (many) { x.fillStyle = t.brand + (t.dark ? "38" : "24"); x.beginPath(); x.rect(a, d, w - 1, h - 1); if (p.at) { const m = mergeAt(...p.at), [e, f, g, k] = rect(m ?? { r1: p.at[0], r2: p.at[0], c1: p.at[1], c2: p.at[1] }); x.rect(e, f, g - 1, k - 1); } x.fill("evenodd"); }
      x.strokeStyle = t.brand; x.lineWidth = 2; x.strokeRect(a - 0.5, d - 0.5, w, h);
    }
    for (const m of p.marks) { const [a, d, w, h] = rect(m.box); x.fillStyle = m.color + "1f"; x.fillRect(a, d, w, h); x.strokeStyle = m.color; x.lineWidth = 1.5; x.strokeRect(a, d, w - 1, h - 1); }
    if (p.ghost) { const [a, d, w, h] = rect(p.ghost); x.strokeStyle = t.muted; x.lineWidth = 1.5; x.setLineDash([4, 3]); x.strokeRect(a, d, w - 1, h - 1); x.setLineDash([]); }
    if (p.dash) { const [a, d, w, h] = rect(p.dash); x.strokeStyle = t.brand; x.lineWidth = 2; x.setLineDash([6, 4]); x.strokeRect(a, d, w - 1, h - 1); x.setLineDash([]); }
    x.restore();
  }
  if (sh.fr || sh.fc) { x.strokeStyle = t.muted; x.globalAlpha = 0.6; x.lineWidth = 1; x.beginPath(); if (sh.fc) { x.moveTo(HW + fw - 0.5, 0); x.lineTo(HW + fw - 0.5, p.H); } if (sh.fr) { x.moveTo(0, HH + fh - 0.5); x.lineTo(p.W, HH + fh - 0.5); } x.stroke(); x.globalAlpha = 1; }
  if (!p.heads) return;
  /* letters and numbers round the edge */
  x.fillStyle = t.head;
  x.fillRect(0, 0, p.W, HH);
  x.fillRect(0, 0, HW, p.H);
  x.textAlign = "center"; x.textBaseline = "middle"; x.lineWidth = 1;
  const f = `12px ${t.font}`, fb = `600 12px ${t.font}`, hot = p.sel;
  for (const [i, cols] of C.entries()) { x.save(); x.beginPath(); x.rect(HW + (i ? fw : 0), 0, i ? p.W : fw, HH); x.clip(); for (const c of cols) { const a = X(c), w = G.w(c), on = !!hot && c >= hot.c1 && c <= hot.c2; if (on) { x.fillStyle = t.brand + (t.dark ? "45" : "2e"); x.fillRect(a, 0, w - 1, HH - 1); } x.fillStyle = on ? t.fg : t.muted; x.font = on ? fb : f; if (w > 10) x.fillText(colName(c), a + w / 2, HH / 2 + 0.5); x.strokeStyle = t.strong; x.beginPath(); x.moveTo(a + w - 0.5, 4); x.lineTo(a + w - 0.5, HH - 4); x.stroke(); if (sh.hideC[c + 1]) { x.fillStyle = t.muted; x.fillRect(a + w - 3, 4, 2, HH - 8); } } x.restore(); }
  for (const [i, rows] of R.entries()) { x.save(); x.beginPath(); x.rect(0, HH + (i ? fh : 0), HW, i ? p.H : fh); x.clip(); for (const r of rows) { const a = Y(r), h = G.h(r), on = !!hot && r >= hot.r1 && r <= hot.r2; if (on) { x.fillStyle = t.brand + (t.dark ? "45" : "2e"); x.fillRect(0, a, HW - 1, h - 1); } x.fillStyle = on ? t.fg : sh.filter && Object.keys(sh.filter.on).length && r > sh.filter.r1 && r <= sh.filter.r2 ? t.brand : t.muted; x.font = on ? fb : f; if (h > 9) x.fillText(String(r + 1), HW / 2, a + h / 2 + 0.5, HW - 6); if (r + 1 in sh.hideR) { x.fillStyle = t.muted; x.fillRect(6, a + h - 3, HW - 12, 2); } } x.restore(); }
  x.strokeStyle = t.strong;
  x.beginPath(); x.moveTo(0, HH - 0.5); x.lineTo(p.W, HH - 0.5); x.moveTo(HW - 0.5, 0); x.lineTo(HW - 0.5, p.H); x.stroke();
  x.fillStyle = t.head; x.fillRect(0, 0, HW - 1, HH - 1);
  x.fillStyle = t.strong; x.beginPath(); x.moveTo(HW - 8, HH - 18); x.lineTo(HW - 8, HH - 7); x.lineTo(HW - 19, HH - 7); x.fill();
}
function round(x: CanvasRenderingContext2D, a: number, b: number, w: number, h: number, r: number) { x.beginPath(); x.roundRect(a, b, w, h, r); }
function edge(x: CanvasRenderingContext2D, s: Side | undefined, x1: number, y1: number, x2: number, y2: number, t: Theme, bg: string) {
  if (!s) return;
  x.strokeStyle = s[1] === "#000000" ? ink(undefined, t.dark && lum(bg) > 0.35 ? t.bg : bg, t) : s[1];
  x.lineWidth = /thick/.test(s[0]) ? 3 : /medium|double/.test(s[0]) ? 2 : 1;
  if (/dash/i.test(s[0])) x.setLineDash([4, 3]); else if (/dot|hair/i.test(s[0])) x.setLineDash([1, 2]);
  x.beginPath(); x.moveTo(x1, y1); x.lineTo(x2, y2); x.stroke(); x.setLineDash([]);
}
/** The width a column needs to show everything in it. */
export function bestWidth(b: Book, sh: Sheet, c: number, t: Theme): number {
  const x = document.createElement("canvas").getContext("2d")!, n = Math.min(b.size(sh).rows, 5000);
  let w = 0;
  for (let r = 0; r < n; r++) { const v = b.get(sh, r, c); if (v === null || sh.merges.some((m) => inBox(m, r, c) && m.c1 !== m.c2)) continue; const s = b.style(sh, r, c); x.font = fontOf(s, 1, t); const q = show(v, s.n).t; w = Math.max(w, ...q.split("\n").map((l) => x.measureText(l).width), 0) + 0; if (sh.filter?.r1 === r) w = Math.max(w, x.measureText(q).width + 20); }
  return Math.max(36, Math.min(480, Math.ceil(w + 13)));
}
/** The height a row needs for its wrapped text, or 0 for the usual height. */
export function bestHeight(b: Book, sh: Sheet, r: number, t: Theme): number {
  const x = document.createElement("canvas").getContext("2d")!;
  let h = 0;
  sh.cols.forEach((_, c) => { const s = b.style(sh, r, c), v = b.get(sh, r, c); if (v === null) return; x.font = fontOf(s, 1, t); const px = (s.z ?? 11) * 1.18, n = s.w && typeof v === "string" ? wrapText(x, v, (sh.w[c] ?? COL) - 10).length : 1; h = Math.max(h, n * px * 1.32 + 7); });
  return h > ROW ? Math.min(400, Math.ceil(h)) : 0;
}
export { isDateFormat };
