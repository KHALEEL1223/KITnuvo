"use client";

// Items become a short list of paths, words and pictures. The screen, PNG, PDF and SVG all draw that same list.
import { realFont } from "@/lib/paint";
import { boxOf, DARK, halfway, LIGHT, light, meets, route, tint, type Font, type It, type Pt, type R, type Shape } from "./model";

type Line = { s: string; x: number; y: number };
export type Prim =
  | { t: "path"; d: string; p?: Path2D; fill?: string; stroke?: string; sw?: number; dash?: number[]; alpha?: number; mul?: boolean; shadow?: boolean }
  | { t: "text"; lines: Line[]; size: number; font: Font; bold?: boolean; color: string; al: "left" | "center" | "right" }
  | { t: "img"; id: string; w: number; h: number };
export const FAMILY: Record<Font, string> = { sans: "Geist, sans-serif", hand: "Caveat, cursive", serif: "'Instrument Serif', serif" };
export const cssFont = (f: Font, size: number, bold?: boolean) => `${bold ? 700 : 400} ${size}px ${realFont(FAMILY[f])}, "Nirmala UI", "Segoe UI Emoji", sans-serif`;
const n1 = (n: number) => +n.toFixed(1);

/* ---------- words ---------- */

let mc: CanvasRenderingContext2D | null = null;
const pen = () => (mc ??= document.createElement("canvas").getContext("2d")!);
const seg = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter() : null;
const letters = (w: string) => (seg ? [...seg.segment(w)].map((x) => x.segment) : [...w]);
const wraps = new Map<string, string[]>();
export function forgetWords() { wraps.clear(); }
export function wrap(text: string, width: number, font: string): string[] {
  const key = `${font}|${Math.round(width)}|${text}`, was = wraps.get(key);
  if (was) return was;
  const c = pen(), out: string[] = [];
  c.font = font;
  const wide = (s: string) => c.measureText(s).width;
  for (const para of text.split("\n")) {
    if (!Number.isFinite(width) || wide(para) <= width) { out.push(para); continue; }
    let l = "";
    for (const w of para.split(/(?<=\s)/)) {
      if (wide((l + w).trimEnd()) <= width) { l += w; continue; }
      if (l.trim()) out.push(l.trimEnd());
      l = "";
      if (wide(w.trimEnd()) <= width) { l = w; continue; }
      for (const ch of letters(w)) if (l && wide(l + ch) > width) (out.push(l), (l = ch)); else l += ch;
    }
    out.push(l.trimEnd());
  }
  if (wraps.size > 6000) wraps.clear();
  wraps.set(key, out);
  return out;
}
export const LH = 1.28;
const NOTE = [34, 28, 24, 20, 18, 16, 14, 12, 10, 8];
/** The room for words inside an item. */
export function room(i: It): R {
  if (i.k === "text") return { x: 0, y: 0, w: i.wrap ? i.w : Infinity, h: i.h };
  if (i.k === "note") return { x: 14, y: 12, w: i.w - 28, h: i.h - 24 };
  const [kx, ky] = i.sh === "diamond" ? [0.27, 0.27] : i.sh === "ellipse" || i.sh === "cloud" ? [0.15, 0.16] : i.sh === "triangle" ? [0.25, 0.45] : i.sh === "slant" || i.sh === "hexagon" ? [0.16, 0.04] : [0, 0], px = Math.max(12, i.w * kx), top = i.sh === "cylinder" ? Math.min(28, i.h * 0.24) : Math.max(8, i.h * ky), bot = i.sh === "triangle" ? 8 : i.sh === "cylinder" ? 8 : top;
  return { x: px, y: top, w: Math.max(8, i.w - px * 2), h: Math.max(8, i.h - top - bot) };
}
export function words(i: It): { lines: string[]; size: number; h: number } {
  const r = room(i), f = i.font ?? "sans", at = (size: number) => { const lines = wrap(i.text ?? "", r.w, cssFont(f, size, i.bold)); return { lines, size, h: lines.length * size * LH }; };
  if (i.k === "note" && !i.size) {
    let last = at(8);
    for (const s of NOTE) if (((last = at(s)), last.h <= r.h && Math.max(0, ...(i.text ?? "").split(/\s+/).map((w) => (pen().font = cssFont(f, s, i.bold), pen().measureText(w).width))) <= r.w)) return last;
    return last;
  }
  return at(i.size ?? (i.k === "text" ? 24 : 16));
}
/** Gives text its natural size, and lets shapes grow so their words fit. */
export function fit(i: It): It {
  if (i.k === "text") {
    const w = words(i), c = pen();
    c.font = cssFont(i.font ?? "sans", w.size, i.bold);
    return { ...i, w: i.wrap ? i.w : Math.max(12, Math.ceil(Math.max(...w.lines.map((l) => c.measureText(l).width))) + 2), h: Math.ceil(w.h) };
  }
  if (i.k === "shape" && i.text) {
    const h = words(i).h, r = room(i);
    if (h > r.h + 1) { const k = i.h + ((h - r.h) * i.h) / r.h, up = Math.min(k, i.h + (h - r.h) * 2.4); return { ...i, h: Math.ceil(up) }; }
  }
  return i;
}
function textPrim(i: It, color: string): Prim | null {
  if (!i.text) return null;
  const w = words(i), r = room(i), al = i.al ?? (i.k === "text" ? "left" : "center"), W = i.k === "text" ? i.w : r.w, x = al === "left" ? r.x : al === "right" ? r.x + W : r.x + W / 2, top = i.k === "text" ? 0 : r.y + Math.max(i.k === "note" && i.al === "left" ? 0 : (r.h - w.h) / 2, 0);
  return { t: "text", size: w.size, font: i.font ?? "sans", bold: i.bold, color, al, lines: w.lines.map((s, n) => ({ s, x, y: top + n * w.size * LH + w.size * (LH / 2 + 0.345) })) };
}

/* ---------- shapes ---------- */

export function shapeD(s: Shape, w: number, h: number): string {
  const r = (q: number) => `M${q} 0H${n1(w - q)}Q${w} 0 ${w} ${q}V${n1(h - q)}Q${w} ${h} ${n1(w - q)} ${h}H${q}Q0 ${h} 0 ${n1(h - q)}V${q}Q0 0 ${q} 0Z`, a = w / 2, b = h / 2;
  if (s === "ellipse") return `M0 ${b}A${a} ${b} 0 1 1 ${w} ${b}A${a} ${b} 0 1 1 0 ${b}Z`;
  if (s === "diamond") return `M${a} 0L${w} ${b}L${a} ${h}L0 ${b}Z`;
  if (s === "pill") { const q = Math.min(a, b); return `M${q} 0H${w - q}A${q} ${q} 0 0 1 ${w} ${q}V${h - q}A${q} ${q} 0 0 1 ${w - q} ${h}H${q}A${q} ${q} 0 0 1 0 ${h - q}V${q}A${q} ${q} 0 0 1 ${q} 0Z`; }
  if (s === "slant") { const q = n1(Math.min(w * 0.16, h * 0.5)); return `M${q} 0H${w}L${n1(w - q)} ${h}H0Z`; }
  if (s === "cylinder") { const q = n1(Math.min(16, h * 0.14)); return `M0 ${q}A${a} ${q} 0 0 1 ${w} ${q}V${n1(h - q)}A${a} ${q} 0 0 1 0 ${n1(h - q)}ZM0 ${q}A${a} ${q} 0 0 0 ${w} ${q}`; }
  if (s === "triangle") return `M${a} 0L${w} ${h}H0Z`;
  if (s === "hexagon") { const q = n1(Math.min(w * 0.2, h * 0.5)); return `M${q} 0H${n1(w - q)}L${w} ${b}L${n1(w - q)} ${h}H${q}L0 ${b}Z`; }
  if (s === "cloud") { const X = (v: number) => n1(v * w), Y = (v: number) => n1(v * h); return `M${X(0.25)} ${Y(0.9)}C${X(-0.02)} ${Y(0.94)} ${X(-0.06)} ${Y(0.5)} ${X(0.14)} ${Y(0.45)}C${X(0.1)} ${Y(0.12)} ${X(0.36)} ${Y(0.02)} ${X(0.45)} ${Y(0.18)}C${X(0.56)} ${Y(-0.08)} ${X(0.86)} ${Y(0.02)} ${X(0.82)} ${Y(0.34)}C${X(1.05)} ${Y(0.38)} ${X(1.06)} ${Y(0.86)} ${X(0.78)} ${Y(0.88)}C${X(0.66)} ${Y(1.03)} ${X(0.38)} ${Y(1.03)} ${X(0.25)} ${Y(0.9)}Z`; }
  return r(s === "round" ? Math.min(16, a, b) : Math.min(4, a, b));
}
/** A pen line: a smooth stroke, or a shape that gets thicker with pressure. */
function inkD(i: It): string {
  const s = i.pts!, kx = i.w / (i.w0 || 1), ky = i.h / (i.h0 || 1), P: Pt[] = [], n = s.length / 3, half = (i.sw ?? 3) / 2;
  for (let q = 0; q < n; q++) P.push({ x: s[q * 3] * kx, y: s[q * 3 + 1] * ky });
  if (n === 1) return `M${n1(P[0].x)} ${n1(P[0].y)}h0.01`;
  if (!i.press) {
    let d = `M${n1(P[0].x)} ${n1(P[0].y)}`;
    for (let q = 1; q < n - 1; q++) d += `Q${n1(P[q].x)} ${n1(P[q].y)} ${n1((P[q].x + P[q + 1].x) / 2)} ${n1((P[q].y + P[q + 1].y) / 2)}`;
    return `${d}L${n1(P[n - 1].x)} ${n1(P[n - 1].y)}`;
  }
  const L: Pt[] = [], Rr: Pt[] = [];
  let pr = s[2];
  for (let q = 0; q < n; q++) {
    pr = pr * 0.6 + s[q * 3 + 2] * 0.4;
    const a = P[Math.max(0, q - 1)], b = P[Math.min(n - 1, q + 1)], l = Math.hypot(b.x - a.x, b.y - a.y) || 1, r = half * (0.35 + pr * 1.3), nx = (-(b.y - a.y) / l) * r, ny = ((b.x - a.x) / l) * r;
    L.push({ x: P[q].x + nx, y: P[q].y + ny });
    Rr.push({ x: P[q].x - nx, y: P[q].y - ny });
  }
  const smooth = (l: Pt[]) => l.slice(1).map((p, q) => { const o = l[q]; return `Q${n1(o.x)} ${n1(o.y)} ${n1((o.x + p.x) / 2)} ${n1((o.y + p.y) / 2)}`; }).join("") + `L${n1(l.at(-1)!.x)} ${n1(l.at(-1)!.y)}`;
  const e = n1(half * (0.35 + pr * 1.3)), st = n1(half * (0.35 + s[2] * 1.3));
  return `M${n1(L[0].x)} ${n1(L[0].y)}${smooth(L)}A${e} ${e} 0 0 0 ${n1(Rr[n - 1].x)} ${n1(Rr[n - 1].y)}${smooth([...Rr].reverse())}A${st} ${st} 0 0 0 ${n1(L[0].x)} ${n1(L[0].y)}Z`;
}
const head = (p: Pt, d: Pt, sw: number): string => {
  // `d` points away from the shape, back along the line.
  const s = 7 + sw * 2.2, w = s * 0.52, bx = p.x + d.x * s, by = p.y + d.y * s;
  return `M${n1(p.x)} ${n1(p.y)}L${n1(bx - d.y * w)} ${n1(by + d.x * w)}L${n1(bx + d.y * w)} ${n1(by - d.x * w)}Z`;
};

const made = new WeakMap<It, Prim[]>();
/** Drawn from the item's own corner, so moving it needs no new work. */
export function prims(i: It): Prim[] {
  const was = made.get(i);
  if (was) return was;
  const out: Prim[] = [], c = i.c ?? "ink", add = (p: Prim | null) => p && out.push(p);
  if (i.k === "note") {
    const f = c === "ink" ? "#ffffff" : tint(c);
    add({ t: "path", d: shapeD("rect", i.w, i.h), fill: f, shadow: true });
    add(textPrim(i, DARK));
  } else if (i.k === "shape") {
    const fill = i.fill === "solid" ? c : i.fill === "tint" ? tint(c) : undefined, on = i.fill === "solid" ? (c === "ink" ? "paper" : light(c) ? DARK : "#ffffff") : i.fill === "tint" ? DARK : "ink";
    add({ t: "path", d: shapeD(i.sh ?? "rect", i.w, i.h), fill, stroke: i.fill === "tint" && c === "ink" ? DARK : c, sw: i.sw ?? 2, dash: i.dash ? [8, 6] : undefined });
    add(textPrim(i, on));
  } else if (i.k === "text") add(textPrim(i, c));
  else if (i.k === "draw") add(i.press ? { t: "path", d: inkD(i), fill: c } : { t: "path", d: inkD(i), stroke: c, sw: i.sw ?? 3, alpha: i.mark ? 0.4 : undefined, mul: i.mark });
  else if (i.k === "image") add({ t: "img", id: i.img!, w: i.w, h: i.h });
  else if (i.k === "frame") {
    add({ t: "path", d: shapeD("round", i.w, i.h), fill: "frame", stroke: "#8b958f", sw: 1.5 });
    if (i.text) add({ t: "text", size: 16, font: "sans", bold: true, color: "ink", al: "left", lines: [{ s: i.text, x: 2, y: -10 }] });
  }
  made.set(i, out);
  return out;
}
export const keepPrims = (from: It, to: It) => { const p = made.get(from); if (p) made.set(to, p); return to; };

type Get = (id: string) => It | undefined;
export function linePrims(i: It, get: Get): Prim[] {
  const r = route(i, get), c = i.c ?? "ink", sw = i.sw ?? 2, out: Prim[] = [{ t: "path", d: r.d, stroke: c, sw, dash: i.dash ? [8, 6] : undefined }];
  if (i.ha) out.push({ t: "path", d: head(r.a, r.da, sw), fill: c, stroke: c, sw: 1 });
  if (i.hb) out.push({ t: "path", d: head(r.b, r.db, sw), fill: c, stroke: c, sw: 1 });
  if (i.text) {
    const p = halfway(r.flat), size = i.size ?? 14, lines = wrap(i.text, 200, cssFont(i.font ?? "sans", size, i.bold)), x = pen();
    x.font = cssFont(i.font ?? "sans", size, i.bold);
    const w = Math.max(...lines.map((l) => x.measureText(l).width)) + 12, h = lines.length * size * LH + 4;
    out.push({ t: "path", d: `M${n1(p.x - w / 2)} ${n1(p.y - h / 2)}h${n1(w)}v${n1(h)}h${n1(-w)}Z`, fill: "bg" });
    out.push({ t: "text", size, font: i.font ?? "sans", bold: i.bold, color: "ink", al: "center", lines: lines.map((s, n) => ({ s, x: p.x, y: p.y - h / 2 + 2 + n * size * LH + size * (LH / 2 + 0.345) })) });
  }
  return out;
}

/* ---------- on a canvas ---------- */

export type Look = { bg: string; dark: boolean };
const paint = (c: string, l: Look) => (c === "ink" ? (l.dark ? LIGHT : DARK) : c === "paper" ? (l.dark ? DARK : "#ffffff") : c === "bg" ? l.bg : c === "frame" ? (l.dark ? "rgba(255,255,255,.045)" : "rgba(255,255,255,.7)") : c);
export type Pic = (id: string) => CanvasImageSource | null;
function run(x: CanvasRenderingContext2D, list: Prim[], l: Look, z: number, pic: Pic, noText: boolean) {
  for (const p of list) {
    if (p.t === "path") {
      p.p ??= new Path2D(p.d);
      if (p.alpha) x.globalAlpha = p.alpha;
      if (p.mul) x.globalCompositeOperation = l.dark ? "screen" : "multiply";
      if (p.fill) {
        if (p.shadow && z > 0.25) ((x.shadowColor = "rgba(20,25,20,.28)"), (x.shadowBlur = 9 * z), (x.shadowOffsetY = 3 * z));
        x.fillStyle = paint(p.fill, l);
        x.fill(p.p);
        if (p.shadow) ((x.shadowColor = "transparent"), (x.shadowBlur = 0), (x.shadowOffsetY = 0));
      }
      if (p.stroke) {
        x.strokeStyle = paint(p.stroke, l);
        x.lineWidth = Math.max(p.sw!, 0.6 / z);
        x.lineCap = x.lineJoin = "round";
        if (p.dash) x.setLineDash(p.dash);
        x.stroke(p.p);
        if (p.dash) x.setLineDash([]);
      }
      if (p.alpha) x.globalAlpha = 1;
      if (p.mul) x.globalCompositeOperation = "source-over";
    } else if (p.t === "text") {
      if (noText) continue;
      const px = p.size * z;
      if (px < 1.6) continue;
      x.fillStyle = paint(p.color, l);
      if (px < 4.5) {
        // Too small to read: a grey bar for each line is much quicker to draw.
        x.globalAlpha = 0.45;
        for (const q of p.lines) { const w = q.s.length * p.size * 0.48; x.fillRect(p.al === "left" ? q.x : p.al === "right" ? q.x - w : q.x - w / 2, q.y - p.size * 0.6, w, p.size * 0.5); }
        x.globalAlpha = 1;
        continue;
      }
      x.font = cssFont(p.font, p.size, p.bold);
      x.textAlign = p.al;
      for (const q of p.lines) x.fillText(q.s, q.x, q.y);
    } else {
      const im = pic(p.id);
      if (im) x.drawImage(im, 0, 0, p.w, p.h);
      else ((x.fillStyle = l.dark ? "rgba(255,255,255,.1)" : "rgba(0,0,0,.07)"), x.fillRect(0, 0, p.w, p.h));
    }
  }
}
/** Draws what can be seen. The context must already be set so that 1 unit is 1 board unit times `z`. */
export function drawItems(x: CanvasRenderingContext2D, items: It[], get: Get, see: R, l: Look, z: number, pic: Pic, editing?: string): number {
  let n = 0;
  for (const pass of [0, 1]) for (const i of items) {
    if ((i.k === "frame" ? 0 : 1) !== pass) continue;
    if (i.k === "line") {
      if (!meets(route(i, get).box, see)) continue;
      run(x, linePrims(i, get), l, z, pic, i.id === editing);
    } else {
      if (!meets(i.k === "frame" ? { ...i, x: i.x, y: i.y - 26, w: i.w, h: i.h + 26 } : i, see)) continue;
      x.translate(i.x, i.y);
      run(x, prims(i), l, z, pic, i.id === editing);
      x.translate(-i.x, -i.y);
    }
    n++;
  }
  return n;
}

/* ---------- as SVG ---------- */

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const SVGF: Record<Font, string> = { sans: "KitSans, Arial, 'Nirmala UI', sans-serif", hand: "KitHand, cursive, 'Nirmala UI'", serif: "KitSerif, Georgia, 'Nirmala UI', serif" };
export function toSvg(items: It[], get: Get, r: R, l: Look, back: boolean, pics: Map<string, string>, css: string): string {
  const one = (list: Prim[]) => list.map((p) => {
    if (p.t === "path") return `<path d="${p.d}" fill="${p.fill ? (p.fill === "frame" ? (l.dark ? "#ffffff" : "#ffffff") : paint(p.fill, l)) : "none"}"${p.fill === "frame" ? ` fill-opacity="${l.dark ? 0.045 : 0.7}"` : ""}${p.stroke ? ` stroke="${paint(p.stroke, l)}" stroke-width="${p.sw}" stroke-linecap="round" stroke-linejoin="round"` : ""}${p.dash ? ` stroke-dasharray="${p.dash}"` : ""}${p.alpha ? ` opacity="${p.alpha}"` : ""}${p.shadow ? ` filter="url(#s)"` : ""}/>`;
    if (p.t === "img") return pics.has(p.id) ? `<image href="${pics.get(p.id)}" width="${n1(p.w)}" height="${n1(p.h)}" preserveAspectRatio="none"/>` : "";
    return `<g fill="${paint(p.color, l)}" font-family="${esc(SVGF[p.font])}" font-size="${p.size}"${p.bold ? ' font-weight="700"' : ""} text-anchor="${{ left: "start", center: "middle", right: "end" }[p.al]}">${p.lines.map((q) => `<text x="${n1(q.x)}" y="${n1(q.y)}" xml:space="preserve">${esc(q.s)}</text>`).join("")}</g>`;
  }).join("");
  const seen = items.filter((i) => meets(boxOf(i, get), r)), order = [...seen.filter((i) => i.k === "frame"), ...seen.filter((i) => i.k !== "frame")];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${n1(r.w)}" height="${n1(r.h)}" viewBox="${n1(r.x)} ${n1(r.y)} ${n1(r.w)} ${n1(r.h)}"><defs><filter id="s" x="-10%" y="-10%" width="120%" height="130%"><feDropShadow dx="0" dy="3" stdDeviation="4" flood-color="#141914" flood-opacity=".28"/></filter>${css ? `<style>${css}</style>` : ""}</defs>${back ? `<rect x="${n1(r.x)}" y="${n1(r.y)}" width="${n1(r.w)}" height="${n1(r.h)}" fill="${l.bg}"/>` : ""}${order.map((i) => (i.k === "line" ? `<g>${one(linePrims(i, get))}</g>` : `<g transform="translate(${n1(i.x)} ${n1(i.y)})">${one(prims(i))}</g>`)).join("\n")}</svg>`;
}
/** The fonts a board uses, packed into the SVG so it looks the same anywhere. */
export async function fontCss(items: It[]): Promise<string> {
  const used = new Map<Font, string>(), out: string[] = [];
  for (const i of items) if (i.text) used.set(i.k === "frame" ? "sans" : (i.font ?? "sans"), (used.get(i.font ?? "sans") ?? "") + i.text);
  const faces: { fam: string; src: string; range: string; weight: string }[] = [];
  for (const s of document.styleSheets) try { for (const r of s.cssRules) if (r instanceof CSSFontFaceRule) faces.push({ fam: r.style.getPropertyValue("font-family").replace(/["']/g, ""), src: new URL(/url\("?([^")]+)/.exec(r.style.getPropertyValue("src"))?.[1] ?? "", s.href ?? location.href).href, range: r.style.getPropertyValue("unicode-range"), weight: r.style.getPropertyValue("font-weight") || "400" }); } catch {}
  for (const [f, text] of used) {
    const fam = realFont(FAMILY[f]).split(",")[0].replace(/["']/g, "").trim();
    for (const x of faces.filter((x) => x.fam === fam)) {
      const has = !x.range || x.range.split(",").some((q) => { const [a, b] = q.trim().replace(/U\+/i, "").split("-"), lo = parseInt(a.replace(/\?/g, "0"), 16), hi = b ? parseInt(b, 16) : parseInt(a.replace(/\?/g, "F"), 16); return [...text].some((c) => c.codePointAt(0)! >= lo && c.codePointAt(0)! <= hi); });
      if (!has) continue;
      try { out.push(`@font-face{font-family:Kit${f[0].toUpperCase() + f.slice(1)};font-weight:${x.weight};${x.range ? `unicode-range:${x.range};` : ""}src:url(${await dataUrl(await (await fetch(x.src)).blob())})}`); } catch {}
    }
  }
  return out.join("");
}
export const dataUrl = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result)); r.onerror = () => no(r.error); r.readAsDataURL(b); });
/** Mind map boxes are as wide as their words, up to a limit. */
export function fitMind(i: It): It {
  const big = (i.size ?? 16) > 18, size = i.size ?? 16, c = pen();
  c.font = cssFont(i.font ?? "sans", size, i.bold);
  const wide = Math.max(...(i.text || " ").split("\n").map((l) => c.measureText(l).width)), w = Math.round(Math.max(big ? 160 : 84, Math.min(280, wide + (big ? 56 : 30)))), n = { ...i, w }, h = Math.ceil(words(n).h + (big ? 36 : 22));
  return { ...n, h };
}
