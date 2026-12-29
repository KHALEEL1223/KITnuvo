// Pictures and PDFs of a sheet.
import { inBox, type Book, type Sheet, type Style } from "./book";
import { rulesFor, textAt } from "./extras";
import { isErr } from "./format";
import { COL, geometry, ink, paint, ROW, type Theme } from "./paint";
import type { Box } from "./parse";
import type { Plot } from "@/components/plot";
import type { Chart } from "./book";
import { chartParts } from "./xlsx";

export const PAPER: Theme = { bg: "#ffffff", fg: "#1b211d", muted: "#66736b", line: "#e2e7e3", strong: "#c6cec8", head: "#f3f6f3", brand: "#2f8f55", bad: "#c0262d", font: "system-ui, 'Nirmala UI', sans-serif", dark: false };
export function thumb(b: Book): string | undefined {
  const sh = b.st.sheets.find((s) => !s.hid) ?? b.sheet, u = b.size(sh);
  if (!u.rows) return;
  const c = document.createElement("canvas"), W = 480, H = 300, z = Math.max(0.5, Math.min(0.95, W / Math.max(1, geometry(sh, 1, Math.min(u.cols, 7), 1).W)));
  c.width = W; c.height = H;
  paint(c.getContext("2d")!, { b, sh: { ...sh, fr: 0, fc: 0, filter: undefined }, geo: geometry(sh, Math.max(40, Math.min(200, u.rows + 5)), Math.max(12, u.cols), z), W, H, sx: 0, sy: 0, z, dpr: 1, t: PAPER, sel: null, at: null, looks: u.rows > 20000 ? null : rulesFor(b, sh), marks: [], hits: null, hit: -1, dash: null, ghost: null, hideText: null, heads: false, grid: sh.grid !== false, pulse: 0 });
  return c.toDataURL("image/jpeg", 0.7);
}
/** The numbers behind a chart, read from the sheet as it is now. */
export function plotOf(b: Book, sh: Sheet, q: Chart): { p: Plot | null; cut: number } {
  const src = q.src === undefined ? sh : b.byId(q.src);
  if (!src) return { p: null, cut: 0 };
  const u = b.size(src), { cat, ser } = chartParts({ ...q, data: { ...q.data, r2: Math.min(q.data.r2, Math.max(q.data.r1, u.rows - 1)), c2: Math.min(q.data.c2, Math.max(q.data.c1, u.cols - 1)) } });
  const walk = (x: Box) => { const o: [number, number][] = []; for (let r = x.r1; r <= x.r2; r++) for (let c = x.c1; c <= x.c2; c++) if (!(r in src.out)) o.push([r, c]); return o; }, num = (r: number, c: number) => { const v = b.get(src, r, c); return typeof v === "number" ? v : NaN; };
  if (!ser.length) return { p: null, cut: 0 };
  const LIM = q.kind === "donut" ? 6 : q.kind === "hbar" ? 30 : q.kind === "bar" ? 60 : q.kind === "scatter" ? 3000 : 600, spots = walk(ser[0].v), all = spots.length, names = cat ? walk(cat) : null;
  const labels = spots.map((_, i) => (names?.[i] ? textAt(b, src, ...names[i]).t : String(i + 1))), series = ser.slice(0, q.kind === "hbar" || q.kind === "donut" || q.kind === "scatter" ? 1 : 6).map((s, i) => ({ name: s.t ? textAt(b, src, s.t.r1, s.t.c1).t || `Line ${i + 1}` : `Line ${i + 1}`, values: walk(s.v).map((k) => num(...k)) })).filter((s, _, l) => s.values.some(Number.isFinite) || !l.some((x) => x.values.some(Number.isFinite)));
  if (!series.some((s) => s.values.some(Number.isFinite))) return { p: null, cut: 0 };
  let cut = 0, lab = labels;
  if (all > LIM) {
    if (q.kind === "donut") { const v = series[0].values, by = v.map((x, i) => [Number.isFinite(x) ? x : 0, i] as const).sort((x, y) => y[0] - x[0]); series[0].values = [...by.slice(0, 5).map((x) => x[0]), by.slice(5).reduce((s, x) => s + Math.max(0, x[0]), 0)]; lab = [...by.slice(0, 5).map((x) => labels[x[1]]), "Everything else"]; }
    else { const step = q.kind === "line" || q.kind === "area" || q.kind === "scatter" ? all / LIM : 1; cut = LIM; const pickAt = Array.from({ length: LIM }, (_, i) => Math.floor(i * step)); series.forEach((s) => (s.values = pickAt.map((i) => s.values[i]))); lab = pickAt.map((i) => labels[i]); if (q.kind === "scatter" && names) return { p: { kind: q.kind, labels: lab, series, x: pickAt.map((i) => num(...names[i])), xName: "" }, cut }; }
  }
  return { p: { kind: q.kind, labels: lab, series, ...(q.kind === "scatter" && { x: names ? names.map((k) => num(...k)) : labels.map((_, i) => i + 1), xName: "" }) }, cut };
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
export const PDF_ROWS = 3000;
/** The sheet as a table for the PDF maker. Colours are the sheet's own, on white paper. */
export function sheetHtml(b: Book, sh: Sheet, q: Box, o: { grid: boolean; head: boolean }, width: number): { html: string; css: string } {
  const looks = rulesFor(b, sh), cols: number[] = [], rows: number[] = [];
  for (let c = q.c1; c <= q.c2; c++) if (!sh.hideC[c]) cols.push(c);
  for (let r = q.r1; r <= q.r2; r++) if (!(r in sh.out) && !(r in sh.hideR)) rows.push(r);
  const full = cols.reduce((s, c) => s + (sh.w[c] ?? COL), 0), k = Math.min(1, width / full), css = (s: Style, num: boolean, err: boolean) => { const bg = s.g ?? "#ffffff"; return [`text-align:${{ l: "left", c: "center", r: "right" }[s.h ?? (num ? "r" : err ? "c" : "l")]}`, s.b && "font-weight:600", s.i && "font-style:italic", (s.u || s.k) && `text-decoration:${s.u ? "underline " : ""}${s.k ? "line-through" : ""}`, s.g && `background:${s.g}`, `color:${ink(err ? PAPER.bad : s.c, bg, PAPER)}`, s.z && `font-size:${(s.z * 1.18 * k).toFixed(1)}px`, s.v && `vertical-align:${s.v === "t" ? "top" : "middle"}`, !s.w && "white-space:nowrap", ...(["bt", "br", "bb", "bl"] as const).map((e) => s[e] && `border-${{ bt: "top", br: "right", bb: "bottom", bl: "left" }[e]}:${/thick|medium|double/.test(s[e]![0]) ? 2 : 1}px solid ${s[e]![1]}`)].filter(Boolean).join(";"); };
  const line = (r: number) => `<tr style="height:${((sh.hts[r] ?? ROW) * k).toFixed(1)}px">${cols.map((c) => {
    const m = sh.merges.find((x) => inBox(x, r, c));
    if (m && (r !== Math.max(m.r1, q.r1) || c !== Math.max(m.c1, q.c1))) return "";
    const lk = looks?.(r, c), s = { ...b.style(sh, r, c), ...lk?.style }, v = b.get(sh, r, c), t = textAt(b, sh, r, c), bar = lk?.bar, st = css(t.color ? { ...s, c: t.color } : s, typeof v === "number", isErr(v)) + (bar ? `;background:linear-gradient(90deg,transparent ${bar.from * 100}%,${bar.color}66 ${bar.from * 100}%,${bar.color}66 ${bar.to * 100}%,transparent ${bar.to * 100}%)` : "");
    return `<td${m ? ` colspan="${cols.filter((x) => x >= c && x <= m.c2).length}" rowspan="${rows.filter((x) => x >= r && x <= m.r2).length}"` : ""} style="${esc(st)}">${esc(t.t).replace(/\n/g, "<br>")}</td>`;
  }).join("")}</tr>`;
  const top = o.head && sh.fr > q.r1 && sh.fr <= 5 ? rows.filter((r) => r < sh.fr) : [];
  return {
    html: `<table class="s"><colgroup>${cols.map((c) => `<col style="width:${((sh.w[c] ?? COL) * k).toFixed(1)}px">`).join("")}</colgroup>${top.length ? `<thead>${top.map(line).join("")}</thead>` : ""}<tbody>${rows.filter((r) => !top.includes(r)).map(line).join("")}</tbody></table>`,
    css: `table.s{border-collapse:collapse;table-layout:fixed;width:${Math.round(full * k)}px;margin:0;font-size:${(13 * k).toFixed(1)}px;line-height:1.3}table.s td{padding:${(3 * k).toFixed(1)}px ${(5 * k).toFixed(1)}px;border:${o.grid ? "1px solid #d9dfda" : "0"};overflow:visible;vertical-align:bottom;overflow-wrap:anywhere}`,
  };
}
