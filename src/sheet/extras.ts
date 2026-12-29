// Jobs on a whole sheet: sort, filter, fill, find, colour rules and summary tables.
import { compare } from "./calc";
import { inBox, meets, type Book, type Cell, type Filter, type Pivot, type Rule, type Sheet, type Style } from "./book";
import { DAYS, isDateFormat, isErr, MONTHS, parts, readTyped, serial, show, type Shown } from "./format";
import { MAXR, parse, type Box, type Node, type Val } from "./parse";

export const textAt = (b: Book, sh: Sheet, r: number, c: number): Shown => show(b.get(sh, r, c), b.style(sh, r, c).n);
/** The filled block around a cell, bounded by an empty row and column. */
export function region(b: Book, sh: Sheet, r: number, c: number): Box {
  const has = (y: number, x: number) => b.get(sh, y, x) !== null, u = b.size(sh);
  const q = { r1: r, r2: r, c1: c, c2: c };
  for (let grew = true; grew; ) {
    grew = false;
    const row = (y: number) => { if (y < 0 || y >= u.rows) return false; for (let x = Math.max(0, q.c1 - 1); x <= Math.min(u.cols - 1, q.c2 + 1); x++) if (has(y, x)) return true; return false; };
    const col = (x: number) => { if (x < 0 || x >= u.cols) return false; for (let y = Math.max(0, q.r1 - 1); y <= Math.min(u.rows - 1, q.r2 + 1); y++) if (has(y, x)) return true; return false; };
    while (row(q.r2 + 1)) (q.r2++, (grew = true));
    while (row(q.r1 - 1)) (q.r1--, (grew = true));
    while (col(q.c2 + 1)) (q.c2++, (grew = true));
    while (col(q.c1 - 1)) (q.c1--, (grew = true));
  }
  return q;
}
/** Is the first row a heading? Text on top of numbers, or a row that looks different. */
export function hasHead(b: Book, sh: Sheet, q: Box): boolean {
  if (q.r2 <= q.r1) return false;
  let words = 0, full = 0, differs = false;
  for (let c = q.c1; c <= q.c2; c++) { const v = b.get(sh, q.r1, c), w = b.get(sh, q.r1 + 1, c); if (v !== null) full++; if (typeof v === "string") words++; if (typeof v === "string" && w !== null && typeof w !== "string") differs = true; if (b.styleId(sh, q.r1, c) !== b.styleId(sh, q.r1 + 1, c) && b.style(sh, q.r1, c).b) differs = true; }
  return words === full && full > 0 && (differs || sh.fr === q.r1 + 1);
}

/* ---------- sort ---------- */
export function sortBox(b: Book, id: number, q: Box, keys: { c: number; desc: boolean }[], head: boolean): "merged" | void {
  const sh = b.byId(id)!, r1 = q.r1 + (head ? 1 : 0), box = { ...q, r1, r2: Math.min(q.r2, Math.max(r1, b.size(sh).rows - 1)) };
  if (box.r2 <= r1) return;
  if (sh.merges.some((m) => meets(m, box))) return "merged";
  const ks = keys.map((k) => Array.from({ length: box.r2 - r1 + 1 }, (_, i) => b.get(sh, r1 + i, k.c)));
  const ord = ks[0].map((_, i) => i).sort((x, y) => {
    for (let k = 0; k < keys.length; k++) {
      const p = ks[k][x], s = ks[k][y];
      if (p === null || s === null) { if (p === s) continue; return p === null ? 1 : -1; }
      const e1 = isErr(p), e2 = isErr(s), d = e1 || e2 ? +e1 - +e2 : typeof p === "string" && typeof s === "string" ? WORDS.compare(p, s) : compare(p, s);
      if (d) return keys[k].desc ? -d : d;
    }
    return x - y;
  });
  if (ord.some((v, i) => v !== i)) b.edit(() => { b.reorder(id, box, ord); if (b.byId(id)!.filter) applyFilter(b, id); });
}
const WORDS = new Intl.Collator(["en", "hi", "ta"], { sensitivity: "base", numeric: false });

/* ---------- filter ---------- */
type Cond = Filter["on"][number];
export function passes(v: Val, t: string, q: Cond): boolean {
  if (q.op === "in") return (q.keep ?? []).includes(t);
  const a = q.a ?? "", lo = t.toLowerCase(), w = a.toLowerCase(), n = readTyped(a).v, m = readTyped(q.b ?? "").v;
  switch (q.op) {
    case "has": return lo.includes(w);
    case "hasnt": return !lo.includes(w);
    case "starts": return lo.startsWith(w);
    case "ends": return lo.endsWith(w);
    case "=": return typeof n === "number" ? v === n : lo === w;
    case "<>": return typeof n === "number" ? v !== n : lo !== w;
  }
  if (v === null || isErr(v) || typeof v !== typeof n) return false;
  const d = compare(v, n);
  switch (q.op) { case ">": return d > 0; case ">=": return d >= 0; case "<": return d < 0; case "<=": return d <= 0; case "between": return d >= 0 && compare(v, m) <= 0; }
  return true;
}
/** Works out which rows a filter hides. Call inside edit(). */
export function applyFilter(b: Book, id: number) {
  const sh = b.own(id), f = sh.filter, out: Record<number, 1> = {};
  if (f) { const end = Math.min(f.r2, b.size(sh).rows - 1), cs = Object.entries(f.on); if (cs.length) for (let r = f.r1 + 1; r <= end; r++) for (const [c, q] of cs) if (!passes(b.get(sh, r, +c), textAt(b, sh, r, +c).t, q)) { out[r] = 1; break; } }
  sh.out = out;
  b.touchLooks();
}
export function filterList(b: Book, sh: Sheet, c: number): { t: string; n: number }[] {
  const f = sh.filter!, m = new Map<string, { n: number; v: Val }>(), end = Math.min(f.r2, b.size(sh).rows - 1), others = Object.entries(f.on).filter(([k]) => +k !== c);
  for (let r = f.r1 + 1; r <= end; r++) { if (others.some(([k, q]) => !passes(b.get(sh, r, +k), textAt(b, sh, r, +k).t, q))) continue; const t = textAt(b, sh, r, c).t, x = m.get(t); if (x) x.n++; else m.set(t, { n: 1, v: b.get(sh, r, c) }); }
  return [...m].sort(([, p], [, q]) => (p.v === null ? 1 : q.v === null ? -1 : isErr(p.v) || isErr(q.v) ? 0 : compare(p.v, q.v))).map(([t, x]) => ({ t, n: x.n }));
}

/* ---------- fill ---------- */
const LISTS = [DAYS, DAYS.map((d) => d.slice(0, 3)), MONTHS, MONTHS.map((m) => m.slice(0, 3)), ["Q1", "Q2", "Q3", "Q4"]];
/** What comes after a run of cells. `i` counts on from the end of the run. */
function next(src: Cell[], b: Book): (i: number, back: boolean) => Cell {
  const n = src.length, vs = src.map((x) => x.v), at = (i: number) => src[((i % n) + n) % n];
  if (src.some((x) => x.f) || vs.every((v) => v === null)) return (i, back) => at(back ? n - 1 - (i % n) : i);
  const pos = (i: number, back: boolean) => (back ? -1 - i : n + i), st = (i: number, back: boolean) => at(back ? n - 1 - (i % n) : i).s, step = (a: number[]) => { const d = a.length > 1 ? +(a[1] - a[0]).toPrecision(12) : NaN; return a.every((x, i) => !i || Math.abs(x - a[i - 1] - d) < Math.abs(d) * 1e-9 + 1e-12) ? d : NaN; };
  if (vs.every((v): v is number => typeof v === "number")) {
    const dates = src.every((x) => isDateFormat(b.styles[x.s ?? 0]?.n));
    if (dates && vs.every((v) => Number.isInteger(v))) {
      const p = vs.map(parts), mo = step(p.map((q) => q.y * 12 + q.m));
      if (n > 1 && mo && p.every((q) => q.d === p[0].d)) return (i, back) => { const m = p[0].y * 12 + p[0].m - 1 + mo * pos(i, back), y = Math.floor(m / 12), k = (m % 12) + 1; return { v: Math.min(serial(y, k, p[0].d), serial(y, k + 1, 0)), s: st(i, back) }; };
      if (n === 1) return (i, back) => ({ v: vs[0] + pos(i, back), s: st(i, back) });
    }
    const d = n > 1 ? step(vs) : NaN;
    if (!Number.isNaN(d)) return (i, back) => ({ v: +(vs[0] + d * pos(i, back)).toPrecision(14), s: st(i, back) });
    if (n > 2) { const mx = (n - 1) / 2, my = vs.reduce((a, q) => a + q, 0) / n, k = vs.reduce((a, q, i) => a + (i - mx) * (q - my), 0) / vs.reduce((a, _, i) => a + (i - mx) ** 2, 0); return (i, back) => ({ v: +(my + k * (pos(i, back) - mx)).toPrecision(12), s: st(i, back) }); }
    return (i, back) => at(back ? n - 1 - (i % n) : i);
  }
  if (vs.every((v): v is string => typeof v === "string")) {
    for (const l of LISTS) { const k = vs.map((v) => l.findIndex((q) => q.toLowerCase() === v.toLowerCase())); if (k.includes(-1)) continue; const d = n > 1 ? k[1] - k[0] || 1 : 1; return (i, back) => { const w = l[(((k[0] + d * pos(i, back)) % l.length) + l.length) % l.length], u = vs[0]; return { v: u === u.toUpperCase() && u.length > 2 ? w.toUpperCase() : u === u.toLowerCase() ? w.toLowerCase() : w, s: st(i, back) }; }; }
    const m = vs.map((v) => /^(.*?)(\d{1,15})(\D*)$/.exec(v));
    if (m.every((q) => q && q[1] === m[0]![1] && q[3] === m[0]![3])) { const k = m.map((q) => +q![2]), d = n > 1 ? step(k) : 1; if (!Number.isNaN(d)) return (i, back) => { const x = k[0] + d * pos(i, back); return { v: x < 0 ? vs[0] : m[0]![1] + String(x).padStart(m[0]![2][0] === "0" ? m[0]![2].length : 0, "0") + m[0]![3], s: st(i, back) }; }; }
  }
  return (i, back) => at(back ? n - 1 - (i % n) : i);
}
/** Continues `src` over `dst`, which reaches further in one direction. `copy` repeats instead of counting on. */
export function fill(b: Book, id: number, src: Box, dst: Box, copy = false) {
  b.edit(() => {
    const sh = b.own(id), down = dst.r2 > src.r2 || dst.r1 < src.r1, back = down ? dst.r1 < src.r1 : dst.c1 < src.c1;
    const lines = down ? [src.c1, src.c2] : [src.r1, src.r2], len = down ? (back ? src.r1 - dst.r1 : dst.r2 - src.r2) : back ? src.c1 - dst.c1 : dst.c2 - src.c2;
    for (let k = lines[0]; k <= lines[1]; k++) {
      const run: Cell[] = [];
      for (let i = down ? src.r1 : src.c1; i <= (down ? src.r2 : src.c2); i++) run.push(down ? b.cell(sh, i, k) : b.cell(sh, k, i));
      const f = copy ? (i: number, bk: boolean) => run[bk ? run.length - 1 - (i % run.length) : i % run.length] : next(run, b);
      for (let i = 0; i < len; i++) { const p = down ? (back ? src.r1 - 1 - i : src.r2 + 1 + i) : back ? src.c1 - 1 - i : src.c2 + 1 + i, x = f(i, back); b.put(sh, down ? p : k, down ? k : p, { v: x.v, f: x.f, s: x.s }); }
    }
    if (sh.filter && meets(sh.filter, dst) && Object.keys(sh.filter.on).length) applyFilter(b, id);
  });
}

/* ---------- find ---------- */
export type Seek = { q: string; caseOn: boolean; whole: boolean; formulas: boolean; all: boolean };
export type Hit = { s: number; r: number; c: number };
export function findAll(b: Book, o: Seek, limit = 100000): Hit[] {
  const out: Hit[] = [], q = o.caseOn ? o.q : o.q.toLowerCase();
  if (!o.q) return out;
  for (const sh of o.all ? b.st.sheets.filter((s) => !s.hid) : [b.sheet]) {
    const u = b.size(sh);
    for (let r = 0; r < u.rows; r++) for (let c = 0; c < u.cols; c++) {
      const v = b.get(sh, r, c), f = b.formula(sh, r, c);
      if (v === null && !f) continue;
      let t = o.formulas && f ? "=" + b.text(f, r, c) : typeof v === "string" ? v : textAt(b, sh, r, c).t;
      if (!o.caseOn) t = t.toLowerCase();
      if (o.whole ? t === q : t.includes(q)) { out.push({ s: sh.id, r, c }); if (out.length >= limit) return out; }
      else if (typeof v === "number" && !(o.formulas && f)) { const raw = String(v); if (o.whole ? raw === q : raw.includes(q)) out.push({ s: sh.id, r, c }); }
    }
  }
  return out;
}
/** Swaps the words in the given cells. Results of formulas are left alone unless formulas are being searched. */
export function replaceIn(b: Book, hits: Hit[], o: Seek, to: string): { done: number; skipped: number } {
  let done = 0, skipped = 0;
  const re = new RegExp(o.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), o.caseOn ? "g" : "gi"), sub = (s: string) => (o.whole ? to : s.replace(re, () => to));
  b.edit(() => {
    for (const h of hits) {
      const sh = b.own(h.s), f = b.formula(sh, h.r, h.c), v = sh.cols[h.c]?.v[h.r] ?? null;
      if (f) { if (!o.formulas) { skipped++; continue; } const t = sub("=" + b.text(f, h.r, h.c)); try { b.put(sh, h.r, h.c, t[0] === "=" ? { f: b.read(t.slice(1), h.r, h.c) } : { v: readTyped(t).v }); done++; } catch { skipped++; } continue; }
      if (v === null) continue;
      const old = typeof v === "string" ? v : typeof v === "number" ? (re.test(String(v)) ? String(v) : textAt(b, sh, h.r, h.c).t) : textAt(b, sh, h.r, h.c).t, t = sub(old);
      re.lastIndex = 0;
      if (t === old) { skipped++; continue; }
      const n = typeof v === "string" ? t : readTyped(t).v;
      b.put(sh, h.r, h.c, { v: t === "" ? null : n });
      done++;
    }
  });
  return { done, skipped };
}

/* ---------- colour rules ---------- */
export type Look = { style?: Style; bar?: { from: number; to: number; color: string } };
const mix = (a: string, b: string, t: number) => "#" + [1, 3, 5].map((i) => Math.round(parseInt(a.slice(i, i + 2), 16) * (1 - t) + parseInt(b.slice(i, i + 2), 16) * t).toString(16).padStart(2, "0")).join("");
/** Gives a function that says how the rules change one cell. Totals are worked out once per change. */
export function rulesFor(b: Book, sh: Sheet): ((r: number, c: number) => Look | null) | null {
  if (!sh.rules.length) return null;
  b.forget();
  type Info = { nums: number[]; seen: Map<string, number>; mean: number };
  const info = new Map<Rule, Info>(), u = b.size(sh), memo = new Map<number, Look | null>();
  const get = (q: Rule) => {
    let i = info.get(q);
    if (!i) {
      i = { nums: [], seen: new Map(), mean: 0 };
      for (const x of q.at) for (let r = x.r1; r <= Math.min(x.r2, u.rows - 1); r++) for (let c = x.c1; c <= Math.min(x.c2, u.cols - 1); c++) { const v = b.get(sh, r, c); if (typeof v === "number") i.nums.push(v); if (q.k === "dup" && v !== null && !isErr(v)) { const k = typeof v + String(v).toLowerCase(); i.seen.set(k, (i.seen.get(k) ?? 0) + 1); } }
      i.mean = i.nums.reduce((p, v) => p + v, 0) / (i.nums.length || 1);
      i.nums.sort((p, v) => p - v);
      info.set(q, i);
    }
    return i;
  };
  const hit = (q: Rule, r: number, c: number): boolean => {
    const v = b.get(sh, r, c);
    if (q.k === "formula") { const x = q.fa ? b.ask(q.fa, sh.id, r, c) : false; return x === true || (typeof x === "number" && x !== 0); }
    if (q.k === "blank") return (v === null || (typeof v === "string" && !v.trim())) === (q.op !== "isnt");
    if (v === null || isErr(v)) return false;
    if (q.k === "cell") {
      const a = q.fa ? b.ask(q.fa, sh.id, r, c) : null;
      if (isErr(a)) return false;
      if (q.op === "between" || q.op === "outside") { const z = q.fb ? b.ask(q.fb, sh.id, r, c) : null; if (isErr(z)) return false; const [lo, hi] = compare(a, z) > 0 ? [z, a] : [a, z], inside = compare(v, lo) >= 0 && compare(v, hi) <= 0; return inside === (q.op === "between"); }
      const d = compare(v, a);
      return q.op === ">" ? d > 0 : q.op === ">=" ? d >= 0 : q.op === "<" ? d < 0 : q.op === "<=" ? d <= 0 : q.op === "<>" ? d !== 0 : d === 0;
    }
    if (q.k === "text") { const t = textAt(b, sh, r, c).t.toLowerCase(), w = (q.a ?? "").toLowerCase(); return q.op === "hasnt" ? !t.includes(w) : q.op === "starts" ? t.startsWith(w) : q.op === "ends" ? t.endsWith(w) : t.includes(w); }
    if (q.k === "dup") return ((get(q).seen.get(typeof v + String(v).toLowerCase()) ?? 0) > 1) === (q.op !== "unique");
    if (typeof v !== "number") return false;
    const i = get(q);
    if (q.k === "avg") return q.op === "below" ? v < i.mean : v > i.mean;
    if (q.k === "top") { const n = Math.max(1, Math.min(i.nums.length, q.b === "%" ? Math.floor((i.nums.length * +(q.a ?? 10)) / 100) : Math.floor(+(q.a ?? 10)))); return q.op === "bottom" ? v <= i.nums[n - 1] : v >= i.nums[i.nums.length - n]; }
    return false;
  };
  return (r, c) => {
    const key = r * 16384 + c, old = memo.get(key);
    if (old !== undefined) return old;
    let out = null as Look | null;
    for (const q of sh.rules) {
      if (!q.at.some((x) => inBox(x, r, c))) continue;
      if (q.k === "scale" || q.k === "bar") {
        const v = b.get(sh, r, c), { nums } = get(q);
        if (typeof v !== "number") continue;
        const lo = nums[0], hi = nums[nums.length - 1];
        if (q.k === "scale") {
          const cs = q.colors ?? ["#ffffff", "#63be7b"], mid = nums[Math.floor((nums.length - 1) / 2)];
          const t = hi === lo ? 1 : (v - lo) / (hi - lo), g = cs.length < 3 ? mix(cs[0], cs[1], t) : v <= mid ? mix(cs[0], cs[1], mid === lo ? 1 : (v - lo) / (mid - lo)) : mix(cs[1], cs[2], hi === mid ? 1 : (v - mid) / (hi - mid));
          if (!out?.style?.g) out = { ...out, style: { ...out?.style, g } };
        } else if (!out?.bar) { const a = Math.min(0, lo), z = Math.max(0, hi), w = z - a || 1; out = { ...out, bar: { from: ((v < 0 ? v : 0) - a) / w, to: ((v < 0 ? 0 : v) - a) / w, color: q.colors?.[0] ?? "#638ec6" } }; }
      } else if (hit(q, r, c)) { out = { ...out, style: { ...q.style, ...out?.style } }; if (q.stop) break; }
    }
    memo.set(key, out);
    return out;
  };
}

/* ---------- summary tables ---------- */
export const PIVOT_FN: [string, string][] = [["sum", "Total"], ["count", "Count"], ["avg", "Average"], ["min", "Lowest"], ["max", "Highest"], ["uniq", "Different values"]];
type Acc = { n: number; all: number; s: number; lo: number; hi: number; u: Set<string> };
const acc = (): Acc => ({ n: 0, all: 0, s: 0, lo: Infinity, hi: -Infinity, u: new Set() });
/** Fills a sheet with the summary described by its `pivot`. Call inside edit(). */
export function buildPivot(b: Book, sh: Sheet, p: Pivot) {
  const src = b.byId(p.src);
  if (!src) throw new Error("The sheet this summary came from is gone.");
  const at = p.at, end = Math.min(at.r2, b.size(src).rows - 1), nameOf = (c: number) => textAt(b, src, at.r1, at.c1 + c).t || `Column ${c + 1}`;
  type Key = { k: string; v: Val[]; s: number[] };
  const rows = new Map<string, Key>(), cols = new Map<string, Key>(), cells = new Map<string, Acc[]>(), blank = () => p.vals.map(acc);
  const keyOf = (r: number, l: number[]): Key => { const v = l.map((c) => b.get(src, r, at.c1 + c)); return { v, s: l.map((c) => b.styleId(src, r, at.c1 + c)), k: v.map((x) => (x === null ? "" : typeof x + (isErr(x) ? x.e : String(x).toLowerCase()))).join("\u0001") }; };
  for (let r = at.r1 + 1; r <= end; r++) {
    let any = false;
    for (let c = at.c1; c <= at.c2 && !any; c++) any = b.get(src, r, c) !== null;
    if (!any) continue;
    const R = keyOf(r, p.rows), C = keyOf(r, p.cols);
    if (!rows.has(R.k)) rows.set(R.k, R);
    if (!cols.has(C.k)) cols.set(C.k, C);
    const val = p.vals.map((x) => b.get(src, r, at.c1 + x.c));
    for (const k of new Set([`${R.k}\u0002${C.k}`, `${R.k}\u0003`, `\u0004${C.k}`, "\u0005"])) {
      let a = cells.get(k);
      if (!a) cells.set(k, (a = blank()));
      val.forEach((v, i) => { const q = a[i]; if (v === null) return; q.all++; q.u.add(typeof v + (isErr(v) ? v.e : String(v).toLowerCase())); if (typeof v === "number") { q.n++; q.s += v; if (v < q.lo) q.lo = v; if (v > q.hi) q.hi = v; } });
    }
    if (cols.size > 200) throw new Error("That would make more than 200 columns. Pick a column with fewer different values.");
  }
  const by = (a: Key, z: Key) => { for (let i = 0; i < a.v.length; i++) { const x = a.v[i], y = z.v[i]; if (x === null || y === null) { if (x === y) continue; return x === null ? 1 : -1; } if (isErr(x) || isErr(y)) continue; const d = compare(x, y); if (d) return d; } return 0; };
  const RR = [...rows.values()].sort(by), CC = p.cols.length ? [...cols.values()].sort(by) : [], nv = p.vals.length, w = Math.max(1, p.rows.length), out = (k: string, i: number): Val => { const q = cells.get(k)?.[i], f = p.vals[i].f; if (!q) return null; return f === "count" ? q.all : f === "uniq" ? q.u.size : !q.n ? null : f === "sum" ? +q.s.toPrecision(15) : f === "avg" ? q.s / q.n : f === "min" ? q.lo : q.hi; };
  const nf = p.vals.map((x) => (x.f === "count" || x.f === "uniq" ? "#,##0" : b.style(src, at.r1 + 1, at.c1 + x.c).n ?? (x.f === "avg" ? "#,##0.00" : undefined)));
  const head = b.intern({ b: 1, g: "#e8e2d6", bb: ["thin", "#a89f8e"] }), headR = b.intern({ b: 1, g: "#e8e2d6", h: "r", bb: ["thin", "#a89f8e"] }), tot = nf.map((n) => b.intern({ b: 1, n, bt: ["thin", "#a89f8e"] })), norm = nf.map((n) => b.intern({ n })), bold = b.intern({ b: 1, bt: ["thin", "#a89f8e"] });
  const old = b.size(sh, true);
  for (let c = 0; c < old.cols; c++) if (sh.cols[c]) for (let r = 0; r < old.rows; r++) b.put(sh, r, c, { v: null, s: 0 });
  const label = (i: number) => `${PIVOT_FN.find((q) => q[0] === p.vals[i].f)![1]}: ${nameOf(p.vals[i].c)}`, two = CC.length > 0 && nv > 1, h = two ? 2 : 1;
  for (let c = 0; c < w; c++) { if (two) b.put(sh, 0, c, { v: null, s: head }); b.put(sh, h - 1, c, { v: p.rows.length ? nameOf(p.rows[c]) : "All rows", s: head }); }
  const groups = [...CC.map((k) => ({ k: k.k, t: k.v.map((v, i) => show(v, b.styles[k.s[i]].n).t || "(blank)").join(" · ") })), { k: null as string | null, t: CC.length ? "Total" : "" }];
  groups.forEach((g, j) => { for (let i = 0; i < nv; i++) { const c = w + j * nv + i; if (two) (b.put(sh, 0, c, { v: i ? null : g.t, s: headR }), b.put(sh, 1, c, { v: label(i), s: headR })); else b.put(sh, 0, c, { v: CC.length ? g.t : label(i), s: headR }); sh.w[c] = Math.max(96, Math.min(220, (CC.length && !two ? g.t : label(i)).length * 7.6 + 20)); } });
  RR.forEach((R, y) => {
    R.v.forEach((v, c) => b.put(sh, h + y, c, { v: v ?? "(blank)", s: b.intern({ n: b.styles[R.s[c]].n, h: "l" }) }));
    groups.forEach((g, j) => { for (let i = 0; i < nv; i++) b.put(sh, h + y, w + j * nv + i, { v: out(g.k === null ? `${R.k}\u0003` : `${R.k}\u0002${g.k}`, i), s: norm[i] }); });
  });
  const end2 = h + RR.length;
  if (p.rows.length) { for (let c = 0; c < w; c++) b.put(sh, end2, c, { v: c ? null : "Total", s: bold }); groups.forEach((g, j) => { for (let i = 0; i < nv; i++) b.put(sh, end2, w + j * nv + i, { v: out(g.k === null ? "\u0005" : `\u0004${g.k}`, i), s: tot[i] }); }); }
  for (let c = 0; c < w; c++) sh.w[c] = 150;
  sh.fr = h; sh.fc = w;
  sh.pivot = p;
}
export const literal = (s: string, r: number, c: number, b: Book): Node | undefined => {
  if (s.trim()[0] === "=") return parse(s.trim().slice(1), r, c, b.names);
  const v = readTyped(s).v;
  return v === null ? undefined : typeof v === "number" ? { t: "n", v } : typeof v === "boolean" ? { t: "b", v } : typeof v === "string" ? { t: "s", v } : undefined;
};
export const lastRow = MAXR - 1;
