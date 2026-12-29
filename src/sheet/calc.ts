// Works formulas out. Follows Excel's rules for blanks, text numbers, errors and arrays.
import { isErr, parts, readDate, readNumber, roundTo, serial, show, MONTHS } from "./format";
import { area, cellName, colName, MAXC, MAXR, parse, print, quoteSheet, type Box, type Err, type Names, type Node, type Val } from "./parse";

export type Host = Names & {
  get: (s: number, r: number, c: number) => Val;
  used: (s: number) => { rows: number; cols: number };
  node: (s: number, r: number, c: number) => Node | undefined;
  hidden: (s: number, r: number) => boolean;
  named: (n: string) => Node | undefined;
  /** True when a column holds no formulas. */
  plain: (s: number, c: number) => boolean;
  /** Kept only for one round of working out. */
  memo: Map<string, unknown>;
  now: number;
};
export const E = (e: string): Err => ({ e });
const NA = E("#N/A"), VALUE = E("#VALUE!"), REF = E("#REF!"), DIV0 = E("#DIV/0!"), NUM = E("#NUM!"), NAME = E("#NAME?");
export class Rng implements Box { constructor(public s: number, public r1: number, public c1: number, public r2: number, public c2: number) {} get h() { return this.r2 - this.r1 + 1; } get w() { return this.c2 - this.c1 + 1; } }
export class Arr { constructor(public h: number, public w: number, public d: Val[]) {} }
export type Any = Val | Rng | Arr;
type Ctx = { h: Host; s: number; r: number; c: number; env?: Map<string, Any> };

/* ---------- changing one kind of value into another ---------- */
const textNum = (s: string): number => { const t = s.trim(); if (!t) return NaN; const n = Number(t); if (!Number.isNaN(n) && !/^0[xbo]/i.test(t) && !/Infinity/.test(t)) return n; return (readNumber(t) ?? readDate(t))?.v as number ?? NaN; };
const num = (v: Val): number => {
  if (typeof v === "number") return v;
  if (v === null) return 0;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (typeof v === "object") throw v;
  const n = textNum(v);
  if (Number.isNaN(n)) throw VALUE;
  return n;
};
const str = (v: Val): string => { if (typeof v === "string") return v; if (v === null) return ""; if (typeof v === "object") throw v; return typeof v === "number" ? general15(v) : v ? "TRUE" : "FALSE"; };
const general15 = (v: number) => { const a = Math.abs(v); if (a && (a >= 1e20 || a < 1e-9)) return (+v.toPrecision(15)).toExponential().replace(/e([+-])(\d)$/, "E$10$2").replace("e", "E"); const t = String(+v.toPrecision(15)); return t.includes("e") ? v.toFixed(20).replace(/0+$/, "").slice(0, 22) : t; };
const bool = (v: Val): boolean => { if (typeof v === "boolean") return v; if (typeof v === "number") return v !== 0; if (v === null) return false; if (typeof v === "object") throw v; if (/^true$/i.test(v)) return true; if (/^false$/i.test(v)) return false; throw VALUE; };
const int = (v: Val) => Math.trunc(num(v) + (num(v) < 0 ? -1e-10 : 1e-10));
const fin = (n: number): Val => (Number.isFinite(n) ? n : NUM);

const at = (h: Host, v: Any, r: number, c: number): Val => {
  if (v instanceof Rng) return h.get(v.s, v.r1 + r, v.c1 + c);
  if (v instanceof Arr) return v.d[r * v.w + c];
  return v;
};
const dim = (v: Any) => (v instanceof Rng || v instanceof Arr ? { h: v.h, w: v.w } : { h: 1, w: 1 });
/** Whole columns and rows only reach as far as the sheet is filled. */
const clip = (h: Host, v: Rng): Rng => { const u = h.used(v.s); return v.r2 < u.rows && v.c2 < u.cols ? v : new Rng(v.s, v.r1, v.c1, Math.max(v.r1, Math.min(v.r2, u.rows - 1)), Math.max(v.c1, Math.min(v.c2, u.cols - 1))); };
const arr = (h: Host, v: Any): Arr => {
  if (v instanceof Arr) return v;
  if (!(v instanceof Rng)) return new Arr(1, 1, [v]);
  const q = v.h === MAXR || v.w === MAXC ? clip(h, v) : v, d: Val[] = new Array(q.h * q.w);
  for (let r = 0, i = 0; r < q.h; r++) for (let c = 0; c < q.w; c++) d[i++] = h.get(q.s, q.r1 + r, q.c1 + c);
  return new Arr(q.h, q.w, d);
};
/** One value out of anything; a bigger range gives the cell on the same row or column. */
const one = (x: Ctx, v: Any): Val => {
  if (v instanceof Rng) {
    if (v.h === 1 && v.w === 1) return x.h.get(v.s, v.r1, v.c1);
    if (v.w === 1 && x.r >= v.r1 && x.r <= v.r2) return x.h.get(v.s, x.r, v.c1);
    if (v.h === 1 && x.c >= v.c1 && x.c <= v.c2) return x.h.get(v.s, v.r1, x.c);
    return VALUE;
  }
  return v instanceof Arr ? v.d[0] ?? null : v;
};
/** Runs a one-value function over arrays, stretching single rows, columns and values. */
function lift(x: Ctx, args: Any[], f: (a: Val[]) => Val): Any {
  let H = 1, W = 1, big = false;
  const a = args.map((v) => { if (v instanceof Rng && v.h === 1 && v.w === 1) return x.h.get(v.s, v.r1, v.c1); if (v instanceof Rng || v instanceof Arr) { big = true; const q = arr(x.h, v); H = Math.max(H, q.h); W = Math.max(W, q.w); return q; } return v; });
  const safe = (v: Val[]): Val => { for (const y of v) if (isErr(y)) return y; try { return f(v); } catch (e) { if (isErr(e)) return e; throw e; } };
  if (!big) return safe(a as Val[]);
  const d: Val[] = new Array(H * W), row: Val[] = new Array(a.length);
  for (let r = 0, i = 0; r < H; r++) for (let c = 0; c < W; c++, i++) {
    let miss = false;
    for (let k = 0; k < a.length; k++) {
      const q = a[k];
      if (q instanceof Arr) { const rr = q.h === 1 ? 0 : r, cc = q.w === 1 ? 0 : c; if (rr >= q.h || cc >= q.w) miss = true; else row[k] = q.d[rr * q.w + cc]; } else row[k] = q as Val;
    }
    d[i] = miss ? NA : safe(row);
  }
  return new Arr(H, W, d);
}

const rank = (v: Val) => (typeof v === "number" ? 0 : typeof v === "string" ? 1 : 2);
const snap = (n: number) => +n.toPrecision(15);
export function compare(a: Val, b: Val): number {
  if (a === null) a = typeof b === "string" ? "" : typeof b === "boolean" ? false : 0;
  if (b === null) b = typeof a === "string" ? "" : typeof a === "boolean" ? false : 0;
  const x = rank(a), y = rank(b);
  if (x !== y) return x - y;
  if (x === 0) return a === b ? 0 : snap(a as number) - snap(b as number);
  if (x === 2) return +(a as boolean) - +(b as boolean);
  const p = (a as string).toLowerCase(), q = (b as string).toLowerCase();
  return p === q ? 0 : coll.compare(p, q) || (p < q ? -1 : 1);
}
const coll = new Intl.Collator("en", { sensitivity: "variant" });
const op2 = (o: string, a: Val, b: Val): Val => {
  switch (o) {
    case "+": case "-": { const p = num(a), q = num(b), r = o === "+" ? p + q : p - q; return Math.abs(r) < Math.abs(p) * 2e-15 ? 0 : fin(r); }
    case "*": return fin(num(a) * num(b));
    case "/": { const q = num(b), p = num(a); return q === 0 ? DIV0 : fin(p / q); }
    case "^": { const p = num(a), q = num(b); return p === 0 && q === 0 ? NUM : p === 0 && q < 0 ? DIV0 : fin(p ** q); }
    case "&": return str(a) + str(b);
    case "=": return compare(a, b) === 0;
    case "<>": return compare(a, b) !== 0;
    case "<": return compare(a, b) < 0;
    case ">": return compare(a, b) > 0;
    case "<=": return compare(a, b) <= 0;
    default: return compare(a, b) >= 0;
  }
};

/* ---------- walking over arguments ---------- */
type Get = Any | undefined;
/** Numbers only: text and TRUE/FALSE inside ranges are skipped, typed straight in they count. */
function nums(x: Ctx, args: Get[], all = false): number[] {
  const out: number[] = [];
  for (const v of args) {
    if (v === undefined) continue;
    if (v instanceof Rng) {
      const q = clip(x.h, v);
      for (let c = q.c1; c <= q.c2; c++) for (let r = q.r1; r <= q.r2; r++) { const y = x.h.get(q.s, r, c); if (typeof y === "number") out.push(y); else if (y !== null && typeof y === "object") throw y; else if (all && y !== null) out.push(y === true ? 1 : 0); }
    } else if (v instanceof Arr) { for (const y of v.d) if (typeof y === "number") out.push(y); else if (isErr(y)) throw y; else if (all && y !== null) out.push(y === true ? 1 : 0); }
    else if (v !== null) out.push(num(v));
    else out.push(0);
  }
  return out;
}
type Sum = { sum: number; n: number; min: number; max: number; all: number; err: Err | null };
const EMPTY = (): Sum => ({ sum: 0, n: 0, min: Infinity, max: -Infinity, all: 0, err: null });
/** Totals of the arguments; a big range is added up once and shared by every formula that uses it. */
function totals(x: Ctx, args: Get[]): Sum {
  const t = EMPTY();
  let c = 0;
  const add = (n: number) => { const y = n - c, s = t.sum + y; c = s - t.sum - y; t.sum = s; t.n++; if (n < t.min) t.min = n; if (n > t.max) t.max = n; };
  for (const v of args) {
    if (v === undefined) continue;
    if (v instanceof Rng) {
      const q = clip(x.h, v), big = q.h * q.w > 64, key = big ? `T${q.s},${q.r1},${q.c1},${q.r2},${q.c2}` : "", old = big ? (x.h.memo.get(key) as Sum | undefined) : undefined;
      let u = old;
      if (!u) {
        // SUM($A$1:A5), SUM($A$1:A6)… carry on from the one before instead of starting again.
        const run = `P${q.s},${q.r1},${q.c1},${q.c2}`, before = big ? (x.h.memo.get(run) as { r: number; u: Sum; k: number } | undefined) : undefined, go = before && before.r <= q.r2 ? before : undefined;
        u = go ? { ...go.u } : EMPTY();
        let k = go?.k ?? 0;
        for (let r = go ? go.r + 1 : q.r1; r <= q.r2; r++) for (let cc = q.c1; cc <= q.c2; cc++) {
          const y = x.h.get(q.s, r, cc);
          if (y === null) continue;
          u.all++;
          if (typeof y === "number") { const z = y - k, s = u.sum + z; k = s - u.sum - z; u.sum = s; u.n++; if (y < u.min) u.min = y; if (y > u.max) u.max = y; } else if (typeof y === "object" && !u.err) u.err = y;
        }
        if (big) (x.h.memo.set(key, u), x.h.memo.set(run, { r: q.r2, u, k }));
      }
      if (u.n) { const n = t.n; add(u.sum); t.n = n + u.n; t.min = Math.min(args.length > 1 && n ? t.min : Infinity, u.min); t.max = Math.max(args.length > 1 && n ? t.max : -Infinity, u.max); }
      t.all += u.all;
      if (u.err && !t.err) t.err = u.err;
    } else if (v instanceof Arr) { for (const y of v.d) { if (y !== null) t.all++; if (typeof y === "number") add(y); else if (isErr(y) && !t.err) t.err = y; } }
    else if (isErr(v)) { t.all++; t.err ??= v; }
    else { t.all++; try { add(num(v)); } catch (e) { t.err ??= e as Err; } }
  }
  return t;
}
const flat = (x: Ctx, args: Get[]): Val[] => args.flatMap((v) => (v === undefined ? [] : arr(x.h, v instanceof Rng ? clip(x.h, v) : v).d));

/* ---------- conditions such as ">10" and "A*" ---------- */
const wild = (p: string, whole = true) => new RegExp((whole ? "^" : "") + p.replace(/~([*?~])|([*?])|([.+^${}()|[\]\\])/g, (_, e, w, s) => (e ? "\\" + e : w ? (w === "*" ? "[\\s\\S]*" : "[\\s\\S]") : "\\" + s)) + (whole ? "$" : ""), "i");
type Crit = { test: (v: Val) => boolean; eq?: Val };
function crit(v: Val): Crit {
  if (v === null) return { test: (y) => y === 0, eq: 0 };
  if (typeof v !== "string") { const e = isErr(v) ? v.e : null; return e ? { test: (y) => isErr(y) && y.e === e } : { test: (y) => typeof y === typeof v && compare(y, v) === 0, eq: v }; }
  const m = /^(<=|>=|<>|=|<|>)?([\s\S]*)$/.exec(v)!, o = m[1] ?? "", s = m[2];
  if (!s) return o === "=" ? { test: (y) => y === null } : o === "<>" ? { test: (y) => y !== null } : o ? { test: () => false } : { test: (y) => y === null || y === "" };
  const n = textNum(s), isN = !Number.isNaN(n), b = /^true$/i.test(s) ? true : /^false$/i.test(s) ? false : null;
  if (o === "" || o === "=" || o === "<>") {
    let t: (y: Val) => boolean, eq: Val | undefined;
    if (isN) (t = (y) => (typeof y === "number" ? compare(y, n) === 0 : typeof y === "string" && textNum(y) === n));
    else if (b !== null) (t = (y) => y === b, (eq = b));
    else if (/^#/.test(s) && /[!?A]$/.test(s)) t = (y) => isErr(y) && y.e === s.toUpperCase();
    else if (/[*?~]/.test(s)) { const re = wild(s); t = (y) => typeof y === "string" && re.test(y); }
    else { const q = s.toLowerCase(); t = (y) => typeof y === "string" && y.toLowerCase() === q; eq = s; }
    return o === "<>" ? { test: (y) => !t(y) } : { test: t, eq };
  }
  const f = (y: Val, k: Val) => { const d = compare(y, k); return o === "<" ? d < 0 : o === ">" ? d > 0 : o === "<=" ? d <= 0 : d >= 0; };
  return isN ? { test: (y) => typeof y === "number" && f(y, n) } : b !== null ? { test: (y) => typeof y === "boolean" && f(y, b) } : { test: (y) => typeof y === "string" && f(y, s) };
}
const norm = (v: Val) => (typeof v === "number" ? "n" + snap(v) : typeof v === "string" ? "s" + v.toLowerCase() : typeof v === "boolean" ? "b" + v : v === null ? "" : "e" + v.e);
/** Where each value sits in one column, built once per round. */
function places(x: Ctx, q: Rng): Map<string, number[]> {
  // A column without formulas is indexed to its end once, so ranges that grow row by row can share it.
  const whole = x.h.plain(q.s, q.c1), end = whole ? Math.max(q.r2, x.h.used(q.s).rows - 1) : q.r2, key = `I${q.s},${q.r1},${q.c1},${end}`;
  let m = x.h.memo.get(key) as Map<string, number[]> | undefined;
  if (!m) {
    m = new Map();
    for (let r = q.r1; r <= end; r++) { const k = norm(x.h.get(q.s, r, q.c1)); if (!k) continue; const l = m.get(k); if (l) l.push(r - q.r1); else m.set(k, [r - q.r1]); }
    x.h.memo.set(key, m);
  }
  return m;
}
/** Positions (down, then across) where every range meets its condition. */
function matching(x: Ctx, pairs: [Any, Val][], size?: { h: number; w: number }): { list: number[]; h: number; w: number } {
  const first = pairs[0][0], d = size ?? dim(first);
  let h = 0, w = d.w;
  const rs = pairs.map(([v]) => { const q = dim(v); if (q.h !== d.h || q.w !== d.w) throw VALUE; if (v instanceof Rng) { const u = x.h.used(v.s); h = Math.max(h, Math.min(v.h, u.rows - v.r1)); return v; } h = d.h; return arr(x.h, v); });
  if (rs.some((q) => q instanceof Arr)) h = d.h;
  if (w === MAXC) w = Math.max(...rs.map((q) => (q instanceof Rng ? x.h.used(q.s).cols : 1)));
  h = Math.max(0, h);
  const cs = pairs.map(([, c]) => crit(c));
  // Blank cells below the filled part can still match a "blank" condition.
  if (h < d.h && cs.every((c) => c.test(null)) && d.h < MAXR) h = d.h;
  let list: number[] | null = null;
  const lead = w === 1 && h > 64 ? cs.findIndex((c, i) => c.eq !== undefined && rs[i] instanceof Rng && typeof c.eq === "string") : -1, leadN = lead < 0 && w === 1 && h > 64 ? cs.findIndex((c, i) => typeof c.eq === "number" && rs[i] instanceof Rng) : lead;
  if (leadN >= 0) { const q = rs[leadN] as Rng; list = places(x, new Rng(q.s, q.r1, q.c1, q.r1 + h - 1, q.c1)).get(norm(cs[leadN].eq!)) ?? []; }
  const out: number[] = [], ok = (i: number) => { const r = Math.floor(i / w), c = i % w; for (let k = 0; k < rs.length; k++) if (k !== leadN && !cs[k].test(at(x.h, rs[k], r, c))) return false; return true; };
  if (list) { for (const i of list) { if (i >= h) break; if (ok(i)) out.push(i); } } else for (let i = 0; i < h * w; i++) if (ok(i)) out.push(i);
  return { list: out, h, w };
}
const pairsOf = (x: Ctx, a: Get[]): [Any, Val][] => { if (a.length % 2 || !a.length) throw VALUE; const p: [Any, Val][] = []; for (let i = 0; i < a.length; i += 2) p.push([a[i] ?? null, one(x, a[i + 1] ?? null)]); return p; };

/* ---------- small maths ---------- */
const mean = (a: number[]) => a.reduce((p, q) => p + q, 0) / a.length;
const sq = (a: number[]) => { const m = mean(a); return a.reduce((p, q) => p + (q - m) ** 2, 0); };
const variance = (a: number[], pop: boolean): Val => (a.length < (pop ? 1 : 2) ? DIV0 : sq(a) / (a.length - (pop ? 0 : 1)));
const root = (v: Val): Val => (typeof v === "number" ? Math.sqrt(v) : v);
const asc = (a: number[]) => [...a].sort((p, q) => p - q);
const pct = (s: number[], k: number): Val => { if (!s.length || k < 0 || k > 1) return NUM; const i = (s.length - 1) * k, f = Math.floor(i); return s[f] + ((s[f + 1] ?? s[f]) - s[f]) * (i - f); };
const pctX = (s: number[], k: number): Val => { const n = s.length, i = k * (n + 1); if (!n || i < 1 - 1e-12 || i > n + 1e-12) return NUM; const f = Math.floor(i + 1e-12); return f >= n ? s[n - 1] : s[f - 1] + (s[f] - s[f - 1]) * (i - f); };
const fact = (n: number): number => { let r = 1; for (let i = 2; i <= n; i++) r *= i; return r; };
const comb = (n: number, k: number) => { if (k > n - k) k = n - k; let r = 1; for (let i = 1; i <= k; i++) r = (r * (n - k + i)) / i; return Math.round(r) === r || r > 1e15 ? r : Math.round(r); };
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
const twoLists = (x: Ctx, a: Any, b: Any): [number[], number[]] => { const p = arr(x.h, a).d, q = arr(x.h, b).d; if (p.length !== q.length) throw NA; const u: number[] = [], v: number[] = []; p.forEach((y, i) => { const z = q[i]; if (isErr(y)) throw y; if (isErr(z)) throw z; if (typeof y === "number" && typeof z === "number") (u.push(y), v.push(z)); }); return [u, v]; };
const fit = (x: Ctx, ys: Any, xs: Any) => { const [y, q] = twoLists(x, ys, xs); if (y.length < 1) throw DIV0; const mx = mean(q), my = mean(y); let sxy = 0, sxx = 0, syy = 0; y.forEach((v, i) => { sxy += (q[i] - mx) * (v - my); sxx += (q[i] - mx) ** 2; syy += (v - my) ** 2; }); return { sxy, sxx, syy, mx, my, n: y.length }; };
// Normal curve: a rational fit good to about 1e-15.
function phi(z: number): number {
  const a = Math.abs(z);
  let c: number;
  if (a > 37) c = 0;
  else {
    const e = Math.exp((-a * a) / 2);
    if (a < 7.07106781186547) {
      const n = (((((3.52624965998911e-2 * a + 0.700383064443688) * a + 6.37396220353165) * a + 33.912866078383) * a + 112.079291497871) * a + 221.213596169931) * a + 220.206867912376;
      const d = ((((((8.83883476483184e-2 * a + 1.75566716318264) * a + 16.064177579207) * a + 86.7807322029461) * a + 296.564248779674) * a + 637.333633378831) * a + 793.826512519948) * a + 440.413735824752;
      c = (e * n) / d;
    } else c = e / ((a + 1 / (a + 2 / (a + 3 / (a + 4 / (a + 0.65))))) * 2.506628274631);
  }
  return z > 0 ? 1 - c : c;
}
function phiInv(p: number): number {
  const a = [-39.69683028665376, 220.9460984245205, -275.9285104469687, 138.357751867269, -30.66479806614716, 2.506628277459239], b = [-54.47609879822406, 161.5858368580409, -155.6989798598866, 66.80131188771972, -13.28068155288572], c = [-0.007784894002430293, -0.3223964580411365, -2.400758277161838, -2.549732539343734, 4.374664141464968, 2.938163982698783], d = [0.007784695709041462, 0.3224671290700398, 2.445134137142996, 3.754408661907416];
  const t = (q: number) => (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) / ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1);
  let z: number;
  if (p < 0.02425) z = t(Math.sqrt(-2 * Math.log(p)));
  else if (p > 0.97575) z = -t(Math.sqrt(-2 * Math.log(1 - p)));
  else { const q = p - 0.5, r = q * q; z = ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) / (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1); }
  for (let i = 0; i < 3; i++) { const e = phi(z) - p, u = e * Math.sqrt(2 * Math.PI) * Math.exp((z * z) / 2); z -= u / (1 + (z * u) / 2); }
  return z;
}
/** Finds where f is zero. */
function solve(f: (x: number) => number, guess: number, lo = -0.999999): number {
  let x = guess;
  for (let i = 0; i < 60; i++) {
    const y = f(x), h = Math.max(1e-7, Math.abs(x) * 1e-7), g = (f(x + h) - f(x - h)) / (2 * h);
    if (!Number.isFinite(y) || !g) break;
    const n = x - y / g;
    if (Math.abs(n - x) < 1e-12) return n;
    x = n <= lo ? (x + lo) / 2 : n;
  }
  if (Math.abs(f(x)) < 1e-7) return x;
  let a = lo, b = lo;
  for (const q of [-0.9, -0.5, -0.2, -0.05, 0, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 100]) { b = q; if (f(a) * f(b) < 0) { for (let i = 0; i < 200; i++) { const m = (a + b) / 2; if (f(a) * f(m) <= 0) b = m; else a = m; } return (a + b) / 2; } a = b; }
  throw NUM;
}

/* ---------- dates ---------- */
const date = (v: Val) => { const n = Math.floor(num(v) + 1e-9); if (n < 0 || n > 2958465) throw NUM; return n; };
const monthEnd = (y: number, m: number) => serial(y, m + 1, 0);
const addMonths = (d: number, k: number) => { const p = parts(d), a = p.y * 12 + p.m - 1 + k, y = Math.floor(a / 12), m = (a % 12) + 1; return Math.min(serial(y, m, p.d), monthEnd(y, m)); };
const weekend = (v: Val | undefined): boolean[] => {
  if (typeof v === "string") { if (!/^[01]{7}$/.test(v) || v === "1111111") throw VALUE; return [...v.slice(6), ...v.slice(0, 6)].map((c) => c === "1"); }
  const k = v === undefined || v === null ? 1 : int(v), o = Array(7).fill(false) as boolean[];
  if (k >= 1 && k <= 7) { o[(k + 5) % 7] = true; o[(k + 6) % 7] = true; } else if (k >= 11 && k <= 17) o[k - 11] = true; else throw NUM;
  return o;
};
const holidays = (x: Ctx, v: Get) => new Set(v === undefined ? [] : flat(x, [v]).filter((y) => y !== null).map(date));
const dow = (n: number) => (((n - 1) % 7) + 7) % 7;
function networkdays(x: Ctx, a: Val, b: Val, w: boolean[], hol: Set<number>) { let p = date(a), q = date(b), s = 1; if (p > q) ([p, q] = [q, p], (s = -1)); let n = 0; for (let d = p; d <= q; d++) if (!w[dow(d)] && !hol.has(d)) n++; return n * s; }
function workday(a: Val, k: number, w: boolean[], hol: Set<number>) { let d = date(a); const s = Math.sign(k); for (let i = Math.abs(k); i > 0; ) { d += s; if (d < 0) throw NUM; if (!w[dow(d)] && !hol.has(d)) i--; } return d; }
function days360(a: number, b: number, eu: boolean) { const p = parts(a), q = parts(b); let d1 = p.d, d2 = q.d; if (eu) { d1 = Math.min(d1, 30); d2 = Math.min(d2, 30); } else { const last = (z: typeof p) => z.m === 2 && parts(serial(z.y, z.m, z.d) + 1).m === 3; if (last(p) && last(q)) d2 = 30; if (last(p)) d1 = 30; if (d2 === 31 && d1 >= 30) d2 = 30; if (d1 === 31) d1 = 30; } return (q.y - p.y) * 360 + (q.m - p.m) * 30 + d2 - d1; }
const leap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
function yearfrac(a: number, b: number, k: number): number {
  if (a > b) [a, b] = [b, a];
  if (k === 0 || k === 4) return days360(a, b, k === 4) / 360;
  if (k === 2) return (b - a) / 360;
  if (k === 3) return (b - a) / 365;
  if (k !== 1) throw NUM;
  const p = parts(a), q = parts(b);
  if (p.y === q.y || (q.y === p.y + 1 && (p.m > q.m || (p.m === q.m && p.d >= q.d)))) {
    const l = p.y === q.y ? leap(p.y) : (leap(p.y) && (p.m < 3)) || (leap(q.y) && (q.m > 2 || (q.m === 2 && q.d === 29)));
    return (b - a) / (l ? 366 : 365);
  }
  let n = 0;
  for (let y = p.y; y <= q.y; y++) n += leap(y) ? 366 : 365;
  return (b - a) / (n / (q.y - p.y + 1));
}

/* ---------- money ---------- */
const pmt = (r: number, n: number, pv: number, fv = 0, t = 0) => (r === 0 ? -(pv + fv) / n : (-r * (pv * (1 + r) ** n + fv)) / ((1 + r * t) * ((1 + r) ** n - 1)));
const fv = (r: number, n: number, p: number, pv = 0, t = 0) => (r === 0 ? -(pv + p * n) : -(pv * (1 + r) ** n + (p * (1 + r * t) * ((1 + r) ** n - 1)) / r));
const ipmt = (r: number, k: number, n: number, pv: number, f = 0, t = 0) => { const p = pmt(r, n, pv, f, t); if (k === 1) return t ? 0 : -pv * r; const i = fv(r, k - 1, p, pv, t) * r; return t ? i / (1 + r) : i; };

/* ---------- the functions ---------- */
type F = { min: number; max: number; lift?: (a: Val[], x: Ctx) => Val; raw?: (a: Get[], x: Ctx) => Any; lazy?: (n: Node[], x: Ctx) => Any };
export const FN: Record<string, F> = {};
const S = (n: string, min: number, max: number, f: (a: Val[], x: Ctx) => Val) => { for (const k of n.split(" ")) FN[k] = { min, max, lift: f }; };
const R = (n: string, min: number, max: number, f: (a: Get[], x: Ctx) => Any) => { for (const k of n.split(" ")) FN[k] = { min, max, raw: f }; };
const Z = (n: string, min: number, max: number, f: (a: Node[], x: Ctx) => Any) => { for (const k of n.split(" ")) FN[k] = { min, max, lazy: f }; };
const M = (n: string, f: (v: number) => number) => S(n, 1, 1, ([v]) => fin(f(num(v))));
const INF = 255;

// Maths
M("ABS", Math.abs); M("EXP", Math.exp); M("SIN", Math.sin); M("COS", Math.cos); M("TAN", Math.tan); M("ASIN", Math.asin); M("ACOS", Math.acos); M("ATAN", Math.atan); M("SINH", Math.sinh); M("COSH", Math.cosh); M("TANH", Math.tanh); M("ASINH", Math.asinh); M("ACOSH", Math.acosh); M("ATANH", Math.atanh);
M("DEGREES", (v) => (v * 180) / Math.PI); M("RADIANS", (v) => (v * Math.PI) / 180); M("SIGN", Math.sign); M("INT", (v) => Math.floor(snap(v)));
S("SQRT", 1, 1, ([v]) => (num(v) < 0 ? NUM : Math.sqrt(num(v)))); S("SQRTPI", 1, 1, ([v]) => (num(v) < 0 ? NUM : Math.sqrt(num(v) * Math.PI)));
S("LN", 1, 1, ([v]) => (num(v) <= 0 ? NUM : Math.log(num(v)))); S("LOG10", 1, 1, ([v]) => (num(v) <= 0 ? NUM : Math.log10(num(v))));
S("LOG", 1, 2, ([v, b]) => { const n = num(v), k = b === undefined ? 10 : num(b); return n <= 0 || k <= 0 ? NUM : k === 1 ? DIV0 : k === 10 ? Math.log10(n) : k === 2 ? Math.log2(n) : Math.log(n) / Math.log(k); });
S("ATAN2", 2, 2, ([x, y]) => (num(x) === 0 && num(y) === 0 ? DIV0 : Math.atan2(num(y), num(x))));
R("PI", 0, 0, () => Math.PI); S("POWER", 2, 2, ([a, b]) => op2("^", a, b));
S("MOD", 2, 2, ([a, b]) => { const n = num(a), d = num(b); return d === 0 ? DIV0 : +(n - d * Math.floor(snap(n / d))).toPrecision(14); });
S("QUOTIENT", 2, 2, ([a, b]) => (num(b) === 0 ? DIV0 : Math.trunc(num(a) / num(b))));
S("ROUND", 2, 2, ([a, d]) => roundTo(num(a), int(d)));
const cut = (v: number, d: number, up: boolean) => { const s = Math.sign(v), [m, e] = Math.abs(v).toPrecision(15).split("e"), y = +`${m}e${+(e ?? 0) + d}`, q = up ? Math.ceil(y) : Math.floor(y); return s * +`${q}e${-d}`; };
S("ROUNDUP", 2, 2, ([a, d]) => cut(num(a), int(d), true)); S("ROUNDDOWN", 2, 2, ([a, d]) => cut(num(a), int(d), false)); S("TRUNC", 1, 2, ([a, d]) => cut(num(a), d === undefined ? 0 : int(d), false));
S("MROUND", 2, 2, ([a, b]) => { const n = num(a), k = num(b); return k === 0 ? 0 : n * k < 0 ? NUM : snap(roundTo(snap(n / k), 0) * k); });
S("CEILING", 2, 2, ([a, b]) => { const n = num(a), k = num(b); return k === 0 ? 0 : n > 0 && k < 0 ? NUM : snap(Math.ceil(snap(n / k)) * k); });
S("FLOOR", 2, 2, ([a, b]) => { const n = num(a), k = num(b); return n === 0 ? 0 : k === 0 ? DIV0 : n > 0 && k < 0 ? NUM : snap(Math.floor(snap(n / k)) * k); });
S("CEILING.MATH", 1, 3, ([a, b, m]) => { const n = num(a), k = Math.abs(b === undefined ? 1 : num(b)); return k === 0 ? 0 : snap((n < 0 && m && num(m) ? -Math.ceil(snap(-n / k)) : Math.ceil(snap(n / k))) * k); });
S("FLOOR.MATH", 1, 3, ([a, b, m]) => { const n = num(a), k = Math.abs(b === undefined ? 1 : num(b)); return k === 0 ? 0 : snap((n < 0 && m && num(m) ? -Math.floor(snap(-n / k)) : Math.floor(snap(n / k))) * k); });
S("EVEN", 1, 1, ([a]) => { const n = num(a); return Math.sign(n) * Math.ceil(Math.abs(n) / 2) * 2; }); S("ODD", 1, 1, ([a]) => { const n = num(a), q = Math.ceil(Math.abs(n)); return (n < 0 ? -1 : 1) * (q % 2 ? q : q + 1); });
S("FACT", 1, 1, ([a]) => { const n = int(a); return n < 0 || n > 170 ? NUM : fact(n); }); S("FACTDOUBLE", 1, 1, ([a]) => { let n = int(a), r = 1; if (n < -1) return NUM; for (; n > 1; n -= 2) r *= n; return fin(r); });
S("COMBIN", 2, 2, ([a, b]) => { const n = int(a), k = int(b); return n < 0 || k < 0 || k > n ? NUM : fin(comb(n, k)); }); S("COMBINA", 2, 2, ([a, b]) => { const n = int(a), k = int(b); return n < 0 || k < 0 ? NUM : k === 0 ? 1 : fin(comb(n + k - 1, k)); });
S("PERMUT", 2, 2, ([a, b]) => { const n = int(a), k = int(b); if (n <= 0 || k < 0 || k > n) return NUM; let r = 1; for (let i = 0; i < k; i++) r *= n - i; return fin(r); });
R("GCD", 1, INF, (a, x) => { const n = nums(x, a).map(Math.trunc); return n.some((v) => v < 0) ? NUM : n.reduce(gcd, 0); }); R("LCM", 1, INF, (a, x) => { const n = nums(x, a).map(Math.trunc); return n.some((v) => v < 0) ? NUM : n.includes(0) ? 0 : n.reduce((p, q) => (p / gcd(p, q)) * q, 1); });
R("RAND", 0, 0, () => Math.random()); S("RANDBETWEEN", 2, 2, ([a, b]) => { const p = Math.ceil(num(a)), q = Math.floor(num(b)); return p > q ? NUM : p + Math.floor(Math.random() * (q - p + 1)); });
R("RANDARRAY", 0, 5, (a, x) => { const v = (i: number, d: number) => (a[i] === undefined ? d : num(one(x, a[i]!))), h = v(0, 1), w = v(1, 1), lo = v(2, 0), hi = v(3, 1), w0 = v(4, 0); if (h < 1 || w < 1 || h * w > 1e6) return VALUE; return new Arr(h, w, Array.from({ length: h * w }, () => (w0 ? Math.floor(lo + Math.random() * (hi - lo + 1)) : lo + Math.random() * (hi - lo)))); });
S("ROMAN", 1, 2, ([a]) => { let n = int(a), s = ""; if (n < 0 || n > 3999) return VALUE; for (const [v, t] of [[1000, "M"], [900, "CM"], [500, "D"], [400, "CD"], [100, "C"], [90, "XC"], [50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]] as const) while (n >= v) (s += t, (n -= v)); return s; });
S("ARABIC", 1, 1, ([a]) => { const m: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 }, s = str(a).trim().toUpperCase(), q = s.replace(/^-/, ""); if (/[^IVXLCDM]/.test(q)) return VALUE; const t = [...q].reduce((p, c, i) => p + (m[c] < (m[q[i + 1]] ?? 0) ? -m[c] : m[c]), 0); return s[0] === "-" ? -t : t; });
S("BASE", 2, 3, ([a, b, l]) => { const n = int(a), k = int(b); return n < 0 || k < 2 || k > 36 ? NUM : n.toString(k).toUpperCase().padStart(l === undefined ? 0 : int(l), "0"); }); S("DECIMAL", 2, 2, ([a, b]) => { const n = parseInt(str(a), int(b)); return Number.isNaN(n) ? NUM : n; });
for (const [p, b] of [["BIN", 2], ["OCT", 8], ["HEX", 16], ["DEC", 10]] as const) for (const [q, k] of [["BIN", 2], ["OCT", 8], ["HEX", 16], ["DEC", 10]] as const) if (p !== q) S(`${p}2${q}`, 1, 2, ([a, l]) => {
  const t = str(a).trim(), wide = (z: number) => z ** 10;
  let n: number;
  if (b === 10) n = int(a); else { if (!t) n = 0; else if (!(b === 2 ? /^[01]{1,10}$/ : b === 8 ? /^[0-7]{1,10}$/ : /^[0-9a-f]{1,10}$/i).test(t)) return NUM; else { n = parseInt(t, b); if (n >= wide(b) / 2) n -= wide(b); } }
  if (k === 10) return n;
  if (n < -wide(k) / 2 || n >= wide(k) / 2) return NUM;
  if (n < 0) return (n + wide(k)).toString(k).toUpperCase();
  const s = n.toString(k).toUpperCase();
  return l === undefined ? s : int(l) < s.length ? NUM : s.padStart(int(l), "0");
});
for (const [n, f] of [["BITAND", (a: bigint, b: bigint) => a & b], ["BITOR", (a: bigint, b: bigint) => a | b], ["BITXOR", (a: bigint, b: bigint) => a ^ b]] as const) S(n, 2, 2, ([a, b]) => (num(a) < 0 || num(b) < 0 ? NUM : Number(f(BigInt(int(a)), BigInt(int(b))))));

// Totals
R("SUM", 1, INF, (a, x) => { const t = totals(x, a); return t.err ?? fin(t.sum); });
R("AVERAGE", 1, INF, (a, x) => { const t = totals(x, a); return t.err ?? (t.n ? t.sum / t.n : DIV0); });
R("MIN", 1, INF, (a, x) => { const t = totals(x, a); return t.err ?? (t.n ? t.min : 0); }); R("MAX", 1, INF, (a, x) => { const t = totals(x, a); return t.err ?? (t.n ? t.max : 0); });
R("COUNT", 1, INF, (a, x) => { let n = 0; for (const v of a) n += v instanceof Rng || v instanceof Arr ? totals(x, [v]).n : v === null ? 1 : typeof v === "string" ? +!Number.isNaN(textNum(v)) : isErr(v) || v === undefined ? 0 : 1; return n; });
R("COUNTA", 1, INF, (a, x) => { let n = 0; for (const v of a) n += v instanceof Rng || v instanceof Arr ? totals(x, [v]).all : v === undefined ? 0 : 1; return n; });
R("COUNTBLANK", 1, 1, ([v], x) => { if (!(v instanceof Rng)) return VALUE; const q = clip(x.h, v); let n = 0; const u = x.h.used(v.s), inside = v.r1 < u.rows && v.c1 < u.cols; if (!inside) return v.h * v.w; for (let c = q.c1; c <= q.c2; c++) for (let r = q.r1; r <= q.r2; r++) { const y = x.h.get(q.s, r, c); if (y === null || y === "") n++; } return n + v.h * v.w - q.h * q.w; });
R("PRODUCT", 1, INF, (a, x) => { const n = nums(x, a); return n.length ? fin(n.reduce((p, q) => p * q, 1)) : 0; }); R("SUMSQ", 1, INF, (a, x) => fin(nums(x, a).reduce((p, q) => p + q * q, 0)));
R("AVERAGEA", 1, INF, (a, x) => { const n = nums(x, a, true); return n.length ? mean(n) : DIV0; }); R("MINA", 1, INF, (a, x) => { const n = nums(x, a, true); return n.length ? n.reduce((p, q) => Math.min(p, q)) : 0; }); R("MAXA", 1, INF, (a, x) => { const n = nums(x, a, true); return n.length ? n.reduce((p, q) => Math.max(p, q)) : 0; });
R("SUMPRODUCT", 1, INF, (a, x) => {
  const d0 = dim(a[0] ?? null), q = a.map((v) => { const d = dim(v ?? null); if (d.h !== d0.h || d.w !== d0.w) throw VALUE; return arr(x.h, v ?? null); });
  let s = 0, k = 0;
  const len = Math.min(...q.map((v) => v.d.length));
  for (const v of q) for (const y of v.d) if (isErr(y)) return y;
  for (let i = 0; i < len; i++) { let p = 1; for (const v of q) { const y = v.d[i]; p *= typeof y === "number" ? y : q.length === 1 && typeof y === "string" ? 0 : 0; } const z = p - k, t = s + z; k = t - s - z; s = t; }
  return fin(s);
});
const over = (x: Ctx, sumR: Any, m: { list: number[]; w: number }) => {
  const out: number[] = [];
  for (const i of m.list) { const r = Math.floor(i / m.w), c = i % m.w, y = sumR instanceof Rng ? (sumR.r1 + r < MAXR ? x.h.get(sumR.s, sumR.r1 + r, sumR.c1 + c) : null) : at(x.h, sumR, r, c); if (typeof y === "number") out.push(y); else if (isErr(y)) throw y; }
  return out;
};
const add = (a: number[]) => { let s = 0, k = 0; for (const n of a) { const y = n - k, t = s + y; k = t - s - y; s = t; } return s; };
/** The condition can itself be a list, giving one answer for each. */
const perCrit = (x: Ctx, a: Get[], at0: number[], f: (a: Get[]) => Val): Any => {
  const big = at0.filter((i) => { const d = dim(a[i] ?? null); return d.h * d.w > 1; });
  if (!big.length) return f(a);
  return lift(x, at0.map((i) => a[i] ?? null), (v) => { const b = [...a]; at0.forEach((i, k) => (b[i] = v[k])); return f(b); });
};
const odd = (a: Get[], from: number) => a.map((_, i) => i).filter((i) => i >= from && (i - from) % 2 === 1);
R("COUNTIF", 2, 2, (a, x) => perCrit(x, a, [1], ([r, c]) => { if (!(r instanceof Rng)) return VALUE; const k = crit(one(x, c ?? null)), m = matching(x, [[r, one(x, c ?? null)]]); return m.list.length + (k.test(null) && m.h < r.h ? (r.h - m.h) * m.w : 0); }));
R("COUNTIFS", 2, INF, (a, x) => perCrit(x, a, odd(a, 0), (b) => matching(x, pairsOf(x, b)).list.length));
R("SUMIF", 2, 3, (a, x) => perCrit(x, a, [1], ([r, c, s]) => fin(add(over(x, s ?? r!, matching(x, [[r!, one(x, c ?? null)]]))))));
R("AVERAGEIF", 2, 3, (a, x) => perCrit(x, a, [1], ([r, c, s]) => { const n = over(x, s ?? r!, matching(x, [[r!, one(x, c ?? null)]])); return n.length ? add(n) / n.length : DIV0; }));
const ifs = (n: string, f: (v: number[]) => Val) => R(n, 3, INF, (a, x) => perCrit(x, a, odd(a, 1), (b) => f(over(x, b[0]!, matching(x, pairsOf(x, b.slice(1)), dim(b[0]!))))));
ifs("SUMIFS", (v) => fin(add(v))); ifs("AVERAGEIFS", (v) => (v.length ? add(v) / v.length : DIV0)); ifs("MINIFS", (v) => (v.length ? v.reduce((p, q) => Math.min(p, q)) : 0)); ifs("MAXIFS", (v) => (v.length ? v.reduce((p, q) => Math.max(p, q)) : 0));
const AGG: Record<number, (n: number[], all: number) => Val> = { 1: (n) => (n.length ? mean(n) : DIV0), 2: (n) => n.length, 3: (_, k) => k, 4: (n) => n.reduce((p, q) => Math.max(p, q), n[0] ?? 0), 5: (n) => n.reduce((p, q) => Math.min(p, q), n[0] ?? 0), 6: (n) => n.reduce((p, q) => p * q, n.length ? 1 : 0), 7: (n) => root(variance(n, false)), 8: (n) => root(variance(n, true)), 9: add, 10: (n) => variance(n, false), 11: (n) => variance(n, true) };
function subtotal(x: Ctx, k: number, rs: Get[], skipHidden: boolean, skipErr: boolean): Val {
  const n: number[] = [];
  let all = 0;
  for (const v of rs) {
    if (!(v instanceof Rng)) throw VALUE;
    const q = clip(x.h, v);
    for (let r = q.r1; r <= q.r2; r++) {
      if (skipHidden && x.h.hidden(q.s, r)) continue;
      for (let c = q.c1; c <= q.c2; c++) {
        const f = x.h.node(q.s, r, c);
        if (f?.t === "f" && (f.n === "SUBTOTAL" || f.n === "AGGREGATE")) continue;
        const y = x.h.get(q.s, r, c);
        if (y === null) continue;
        if (isErr(y)) { if (skipErr) continue; if (k !== 2 && k !== 3) throw y; }
        all++;
        if (typeof y === "number") n.push(y);
      }
    }
  }
  if (k === 12) return n.length ? pct(asc(n), 0.5) : NUM;
  return AGG[k] ? AGG[k](n, all) : VALUE;
}
// Rows hidden by a filter never count; 101 to 111 also leave out rows hidden by hand. Kitnuvo hides both the same way.
R("SUBTOTAL", 2, INF, ([k, ...r], x) => { const n = int(one(x, k!)); return subtotal(x, n > 100 ? n - 100 : n, r, true, false); });
R("AGGREGATE", 3, INF, ([k, o, ...r], x) => {
  const n = int(one(x, k!)), q = int(one(x, o ?? null));
  if (n <= 12) return subtotal(x, n, r, [1, 3, 5, 7].includes(q), [2, 3, 6, 7].includes(q));
  const v = arr(x.h, r[0]!).d.filter((y) => !(isErr(y) && [2, 3, 6, 7].includes(q))), e = v.find(isErr);
  if (e) return e;
  const s = asc(v.filter((y): y is number => typeof y === "number")), p = num(one(x, r[1] ?? null));
  return n === 14 ? s[s.length - Math.ceil(p)] ?? NUM : n === 15 ? s[Math.ceil(p) - 1] ?? NUM : n === 16 ? pct(s, p) : n === 17 ? pct(s, p / 4) : n === 18 ? pctX(s, p) : n === 19 ? pctX(s, p / 4) : VALUE;
});

// Statistics
R("MEDIAN", 1, INF, (a, x) => pct(asc(nums(x, a)), 0.5));
R("MODE MODE.SNGL", 1, INF, (a, x) => { const c = new Map<number, number>(); let b: number | null = null; for (const n of nums(x, a)) c.set(n, (c.get(n) ?? 0) + 1); for (const [n, k] of c) if (k > 1 && (b === null || k > c.get(b)!)) b = n; return b ?? NA; });
R("STDEV STDEV.S", 1, INF, (a, x) => root(variance(nums(x, a), false))); R("STDEVP STDEV.P", 1, INF, (a, x) => root(variance(nums(x, a), true))); R("VAR VAR.S", 1, INF, (a, x) => variance(nums(x, a), false)); R("VARP VAR.P", 1, INF, (a, x) => variance(nums(x, a), true));
R("DEVSQ", 1, INF, (a, x) => sq(nums(x, a))); R("AVEDEV", 1, INF, (a, x) => { const n = nums(x, a), m = mean(n); return n.length ? mean(n.map((v) => Math.abs(v - m))) : NUM; });
R("GEOMEAN", 1, INF, (a, x) => { const n = nums(x, a); return !n.length || n.some((v) => v <= 0) ? NUM : Math.exp(mean(n.map(Math.log))); }); R("HARMEAN", 1, INF, (a, x) => { const n = nums(x, a); return !n.length || n.some((v) => v <= 0) ? NUM : 1 / mean(n.map((v) => 1 / v)); });
R("SKEW", 1, INF, (a, x) => { const v = nums(x, a), n = v.length, m = mean(v), s = Math.sqrt(sq(v) / (n - 1)); return n < 3 || !s ? DIV0 : (n / ((n - 1) * (n - 2))) * v.reduce((p, q) => p + ((q - m) / s) ** 3, 0); });
R("KURT", 1, INF, (a, x) => { const v = nums(x, a), n = v.length, m = mean(v), s = Math.sqrt(sq(v) / (n - 1)); return n < 4 || !s ? DIV0 : ((n * (n + 1)) / ((n - 1) * (n - 2) * (n - 3))) * v.reduce((p, q) => p + ((q - m) / s) ** 4, 0) - (3 * (n - 1) ** 2) / ((n - 2) * (n - 3)); });
const withK = (n: string, f: (s: number[], k: number) => Val) => R(n, 2, 2, ([v, k], x) => { const s = asc(nums(x, [v])); return lift(x, [k ?? null], ([q]) => f(s, num(q))); });
withK("LARGE", (s, k) => (k < 1 ? NUM : s[s.length - Math.ceil(k)] ?? NUM)); withK("SMALL", (s, k) => (k < 1 ? NUM : s[Math.ceil(k) - 1] ?? NUM));
withK("PERCENTILE PERCENTILE.INC", pct); withK("PERCENTILE.EXC", pctX); withK("QUARTILE QUARTILE.INC", (s, k) => pct(s, Math.trunc(k) / 4)); withK("QUARTILE.EXC", (s, k) => (k < 1 || k > 3 ? NUM : pctX(s, Math.trunc(k) / 4)));
withK("TRIMMEAN", (s, k) => { if (k < 0 || k >= 1) return NUM; const c = Math.floor((s.length * k) / 2 + 1e-12); return mean(s.slice(c, s.length - c)); });
R("PERCENTRANK PERCENTRANK.INC", 2, 3, ([v, k, d], x) => { const s = asc(nums(x, [v])), q = num(one(x, k ?? null)), n = d === undefined ? 3 : int(one(x, d)); if (!s.length || q < s[0] || q > s.at(-1)!) return NA; const lo = s.filter((y) => y < q).length, i = s.indexOf(q), p = i >= 0 ? lo : lo - 1 + (q - s[lo - 1]) / (s[lo] - s[lo - 1]); return s.length === 1 ? 1 : cut(p / (s.length - 1), n, false); });
const rk = (n: string, avg: boolean) => R(n, 2, 3, ([k, v, o], x) => { const s = nums(x, [v]), up = o !== undefined && num(one(x, o)) !== 0; return lift(x, [k ?? null], ([q]) => { const y = num(q), same = s.filter((z) => z === y).length; if (!same) return NA; return s.filter((z) => (up ? z < y : z > y)).length + 1 + (avg ? (same - 1) / 2 : 0); }); });
rk("RANK RANK.EQ", false); rk("RANK.AVG", true);
R("CORREL PEARSON", 2, 2, ([a, b], x) => { const f = fit(x, a!, b!), d = Math.sqrt(f.sxx * f.syy); return d ? f.sxy / d : DIV0; }); R("RSQ", 2, 2, ([a, b], x) => { const f = fit(x, a!, b!), d = f.sxx * f.syy; return d ? f.sxy ** 2 / d : DIV0; });
R("SLOPE", 2, 2, ([a, b], x) => { const f = fit(x, a!, b!); return f.sxx ? f.sxy / f.sxx : DIV0; }); R("INTERCEPT", 2, 2, ([a, b], x) => { const f = fit(x, a!, b!); return f.sxx ? f.my - (f.sxy / f.sxx) * f.mx : DIV0; });
R("FORECAST FORECAST.LINEAR", 3, 3, ([q, a, b], x) => { const f = fit(x, a!, b!); return f.sxx ? lift(x, [q ?? null], ([v]) => f.my + (f.sxy / f.sxx) * (num(v) - f.mx)) : DIV0; });
R("COVARIANCE.P COVAR", 2, 2, ([a, b], x) => { const f = fit(x, a!, b!); return f.sxy / f.n; }); R("COVARIANCE.S", 2, 2, ([a, b], x) => { const f = fit(x, a!, b!); return f.n < 2 ? DIV0 : f.sxy / (f.n - 1); });
S("NORM.DIST NORMDIST", 4, 4, ([v, m, s, c]) => { const d = num(s); if (d <= 0) return NUM; const z = (num(v) - num(m)) / d; return bool(c) ? phi(z) : Math.exp((-z * z) / 2) / (d * Math.sqrt(2 * Math.PI)); });
S("NORM.S.DIST", 2, 2, ([v, c]) => (bool(c) ? phi(num(v)) : Math.exp(-(num(v) ** 2) / 2) / Math.sqrt(2 * Math.PI))); S("NORMSDIST", 1, 1, ([v]) => phi(num(v)));
S("NORM.INV NORMINV", 3, 3, ([p, m, s]) => (num(p) <= 0 || num(p) >= 1 || num(s) <= 0 ? NUM : num(m) + num(s) * phiInv(num(p)))); S("NORM.S.INV NORMSINV", 1, 1, ([p]) => (num(p) <= 0 || num(p) >= 1 ? NUM : phiInv(num(p))));
S("STANDARDIZE", 3, 3, ([v, m, s]) => (num(s) <= 0 ? NUM : (num(v) - num(m)) / num(s))); S("CONFIDENCE CONFIDENCE.NORM", 3, 3, ([a, s, n]) => (num(a) <= 0 || num(a) >= 1 || num(s) <= 0 || num(n) < 1 ? NUM : (-phiInv(num(a) / 2) * num(s)) / Math.sqrt(int(n))));
S("BINOM.DIST BINOMDIST", 4, 4, ([k, n, p, c]) => { const q = int(k), N = int(n), P = num(p); if (q < 0 || q > N || P < 0 || P > 1) return NUM; const f = (i: number) => comb(N, i) * P ** i * (1 - P) ** (N - i); let s = 0; if (!bool(c)) return f(q); for (let i = 0; i <= q; i++) s += f(i); return s; });
S("POISSON.DIST POISSON", 3, 3, ([k, m, c]) => { const q = int(k), L = num(m); if (q < 0 || L < 0) return NUM; let t = Math.exp(-L), s = t; for (let i = 1; i <= q; i++) (t *= L / i, (s += t)); return bool(c) ? s : t; });
R("FREQUENCY", 2, 2, ([a, b], x) => { const v = nums(x, [a]), g = nums(x, [b]), s = asc(g), out = Array(g.length + 1).fill(0) as number[], cnt = Array(s.length + 1).fill(0) as number[]; for (const n of v) { let i = s.findIndex((q) => n <= q); if (i < 0) i = s.length; cnt[i]++; } g.forEach((q, i) => { const k = s.indexOf(q); out[i] = cnt[k]; cnt[k] = 0; }); out[g.length] = cnt[s.length]; return new Arr(out.length, 1, out); });

// Logic
const blankOr = (n: Node | undefined, x: Ctx): Any => (!n || n.t === "x" ? null : ev(n, x));
Z("IF", 1, 3, ([c, a, b], x) => {
  const v = ev(c, x), d = dim(v);
  if (d.h * d.w > 1) return lift(x, [v, a ? blankOr(a, x) : true, b ? blankOr(b, x) : false], ([q, p, r]) => (bool(q) ? p ?? 0 : r ?? 0));
  const q = one(x, v);
  if (isErr(q)) return q;
  return bool(q) ? (a ? (a.t === "x" ? 0 : ev(a, x)) : true) : b ? (b.t === "x" ? 0 : ev(b, x)) : false;
});
// IF passes errors in an unused branch by, so arrays need their own path.
const ifArr = (x: Ctx, v: Any, f: () => Any, bad: (e: Err) => boolean): Any => { const d = dim(v); if (d.h * d.w === 1) { const q = one(x, v); return isErr(q) && bad(q) ? f() : v; } const a = arr(x.h, v), alt = f(), s = dim(alt), big = s.h * s.w > 1; return new Arr(a.h, a.w, a.d.map((q, i) => (isErr(q) && bad(q) ? (big ? at(x.h, alt, Math.floor(i / a.w), i % a.w) : one(x, alt)) : q))); };
Z("IFERROR", 2, 2, ([a, b], x) => ifArr(x, ev(a, x), () => blankOr(b, x) ?? 0, () => true)); Z("IFNA", 2, 2, ([a, b], x) => ifArr(x, ev(a, x), () => blankOr(b, x) ?? 0, (e) => e.e === "#N/A"));
Z("IFS", 2, INF, (n, x) => { for (let i = 0; i + 1 < n.length; i += 2) { const q = one(x, ev(n[i], x)); if (isErr(q)) return q; if (bool(q)) return ev(n[i + 1], x); } return NA; });
Z("SWITCH", 3, INF, (n, x) => { const v = one(x, ev(n[0], x)); if (isErr(v)) return v; let i = 1; for (; i + 1 < n.length; i += 2) { const q = one(x, ev(n[i], x)); if (isErr(q)) return q; if (compare(v, q) === 0) return ev(n[i + 1], x); } return i < n.length ? ev(n[i], x) : NA; });
Z("CHOOSE", 2, INF, (n, x) => { const v = one(x, ev(n[0], x)); if (isErr(v)) return v; const i = int(v); return i < 1 || i >= n.length ? VALUE : ev(n[i], x); });
const logic = (n: string, f: (b: boolean[]) => boolean) => R(n, 1, INF, (a, x) => { const b: boolean[] = []; for (const v of a) { if (v instanceof Rng || v instanceof Arr) { for (const y of flat(x, [v])) if (isErr(y)) return y; else if (typeof y === "boolean" || typeof y === "number") b.push(!!y); } else if (v !== undefined && v !== null) b.push(bool(v)); else b.push(false); } return b.length ? f(b) : VALUE; });
logic("AND", (b) => b.every(Boolean)); logic("OR", (b) => b.some(Boolean)); logic("XOR", (b) => b.filter(Boolean).length % 2 === 1);
S("NOT", 1, 1, ([a]) => !bool(a)); R("TRUE", 0, 0, () => true); R("FALSE", 0, 0, () => false); R("NA", 0, 0, () => NA);
Z("LET", 3, INF, (n, x) => { if (n.length % 2 === 0) return VALUE; const env = new Map(x.env), y = { ...x, env }; for (let i = 0; i + 1 < n.length; i += 2) { const k = n[i]; if (k.t !== "v") return NAME; env.set(k.n.toUpperCase(), ev(n[i + 1], y)); } return ev(n.at(-1)!, y); });

// About a value
const is = (n: string, f: (v: Val) => boolean) => R(n, 1, 1, ([v], x) => { const d = dim(v ?? null); if (d.h * d.w === 1) return f(one(x, v ?? null)); const a = arr(x.h, v!); return new Arr(a.h, a.w, a.d.map(f)); });
is("ISBLANK", (v) => v === null); is("ISNUMBER", (v) => typeof v === "number"); is("ISTEXT", (v) => typeof v === "string"); is("ISNONTEXT", (v) => typeof v !== "string"); is("ISLOGICAL", (v) => typeof v === "boolean"); is("ISERROR", isErr); is("ISERR", (v) => isErr(v) && v.e !== "#N/A"); is("ISNA", (v) => isErr(v) && v.e === "#N/A");
S("ISEVEN", 1, 1, ([v]) => Math.trunc(num(v)) % 2 === 0); S("ISODD", 1, 1, ([v]) => Math.trunc(num(v)) % 2 !== 0);
Z("ISREF", 1, 1, ([n], x) => { try { return ev(n, x) instanceof Rng; } catch (e) { if (isErr(e)) return false; throw e; } });
R("ISFORMULA", 1, 1, ([v], x) => (v instanceof Rng ? !!x.h.node(v.s, v.r1, v.c1) : VALUE)); R("FORMULATEXT", 1, 1, ([v], x) => { const n = v instanceof Rng ? x.h.node(v.s, v.r1, v.c1) : undefined; return n ? "=" + print(n, (v as Rng).r1, (v as Rng).c1, x.h) : NA; });
R("TYPE", 1, 1, ([v], x) => { const d = dim(v ?? null); if (d.h * d.w > 1) return 64; const q = one(x, v ?? null); return typeof q === "string" ? 2 : typeof q === "boolean" ? 4 : isErr(q) ? 16 : 1; });
R("ERROR.TYPE", 1, 1, ([v], x) => { const q = one(x, v ?? null), i = isErr(q) ? ["#NULL!", "#DIV/0!", "#VALUE!", "#REF!", "#NAME?", "#NUM!", "#N/A"].indexOf(q.e) : -1; return i < 0 ? NA : i + 1; });
R("N", 1, 1, ([v], x) => { const q = one(x, v ?? null); return typeof q === "number" || isErr(q) ? q : q === true ? 1 : 0; }); R("T", 1, 1, ([v], x) => { const q = one(x, v ?? null); return typeof q === "string" || isErr(q) ? q : ""; });

// Finding things
const rows0 = (q: Any) => dim(q).h, cols0 = (q: Any) => dim(q).w;
/** Position in a single row or column; exact, or the last one not above (sorted lists). */
function find(x: Ctx, v: Val, list: Any, mode: number, wildcards = true, last = false): number {
  const L = list instanceof Rng ? clip(x.h, list) : (list as Any), d = dim(L), n = Math.max(d.h, d.w), g = d.w === 1 ? (i: number) => at(x.h, L, i, 0) : (i: number) => at(x.h, L, 0, i);
  if (isErr(v)) throw v;
  if (mode === 0) {
    if (v === null) v = 0;
    if (typeof v === "string" && wildcards && /[*?~]/.test(v)) { const re = wild(v); for (let i = 0; i < n; i++) { const y = g(i); if (typeof y === "string" && re.test(y)) return i; } return -1; }
    if (!last && L instanceof Rng && d.w === 1 && n > 64) { const p = places(x, L).get(norm(v))?.[0] ?? -1; return p < n ? p : -1; }
    if (last) { for (let i = n - 1; i >= 0; i--) if (norm(g(i)) === norm(v)) return i; return -1; }
    for (let i = 0; i < n; i++) { const y = g(i); if (y !== null && typeof y === typeof v && compare(y, v) === 0) return i; }
    return -1;
  }
  // Sorted search; cells of another kind are stepped over, as Excel does.
  const t = v === null ? "number" : typeof v, s = mode > 0 ? 1 : -1;
  let lo = 0, hi = n - 1, best = -1;
  while (lo <= hi) {
    let m = (lo + hi) >> 1;
    const m0 = m;
    while (m <= hi && typeof g(m) !== t) m++;
    if (m > hi) { hi = m0 - 1; continue; }
    if (s * compare(g(m), v) <= 0) (best = m, (lo = m + 1)); else hi = m0 - 1;
  }
  if (s < 0 && best >= 0) while (best > 0 && compare(g(best - 1), g(best)) === 0) best--;
  return best;
}
const look = (n: string, tall: boolean) => R(n, 3, 4, ([v, t, k, m], x) => {
  if (!(t instanceof Rng || t instanceof Arr)) return NA;
  const near = m === undefined ? true : m === null ? false : bool(one(x, m)), T = t instanceof Rng ? clip(x.h, t) : t;
  const key = T instanceof Rng ? (tall ? new Rng(T.s, T.r1, T.c1, T.r2, T.c1) : new Rng(T.s, T.r1, T.c1, T.r1, T.c2)) : tall ? new Arr(T.h, 1, T.d.filter((_, i) => i % T.w === 0)) : new Arr(1, T.w, T.d.slice(0, T.w));
  return lift(x, [v ?? null, k ?? null], ([q, j]) => { const i = int(j); if (i < 1) return VALUE; if (i > (tall ? cols0(t) : rows0(t))) return REF; const p = find(x, q, key, near ? 1 : 0); return p < 0 ? NA : (tall ? at(x.h, T, p, i - 1) : at(x.h, T, i - 1, p)) ?? 0; });
});
look("VLOOKUP", true); look("HLOOKUP", false);
R("MATCH", 2, 3, ([v, l, m], x) => { const d = dim(l ?? null); if (d.h > 1 && d.w > 1) return NA; const k = m === undefined ? 1 : Math.sign(num(one(x, m))); return lift(x, [v ?? null], ([q]) => { const p = find(x, q, l!, k); return p < 0 ? NA : p + 1; }); });
const xfind = (x: Ctx, q: Val, l: Any, mode: number, dir: number): number => {
  if (mode === 0) return find(x, q, l, 0, false, dir === -1);
  if (mode === 2) return find(x, q, l, 0, true, dir === -1);
  const e = find(x, q, l, 0, false, dir === -1);
  if (e >= 0) return e;
  let b = -1, bv: Val = null;
  arr(x.h, l).d.forEach((y, i) => { if (y === null || typeof y !== typeof q) return; const c = compare(y, q); if (mode === -1 ? c < 0 && (b < 0 || compare(y, bv) > 0) : c > 0 && (b < 0 || compare(y, bv) < 0)) (b = i, (bv = y)); });
  return b;
};
R("XMATCH", 2, 4, ([v, l, m, d], x) => lift(x, [v ?? null], ([q]) => { const p = xfind(x, q, l!, m === undefined ? 0 : int(one(x, m)), d === undefined ? 1 : int(one(x, d))); return p < 0 ? NA : p + 1; }));
Z("XLOOKUP", 3, 6, (n, x) => {
  const [v, l, r] = n.slice(0, 3).map((q) => ev(q, x)), mode = n[4] && n[4].t !== "x" ? int(one(x, ev(n[4], x))) : 0, dir = n[5] && n[5].t !== "x" ? int(one(x, ev(n[5], x))) : 1, d = dim(l), tall = d.w === 1, s = dim(r);
  if (d.h > 1 && d.w > 1) return VALUE;
  if ((tall ? s.h : s.w) !== (tall ? d.h : d.w)) return VALUE;
  const none = () => (n[3] && n[3].t !== "x" ? ev(n[3], x) : NA), wide = tall ? s.w : s.h;
  if (dim(v).h * dim(v).w === 1) {
    const p = xfind(x, one(x, v), l, mode, dir);
    if (p < 0) return none();
    if (r instanceof Rng) return tall ? new Rng(r.s, r.r1 + p, r.c1, r.r1 + p, r.c2) : new Rng(r.s, r.r1, r.c1 + p, r.r2, r.c1 + p);
    const out = Array.from({ length: wide }, (_, i) => (tall ? at(x.h, r, p, i) : at(x.h, r, i, p)));
    return tall ? new Arr(1, wide, out) : new Arr(wide, 1, out);
  }
  return lift(x, [v], ([q]) => { const p = xfind(x, q, l, mode, dir); return p < 0 ? one(x, none()) : (tall ? at(x.h, r, p, 0) : at(x.h, r, 0, p)) ?? 0; });
});
R("LOOKUP", 2, 3, ([v, l, r], x) => { const d = dim(l!), a = arr(x.h, l!); let key: Any = l!, res: Any = r ?? l!; if (r === undefined && d.h > 1 && d.w > 1) { const tall = d.h >= d.w; key = tall ? new Arr(a.h, 1, a.d.filter((_, i) => i % a.w === 0)) : new Arr(1, a.w, a.d.slice(0, a.w)); res = tall ? new Arr(a.h, 1, a.d.filter((_, i) => i % a.w === a.w - 1)) : new Arr(1, a.w, a.d.slice(-a.w)); } const s = dim(res); return lift(x, [v ?? null], ([q]) => { const p = find(x, q, key, 1); return p < 0 ? NA : (s.w === 1 ? at(x.h, res, p, 0) : at(x.h, res, 0, p)) ?? 0; }); });
R("INDEX", 2, 4, ([t, r, c], x) => {
  const v = t ?? null, d = dim(v);
  const go = (i: number, j: number): Any => {
    if (c === undefined && d.h === 1 && d.w > 1) (j = i, (i = 1)); else if (c === undefined) j = d.w === 1 ? 1 : 0;
    if (i < 0 || j < 0) return VALUE;
    if (i > d.h || j > d.w) return REF;
    if (v instanceof Rng) return new Rng(v.s, i ? v.r1 + i - 1 : v.r1, j ? v.c1 + j - 1 : v.c1, i ? v.r1 + i - 1 : v.r2, j ? v.c1 + j - 1 : v.c2);
    if (i && j) return at(x.h, v, i - 1, j - 1);
    const a = arr(x.h, v);
    return i ? new Arr(1, a.w, a.d.slice((i - 1) * a.w, i * a.w)) : j ? new Arr(a.h, 1, a.d.filter((_, k) => k % a.w === j - 1)) : a;
  };
  const R0 = r ?? null, C0 = c ?? null, big = dim(R0).h * dim(R0).w * dim(C0).h * dim(C0).w > 1;
  if (big) return lift(x, [R0, C0], ([i, j]) => one(x, go(int(i), int(j))));
  const p = one(x, R0), q = one(x, C0);
  return isErr(p) ? p : isErr(q) ? q : go(int(p), int(q));
});
Z("OFFSET", 3, 5, (n, x) => { const b = ev(n[0], x); if (!(b instanceof Rng)) return VALUE; const [r, c, h, w] = [1, 2, 3, 4].map((i) => (n[i] && n[i].t !== "x" ? int(one(x, ev(n[i], x))) : null)); const H = h ?? b.h, W = w ?? b.w, r1 = b.r1 + (r ?? 0) + (H < 0 ? H + 1 : 0), c1 = b.c1 + (c ?? 0) + (W < 0 ? W + 1 : 0); if (!H || !W || r1 < 0 || c1 < 0 || r1 + Math.abs(H) > MAXR || c1 + Math.abs(W) > MAXC) return REF; return new Rng(b.s, r1, c1, r1 + Math.abs(H) - 1, c1 + Math.abs(W) - 1); });
R("INDIRECT", 1, 2, ([v], x) => { let n: Node; try { n = parse(str(one(x, v ?? null)), x.r, x.c, x.h); } catch (e) { if (isErr(e)) throw e; return REF; } if (n.t === "v") { const m = x.h.named(n.n); if (!m) return REF; n = m; } return n.t === "r" || n.t === "a" ? ev(n, x) : REF; });
Z("ROW", 0, 1, ([n], x) => { if (!n) return x.r + 1; const v = ev(n, x); if (!(v instanceof Rng)) return VALUE; return v.h === 1 ? v.r1 + 1 : new Arr(v.h, 1, Array.from({ length: v.h }, (_, i) => v.r1 + i + 1)); });
Z("COLUMN", 0, 1, ([n], x) => { if (!n) return x.c + 1; const v = ev(n, x); if (!(v instanceof Rng)) return VALUE; return v.w === 1 ? v.c1 + 1 : new Arr(1, v.w, Array.from({ length: v.w }, (_, i) => v.c1 + i + 1)); });
R("ROWS", 1, 1, ([v]) => (isErr(v) ? v : rows0(v ?? null))); R("COLUMNS", 1, 1, ([v]) => (isErr(v) ? v : cols0(v ?? null)));
S("ADDRESS", 2, 5, ([r, c, k, a1, s]) => { const R0 = int(r), C0 = int(c), q = k === undefined || k === null ? 1 : int(k); if (R0 < 1 || C0 < 1 || R0 > MAXR || C0 > MAXC || q < 1 || q > 4) return VALUE; const pre = s === undefined || s === null ? "" : quoteSheet(str(s)) + "!"; if (a1 !== undefined && a1 !== null && !bool(a1)) return `${pre}R${q < 3 ? R0 : `[${R0}]`}C${q % 2 ? C0 : `[${C0}]`}`; return `${pre}${q % 2 ? "$" : ""}${colName(C0 - 1)}${q < 3 ? "$" : ""}${R0}`; });
R("TRANSPOSE", 1, 1, ([v], x) => { const a = arr(x.h, v ?? null); return new Arr(a.w, a.h, Array.from({ length: a.d.length }, (_, i) => a.d[(i % a.h) * a.w + Math.floor(i / a.h)])); });
R("HYPERLINK", 1, 2, ([u, t], x) => one(x, t ?? u ?? null));
const rowsOf = (a: Arr) => Array.from({ length: a.h }, (_, i) => a.d.slice(i * a.w, (i + 1) * a.w));
const fromRows = (r: Val[][]): Any => (r.length && r[0].length ? new Arr(r.length, r[0].length, r.flat()) : E("#CALC!"));
const turn = (r: Val[][]) => (r.length ? r[0].map((_, i) => r.map((q) => q[i])) : []);
const flag = (x: Ctx, v: Get, d = false) => (v === undefined || v === null ? d : bool(one(x, v)));
R("UNIQUE", 1, 3, ([v, c, o], x) => { const by = flag(x, c); let r = rowsOf(arr(x.h, v ?? null)); if (by) r = turn(r); const k = r.map((q) => q.map(norm).join("\u0001")), n = new Map<string, number>(); k.forEach((s) => n.set(s, (n.get(s) ?? 0) + 1)); const out = r.filter((_, i) => (flag(x, o) ? n.get(k[i]) === 1 : k.indexOf(k[i]) === i || !n.has(k[i]) ? (n.has(k[i]) ? (n.delete(k[i]), true) : false) : false)); return fromRows(by ? turn(out) : out); });
const order = (a: Val, b: Val) => { if (a === null || b === null) return a === b ? 0 : a === null ? 1 : -1; if (isErr(a) || isErr(b)) return isErr(a) ? (isErr(b) ? 0 : 1) : -1; return compare(a, b); };
const byKey = (d: number) => (a: Val, b: Val) => (a === null || b === null ? order(a, b) : order(a, b) * d);
R("SORT", 1, 4, ([v, i, o, c], x) => { const by = flag(x, c), ks = i === undefined || i === null ? [1] : flat(x, [i]).map(int), os = o === undefined || o === null ? [1] : flat(x, [o]).map(int); let r = rowsOf(arr(x.h, v ?? null)); if (by) r = turn(r); if (ks.some((k) => k < 1 || k > r[0].length)) return VALUE; const s = r.map((q, j) => [q, j] as const).sort((p, q) => { for (let k = 0; k < ks.length; k++) { const d = byKey(os[k] ?? os[0])(p[0][ks[k] - 1], q[0][ks[k] - 1]); if (d) return d; } return p[1] - q[1]; }).map((q) => q[0]); return fromRows(by ? turn(s) : s); });
R("SORTBY", 2, INF, ([v, ...k], x) => { const r = rowsOf(arr(x.h, v ?? null)), ks: [Val[], number][] = []; for (let i = 0; i < k.length; i += 2) { const d = arr(x.h, k[i] ?? null).d; if (d.length !== r.length) return VALUE; ks.push([d, k[i + 1] === undefined ? 1 : int(one(x, k[i + 1]!))]); } return fromRows(r.map((q, j) => [q, j] as const).sort((p, q) => { for (const [d, o] of ks) { const c = byKey(o)(d[p[1]], d[q[1]]); if (c) return c; } return p[1] - q[1]; }).map((q) => q[0])); });
Z("FILTER", 2, 3, (n, x) => { const a = arr(x.h, ev(n[0], x)), m = arr(x.h, ev(n[1], x)); const e = m.d.find(isErr); if (e) return e; let out: Val[][]; if (m.w === 1 && m.h === a.h) out = rowsOf(a).filter((_, i) => bool(m.d[i])); else if (m.h === 1 && m.w === a.w) out = turn(turn(rowsOf(a)).filter((_, i) => bool(m.d[i]))); else return VALUE; return out.length ? fromRows(out) : n[2] ? blankOr(n[2], x) : E("#CALC!"); });
R("SEQUENCE", 1, 4, (a, x) => { const v = (i: number, d: number) => (a[i] === undefined || a[i] === null ? d : num(one(x, a[i]!))), h = Math.trunc(v(0, 1)), w = Math.trunc(v(1, 1)), s = v(2, 1), k = v(3, 1); return h < 1 || w < 1 || h * w > 1e6 ? VALUE : new Arr(h, w, Array.from({ length: h * w }, (_, i) => s + i * k)); });
const part = (n: string, f: (len: number, k: number) => [number, number]) => R(n, 2, 3, ([v, r, c], x) => { const q = rowsOf(arr(x.h, v ?? null)), s = (l: number, k: Get): [number, number] => (k === undefined || k === null ? [0, l] : f(l, int(one(x, k)))); return fromRows(q.slice(...s(q.length, r)).map((y) => y.slice(...s(y.length, c)))); });
part("TAKE", (l, k) => (k >= 0 ? [0, k] : [Math.max(0, l + k), l])); part("DROP", (l, k) => (k >= 0 ? [k, l] : [0, Math.max(0, l + k)]));
R("VSTACK", 1, INF, (a, x) => { const q = a.map((v) => rowsOf(arr(x.h, v instanceof Rng ? clip(x.h, v) : v ?? null))), w = Math.max(...q.map((r) => r[0].length)); return fromRows(q.flat().map((r) => [...r, ...Array(w - r.length).fill(NA)])); });
R("HSTACK", 1, INF, (a, x) => { const q = a.map((v) => rowsOf(arr(x.h, v instanceof Rng ? clip(x.h, v) : v ?? null))), h = Math.max(...q.map((r) => r.length)); return fromRows(Array.from({ length: h }, (_, i) => q.flatMap((r) => r[i] ?? Array(r[0].length).fill(NA)))); });
R("CHOOSECOLS", 2, INF, ([v, ...k], x) => { const a = rowsOf(arr(x.h, v ?? null)), i = flat(x, k).map(int); return i.some((j) => !j || Math.abs(j) > a[0].length) ? VALUE : fromRows(a.map((r) => i.map((j) => r[j > 0 ? j - 1 : r.length + j]))); });
R("CHOOSEROWS", 2, INF, ([v, ...k], x) => { const a = rowsOf(arr(x.h, v ?? null)), i = flat(x, k).map(int); return i.some((j) => !j || Math.abs(j) > a.length) ? VALUE : fromRows(i.map((j) => a[j > 0 ? j - 1 : a.length + j])); });
const line = (n: string, col: boolean) => R(n, 1, 3, ([v, ig, by], x) => { const a = arr(x.h, v ?? null), k = ig === undefined || ig === null ? 0 : int(one(x, ig)), d = (flag(x, by) ? turn(rowsOf(a)).flat() : a.d).filter((y) => !((k & 1 && y === null) || (k & 2 && isErr(y)))); return !d.length ? E("#CALC!") : col ? new Arr(d.length, 1, d) : new Arr(1, d.length, d); });
line("TOCOL", true); line("TOROW", false);

// Text
const chars = (s: string) => [...s];
S("LEN", 1, 1, ([v]) => str(v).length); S("LOWER", 1, 1, ([v]) => str(v).toLowerCase()); S("UPPER", 1, 1, ([v]) => str(v).toUpperCase()); S("TRIM", 1, 1, ([v]) => str(v).replace(/ +/g, " ").replace(/^ | $/g, "")); S("CLEAN", 1, 1, ([v]) => str(v).replace(/[\x00-\x1f]/g, ""));
S("PROPER", 1, 1, ([v]) => str(v).toLowerCase().replace(/(^|[^\p{L}\p{M}])(\p{L})/gu, (_, a, b) => a + b.toUpperCase()));
const many = (v: Val | undefined, d: number) => { const n = v === undefined ? d : int(v); if (n < 0) throw VALUE; return n; };
S("LEFT", 1, 2, ([v, n]) => { const s = str(v), k = many(n, 1); return /[\ud800-\udfff]/.test(s) ? chars(s).slice(0, k).join("") : s.slice(0, k); }); S("RIGHT", 1, 2, ([v, n]) => { const k = many(n, 1), s = str(v); return k ? (/[\ud800-\udfff]/.test(s) ? chars(s).slice(-k).join("") : s.slice(-k)) : ""; });
S("MID", 3, 3, ([v, a, n]) => { const p = int(a), k = int(n); return p < 1 || k < 0 ? VALUE : str(v).slice(p - 1, p - 1 + k); });
S("CONCATENATE", 1, INF, (a) => a.map(str).join("")); R("CONCAT", 1, INF, (a, x) => { const v = flat(x, a), e = v.find(isErr); return e ?? v.map(str).join(""); });
R("TEXTJOIN", 3, INF, ([d, ig, ...a], x) => { const v = flat(x, a), e = v.find(isErr), ds = flat(x, [d ?? null]).map(str); if (e) return e; const s = v.map(str).filter((y) => !(flag(x, ig, true) && y === "")); return s.reduce((p, q, i) => p + (i ? ds[(i - 1) % ds.length] : "") + q, ""); });
S("SUBSTITUTE", 3, 4, ([v, a, b, n]) => { const s = str(v), f = str(a), t = str(b); if (!f) return s; if (n === undefined) return s.split(f).join(t); const k = int(n); if (k < 1) return VALUE; let i = -1; for (let j = 0; j < k; j++) { i = s.indexOf(f, i < 0 ? 0 : i + f.length); if (i < 0) return s; } return s.slice(0, i) + t + s.slice(i + f.length); });
S("REPLACE", 4, 4, ([v, a, n, t]) => { const s = str(v), p = int(a), k = int(n); return p < 1 || k < 0 ? VALUE : s.slice(0, p - 1) + str(t) + s.slice(p - 1 + k); });
S("FIND", 2, 3, ([a, v, n]) => { const p = n === undefined ? 1 : int(n), s = str(v); if (p < 1 || p > s.length + 1) return VALUE; const i = s.indexOf(str(a), p - 1); return i < 0 ? VALUE : i + 1; });
S("SEARCH", 2, 3, ([a, v, n]) => { const p = n === undefined ? 1 : int(n), s = str(v); if (p < 1 || p > s.length + 1) return VALUE; const i = s.slice(p - 1).search(wild(str(a), false)); return i < 0 ? VALUE : i + p; });
S("REPT", 2, 2, ([v, n]) => { const k = int(n), s = str(v); return k < 0 || s.length * k > 32767 ? VALUE : s.repeat(k); }); S("EXACT", 2, 2, ([a, b]) => str(a) === str(b));
const C1252 = "€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ";
S("CHAR", 1, 1, ([v]) => { const n = int(v); return n < 1 || n > 255 ? VALUE : n >= 128 && n < 160 ? C1252[n - 128] : String.fromCharCode(n); }); S("CODE", 1, 1, ([v]) => { const s = str(v); if (!s) return VALUE; const i = C1252.indexOf(s[0]), c = s.charCodeAt(0); return i >= 0 ? i + 128 : c > 255 ? 63 : c; });
S("UNICHAR", 1, 1, ([v]) => { const n = int(v); return n < 1 || n > 0x10ffff ? VALUE : String.fromCodePoint(n); }); S("UNICODE", 1, 1, ([v]) => str(v).codePointAt(0) ?? VALUE);
S("TEXT", 2, 2, ([v, f]) => { const c = str(f); let q = v; if (typeof v === "string") { const n = textNum(v); if (!Number.isNaN(n)) q = n; } else if (v === null) q = 0; if (typeof q === "boolean") return q ? "TRUE" : "FALSE"; return c === "" ? "" : show(q, c, 15).t; });
S("VALUE", 1, 1, ([v]) => num(v)); S("NUMBERVALUE", 1, 3, ([v, d, g]) => { const D = d === undefined ? "." : str(d)[0], G = g === undefined ? "," : str(g)[0]; let s = str(v).replace(/\s/g, "").split(G).join("").replace(D, "."); const p = /%+$/.exec(s)?.[0].length ?? 0; s = s.slice(0, s.length - p); const n = s ? Number(s) : 0; return Number.isNaN(n) ? VALUE : n / 100 ** p; });
S("FIXED", 1, 3, ([v, d, c]) => { const k = d === undefined ? 2 : int(d), n = roundTo(num(v), k), z = "0" + (k > 0 ? "." + "0".repeat(k) : ""); return show(n, (c !== undefined && bool(c) ? "" : "#,##") + z).t; }); S("DOLLAR", 1, 2, ([v, d]) => { const k = d === undefined ? 2 : int(d), z = "$#,##0" + (k > 0 ? "." + "0".repeat(k) : ""); return show(roundTo(num(v), k), `${z};(${z})`).t; });
const nth = (s: string, d: string, k: number, ci: boolean) => { const a = ci ? s.toLowerCase() : s, b = ci ? d.toLowerCase() : d, all: number[] = []; for (let i = a.indexOf(b); i >= 0; i = a.indexOf(b, i + Math.max(1, b.length))) all.push(i); return k > 0 ? all[k - 1] : all[all.length + k]; };
const side = (n: string, before: boolean) => S(n, 2, 6, ([v, d, k, ci, end, no]) => { const s = str(v), q = str(d), i = k === undefined || k === null ? 1 : int(k); if (!i) return VALUE; const p = nth(s, q, i, !!ci && bool(ci)); if (p === undefined) return end && bool(end) ? (before ? s : "") : no === undefined ? NA : no; return before ? s.slice(0, p) : s.slice(p + q.length); });
side("TEXTBEFORE", true); side("TEXTAFTER", false);
R("TEXTSPLIT", 2, 6, ([v, c, r, ig], x) => { const s = str(one(x, v ?? null)), sp = (t: string, d: Get) => { const ds = d === undefined || d === null ? [] : flat(x, [d]).map(str).filter(Boolean); if (!ds.length) return [t]; const o = t.split(new RegExp(ds.map((q) => q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"))); return flag(x, ig) ? o.filter(Boolean) : o; }; const q = sp(s, r).map((t) => sp(t, c)), w = Math.max(...q.map((t) => t.length)); return fromRows(q.map((t) => [...t, ...Array(w - t.length).fill(NA)])); });

// Dates and times
R("TODAY", 0, 0, (_, x) => Math.floor(x.h.now)); R("NOW", 0, 0, (_, x) => x.h.now);
S("DATE", 3, 3, ([y, m, d]) => { let Y = int(y); if (Y < 1900) Y += 1900; const n = serial(Y, int(m), int(d)); return n < 0 || n > 2958465 || Y > 9999 ? NUM : n; });
S("TIME", 3, 3, ([h, m, s]) => { const t = (int(h) * 3600 + int(m) * 60 + int(s)) / 86400; return t < 0 ? NUM : t % 1; });
const dp = (n: string, k: "y" | "m" | "d" | "h" | "mi" | "s") => S(n, 1, 1, ([v]) => { const q = num(v); if (q < 0 || q >= 2958466) return NUM; return parts(k === "s" || k === "mi" || k === "h" ? Math.round(q * 86400) / 86400 : q)[k]; });
dp("YEAR", "y"); dp("MONTH", "m"); dp("DAY", "d"); dp("HOUR", "h"); dp("MINUTE", "mi"); dp("SECOND", "s");
S("WEEKDAY", 1, 2, ([v, t]) => { const w = dow(date(v)), k = t === undefined ? 1 : int(t); return k === 1 ? w + 1 : k === 2 ? ((w + 6) % 7) + 1 : k === 3 ? (w + 6) % 7 : k >= 11 && k <= 17 ? ((w - (k - 10) + 7) % 7) + 1 : NUM; });
const iso = (n: number) => { const th = n + 3 - ((dow(n) + 6) % 7), y = parts(th).y; return Math.floor((th - serial(y, 1, 1)) / 7) + 1; };
S("ISOWEEKNUM", 1, 1, ([v]) => iso(date(v))); S("WEEKNUM", 1, 2, ([v, t]) => { const n = date(v), k = t === undefined ? 1 : int(t); if (k === 21) return iso(n); const first = k === 1 || k === 17 ? 0 : k === 2 || k === 11 ? 1 : k >= 12 && k <= 16 ? k - 10 : -1; if (first < 0) return NUM; const j = serial(parts(n).y, 1, 1); return Math.floor((n - j + ((dow(j) - first + 7) % 7)) / 7) + 1; });
S("DATEVALUE", 1, 1, ([v]) => { if (typeof v !== "string") return VALUE; const q = readDate(v); return q && (q.v as number) >= 1 ? Math.floor(q.v as number) : VALUE; }); S("TIMEVALUE", 1, 1, ([v]) => { const q = readDate(str(v)); return q ? (q.v as number) % 1 : VALUE; });
S("EDATE", 2, 2, ([d, k]) => addMonths(date(d), int(k))); S("EOMONTH", 2, 2, ([d, k]) => { const p = parts(date(d)); return monthEnd(p.y, p.m + int(k)); }); S("DAYS", 2, 2, ([a, b]) => date(a) - date(b)); S("DAYS360", 2, 3, ([a, b, e]) => days360(date(a), date(b), !!e && bool(e)));
S("DATEDIF", 3, 3, ([a, b, u]) => { const p = date(a), q = date(b), A = parts(p), B = parts(q); if (p > q) return NUM; const mo = (B.y - A.y) * 12 + B.m - A.m - (B.d < A.d ? 1 : 0); switch (str(u).toUpperCase()) { case "D": return q - p; case "M": return mo; case "Y": return Math.floor(mo / 12); case "YM": return mo % 12; case "MD": return B.d >= A.d ? B.d - A.d : B.d + parts(serial(B.y, B.m, 0)).d - A.d; case "YD": { const e = serial(A.y, B.m, B.d); return e >= p ? e - p : serial(A.y + 1, B.m, B.d) - p; } } return NUM; });
R("NETWORKDAYS", 2, 3, ([a, b, h], x) => networkdays(x, one(x, a!), one(x, b!), weekend(1), holidays(x, h))); R("NETWORKDAYS.INTL", 2, 4, ([a, b, w, h], x) => networkdays(x, one(x, a!), one(x, b!), weekend(w === undefined ? undefined : one(x, w)), holidays(x, h)));
R("WORKDAY", 2, 3, ([a, k, h], x) => workday(one(x, a!), int(one(x, k!)), weekend(1), holidays(x, h))); R("WORKDAY.INTL", 2, 4, ([a, k, w, h], x) => workday(one(x, a!), int(one(x, k!)), weekend(w === undefined ? undefined : one(x, w)), holidays(x, h)));
S("YEARFRAC", 2, 3, ([a, b, k]) => yearfrac(date(a), date(b), k === undefined ? 0 : int(k)));

// Money
const O = (v: Val | undefined, d = 0) => (v === undefined || v === null ? d : num(v));
S("PMT", 3, 5, ([r, n, p, f, t]) => (num(n) === 0 ? NUM : fin(pmt(num(r), num(n), num(p), O(f), O(t))))); S("FV", 3, 5, ([r, n, p, v, t]) => fin(fv(num(r), num(n), O(p), O(v), O(t))));
S("PV", 3, 5, ([r, n, p, f, t]) => { const R0 = num(r), N = num(n), P = O(p), F0 = O(f), T = O(t); return fin(R0 === 0 ? -(F0 + P * N) : -(F0 + (P * (1 + R0 * T) * ((1 + R0) ** N - 1)) / R0) / (1 + R0) ** N); });
S("NPER", 3, 5, ([r, p, v, f, t]) => { const R0 = num(r), P = num(p), V = num(v), F0 = O(f), T = O(t); if (R0 === 0) return P ? -(V + F0) / P : NUM; const q = (P * (1 + R0 * T)) / R0; return fin(Math.log((q - F0) / (q + V)) / Math.log(1 + R0)); });
S("RATE", 3, 6, ([n, p, v, f, t, g]) => { const N = num(n), P = O(p), V = num(v), F0 = O(f), T = O(t); return solve((r) => (Math.abs(r) < 1e-11 ? V + P * N + F0 : V * (1 + r) ** N + (P * (1 + r * T) * ((1 + r) ** N - 1)) / r + F0), O(g, 0.1)); });
S("IPMT", 4, 6, ([r, k, n, p, f, t]) => (num(k) < 1 || num(k) > num(n) ? NUM : fin(ipmt(num(r), num(k), num(n), num(p), O(f), O(t))))); S("PPMT", 4, 6, ([r, k, n, p, f, t]) => (num(k) < 1 || num(k) > num(n) ? NUM : fin(pmt(num(r), num(n), num(p), O(f), O(t)) - ipmt(num(r), num(k), num(n), num(p), O(f), O(t)))));
const cum = (n: string, principal: boolean) => S(n, 6, 6, ([r, N, p, a, b, t]) => { const R0 = num(r), M0 = num(N), P = num(p), A = int(a), B = int(b), T = num(t); if (R0 <= 0 || M0 <= 0 || P <= 0 || A < 1 || B < A || B > M0) return NUM; let s = 0; const q = pmt(R0, M0, P, 0, T); for (let k = A; k <= B; k++) { const i = ipmt(R0, k, M0, P, 0, T); s += principal ? q - i : i; } return s; });
cum("CUMIPMT", false); cum("CUMPRINC", true);
R("NPV", 2, INF, ([r, ...v], x) => { const R0 = num(one(x, r!)); return R0 === -1 ? DIV0 : fin(nums(x, v).reduce((s, q, i) => s + q / (1 + R0) ** (i + 1), 0)); });
R("IRR", 1, 2, ([v, g], x) => { const c = nums(x, [v]); return c.some((q) => q > 0) && c.some((q) => q < 0) ? solve((r) => c.reduce((s, q, i) => s + q / (1 + r) ** i, 0), g === undefined ? 0.1 : num(one(x, g))) : NUM; });
const xn = (r: number, c: number[], d: number[]) => c.reduce((s, q, i) => s + q / (1 + r) ** ((d[i] - d[0]) / 365), 0);
R("XNPV", 3, 3, ([r, v, d], x) => { const c = nums(x, [v]), t = nums(x, [d]).map(Math.floor); return c.length !== t.length || t.some((q) => q < t[0]) ? NUM : fin(xn(num(one(x, r!)), c, t)); }); R("XIRR", 2, 3, ([v, d, g], x) => { const c = nums(x, [v]), t = nums(x, [d]).map(Math.floor); return c.length !== t.length || !c.some((q) => q > 0) || !c.some((q) => q < 0) ? NUM : solve((r) => xn(r, c, t), g === undefined ? 0.1 : num(one(x, g))); });
R("MIRR", 3, 3, ([v, f, r], x) => { const c = nums(x, [v]), F0 = num(one(x, f!)), R0 = num(one(x, r!)), n = c.length; const p = c.reduce((s, q, i) => s + (q > 0 ? q / (1 + R0) ** i : 0), 0), m = c.reduce((s, q, i) => s + (q < 0 ? q / (1 + F0) ** i : 0), 0); return !p || !m ? DIV0 : ((-p * (1 + R0) ** (n - 1)) / m) ** (1 / (n - 1)) - 1; });
S("SLN", 3, 3, ([c, s, n]) => (num(n) === 0 ? DIV0 : (num(c) - num(s)) / num(n))); S("SYD", 4, 4, ([c, s, n, k]) => { const N = num(n), K = num(k); return K < 1 || K > N ? NUM : ((num(c) - num(s)) * (N - K + 1) * 2) / (N * (N + 1)); });
S("DDB", 4, 5, ([c, s, n, k, f]) => { const N = num(n), K = num(k), C = num(c), L = num(s), F0 = O(f, 2); if (K < 1 || K > N) return NUM; let b = C, d = 0; for (let i = 1; i <= K; i++) { d = Math.min(b * Math.min(1, F0 / N), Math.max(0, b - L)); b -= d; } return d; });
S("DB", 4, 5, ([c, s, n, k, m]) => { const C = num(c), N = num(n), K = num(k), Q = O(m, 12); if (C <= 0) return 0; const r = roundTo(1 - (num(s) / C) ** (1 / N), 3); let t = (C * r * Q) / 12; if (K === 1) return t; let d = 0; for (let i = 2; i <= K; i++) { d = i === N + 1 ? ((C - t) * r * (12 - Q)) / 12 : (C - t) * r; t += d; } return d; });
S("EFFECT", 2, 2, ([r, n]) => (num(r) <= 0 || int(n) < 1 ? NUM : (1 + num(r) / int(n)) ** int(n) - 1)); S("NOMINAL", 2, 2, ([r, n]) => (num(r) <= 0 || int(n) < 1 ? NUM : int(n) * ((1 + num(r)) ** (1 / int(n)) - 1)));

export const VOLATILE = new Set(["NOW", "TODAY", "RAND", "RANDBETWEEN", "RANDARRAY", "OFFSET", "INDIRECT"]);
export const hasFn = (n: Node, f: (name: string) => boolean): boolean => (n.t === "f" ? f(n.n) || n.a.some((x) => hasFn(x, f)) : n.t === "u" || n.t === "p" || n.t === "g" ? hasFn(n.x, f) : n.t === "o" ? hasFn(n.l, f) || hasFn(n.r, f) : false);
export { MONTHS, cellName };

/** Works one tree out. Errors come back as values. */
export function ev(n: Node, x: Ctx): Any {
  try {
    switch (n.t) {
      case "n": case "s": case "b": return n.v;
      case "e": return E(n.v);
      case "x": return null;
      case "g": return ev(n.x, x);
      case "m": return new Arr(n.rows.length, n.rows[0].length, n.rows.flatMap((r) => r.map((q) => ev(q, x) as Val)));
      case "r": {
        const r = n.abs & 1 ? n.r : n.r + x.r, c = n.abs & 2 ? n.c : n.c + x.c, s = n.s ?? x.s;
        return r < 0 || c < 0 || r >= MAXR || c >= MAXC || (n.s !== undefined && x.h.name(s) === undefined) ? REF : new Rng(s, r, c, r, c);
      }
      case "a": { const a = area(n, x.r, x.c), s = n.s ?? x.s; return !a || (n.s !== undefined && x.h.name(s) === undefined) ? REF : new Rng(s, a.r1, a.c1, a.r2, a.c2); }
      case "v": { const v = x.env?.get(n.n.toUpperCase()); if (v !== undefined) return v; const m = x.h.named(n.n); return m ? ev(m, { ...x, r: 0, c: 0, env: undefined }) : NAME; }
      case "p": return lift(x, [ev(n.x, x)], ([v]) => num(v) / 100);
      case "u": return n.o === "+" ? ev(n.x, x) : lift(x, [ev(n.x, x)], ([v]) => -num(v) || 0);
      case "o": {
        const l = ev(n.l, x), r = ev(n.r, x);
        const a = l instanceof Rng && l.r1 === l.r2 && l.c1 === l.c2 ? x.h.get(l.s, l.r1, l.c1) : l, b = r instanceof Rng && r.r1 === r.r2 && r.c1 === r.c2 ? x.h.get(r.s, r.r1, r.c1) : r;
        if (!(a instanceof Rng || a instanceof Arr || b instanceof Rng || b instanceof Arr)) return isErr(a) ? a : isErr(b) ? b : op2(n.o, a, b);
        return lift(x, [a, b], ([p, q]) => op2(n.o, p, q));
      }
      case "f": {
        const f = FN[n.n];
        if (!f) return NAME;
        if (n.a.length < f.min || n.a.length > f.max) return VALUE;
        if (f.lazy) return f.lazy(n.a, x);
        const a = n.a.map((q) => ev(q, x));
        if (f.lift) return lift(x, a, (v) => f.lift!(v, x));
        // A plain error handed to a function comes straight back, except where the function is about errors.
        if (!/^(IS|COUNT|TYPE|ERROR|SUM$|AVERAGE$|MIN$|MAX$|AGGREGATE|N$|T$)/.test(n.n)) for (const v of a) if (isErr(v as Val)) return v;
        return f.raw!(a, x);
      }
    }
  } catch (e) {
    if (isErr(e)) return e;
    throw e;
  }
}
/** The final answer for a cell: one value, or a block of values to spread out. */
export function answer(n: Node, x: Ctx, single: boolean): Val | Arr {
  let v = ev(n, x);
  if (v instanceof Rng) v = v.h === 1 && v.w === 1 ? x.h.get(v.s, v.r1, v.c1) ?? 0 : single ? one(x, v) ?? 0 : arr(x.h, v);
  if (v instanceof Arr) { if (single || v.d.length === 1) return v.d[0] ?? 0; return v.d.some((q) => q === null) ? new Arr(v.h, v.w, v.d.map((q) => q ?? 0)) : v; }
  return v ?? 0;
}
