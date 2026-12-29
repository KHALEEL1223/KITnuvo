// Formulas as text and as a tree. References inside the tree are kept relative to the cell that holds the formula,
// so a formula that is copied, filled or sorted can share one tree.

export type Err = { e: string };
export type Val = number | string | boolean | null | Err;
export const MAXR = 1048576, MAXC = 16384;

/** abs: 1 = first row, 2 = first column, 4 = last row, 8 = last column. s: sheet id, -1 for a sheet that isn't there. */
export type Node =
  | { t: "n"; v: number }
  | { t: "s"; v: string }
  | { t: "b"; v: boolean }
  | { t: "e"; v: string }
  | { t: "r"; s?: number; r: number; c: number; abs: number }
  | { t: "a"; s?: number; r1: number; c1: number; r2: number; c2: number; abs: number; full?: "c" | "r" }
  | { t: "f"; n: string; a: Node[] }
  | { t: "u"; o: string; x: Node }
  | { t: "p"; x: Node }
  | { t: "o"; o: string; l: Node; r: Node }
  | { t: "g"; x: Node }
  | { t: "m"; rows: Node[][] }
  | { t: "v"; n: string }
  | { t: "x" };

export const colName = (i: number) => {
  let s = "";
  for (i++; i > 0; i = Math.floor((i - 1) / 26)) s = String.fromCharCode(65 + ((i - 1) % 26)) + s;
  return s;
};
export const colIndex = (s: string) => { let n = 0; for (const ch of s.toUpperCase()) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
export const cellName = (r: number, c: number) => colName(c) + (r + 1);
export const quoteSheet = (n: string) => (/^[\p{L}_][\p{L}\p{N}_]*$/u.test(n) && !/^[A-Z]{1,3}\d+$/i.test(n) && !/^(R\d*)?(C\d*)?$/i.test(n) ? n : `'${n.replace(/'/g, "''")}'`);

export class FormulaError extends Error {}
export type Names = { id: (sheet: string) => number | undefined; name: (id: number) => string | undefined };

type Tok = { k: string; v: string; n?: Node; at: number; end: number };
const RE = {
  ws: /[\s\u00a0]+/y,
  str: /"((?:[^"]|"")*)"/y,
  err: /#(?:N\/A|NAME\?|VALUE!|REF!|DIV\/0!|NUM!|NULL!|SPILL!|CALC!|CIRC!)/iy,
  sheet: /(?:'((?:[^']|'')+)'|([\p{L}_][\p{L}\p{N}_.]*))!/uy,
  range: /(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7})(?::(\$?)([A-Za-z]{1,3})(\$?)(\d{1,7}))?(#?)(?![\p{L}\p{N}_.(!])/uy,
  cols: /(\$?)([A-Za-z]{1,3}):(\$?)([A-Za-z]{1,3})(?![\p{L}\p{N}_.(!])/uy,
  rows: /(\$?)(\d{1,7}):(\$?)(\d{1,7})(?![\p{L}\p{N}_.(!])/uy,
  num: /(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?/y,
  fn: /[\p{L}_][\p{L}\p{N}_.]*(?=\s*\()/uy,
  word: /[\p{L}_\\][\p{L}\p{N}_.\\?]*/uy,
  op: /<=|>=|<>|[-+*/^&=<>%(),;{}@:]/y,
};
export function tokens(src: string, r0: number, c0: number, nm: Names): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  const m = (re: RegExp) => { re.lastIndex = i; return re.exec(src); };
  while (i < src.length) {
    const at = i;
    let x = m(RE.ws);
    if (x) { i += x[0].length; continue; }
    const add = (k: string, v: string, len: number, n?: Node) => { i = at + len; out.push({ k, v, n, at, end: i }); };
    if ((x = m(RE.str))) { add("lit", x[0], x[0].length, { t: "s", v: x[1].replace(/""/g, '"') }); continue; }
    let s: number | undefined, pre = 0;
    if ((x = m(RE.sheet))) {
      s = nm.id(x[1] !== undefined ? x[1].replace(/''/g, "'") : x[2]) ?? -1;
      pre = x[0].length;
      i += pre;
      const e = m(RE.err);
      if (e) { add("lit", "#REF!", pre + e[0].length, { t: "e", v: "#REF!" }); continue; }
    }
    if ((x = m(RE.cols))) {
      let a = colIndex(x[2]), b = colIndex(x[4]), fa = x[1], fb = x[3];
      if (a > b) [a, b, fa, fb] = [b, a, fb, fa];
      if (b < MAXC) { add("ref", "", pre + x[0].length, { t: "a", ...(s !== undefined && { s }), r1: 0, r2: MAXR - 1, c1: fa ? a : a - c0, c2: fb ? b : b - c0, abs: 5 | (fa ? 2 : 0) | (fb ? 8 : 0), full: "c" }); continue; }
    }
    if ((x = m(RE.rows))) {
      let a = +x[2] - 1, b = +x[4] - 1, fa = x[1], fb = x[3];
      if (a > b) [a, b, fa, fb] = [b, a, fb, fa];
      if (a >= 0 && b < MAXR) { add("ref", "", pre + x[0].length, { t: "a", ...(s !== undefined && { s }), c1: 0, c2: MAXC - 1, r1: fa ? a : a - r0, r2: fb ? b : b - r0, abs: 10 | (fa ? 1 : 0) | (fb ? 4 : 0), full: "r" }); continue; }
    }
    if ((x = m(RE.range))) {
      const c = colIndex(x[2]), r = +x[4] - 1;
      if (c < MAXC && r >= 0 && r < MAXR) {
        if (x[8] === undefined) {
          if (x[9]) throw new FormulaError("Ranges like A1# can't be used here yet. Write the full range instead.");
          add("ref", "", pre + x[0].length, { t: "r", ...(s !== undefined && { s }), r: x[3] ? r : r - r0, c: x[1] ? c : c - c0, abs: (x[3] ? 1 : 0) | (x[1] ? 2 : 0) });
          continue;
        }
        const c2 = colIndex(x[6]), r2 = +x[8] - 1;
        if (c2 < MAXC && r2 >= 0 && r2 < MAXR) {
          const [ca, cb, fca, fcb] = c <= c2 ? [c, c2, x[1], x[5]] : [c2, c, x[5], x[1]], [ra, rb, fra, frb] = r <= r2 ? [r, r2, x[3], x[7]] : [r2, r, x[7], x[3]];
          add("ref", "", pre + x[0].length, { t: "a", ...(s !== undefined && { s }), r1: fra ? ra : ra - r0, c1: fca ? ca : ca - c0, r2: frb ? rb : rb - r0, c2: fcb ? cb : cb - c0, abs: (fra ? 1 : 0) | (fca ? 2 : 0) | (frb ? 4 : 0) | (fcb ? 8 : 0) });
          continue;
        }
      }
    }
    if (pre) throw new FormulaError("There's a mistake after the sheet name.");
    if ((x = m(RE.num))) { add("lit", x[0], x[0].length, { t: "n", v: +x[0] }); continue; }
    if ((x = m(RE.err))) { add("lit", x[0], x[0].length, { t: "e", v: x[0].toUpperCase() }); continue; }
    if ((x = m(RE.fn))) { add("fn", x[0].toUpperCase().replace(/^(_XLFN\.|_XLWS\.|_XLUDF\.)+/, ""), x[0].length); continue; }
    if ((x = m(RE.word))) {
      const u = x[0].toUpperCase();
      add("lit", x[0], x[0].length, u === "TRUE" || u === "FALSE" ? { t: "b", v: u === "TRUE" } : { t: "v", n: x[0].replace(/^_xlpm\./i, "") });
      continue;
    }
    if ((x = m(RE.op))) { add("op", x[0], x[0].length); continue; }
    throw new FormulaError(`“${src[i]}” can't be used here.`);
  }
  return out;
}

const PREC: Record<string, number> = { "=": 1, "<>": 1, "<": 1, ">": 1, "<=": 1, ">=": 1, "&": 2, "+": 3, "-": 3, "*": 4, "/": 4, "^": 5 };
const cache = new Map<string, Node>();
/** Reads a formula (without the leading "="). Throws FormulaError with a plain message. */
export function parse(src: string, r0: number, c0: number, nm: Names): Node {
  const T = tokens(src, r0, c0, nm);
  const key = T.map((t) => (t.n ? JSON.stringify(t.n) : t.v)).join("\u0001");
  const hit = cache.get(key);
  if (hit) return hit;
  let i = 0;
  const is = (v: string) => T[i]?.k === "op" && T[i].v === v;
  const need = (v: string) => { if (!is(v)) throw new FormulaError(v === ")" ? "A closing bracket “)” is missing." : `“${v}” is missing.`); i++; };
  const expr = (p: number): Node => {
    let l = unary();
    for (;;) {
      const t = T[i], q = t?.k === "op" ? PREC[t.v] : undefined;
      if (!q || q < p) return l;
      i++;
      l = { t: "o", o: t.v, l, r: expr(q + 1) };
    }
  };
  const unary = (): Node => {
    if (is("-") || is("+")) { const o = T[i++].v; return { t: "u", o, x: unary() }; }
    if (is("@")) { i++; return unary(); }
    let x = atom();
    while (is("%")) { i++; x = { t: "p", x }; }
    return x;
  };
  const atom = (): Node => {
    const t = T[i];
    if (!t) throw new FormulaError("The formula isn't finished yet.");
    if (t.k === "lit" || t.k === "ref") { i++; return t.n!; }
    if (t.k === "fn") {
      i++;
      need("(");
      const a: Node[] = [];
      if (is(")")) { i++; return { t: "f", n: t.v, a }; }
      for (;;) {
        a.push(is(",") || is(";") || is(")") ? { t: "x" } : expr(1));
        if (is(")")) { i++; break; }
        if (is(",") || is(";")) i++;
        else throw new FormulaError(T[i] ? "There's a comma or bracket missing." : "A closing bracket “)” is missing.");
      }
      return { t: "f", n: t.v, a };
    }
    if (is("(")) { i++; const x = expr(1); need(")"); return { t: "g", x }; }
    if (is("{")) {
      i++;
      const rows: Node[][] = [[]];
      for (;;) {
        const neg = is("-") ? (i++, -1) : 1, v = T[i]?.k === "lit" ? T[i++].n! : null;
        if (!v || v.t === "v") throw new FormulaError("Only plain values can go inside { }.");
        rows.at(-1)!.push(v.t === "n" ? { t: "n", v: v.v * neg } : v);
        if (is(",")) i++;
        else if (is(";")) (i++, rows.push([]));
        else break;
      }
      need("}");
      if (rows.some((r) => r.length !== rows[0].length)) throw new FormulaError("Every row inside { } needs the same number of values.");
      return { t: "m", rows };
    }
    throw new FormulaError(`“${t.v}” isn't expected here.`);
  };
  if (!T.length) throw new FormulaError("The formula is empty.");
  const n = expr(1);
  if (i < T.length) throw new FormulaError(T[i].v === ")" ? "There's one closing bracket too many." : "There's something extra at the end of the formula.");
  if (cache.size > 20000) cache.clear();
  cache.set(key, n);
  return n;
}

const NEW = new Set("CONCAT TEXTJOIN IFS SWITCH MINIFS MAXIFS IFNA XOR DAYS ISOWEEKNUM NUMBERVALUE UNICHAR UNICODE CEILING.MATH FLOOR.MATH STDEV.S STDEV.P VAR.S VAR.P MODE.SNGL RANK.EQ RANK.AVG PERCENTILE.INC PERCENTILE.EXC QUARTILE.INC QUARTILE.EXC PERCENTRANK.INC COVARIANCE.S COVARIANCE.P NORM.DIST NORM.INV NORM.S.DIST NORM.S.INV BINOM.DIST POISSON.DIST FORECAST.LINEAR XLOOKUP XMATCH LET UNIQUE SEQUENCE RANDARRAY SORTBY TAKE DROP VSTACK HSTACK TOCOL TOROW TEXTBEFORE TEXTAFTER TEXTSPLIT CHOOSECOLS CHOOSEROWS BITAND BITOR BITXOR BASE DECIMAL ARABIC ISFORMULA FORMULATEXT COMBINA SKEW.P T.DIST T.INV CONFIDENCE.NORM NETWORKDAYS.INTL WORKDAY.INTL".split(" "));
for (const x of ["NETWORKDAYS.INTL", "WORKDAY.INTL"]) NEW.delete(x);
const XLWS = new Set(["FILTER", "SORT"]);

/** Writes a tree back as text, as seen from the cell (r0, c0). With `file` set, newer functions get the prefix Excel files need. */
export function print(n: Node, r0: number, c0: number, nm: Names, file = false, vars: string[] = []): string {
  const P = (x: Node): string => print(x, r0, c0, nm, file, vars);
  const sh = (s?: number) => { if (s === undefined) return ""; const q = nm.name(s); return q === undefined ? null : quoteSheet(q) + "!"; };
  switch (n.t) {
    case "n": return String(n.v).replace("e+", "E+").replace("e-", "E-");
    case "s": return `"${n.v.replace(/"/g, '""')}"`;
    case "b": return n.v ? "TRUE" : "FALSE";
    case "e": return n.v === "#CIRC!" ? "#REF!" : n.v;
    case "x": return "";
    case "v": return file && vars.includes(n.n.toUpperCase()) ? `_xlpm.${n.n}` : n.n;
    case "g": return `(${P(n.x)})`;
    case "p": return `${P(n.x)}%`;
    case "u": return n.o + P(n.x);
    case "o": return P(n.l) + n.o + P(n.r);
    case "m": return `{${n.rows.map((r) => r.map(P).join(",")).join(";")}}`;
    case "f": {
      if (n.n === "LET") vars = [...vars, ...n.a.flatMap((x, i) => (i % 2 === 0 && i < n.a.length - 1 && x.t === "v" ? [x.n.toUpperCase()] : []))];
      return `${file && NEW.has(n.n) ? "_xlfn." : file && XLWS.has(n.n) ? "_xlfn._xlws." : ""}${n.n}(${n.a.map(P).join(",")})`;
    }
    case "r": {
      const s = sh(n.s), r = n.abs & 1 ? n.r : n.r + r0, c = n.abs & 2 ? n.c : n.c + c0;
      if (s === null || r < 0 || c < 0 || r >= MAXR || c >= MAXC) return "#REF!";
      return `${s}${n.abs & 2 ? "$" : ""}${colName(c)}${n.abs & 1 ? "$" : ""}${r + 1}`;
    }
    case "a": {
      const s = sh(n.s), A = area(n, r0, c0), d = (b: number) => (n.abs & b ? "$" : "");
      if (s === null || !A) return "#REF!";
      if (n.full === "c") return `${s}${d(2)}${colName(A.c1)}:${d(8)}${colName(A.c2)}`;
      if (n.full === "r") return `${s}${d(1)}${A.r1 + 1}:${d(4)}${A.r2 + 1}`;
      return `${s}${d(2)}${colName(A.c1)}${d(1)}${A.r1 + 1}:${d(8)}${colName(A.c2)}${d(4)}${A.r2 + 1}`;
    }
  }
}
export type Box = { r1: number; c1: number; r2: number; c2: number };
/** The real cells a range node points at, or null when it falls off the sheet. */
export function area(n: Extract<Node, { t: "a" }>, r0: number, c0: number): Box | null {
  let r1 = n.abs & 1 ? n.r1 : n.r1 + r0, r2 = n.abs & 4 ? n.r2 : n.r2 + r0, c1 = n.abs & 2 ? n.c1 : n.c1 + c0, c2 = n.abs & 8 ? n.c2 : n.c2 + c0;
  if (r1 > r2) [r1, r2] = [r2, r1];
  if (c1 > c2) [c1, c2] = [c2, c1];
  return r1 < 0 || c1 < 0 || r2 >= MAXR || c2 >= MAXC ? null : { r1, c1, r2, c2 };
}
/** Every reference in a tree. */
export function refs(n: Node, f: (x: Extract<Node, { t: "r" | "a" }>) => void): void {
  switch (n.t) {
    case "r": case "a": return f(n);
    case "f": for (const x of n.a) refs(x, f); return;
    case "u": case "p": case "g": return refs(n.x, f);
    case "o": refs(n.l, f); refs(n.r, f);
  }
}
/** A copy with every reference (and name) changed by `f`; the same object comes back when nothing changed. */
export function mapRefs(n: Node, f: (x: Extract<Node, { t: "r" | "a" }>) => Node): Node {
  switch (n.t) {
    case "r": case "a": return f(n);
    case "f": { let ch = false; const a = n.a.map((x) => { const y = mapRefs(x, f); if (y !== x) ch = true; return y; }); return ch ? { ...n, a } : n; }
    case "u": case "p": case "g": { const x = mapRefs(n.x, f); return x === n.x ? n : { ...n, x }; }
    case "o": { const l = mapRefs(n.l, f), r = mapRefs(n.r, f); return l === n.l && r === n.r ? n : { ...n, l, r }; }
    default: return n;
  }
}
