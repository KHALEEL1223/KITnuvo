// The workbook: cells kept column by column, undo by keeping old columns, and recalculation of only what changed.
import { answer, Arr, E, hasFn, VOLATILE, type Host } from "./calc";
import { isErr } from "./format";
import { area, mapRefs, MAXC, MAXR, parse, print, refs, type Box, type Node, type Val } from "./parse";

export type Side = [style: string, color: string];
export type Style = { b?: 1; i?: 1; u?: 1; k?: 1; c?: string; g?: string; h?: "l" | "c" | "r"; v?: "t" | "m"; w?: 1; z?: number; ff?: string; n?: string; bt?: Side; br?: Side; bb?: Side; bl?: Side };
/** keep: the last answer from the file, used while Kitnuvo can't work the formula out itself. raw: the file's own text. */
export type Formula = { n: Node; one?: boolean; raw?: string; keep?: Val };
export type Col = { v: Val[]; f?: (Formula | undefined)[]; s?: number[] };
export type Rule = { id: number; at: Box[]; k: "cell" | "text" | "top" | "avg" | "dup" | "formula" | "blank" | "scale" | "bar"; op?: string; a?: string; b?: string; fa?: Node; fb?: Node; style?: Style; colors?: string[]; stop?: boolean };
export type Chart = { id: number; kind: "bar" | "hbar" | "line" | "area" | "scatter" | "donut"; data: Box; src?: number; byRow?: boolean; head: boolean; labels: boolean; title: string; r: number; c: number; w: number; h: number };
export type Filter = Box & { on: Record<number, { keep?: string[]; op?: string; a?: string; b?: string }> };
export type Pivot = { src: number; at: Box; rows: number[]; cols: number[]; vals: { c: number; f: string }[] };
/** Things from an Excel file that sit on cells and are kept as they are: links and entry rules. */
export type Extra = { k: "link" | "rule"; at: Box; d: string; n?: Node[] };
export type Sheet = {
  id: number; name: string; cols: (Col | undefined)[]; w: Record<number, number>; hts: Record<number, number>; cs: Record<number, number>;
  hideR: Record<number, 1>; hideC: Record<number, 1>; out: Record<number, 1>; fr: number; fc: number; merges: Box[]; rules: Rule[]; charts: Chart[]; extra: Extra[]; filter?: Filter; pivot?: Pivot; tab?: string; grid?: boolean; hid?: boolean;
};
export type State = { sheets: Sheet[]; names: Record<string, Node>; at: number };
export type Cell = { v: Val; f?: Formula; s?: number };
export const newSheet = (id: number, name: string): Sheet => ({ id, name, cols: [], w: {}, hts: {}, cs: {}, hideR: {}, hideC: {}, out: {}, fr: 0, fc: 0, merges: [], rules: [], charts: [], extra: [] });
const K = (s: number, r: number, c: number) => (s * MAXR + r) * MAXC + c;
const un = (k: number): [number, number, number] => { const c = k % MAXC, q = (k - c) / MAXC, r = q % MAXR; return [(q - r) / MAXR, r, c]; };
export const inBox = (b: Box, r: number, c: number) => r >= b.r1 && r <= b.r2 && c >= b.c1 && c <= b.c2;
export const meets = (a: Box, b: Box) => a.r1 <= b.r2 && b.r1 <= a.r2 && a.c1 <= b.c2 && b.c1 <= a.c2;
class Need { constructor(public key: number) {} }
type Range = Box & { s: number; users: Set<number> };
const shrink = (a: unknown[]) => { while (a.length && (a[a.length - 1] === null || a[a.length - 1] === undefined || a[a.length - 1] === 0)) a.pop(); };
const trimV = (a: Val[]) => { while (a.length && a[a.length - 1] === null) a.pop(); };

export class Book {
  st: State = { sheets: [newSheet(1, "Sheet1")], names: {}, at: 0 };
  styles: Style[] = [{}];
  private ids = new Map<string, number>([["{}", 0]]);
  private past: { st: State; cost: number }[] = [];
  private next: State[] = [];
  private fresh: Set<unknown> | null = null;
  private changed: number[] = [];
  private rebuild = false;
  private allDirty = false;
  private cost = 0;
  private last = 1;
  version = 0;
  private subs = new Set<() => void>();
  /** Milliseconds the last recalculation took, and how many formulas it worked out. */
  took = { ms: 0, n: 0 };

  /* ----- looking ----- */
  get sheet() { return this.st.sheets[this.st.at] ?? this.st.sheets[0]; }
  byId(id: number) { return this.st.sheets.find((s) => s.id === id); }
  id = (name: string) => this.st.sheets.find((s) => s.name.toLowerCase() === name.toLowerCase())?.id;
  name = (id: number) => this.byId(id)?.name;
  names = { id: this.id, name: this.name };
  get(sh: Sheet, r: number, c: number): Val { const v = sh.cols[c]?.v[r] ?? null; return v === null && this.ghost.size ? this.ghost.get(K(sh.id, r, c)) ?? null : v; }
  formula(sh: Sheet, r: number, c: number) { return sh.cols[c]?.f?.[r]; }
  isGhost(sh: Sheet, r: number, c: number) { return this.ghost.has(K(sh.id, r, c)) && (sh.cols[c]?.v[r] ?? null) === null; }
  styleId(sh: Sheet, r: number, c: number) { return sh.cols[c]?.s?.[r] ?? sh.cs[c] ?? 0; }
  style(sh: Sheet, r: number, c: number): Style { return this.styles[this.styleId(sh, r, c)] ?? this.styles[0]; }
  size(sh: Sheet, looks = false) {
    let rows = 0, cols = 0;
    sh.cols.forEach((c, i) => { if (!c) return; const n = Math.max(c.v.length, looks ? c.s?.length ?? 0 : 0); if (n) { rows = Math.max(rows, n); cols = i + 1; } });
    const g = this.ghostSize.get(sh.id);
    return g ? { rows: Math.max(rows, g.rows), cols: Math.max(cols, g.cols) } : { rows, cols };
  }
  intern(s: Style): number {
    const t: Record<string, unknown> = {};
    for (const k of Object.keys(s).sort()) { const v = (s as Record<string, unknown>)[k]; if (v !== undefined && v !== "" && v !== null) t[k] = v; }
    const key = JSON.stringify(t);
    let i = this.ids.get(key);
    if (i === undefined) { i = this.styles.push(t as Style) - 1; this.ids.set(key, i); }
    return i;
  }
  subscribe = (f: () => void) => { this.subs.add(f); return () => void this.subs.delete(f); };
  private tell() { this.version++; this.subs.forEach((f) => f()); }

  /* ----- changing ----- */
  /** One undo step. Everything changed inside `f` is put back together by undo(). */
  edit(f: () => void, o: { quiet?: boolean } = {}) {
    if (this.fresh) return f();
    const before = this.st;
    this.fresh = new Set();
    this.cost = 0;
    this.st = { ...before, sheets: [...before.sheets] };
    try { f(); } catch (e) { this.st = before; this.fresh = null; this.changed = []; this.rebuild = false; throw e; }
    this.fresh = null;
    if (!o.quiet) {
      this.past.push({ st: before, cost: this.cost });
      let sum = this.past.reduce((a, p) => a + p.cost, 0);
      while (this.past.length > 100 || (sum > 24e6 && this.past.length > 3)) sum -= this.past.shift()!.cost;
      this.next = [];
    }
    this.settle();
  }
  /** A copy of the sheet that may be changed inside edit(). */
  own(id: number): Sheet {
    const i = this.st.sheets.findIndex((s) => s.id === id), s = this.st.sheets[i];
    if (this.fresh!.has(s)) return s;
    const n = { ...s, cols: [...s.cols], w: { ...s.w }, hts: { ...s.hts }, cs: { ...s.cs }, hideR: { ...s.hideR }, hideC: { ...s.hideC } };
    this.fresh!.add(n);
    this.st.sheets[i] = n;
    return n;
  }
  col(sh: Sheet, c: number): Col {
    const o = sh.cols[c];
    if (o && this.fresh!.has(o)) return o;
    const n: Col = o ? { v: o.v.slice(), ...(o.f && { f: o.f.slice() }), ...(o.s && { s: o.s.slice() }) } : { v: [] };
    this.cost += o ? o.v.length * (o.f ? 3 : 2) : 1;
    this.fresh!.add(n);
    while (sh.cols.length < c) sh.cols.push(undefined);
    sh.cols[c] = n;
    return n;
  }
  put(sh: Sheet, r: number, c: number, x: Partial<Cell>) {
    const col = this.col(sh, c);
    if ("v" in x || "f" in x) {
      const v = x.v ?? null;
      if (v !== null || x.f || r < col.v.length) { while (col.v.length < r) col.v.push(null); col.v[r] = v; if (r === col.v.length - 1 && v === null && !x.f) trimV(col.v); }
      if (x.f) { col.f ??= []; while (col.f.length < r) col.f.push(undefined); col.f[r] = x.f; } else if (col.f && r < col.f.length) { col.f[r] = undefined; shrink(col.f); if (!col.f.length) delete col.f; }
      this.changed.push(K(sh.id, r, c));
    }
    if (x.s !== undefined) { if (x.s || (col.s && r < col.s.length) || sh.cs[c]) { col.s ??= []; while (col.s.length < r) col.s.push(sh.cs[c] ?? 0); col.s[r] = x.s; } }
  }
  cell(sh: Sheet, r: number, c: number): Cell { const col = sh.cols[c]; return { v: col?.v[r] ?? null, f: col?.f?.[r], s: this.styleId(sh, r, c) }; }
  /** Formula text (without "=") to a formula. */
  read(src: string, r: number, c: number): Formula { return { n: parse(src, r, c, this.names) }; }
  text(f: Formula, r: number, c: number) { return print(f.n, r, c, this.names); }
  redoAll() { this.rebuild = true; this.allDirty = true; }
  touchLooks() { this.subtotalsDirty = true; }
  private subtotalsDirty = false;

  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.next.length > 0; }
  undo() { const p = this.past.pop(); if (!p) return; const now = this.st; this.next.push(now); this.swap(now, p.st); }
  redo() { const n = this.next.pop(); if (!n) return; const now = this.st; this.past.push({ st: now, cost: 1000 }); this.swap(now, n); }
  private swap(a: State, b: State) {
    this.st = b;
    for (const s of b.sheets) {
      const o = a.sheets.find((x) => x.id === s.id);
      if (!o) { this.rebuild = this.allDirty = true; continue; }
      if (o === s) continue;
      for (let c = 0; c < Math.max(o.cols.length, s.cols.length); c++) {
        const p = o.cols[c], q = s.cols[c];
        if (p === q) continue;
        const n = Math.max(p?.v.length ?? 0, q?.v.length ?? 0, p?.f?.length ?? 0, q?.f?.length ?? 0);
        for (let r = 0; r < n; r++) if ((p?.v[r] ?? null) !== (q?.v[r] ?? null) || p?.f?.[r] !== q?.f?.[r] || q?.f?.[r]) this.changed.push(K(s.id, r, c));
      }
      if (o.out !== s.out || o.hideR !== s.hideR) this.subtotalsDirty = true;
    }
    if (a.sheets.length !== b.sheets.length || a.names !== b.names || b.sheets.some((s) => a.sheets.find((x) => x.id === s.id)?.name !== s.name)) this.allDirty = true;
    this.rebuild = true;
    this.settle();
  }
  load(st: State, styles: Style[], dirtyAll: boolean, dirty: number[] = []) {
    this.st = st;
    this.styles = styles.length ? styles : [{}];
    this.ids = new Map(this.styles.map((s, i) => [JSON.stringify(Object.fromEntries(Object.entries(s).sort(([a], [b]) => (a < b ? -1 : 1)))), i]));
    this.past = []; this.next = [];
    this.last = Math.max(1, ...st.sheets.map((s) => s.id));
    this.rebuild = true;
    this.allDirty = dirtyAll;
    this.changed = dirty;
    this.settle();
  }
  static key = K;
  nextId() { return ++this.last; }

  /* ----- who depends on whom ----- */
  private single = new Map<number, number | number[]>();
  private ranges = new Map<string, Range>();
  private blocks = new Map<number, Range[]>();
  private big = new Map<number, Range[]>();
  private vol = new Set<number>();
  private sub = new Set<number>();
  private owners = new Map<number, { h: number; w: number }>();
  private ghost = new Map<number, Val>();
  private ghostSize = new Map<number, { rows: number; cols: number }>();
  private known = new Map<number, Formula>();
  private block = (s: number, r: number, c: number) => (s * 4096 + (r >> 8)) * 2048 + (c >> 3);
  private link(k: number, f: Formula, on: boolean) {
    const [s, r, c] = un(k);
    const visit = (n: Node) => refs(n, (x) => {
      const sid = x.s ?? s;
      let a: Box | null;
      if (x.t === "r") {
        const rr = x.abs & 1 ? x.r : x.r + r, cc = x.abs & 2 ? x.c : x.c + c, t = K(sid, rr, cc), o = this.single.get(t);
        if (rr < 0 || cc < 0) return;
        if (on) { if (o === undefined) this.single.set(t, k); else if (typeof o === "number") { if (o !== k) this.single.set(t, [o, k]); } else o.push(k); }
        else if (o === k) this.single.delete(t);
        else if (Array.isArray(o)) { const q = o.filter((y) => y !== k); if (q.length) this.single.set(t, q); else this.single.delete(t); }
        return;
      }
      if (!(a = area(x, r, c))) return;
      const id = `${sid},${a.r1},${a.c1},${a.r2},${a.c2}`;
      let g = this.ranges.get(id);
      if (on) {
        if (!g) {
          g = { ...a, s: sid, users: new Set() };
          this.ranges.set(id, g);
          this.spots(g, (l) => l.push(g!), true);
        }
        g.users.add(k);
      } else if (g) { g.users.delete(k); if (!g.users.size) { this.ranges.delete(id); this.spots(g, (l) => { const i = l.indexOf(g!); if (i >= 0) l.splice(i, 1); }, false); } }
    });
    visit(f.n);
    this.namesIn(f.n, (n) => visit(n));
    const v = hasFn(f.n, (n) => VOLATILE.has(n)), q = hasFn(f.n, (n) => n === "SUBTOTAL" || n === "AGGREGATE");
    if (v) on ? this.vol.add(k) : this.vol.delete(k);
    if (q) on ? this.sub.add(k) : this.sub.delete(k);
    if (on) this.known.set(k, f); else this.known.delete(k);
  }
  private namesIn(n: Node, f: (n: Node) => void) {
    if (!Object.keys(this.st.names).length) return;
    const go = (x: Node): void => { if (x.t === "v") { const m = this.st.names[x.n.toUpperCase()]; if (m) f(m); } else if (x.t === "f") x.a.forEach(go); else if (x.t === "o") (go(x.l), go(x.r)); else if (x.t === "u" || x.t === "p" || x.t === "g") go(x.x); };
    go(n);
  }
  private spots(g: Range, f: (l: Range[]) => void, make: boolean) {
    const b1 = g.r1 >> 8, b2 = g.r2 >> 8, d1 = g.c1 >> 3, d2 = g.c2 >> 3;
    if ((b2 - b1 + 1) * (d2 - d1 + 1) > 48) { let l = this.big.get(g.s); if (!l && make) this.big.set(g.s, (l = [])); if (l) f(l); return; }
    for (let b = b1; b <= b2; b++) for (let d = d1; d <= d2; d++) { const k = this.block(g.s, b << 8, d << 3); let l = this.blocks.get(k); if (!l && make) this.blocks.set(k, (l = [])); if (l) f(l); }
  }
  private relink() {
    for (const m of [this.single, this.ranges, this.blocks, this.big, this.known]) m.clear();
    this.vol.clear(); this.sub.clear();
    for (const s of this.st.sheets) s.cols.forEach((col, c) => col?.f?.forEach((f, r) => { if (f) this.link(K(s.id, r, c), f, true); }));
    for (const k of this.owners.keys()) if (!this.known.has(k)) this.dropGhosts(k);
  }
  private spread(from: Iterable<number>, dirty: Set<number>): boolean {
    const stack = [...from];
    let work = 0;
    const add = (k: number) => { if (!dirty.has(k)) { dirty.add(k); stack.push(k); } };
    while (stack.length) {
      const k = stack.pop()!, o = this.single.get(k);
      if (typeof o === "number") add(o); else if (o) { work += o.length; o.forEach(add); }
      const [s, r, c] = un(k);
      for (const l of [this.blocks.get(this.block(s, r, c)), this.big.get(s)]) if (l) { work += l.length; for (const g of l) if (r >= g.r1 && r <= g.r2 && c >= g.c1 && c <= g.c2) { work += g.users.size >> 4; g.users.forEach(add); } }
      if (work > 4e6) return false;
    }
    return true;
  }

  /* ----- working out ----- */
  private dirty = new Set<number>();
  private busy = new Set<number>();
  private depth = 0;
  private moved: number[] = [];
  private map = new Map<number, Sheet>();
  private host: Host = {
    id: this.id, name: this.name, memo: new Map(), now: 0,
    get: (s, r, c) => {
      const sh = this.map.get(s), col = sh?.cols[c];
      if (col) {
        if (col.f?.[r]) { const k = K(s, r, c); if (this.dirty.has(k)) this.calc(k); }
        const v = col.v[r];
        if (v !== undefined && v !== null) return v;
      }
      return this.ghost.size ? this.ghost.get(K(s, r, c)) ?? null : null;
    },
    used: (s) => { const sh = this.map.get(s); if (!sh) return { rows: 0, cols: 0 }; let u = this.host.memo.get("U" + s) as { rows: number; cols: number } | undefined; if (!u) this.host.memo.set("U" + s, (u = this.size(sh))); return u; },
    node: (s, r, c) => this.map.get(s)?.cols[c]?.f?.[r]?.n,
    hidden: (s, r) => { const q = this.map.get(s); return !!q && (r in q.out || r in q.hideR); },
    named: (n) => this.st.names[n.toUpperCase()],
    plain: (s, c) => !this.map.get(s)?.cols[c]?.f,
  };
  private calc(k: number): void {
    const [s, r, c] = un(k), col = this.map.get(s)?.cols[c], f = col?.f?.[r];
    if (!f || !col) { this.dirty.delete(k); return; }
    if (this.busy.has(k)) { col.v[r] = E("#CIRC!"); return; }
    if (this.depth > 180) throw new Need(k);
    this.busy.add(k);
    this.depth++;
    try {
      let v = answer(f.n, { h: this.host, s, r, c }, !!f.one);
      if (v instanceof Arr) v = this.pour(k, s, r, c, v); else if (this.owners.has(k)) this.dropGhosts(k);
      if (isErr(v) && v.e === "#NAME?" && f.keep !== undefined && f.keep !== null) v = f.keep;
      while (col.v.length < r) col.v.push(null);
      col.v[r] = v as Val;
      this.dirty.delete(k);
    } finally { this.busy.delete(k); this.depth--; }
  }
  private dropGhosts(k: number) { const o = this.owners.get(k), [s, r, c] = un(k); if (!o) return; for (let i = 0; i < o.h; i++) for (let j = 0; j < o.w; j++) if (i || j) { const q = K(s, r + i, c + j); if (this.ghost.delete(q)) this.moved.push(q); } this.owners.delete(k); }
  /** Puts a block of answers in the empty cells around the formula. */
  private pour(k: number, s: number, r: number, c: number, a: Arr): Val {
    const sh = this.map.get(s)!, old = this.owners.get(k);
    let free = r + a.h <= MAXR && c + a.w <= MAXC;
    for (let i = 0; free && i < a.h; i++) for (let j = 0; j < a.w; j++) {
      if (!i && !j) continue;
      const q = sh.cols[c + j], y = K(s, r + i, c + j);
      if ((q?.v[r + i] ?? null) !== null || q?.f?.[r + i] || (this.ghost.has(y) && !(old && i < old.h && j < old.w))) { free = false; break; }
    }
    if (!free) { this.dropGhosts(k); this.owners.set(k, { h: 1, w: 1 }); return E("#SPILL!"); }
    if (old) for (let i = 0; i < old.h; i++) for (let j = 0; j < old.w; j++) if ((i || j) && (i >= a.h || j >= a.w)) { const y = K(s, r + i, c + j); if (this.ghost.delete(y)) this.moved.push(y); }
    for (let i = 0; i < a.h; i++) for (let j = 0; j < a.w; j++) if (i || j) { const y = K(s, r + i, c + j), v = a.d[i * a.w + j] ?? 0, w = this.ghost.get(y); if (v !== w && !(isErr(v) && isErr(w) && v.e === w.e)) { this.ghost.set(y, v); this.moved.push(y); } }
    this.owners.set(k, { h: a.h, w: a.w });
    return a.d[0] ?? 0;
  }
  private settle() {
    const t0 = performance.now(), ch = this.changed;
    this.map = new Map(this.st.sheets.map((s) => [s.id, s]));
    if (this.rebuild) this.relink();
    else for (const k of ch) { const [s, r, c] = un(k), f = this.map.get(s)?.cols[c]?.f?.[r], o = this.known.get(k); if (o !== f) { if (o) this.link(k, o, false); if (f) this.link(k, f, true); else if (this.owners.has(k)) this.dropGhosts(k); } }
    const d = (this.dirty = new Set<number>());
    const every = () => { for (const k of this.known.keys()) d.add(k); };
    if (this.allDirty) every();
    else {
      const from = new Set(ch);
      for (const k of ch) if (this.known.has(k)) d.add(k);
      for (const k of [...this.vol, ...this.owners.keys(), ...(this.subtotalsDirty ? this.sub : [])]) if (this.known.has(k)) (d.add(k), from.add(k));
      for (const k of this.moved) from.add(k);
      if (from.size > 20000 ? this.known.size > 0 : !this.spread(from, d)) every();
    }
    this.moved = []; this.changed = []; this.rebuild = this.allDirty = this.subtotalsDirty = false;
    let n = 0;
    for (let round = 0; round < 12; round++) {
      n += d.size;
      this.host.memo = new Map();
      this.host.now = Date.now() / 86400000 + 25569 - new Date().getTimezoneOffset() / 1440;
      this.measure();
      const first = [...this.owners.keys()].filter((k) => d.has(k));
      for (const k of first) this.run(k);
      for (const k of d) this.run(k);
      if (!this.moved.length) break;
      const from = this.moved;
      this.moved = [];
      this.measure();
      if (!this.spread(from, d)) every();
      if (!d.size) break;
    }
    this.moved = [];
    d.clear();
    this.measure();
    this.host.memo = new Map();
    this.took = { ms: performance.now() - t0, n };
    this.tell();
  }
  private measure() { this.ghostSize.clear(); for (const [k, o] of this.owners) { const [s, r, c] = un(k), g = this.ghostSize.get(s) ?? { rows: 0, cols: 0 }; this.ghostSize.set(s, { rows: Math.max(g.rows, r + o.h), cols: Math.max(g.cols, c + o.w) }); } }
  /** Long chains of formulas are worked out from the far end, so the browser's stack never overflows. */
  private run(k0: number) {
    if (!this.dirty.has(k0)) return;
    const wait = [k0], on = new Set(wait);
    while (wait.length) {
      const k = wait[wait.length - 1];
      if (!this.dirty.has(k)) { wait.pop(); on.delete(k); continue; }
      this.depth = 0;
      try { this.calc(k); wait.pop(); on.delete(k); } catch (e) {
        if (!(e instanceof Need)) throw e;
        if (on.has(e.key)) { const [s, r, c] = un(e.key), col = this.map.get(s)!.cols[c]!; col.v[r] = E("#CIRC!"); this.dirty.delete(e.key); } else { wait.push(e.key); on.add(e.key); }
      }
    }
  }
  /** Works out a formula that isn't in a cell, such as a colour rule. */
  ask(n: Node, s: number, r: number, c: number): Val { this.map = new Map(this.st.sheets.map((q) => [q.id, q])); this.depth = 0; const v = answer(n, { h: this.host, s, r, c }, true); return v instanceof Arr ? v.d[0] : v; }
  list(n: Node, s: number, r: number, c: number): Val[] { this.map = new Map(this.st.sheets.map((q) => [q.id, q])); const v = answer(n, { h: this.host, s, r, c }, false); return v instanceof Arr ? v.d : [v]; }
  /** Drops what was remembered between questions asked with ask(). */
  forget() { this.host.memo = new Map(); }
  ghosts(): { s: number; r: number; c: number; h: number; w: number }[] { return [...this.owners].filter(([, o]) => o.h * o.w > 1).map(([k, o]) => { const [s, r, c] = un(k); return { s, r, c, ...o }; }); }

  /* ----- rows, columns and moves ----- */
  /** Rewrites every reference into one sheet. `f` gets real cells and gives the new ones (null: gone). `pos` says where a formula itself went. */
  private shift(id: number, f: (b: Box) => Box | null, pos: (r: number, c: number) => [number, number], from: State) {
    const fix = (n: Node, s: number, r: number, c: number, r2: number, c2: number): Node => mapRefs(n, (x) => {
      const mine = (x.s ?? s) === id;
      if (!mine && r === r2 && c === c2) return x;
      const a: Box | null = x.t === "a" ? area(x, r, c) : (() => { const p = x.abs & 1 ? x.r : x.r + r, q = x.abs & 2 ? x.c : x.c + c; return p < 0 || q < 0 ? null : { r1: p, r2: p, c1: q, c2: q }; })();
      if (!a) return { t: "e", v: "#REF!" };
      let b = mine ? f(a) : a;
      if (!b) return { t: "e", v: "#REF!" };
      if (x.t === "a" && x.full === "c") b = { ...b, r1: 0, r2: MAXR - 1 };
      if (x.t === "a" && x.full === "r") b = { ...b, c1: 0, c2: MAXC - 1 };
      const R = (v: number, bit: number) => (x.abs & bit ? v : v - r2), C = (v: number, bit: number) => (x.abs & bit ? v : v - c2);
      if (x.t === "r") { const p = R(b.r1, 1), q = C(b.c1, 2); return p === x.r && q === x.c ? x : { ...x, r: p, c: q }; }
      const y = { ...x, r1: R(b.r1, 1), c1: C(b.c1, 2), r2: R(b.r2, 4), c2: C(b.c2, 8) };
      return y.r1 === x.r1 && y.r2 === x.r2 && y.c1 === x.c1 && y.c2 === x.c2 ? x : y;
    });
    for (const s of from.sheets) for (let c = 0; c < s.cols.length; c++) {
      const fs = s.cols[c]?.f;
      if (!fs) continue;
      for (let r = 0; r < fs.length; r++) {
        const g = fs[r];
        if (!g) continue;
        const [r2, c2] = s.id === id ? pos(r, c) : [r, c];
        if (r2 < 0 || c2 < 0) continue;
        const n = fix(g.n, s.id, r, c, r2, c2);
        if (n === g.n) continue;
        const sh = this.own(s.id), col = this.col(sh, c2);
        if (col.f) col.f[r2] = { ...g, n };
      }
    }
    for (const s of this.st.sheets) if (s.rules.length || s.extra.length) {
      const o = this.own(s.id), mine = s.id === id, to = (b: Box) => (mine ? f(b) : b);
      o.rules = o.rules.flatMap((q) => { const at = q.at.flatMap((b) => to(b) ?? []), g = q.at[0]; if (!at.length) return []; const m = (n?: Node) => n && fix(n, s.id, g.r1, g.c1, at[0].r1, at[0].c1); return [{ ...q, at, fa: m(q.fa), fb: m(q.fb) }]; });
      o.extra = o.extra.flatMap((q) => { const b = to(q.at); return b ? [{ ...q, at: b, n: q.n?.map((n) => fix(n, s.id, q.at.r1, q.at.c1, b.r1, b.c1)) }] : []; });
    }
    const names = { ...this.st.names };
    let ch = false;
    for (const k in names) { const n = fix(names[k], -1, 0, 0, 0, 0); if (n !== names[k]) (names[k] = n, (ch = true)); }
    if (ch) this.st.names = names;
    for (const s of this.st.sheets) if (s.charts.some((q) => (q.src ?? s.id) === id) || (s.pivot?.src === id)) {
      const o = this.own(s.id);
      o.charts = o.charts.flatMap((q) => { if ((q.src ?? s.id) !== id) return [q]; const b = f(q.data); return b ? [{ ...q, data: b }] : []; });
      if (o.pivot?.src === id) { const b = f(o.pivot.at); if (b) o.pivot = { ...o.pivot, at: b }; else delete o.pivot; }
    }
    this.redoAll();
  }
  private lines(id: number, at: number, n: number, rows: boolean) {
    const from = { ...this.st, sheets: this.st.sheets.map((q) => (q.id === id ? { ...q, cols: q.cols.map((y) => y && { ...y, f: y.f?.slice() }) } : q)) }, sh = this.own(id), del = n < 0, k = Math.abs(n), end = at + k - 1, max = rows ? MAXR : MAXC;
    const one = (x: number) => (del ? (x > end ? x - k : x >= at ? -1 : x) : x >= at ? x + k : x);
    const span = (a: number, b: number): [number, number] | null => {
      if (!del) return a >= at ? (a + k >= max ? null : [a + k, Math.min(max - 1, b + k)]) : b >= at && b < max - 1 ? [a, Math.min(max - 1, b + k)] : [a, b];
      if (a >= at && b <= end) return null;
      return [a >= at && a <= end ? at : a > end ? a - k : a, b === max - 1 ? b : b >= at && b <= end ? at - 1 : b > end ? b - k : b];
    };
    const box = (b: Box): Box | null => { const s = rows ? span(b.r1, b.r2) : span(b.c1, b.c2); return s && (rows ? { ...b, r1: s[0], r2: s[1] } : { ...b, c1: s[0], c2: s[1] }); };
    if (rows) for (let c = 0; c < sh.cols.length; c++) {
      if (!sh.cols[c]) continue;
      const col = this.col(sh, c), cut = <T,>(a: T[] | undefined, fill: (i: number) => T) => { if (!a || a.length <= at) return; if (del) a.splice(at, k); else { const tail = a.splice(at); for (let i = 0; i < k; i++) a.push(fill(i)); for (const t of tail) a.push(t); } };
      cut(col.v, () => null as Val); cut(col.f, () => undefined); const up = at > 0 ? col.s?.[at - 1] ?? 0 : 0; cut(col.s, () => up);
      trimV(col.v);
      if (col.f) { shrink(col.f); if (!col.f.length) delete col.f; }
    } else if (sh.cols.length > at) { if (del) sh.cols.splice(at, k); else sh.cols.splice(at, 0, ...Array.from({ length: k }, () => undefined)); }
    const keys = <T,>(o: Record<number, T>) => Object.fromEntries(Object.entries(o).flatMap(([i, v]) => { const j = one(+i); return j < 0 ? [] : [[j, v]]; })) as Record<number, T>;
    if (rows) { sh.hts = keys(sh.hts); sh.hideR = keys(sh.hideR); sh.out = keys(sh.out); if (at < sh.fr) sh.fr = Math.max(0, sh.fr + (del ? -Math.min(k, sh.fr - at) : k)); } else { sh.w = keys(sh.w); sh.cs = keys(sh.cs); sh.hideC = keys(sh.hideC); if (at < sh.fc) sh.fc = Math.max(0, sh.fc + (del ? -Math.min(k, sh.fc - at) : k)); }
    const list = (l: Box[]) => l.flatMap((b) => box(b) ?? []);
    sh.merges = list(sh.merges).filter((b) => b.r1 !== b.r2 || b.c1 !== b.c2);
    sh.charts = sh.charts.map((q) => (rows ? { ...q, r: Math.max(0, one(q.r) < 0 ? at : one(q.r)) } : { ...q, c: Math.max(0, one(q.c) < 0 ? at : one(q.c)) }));
    if (sh.filter) { const b = box(sh.filter); if (!b) { delete sh.filter; sh.out = {}; } else sh.filter = { ...b, on: rows ? sh.filter.on : keys(sh.filter.on) }; }
    this.shift(id, box, (r, c) => (rows ? [one(r), c] : [r, one(c)]), from);
  }
  insertRows(id: number, at: number, n: number) { this.lines(id, at, n, true); }
  deleteRows(id: number, at: number, n: number) { this.lines(id, at, -n, true); }
  insertCols(id: number, at: number, n: number) { this.lines(id, at, n, false); }
  deleteCols(id: number, at: number, n: number) { this.lines(id, at, -n, false); }
  /** Cut and paste: the cells go, and formulas anywhere keep pointing at them. */
  move(from: number, b: Box, to: number, r: number, c: number) {
    const src = this.own(from), dr = r - b.r1, dc = c - b.c1, old = { ...this.st, sheets: [...this.st.sheets] }, got: Cell[][] = [];
    const u = this.size(src, true), r2 = Math.min(b.r2, Math.max(b.r1, u.rows - 1));
    for (let i = b.r1; i <= r2; i++) got.push(Array.from({ length: b.c2 - b.c1 + 1 }, (_, j) => this.cell(src, i, b.c1 + j)));
    const olds = old.sheets.map((s) => ({ ...s, cols: s.cols.map((q) => q && { ...q, f: q.f?.slice() }) }));
    for (let i = b.r1; i <= r2; i++) for (let j = b.c1; j <= b.c2; j++) this.put(src, i, j, { v: null, s: 0 });
    const dst = this.own(to);
    got.forEach((row, i) => row.forEach((x, j) => this.put(dst, r + i, c + j, { v: x.v, f: x.f, s: x.s })));
    if (from === to) this.shift(from, (x) => {
      const rows = x.r1 >= b.r1 && x.r2 <= b.r2, cols = x.c1 >= b.c1 && x.c2 <= b.c2, y = { ...x };
      if (rows && cols) return { r1: x.r1 + dr, r2: x.r2 + dr, c1: x.c1 + dc, c2: x.c2 + dc };
      // Moving the whole first or last line of a range stretches the range, as Excel does.
      if (cols && !dc) { if (x.r2 >= b.r1 && x.r2 <= b.r2 && x.r2 + dr >= x.r1) y.r2 = x.r2 + dr; else if (x.r1 >= b.r1 && x.r1 <= b.r2 && x.r1 + dr <= x.r2) y.r1 = x.r1 + dr; }
      if (rows && !dr) { if (x.c2 >= b.c1 && x.c2 <= b.c2 && x.c2 + dc >= x.c1) y.c2 = x.c2 + dc; else if (x.c1 >= b.c1 && x.c1 <= b.c2 && x.c1 + dc <= x.c2) y.c1 = x.c1 + dc; }
      return y;
    }, (i, j) => (inBox(b, i, j) ? [i + dr, j + dc] : inBox({ r1: r, c1: c, r2: r + r2 - b.r1, c2: c + b.c2 - b.c1 }, i, j) ? [-1, -1] : [i, j]), { ...old, sheets: olds });
    src.merges = src.merges.map((m) => (m.r1 >= b.r1 && m.r2 <= b.r2 && m.c1 >= b.c1 && m.c2 <= b.c2 && from === to ? { r1: m.r1 + dr, r2: m.r2 + dr, c1: m.c1 + dc, c2: m.c2 + dc } : m));
  }
  /** Puts whole rows of a box in a new order. `ord[i]` is the old row, counted from the top of the box. */
  reorder(id: number, b: Box, ord: number[]) {
    const sh = this.own(id);
    for (let c = b.c1; c <= b.c2; c++) {
      if (!sh.cols[c]) continue;
      const col = this.col(sh, c), go = <T,>(a: T[], none: T) => { const o = ord.map((i) => a[b.r1 + i] ?? none); while (a.length <= b.r2) a.push(none); o.forEach((x, i) => (a[b.r1 + i] = x)); };
      go(col.v, null);
      if (col.f) (go(col.f, undefined), shrink(col.f), col.f.length || delete col.f);
      if (col.s) go(col.s, 0);
      trimV(col.v);
    }
    this.redoAll();
  }

  /* ----- sheets ----- */
  freeName(base: string) { let n = base, i = 2; while (this.id(n) !== undefined) n = `${base.slice(0, 27)} ${i++}`; return n; }
  addSheet(name?: string, at = this.st.sheets.length): Sheet {
    let i = this.st.sheets.length + 1;
    while (!name && this.id(`Sheet${i}`) !== undefined) i++;
    const s = newSheet(this.nextId(), this.freeName((name ?? `Sheet${i}`).slice(0, 31)));
    this.fresh?.add(s);
    this.st.sheets.splice(at, 0, s);
    this.st.at = at;
    this.redoAll();
    return s;
  }
  copySheet(id: number) {
    const s = this.byId(id)!, i = this.st.sheets.indexOf(s), nid = this.nextId();
    const n: Sheet = { ...s, id: nid, name: this.freeName(`${s.name.slice(0, 24)} copy`), cols: s.cols.map((c) => c && { v: c.v.slice(), ...(c.f && { f: c.f.map((f) => f && { ...f, n: mapRefs(f.n, (x) => (x.s === id ? { ...x, s: nid } : x)) }) }), ...(c.s && { s: c.s.slice() }) }), charts: s.charts.map((c) => ({ ...c })) };
    this.st.sheets.splice(i + 1, 0, n);
    this.st.at = i + 1;
    this.redoAll();
  }
  dropSheet(id: number) { const i = this.st.sheets.findIndex((s) => s.id === id); this.st.sheets.splice(i, 1); this.st.at = Math.max(0, Math.min(this.st.at, this.st.sheets.length - 1)); this.redoAll(); }
  /** Shows another sheet; not something to undo. */
  go(i: number) { this.st = { ...this.st, at: i }; this.tell(); }
}
