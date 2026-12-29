// What the buttons and keys do to a workbook.
import { applyFilter } from "./extras";
import { inBox, meets, type Book, type Cell, type Formula, type Sheet, type Side, type Style } from "./book";
import { INDIAN, isDateFormat, readTyped } from "./format";
import { FormulaError, mapRefs, MAXC, MAXR, refs, type Box, type Node, type Val } from "./parse";
import { split } from "./csv";

export type Sel = { r: number; c: number; r2: number; c2: number };
export const one = (r: number, c: number): Sel => ({ r, c, r2: r, c2: c });
export const clampR = (r: number) => Math.max(0, Math.min(MAXR - 1, r)), clampC = (c: number) => Math.max(0, Math.min(MAXC - 1, c));
/** The chosen block, grown to take in whole merged cells. */
export function boxOfSel(sh: Sheet, s: Sel): Box {
  const q = { r1: Math.min(s.r, s.r2), r2: Math.max(s.r, s.r2), c1: Math.min(s.c, s.c2), c2: Math.max(s.c, s.c2) };
  if (q.r2 - q.r1 > 5000 && q.r2 === MAXR - 1) return q;
  for (let i = 0; i < 20; i++) { let ch = false; for (const m of sh.merges) if (meets(m, q) && (m.r1 < q.r1 || m.r2 > q.r2 || m.c1 < q.c1 || m.c2 > q.c2)) { q.r1 = Math.min(q.r1, m.r1); q.r2 = Math.max(q.r2, m.r2); q.c1 = Math.min(q.c1, m.c1); q.c2 = Math.max(q.c2, m.c2); ch = true; } if (!ch) break; }
  return q;
}
/** The part of a block that can hold anything. */
export const real = (b: Book, sh: Sheet, q: Box, looks = false): Box => { const u = b.size(sh, looks); return { r1: q.r1, c1: q.c1, r2: q.r2 === MAXR - 1 ? Math.max(q.r1, u.rows - 1) : q.r2, c2: q.c2 === MAXC - 1 ? Math.max(q.c1, u.cols - 1) : q.c2 }; };

export function restyle(b: Book, id: number, q: Box, f: (s: Style, r: number, c: number) => Style) {
  b.edit(() => {
    const sh = b.own(id), whole = q.r1 === 0 && q.r2 === MAXR - 1, u = b.size(sh, true), c2 = q.c2 === MAXC - 1 ? Math.max(25, u.cols - 1) : q.c2, r2 = whole ? u.rows - 1 : q.r2 === MAXR - 1 ? Math.max(q.r1, u.rows - 1) : q.r2;
    const memo = new Map<number, number>(), same = f.length < 2;
    for (let c = q.c1; c <= c2; c++) {
      const go = (old: number, r: number) => { if (!same) return b.intern(f(b.styles[old], r, c)); let n = memo.get(old); if (n === undefined) memo.set(old, (n = b.intern(f(b.styles[old], r, c)))); return n; };
      for (let r = q.r1; r <= r2; r++) b.put(sh, r, c, { s: go(b.styleId(sh, r, c), r) });
      if (whole) sh.cs[c] = go(sh.cs[c] ?? 0, 0);
    }
  });
}
export const drop = (s: Style, ...k: (keyof Style)[]): Style => { const n = { ...s }; for (const x of k) delete n[x]; return n; };
export type Edges = "all" | "out" | "none" | "top" | "bottom" | "left" | "right" | "thickOut";
export function borders(b: Book, id: number, q: Box, k: Edges, color: string) {
  const sh = b.byId(id)!, R = real(b, sh, q), s: Side = [k === "thickOut" ? "medium" : "thin", color];
  restyle(b, id, R, (o, r, c) => {
    if (k === "none") return drop(o, "bt", "bb", "bl", "br");
    const n = { ...o }, all = k === "all", out = k === "out" || k === "thickOut";
    if (all || ((out || k === "top") && r === R.r1)) n.bt = s;
    if (all || ((out || k === "bottom") && r === R.r2)) n.bb = s;
    if (all || ((out || k === "left") && c === R.c1)) n.bl = s;
    if (all || ((out || k === "right") && c === R.c2)) n.br = s;
    return n;
  });
}
export function clear(b: Book, id: number, q: Box, what: "values" | "looks" | "all") {
  b.edit(() => {
    const sh = b.own(id), R = real(b, sh, q, true);
    for (let c = R.c1; c <= R.c2; c++) for (let r = R.r1; r <= R.r2; r++) {
      const v = sh.cols[c]?.v[r] ?? null, f = b.formula(sh, r, c), s = b.styleId(sh, r, c);
      if (what !== "looks" && (v !== null || f)) b.put(sh, r, c, { v: null });
      if (what !== "values" && s) b.put(sh, r, c, { s: 0 });
    }
    if (what !== "values") { if (q.r1 === 0 && q.r2 === MAXR - 1) for (let c = R.c1; c <= R.c2; c++) delete sh.cs[c]; sh.rules = sh.rules.flatMap((x) => { const at = x.at.filter((y) => !(y.r1 >= q.r1 && y.r2 <= q.r2 && y.c1 >= q.c1 && y.c2 <= q.c2)); return at.length ? [{ ...x, at }] : []; }); }
  });
}

/* ---------- typing into a cell ---------- */
const DATEFN = /^(TODAY|DATE|EDATE|EOMONTH|WORKDAY|WORKDAY\.INTL|DATEVALUE)$/, KEEPFN = /^(SUM|MIN|MAX|AVERAGE|SUMIF|SUMIFS|AVERAGEIF|AVERAGEIFS|MEDIAN|LARGE|SMALL|ROUND|ROUNDUP|ROUNDDOWN|ABS|IF|IFERROR|INDEX|VLOOKUP|XLOOKUP|SUBTOTAL|MINIFS|MAXIFS)$/;
/** The number format a new formula starts with, taken from what it adds up. */
function lookOf(b: Book, sh: Sheet, n: Node, r: number, c: number): string | undefined {
  if (n.t === "f" && n.n === "NOW") return "dd/mm/yyyy h:mm";
  if (n.t === "f" && DATEFN.test(n.n)) return "dd/mm/yyyy";
  if (n.t === "f" && /^(PMT|IPMT|PPMT|FV|PV)$/.test(n.n)) return "#,##,##0.00";
  if (!(n.t === "r" || n.t === "u" || (n.t === "o" && /[-+*/]/.test(n.o)) || (n.t === "f" && KEEPFN.test(n.n)))) return;
  const all: (string | undefined)[] = [];
  refs(n.t === "f" && /^(SUMIF|AVERAGEIF|VLOOKUP|XLOOKUP|IF)$/.test(n.n) ? n.a[2] ?? n.a[1] ?? n : n, (x) => { if (all.length < 8 && (x.s ?? sh.id) === sh.id) { const rr = x.t === "a" ? (x.abs & 1 ? x.r1 : x.r1 + r) : x.abs & 1 ? x.r : x.r + r, cc = x.t === "a" ? (x.abs & 2 ? x.c1 : x.c1 + c) : x.abs & 2 ? x.c : x.c + c; if (rr >= 0 && cc >= 0) { const s = b.style(sh, rr, cc).n ?? b.style(sh, rr + 1, cc).n; all.push(s); } } });
  const f = all.filter(Boolean) as string[];
  if (!f.length) return;
  if (n.t === "o") { const d = all.filter((s) => isDateFormat(s)).length; if (d) return n.o === "-" && d > 1 ? "0" : n.o === "+" || n.o === "-" ? f.find((s) => isDateFormat(s)) : undefined; if (n.o === "/" && f.length > 1) return; return f.find((s) => !s.includes("%")) ?? (n.o === "+" || n.o === "-" ? f[0] : undefined); }
  return f[0];
}
/** Reads what was typed. Throws FormulaError when a formula has a mistake in it. */
export function readEntry(b: Book, sh: Sheet, r: number, c: number, text: string): Partial<Cell> {
  const s = b.style(sh, r, c), t = text.trim();
  if (t[0] === "=" && t.length > 1 && s.n !== "@") {
    let f: Formula | null = null, err: unknown;
    for (let i = 0; i < 6 && !f; i++) try { f = b.read(t.slice(1) + ")".repeat(i), r, c); } catch (e) { err ??= e; if (!(e instanceof FormulaError) || !/closing bracket “\)” is missing/.test(e.message)) break; }
    if (!f) throw err;
    const n = s.n ? undefined : lookOf(b, sh, f.n, r, c);
    return { f, v: null, ...(n && { s: b.intern({ ...s, n }) }) };
  }
  if (s.n === "@") return { v: text === "" ? null : text };
  const q = readTyped(text);
  if (typeof q.v === "number" && s.n && /%/.test(s.n) && !/%/.test(text)) q.v = +(q.v / 100).toPrecision(15);
  const set = q.nf && (!s.n || isDateFormat(q.nf) !== isDateFormat(s.n));
  return { v: q.v, ...(set && { s: b.intern({ ...s, n: q.nf }) }) };
}
export function enter(b: Book, id: number, r: number, c: number, text: string, all?: Box) {
  const sh = b.byId(id)!, x = readEntry(b, sh, r, c, text);
  b.edit(() => {
    const s = b.own(id);
    if (all) { const R = real(b, s, all); for (let i = R.r1; i <= R.r2; i++) for (let j = R.c1; j <= R.c2; j++) b.put(s, i, j, { v: x.v, f: x.f, ...(x.s !== undefined && { s: x.s }) }); }
    else b.put(s, r, c, x);
    if (s.pivot && inBox({ r1: 0, c1: 0, r2: b.size(s).rows, c2: b.size(s).cols }, r, c)) delete s.pivot;
  });
}

/* ---------- copy and paste ---------- */
export type Clip = { id: number; q: Box; cut: boolean; text: string; cells: Cell[][]; from: number };
export function copy(b: Book, sh: Sheet, q0: Box, cut: boolean, shown: (r: number, c: number) => string): Clip {
  const q = real(b, sh, q0, true), rows: string[] = [], cells: Cell[][] = [];
  for (let r = q.r1; r <= q.r2; r++) {
    if (!cut && (r in sh.out || r in sh.hideR)) continue;
    const l: string[] = [], k: Cell[] = [];
    for (let c = q.c1; c <= q.c2; c++) { const t = shown(r, c); l.push(/[\t\n"]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t); k.push({ ...b.cell(sh, r, c), v: b.get(sh, r, c) }); }
    rows.push(l.join("\t")); cells.push(k);
  }
  return { id: sh.id, q, cut, text: rows.join("\n"), cells, from: q.r1 };
}
export type How = "all" | "values" | "looks" | "turn";
/** Puts copied cells at the chosen block, repeating them when the block is a whole number of times bigger. Gives back what was filled. */
export function paste(b: Book, id: number, at: Box, clip: Clip, how: How): Box {
  let cells = clip.cells;
  if (how === "turn") cells = cells[0].map((_, i) => cells.map((r) => r[i]));
  const h = cells.length, w = cells[0]?.length ?? 0, H = at.r2 - at.r1 + 1, W = at.c2 - at.c1 + 1, big = H <= 200000, kh = big && H % h === 0 ? H / h : 1, kw = W < 2000 && W % w === 0 ? W / w : 1;
  const out = { r1: at.r1, c1: at.c1, r2: Math.min(MAXR - 1, at.r1 + h * kh - 1), c2: Math.min(MAXC - 1, at.c1 + w * kw - 1) };
  b.edit(() => {
    if (clip.cut && how === "all" && b.byId(clip.id)) { b.move(clip.id, clip.q, id, at.r1, at.c1); return; }
    const sh = b.own(id);
    for (let r = out.r1; r <= out.r2; r++) for (let c = out.c1; c <= out.c2; c++) {
      const x = cells[(r - out.r1) % h][(c - out.c1) % w];
      if (how === "looks") b.put(sh, r, c, { s: x.s ?? 0 });
      else if (how === "values") b.put(sh, r, c, { v: x.v });
      else {
        // A formula copied from another sheet still looks at the sheet it came from only where it says so.
        let f = x.f;
        if (f && how === "turn") f = { ...f, n: mapRefs(f.n, (n) => (n.t === "r" ? { ...n, r: n.abs & 1 ? n.r : n.c, c: n.abs & 2 ? n.c : n.r } : n)) };
        b.put(sh, r, c, { v: f ? null : x.v, f, s: x.s ?? 0 });
      }
    }
    if (how === "all") { const src = b.byId(clip.id); src?.merges.forEach((m) => { if (m.r1 >= clip.q.r1 && m.r2 <= clip.q.r2 && m.c1 >= clip.q.c1 && m.c2 <= clip.q.c2) { const n = { r1: m.r1 - clip.q.r1 + out.r1, r2: m.r2 - clip.q.r1 + out.r1, c1: m.c1 - clip.q.c1 + out.c1, c2: m.c2 - clip.q.c1 + out.c1 }; if (!sh.merges.some((z) => meets(z, n))) sh.merges = [...sh.merges, n]; } }); }
    if (sh.filter && Object.keys(sh.filter.on).length && meets(sh.filter, out)) applyFilter(b, id);
  });
  return out;
}
export function pasteText(b: Book, id: number, at: Box, text: string): Box {
  const rows = split(text.replace(/\r\n?/g, "\n").replace(/\n$/, ""), "\t"), w = Math.max(...rows.map((r) => r.length)), single = rows.length === 1 && w === 1;
  const out = single ? at : { r1: at.r1, c1: at.c1, r2: Math.min(MAXR - 1, at.r1 + rows.length - 1), c2: Math.min(MAXC - 1, at.c1 + w - 1) };
  b.edit(() => {
    const sh = b.own(id), R = real(b, sh, out);
    for (let r = R.r1; r <= R.r2; r++) for (let c = R.c1; c <= R.c2; c++) {
      const t = single ? rows[0][0] : rows[r - at.r1][c - at.c1];
      if (t === undefined) continue;
      let x: Partial<Cell>;
      try { x = readEntry(b, sh, r, c, t); } catch { x = { v: t }; }
      b.put(sh, r, c, x);
    }
    if (sh.filter && Object.keys(sh.filter.on).length && meets(sh.filter, out)) applyFilter(b, id);
  });
  return out;
}

/* ---------- number looks ---------- */
export const FORMATS: [string, string, string?][] = [["General", ""], ["Number", "#,##0.00"], ["Lakh and crore commas", INDIAN], ["Rupees", `₹${INDIAN}.00`], ["Dollars", "$#,##0.00"], ["Percent", "0.0%"], ["Date", "dd/mm/yyyy"], ["Long date", "d mmmm yyyy"], ["Time", "h:mm AM/PM"], ["Date and time", "dd/mm/yyyy h:mm"], ["Hours added up", "[h]:mm"], ["Scientific", "0.00E+00"], ["Fraction", "# ?/?"], ["Plain text", "@"]];
/** One decimal place more or fewer. */
export function decimals(n: string | undefined, d: 1 | -1, sample: Val): string {
  if (!n) { const have = typeof sample === "number" ? (String(+sample.toPrecision(12)).split(".")[1]?.length ?? 0) : 0, k = Math.max(0, Math.min(10, Math.min(have, 9) + d)); return "0" + (k ? "." + "0".repeat(k) : ""); }
  if (isDateFormat(n) || n === "@") return n;
  return n.split(";").map((s) => { const m = /\.([0#?]+)/.exec(s); if (m) { const k = m[1].length + d; return k <= 0 ? s.replace(m[0], "") : s.replace(m[0], "." + (d > 0 ? m[1] + "0" : m[1].slice(0, -1))); } return d > 0 ? s.replace(/([0#?])(?=[^0#?,]*$)/, "$1.0") : s; }).join(";");
}
export function merge(b: Book, id: number, q: Box): "off" | "on" {
  const sh = b.byId(id)!, has = sh.merges.filter((m) => meets(m, q));
  b.edit(() => {
    const s = b.own(id);
    s.merges = s.merges.filter((m) => !meets(m, q));
    if (has.length) return;
    let kept: Cell | null = null;
    for (let r = q.r1; r <= q.r2; r++) for (let c = q.c1; c <= q.c2; c++) { const x = b.cell(s, r, c); if (x.v !== null || x.f) { if (!kept) { kept = x; if (r !== q.r1 || c !== q.c1) (b.put(s, q.r1, q.c1, { v: x.v, f: x.f }), b.put(s, r, c, { v: null })); } else b.put(s, r, c, { v: null }); } }
    s.merges = [...s.merges, q];
    b.put(s, q.r1, q.c1, { s: b.intern({ ...b.style(s, q.r1, q.c1), h: "c" }) });
  });
  return has.length ? "off" : "on";
}
/** Moves like Ctrl + arrow: to the edge of the filled block. */
export function jump(b: Book, sh: Sheet, r: number, c: number, dr: number, dc: number, end: { rows: number; cols: number }): [number, number] {
  const full = (y: number, x: number) => b.get(sh, y, x) !== null, inside = (y: number, x: number) => y >= 0 && x >= 0 && y < end.rows && x < end.cols;
  let y = r + dr, x = c + dc;
  if (!inside(y, x)) return [r, c];
  if (full(r, c) && full(y, x)) { while (inside(y + dr, x + dc) && full(y + dr, x + dc)) (y += dr, (x += dc)); return [y, x]; }
  while (inside(y, x) && !full(y, x)) { if (!inside(y + dr, x + dc)) return [y, x]; y += dr; x += dc; }
  return [y, x];
}
