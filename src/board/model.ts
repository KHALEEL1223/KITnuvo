// What can be on a board, and its geometry. Everything is in board units; the view decides how big that looks.
export type Shape = "rect" | "round" | "ellipse" | "diamond" | "pill" | "slant" | "cylinder" | "triangle" | "hexagon" | "cloud";
export type Side = "t" | "r" | "b" | "l";
/** An end of a line. With `id` it is stuck to that item; without `side` it finds the best side itself. */
export type End = { x: number; y: number; id?: string; side?: Side };
export type It = {
  id: string;
  k: "note" | "shape" | "text" | "draw" | "image" | "frame" | "line";
  x: number; y: number; w: number; h: number;
  /** Colour, or "ink": black on light boards and white on dark ones. */
  c?: string;
  fill?: "none" | "tint" | "solid";
  sw?: number;
  dash?: boolean;
  text?: string;
  /** Letter size. Notes without one fit it to the paper. */
  size?: number;
  font?: Font;
  bold?: boolean;
  al?: "left" | "center" | "right";
  /** Text box with a width the person chose. */
  wrap?: boolean;
  sh?: Shape;
  /** Pen: x, y, pressure for each point, in a box of w0 by h0. */
  pts?: number[]; w0?: number; h0?: number; mark?: boolean; press?: boolean;
  img?: string;
  a?: End; b?: End; route?: "straight" | "elbow" | "curve"; ha?: boolean; hb?: boolean;
  g?: string;
  lock?: boolean;
  /** Mind map: the item it grows from ("" for the middle one). */
  mind?: string;
};
export type Font = "sans" | "hand" | "serif";
export type Pt = { x: number; y: number };
export type R = { x: number; y: number; w: number; h: number };

export const uid = () => Math.random().toString(36).slice(2, 10);
export const COLORS: [string, string][] = [["ink", "Ink"], ["#7a8580", "Grey"], ["#d64545", "Red"], ["#e07a1f", "Orange"], ["#e6b400", "Yellow"], ["#2f8f55", "Green"], ["#1597a5", "Teal"], ["#2f6fdb", "Blue"], ["#8a4fd3", "Purple"], ["#d94f8a", "Pink"]];
export const DARK = "#1b211d", LIGHT = "#f3f5f0";
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const tint = (c: string) => (c === "ink" ? "#ffffff" : `#${rgb(c).map((v) => Math.round(v + (255 - v) * 0.66).toString(16).padStart(2, "0")).join("")}`);
export const light = (c: string) => { const [r, g, b] = rgb(c); return r * 0.299 + g * 0.587 + b * 0.114 > 150; };

/* ---------- boxes ---------- */

export const mid = (r: R): Pt => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
export const union = (l: R[]): R | null => {
  if (!l.length) return null;
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const r of l) ((a = Math.min(a, r.x)), (b = Math.min(b, r.y)), (c = Math.max(c, r.x + r.w)), (d = Math.max(d, r.y + r.h)));
  return { x: a, y: b, w: c - a, h: d - b };
};
export const meets = (a: R, b: R) => a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y;
export const within = (a: R, b: R) => a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;
export const rectOf = (a: Pt, b: Pt): R => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(a.x - b.x), h: Math.abs(a.y - b.y) });

/* ---------- lines ---------- */

const N: Record<Side, Pt> = { t: { x: 0, y: -1 }, r: { x: 1, y: 0 }, b: { x: 0, y: 1 }, l: { x: -1, y: 0 } };
export const sidePt = (r: R, s: Side): Pt => ({ x: s === "l" ? r.x : s === "r" ? r.x + r.w : r.x + r.w / 2, y: s === "t" ? r.y : s === "b" ? r.y + r.h : r.y + r.h / 2 });
/** Where a line from the middle towards `to` leaves the shape. */
function border(r: It, to: Pt): Pt {
  const c = mid(r), dx = to.x - c.x, dy = to.y - c.y, a = r.w / 2, b = r.h / 2;
  if (!dx && !dy) return { x: c.x, y: r.y };
  const s = r.k === "shape" ? r.sh : "";
  const k = s === "ellipse" ? 1 / Math.hypot(dx / a, dy / b) : s === "diamond" ? 1 / (Math.abs(dx) / a + Math.abs(dy) / b) : Math.min(a / Math.abs(dx || 1e-9), b / Math.abs(dy || 1e-9));
  return { x: c.x + dx * k, y: c.y + dy * k };
}
const autoSide = (r: R, to: R): Side => {
  const gx = Math.max(to.x - (r.x + r.w), r.x - (to.x + to.w)), gy = Math.max(to.y - (r.y + r.h), r.y - (to.y + to.h)), a = mid(r), b = mid(to);
  return gx >= gy ? (b.x >= a.x ? "r" : "l") : b.y >= a.y ? "b" : "t";
};
export type Route = { a: Pt; b: Pt; da: Pt; db: Pt; /** The line as straight pieces, for touching it and measuring it. */ flat: Pt[]; d: string; box: R };
type Get = (id: string) => It | undefined;
const kept = new WeakMap<It, { a?: It; b?: It; r: Route }>();
export function route(l: It, get: Get): Route {
  const A = l.a!.id ? get(l.a!.id) : undefined, B = l.b!.id ? get(l.b!.id) : undefined, was = kept.get(l);
  if (was && was.a === A && was.b === B) return was.r;
  const ra: R = A ?? { ...l.a!, w: 0, h: 0 }, rb: R = B ?? { ...l.b!, w: 0, h: 0 }, straight = l.route === "straight";
  const end = (e: End, me: It | undefined, r: R, other: R, oe: End, o?: It): [Pt, Pt] => {
    if (!me) { const s = autoSide(r, other); return [{ x: e.x, y: e.y }, N[s]]; }
    if (e.side) return [sidePt(me, e.side), N[e.side]];
    if (straight) return [border(me, o && oe.side ? sidePt(o, oe.side) : mid(other)), { x: 0, y: 0 }];
    const s = autoSide(r, other);
    return [sidePt(me, s), N[s]];
  };
  const [a, da] = end(l.a!, A, ra, rb, l.b!, B), [b, db] = end(l.b!, B, rb, ra, l.a!, A);
  let flat: Pt[], d: string, d0 = da, d1 = db;
  const f = (n: number) => +n.toFixed(1);
  if (straight) {
    flat = [a, b];
    d = `M${f(a.x)} ${f(a.y)}L${f(b.x)} ${f(b.y)}`;
    const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    d0 = { x: (b.x - a.x) / L, y: (b.y - a.y) / L };
    d1 = { x: -d0.x, y: -d0.y };
  } else if (l.route === "curve") {
    const k = Math.max(30, Math.min(260, Math.hypot(b.x - a.x, b.y - a.y) * 0.42)), p = { x: a.x + da.x * k, y: a.y + da.y * k }, q = { x: b.x + db.x * k, y: b.y + db.y * k };
    flat = Array.from({ length: 21 }, (_, i) => { const t = i / 20, u = 1 - t; return { x: u * u * u * a.x + 3 * u * u * t * p.x + 3 * u * t * t * q.x + t * t * t * b.x, y: u * u * u * a.y + 3 * u * u * t * p.y + 3 * u * t * t * q.y + t * t * t * b.y }; });
    d = `M${f(a.x)} ${f(a.y)}C${f(p.x)} ${f(p.y)} ${f(q.x)} ${f(q.y)} ${f(b.x)} ${f(b.y)}`;
  } else {
    flat = elbow(a, da, b, db);
    d = `M${f(a.x)} ${f(a.y)}`;
    for (let i = 1; i < flat.length; i++) {
      const p = flat[i], n = flat[i + 1], o = flat[i - 1];
      if (!n) { d += `L${f(p.x)} ${f(p.y)}`; continue; }
      const l1 = Math.hypot(p.x - o.x, p.y - o.y), l2 = Math.hypot(n.x - p.x, n.y - p.y), r = Math.min(10, l1 / 2, l2 / 2);
      if (r < 0.5) { d += `L${f(p.x)} ${f(p.y)}`; continue; }
      d += `L${f(p.x - ((p.x - o.x) / l1) * r)} ${f(p.y - ((p.y - o.y) / l1) * r)}Q${f(p.x)} ${f(p.y)} ${f(p.x + ((n.x - p.x) / l2) * r)} ${f(p.y + ((n.y - p.y) / l2) * r)}`;
    }
  }
  const box = union(flat.map((p) => ({ ...p, w: 0, h: 0 })))!, r: Route = { a, b, da: d0, db: d1, flat, d, box: { x: box.x - 8, y: box.y - 8, w: box.w + 16, h: box.h + 16 } };
  kept.set(l, { a: A, b: B, r });
  return r;
}
function elbow(a: Pt, da: Pt, b: Pt, db: Pt): Pt[] {
  // Written for a line leaving sideways; turned round when it leaves up or down.
  if (!da.x) return elbow({ x: a.y, y: a.x }, { x: da.y, y: da.x }, { x: b.y, y: b.x }, { x: db.y, y: db.x }).map((p) => ({ x: p.y, y: p.x }));
  const m = 24, s = { x: a.x + da.x * m, y: a.y }, e = { x: b.x + db.x * m, y: b.y + db.y * m };
  let l: Pt[];
  if (db.x) {
    if (da.x === db.x) { const x = da.x > 0 ? Math.max(s.x, e.x) : Math.min(s.x, e.x); l = [a, { x, y: a.y }, { x, y: b.y }, b]; }
    else if ((e.x - s.x) * da.x >= 0) { const x = (a.x + b.x) / 2; l = [a, { x, y: a.y }, { x, y: b.y }, b]; }
    else { const y = (a.y + b.y) / 2; l = [a, s, { x: s.x, y }, { x: e.x, y }, e, b]; }
  } else if ((b.x - s.x) * da.x >= 0 && (a.y - e.y) * db.y >= 0) l = [a, { x: b.x, y: a.y }, b];
  else l = [a, s, { x: s.x, y: e.y }, e, b];
  return l.filter((p, i) => !i || Math.hypot(p.x - l[i - 1].x, p.y - l[i - 1].y) > 0.5);
}
export function halfway(flat: Pt[]): Pt {
  let n = 0;
  for (let i = 1; i < flat.length; i++) n += Math.hypot(flat[i].x - flat[i - 1].x, flat[i].y - flat[i - 1].y);
  n /= 2;
  for (let i = 1; i < flat.length; i++) {
    const l = Math.hypot(flat[i].x - flat[i - 1].x, flat[i].y - flat[i - 1].y);
    if (n <= l && l) return { x: flat[i - 1].x + ((flat[i].x - flat[i - 1].x) * n) / l, y: flat[i - 1].y + ((flat[i].y - flat[i - 1].y) * n) / l };
    n -= l;
  }
  return flat[0];
}
const near = (p: Pt, a: Pt, b: Pt) => {
  const dx = b.x - a.x, dy = b.y - a.y, t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p.x - a.x - dx * t, p.y - a.y - dy * t);
};

export const boxOf = (i: It, get: Get): R => (i.k === "line" ? route(i, get).box : i);
/** Is this point on the item? `slack` is how far off is still fine. */
export function hit(i: It, p: Pt, get: Get, slack: number): boolean {
  if (i.k === "line") {
    const r = route(i, get);
    if (!meets(r.box, { x: p.x - slack, y: p.y - slack, w: slack * 2, h: slack * 2 })) return false;
    return r.flat.some((q, n) => n > 0 && near(p, r.flat[n - 1], q) <= slack + (i.sw ?? 2) / 2) || (!!i.text && Math.hypot(halfway(r.flat).x - p.x, halfway(r.flat).y - p.y) < 22);
  }
  if (p.x < i.x - slack || p.y < i.y - slack || p.x > i.x + i.w + slack || p.y > i.y + i.h + slack) return false;
  if (i.k === "draw") {
    const s = i.pts!, kx = i.w / (i.w0 || 1), ky = i.h / (i.h0 || 1), t = slack + (i.sw ?? 3) / 2;
    if (s.length === 3) return true;
    for (let n = 3; n < s.length; n += 3) if (near(p, { x: i.x + s[n - 3] * kx, y: i.y + s[n - 2] * ky }, { x: i.x + s[n] * kx, y: i.y + s[n + 1] * ky }) <= t) return true;
    return false;
  }
  if (i.k === "frame") return p.y < i.y + 4 + slack || p.x < i.x + 4 + slack || p.x > i.x + i.w - 4 - slack || p.y > i.y + i.h - 4 - slack;
  return true;
}

/* ---------- moving ---------- */

export const HAS_ENDS = (i: It) => i.k !== "line" && i.k !== "draw" && i.k !== "frame";
export const shift = (i: It, dx: number, dy: number): It => (i.k === "line" ? { ...i, a: { ...i.a!, x: i.a!.x + dx, y: i.a!.y + dy }, b: { ...i.b!, x: i.b!.x + dx, y: i.b!.y + dy } } : { ...i, x: i.x + dx, y: i.y + dy });
/** Copies with new ids; lines between copied items join the copies. */
export function copies(list: It[], dx: number, dy: number, get: Get): It[] {
  const ids = new Map(list.map((i) => [i.id, uid()])), groups = new Map<string, string>();
  return list.map((i) => {
    const end = (e: End, p: Pt): End => (e.id && ids.has(e.id) ? { ...e, id: ids.get(e.id), x: e.x + dx, y: e.y + dy } : { x: p.x + dx, y: p.y + dy }), n = { ...shift(i, dx, dy), id: ids.get(i.id)! };
    if (i.g) (groups.has(i.g) || groups.set(i.g, uid()), (n.g = groups.get(i.g)));
    if (i.mind !== undefined) n.mind = i.mind && ids.has(i.mind) ? ids.get(i.mind) : "";
    if (i.k === "line") { const r = route(i, get); n.a = end(i.a!, r.a); n.b = end(i.b!, r.b); }
    return n;
  });
}

/* ---------- mind maps ---------- */

export const kids = (items: It[], id: string) => items.filter((i) => i.mind === id && i.k !== "line");
export function family(items: It[], id: string): string[] {
  const by = new Map<string, string[]>();
  for (const i of items) if (i.mind) by.set(i.mind, [...(by.get(i.mind) ?? []), i.id]);
  const out: string[] = [], go = (x: string) => { if (out.includes(x)) return; out.push(x); by.get(x)?.forEach(go); };
  go(id);
  return out;
}
export const rootOf = (id: string, get: Get): string => { let r = id, n = 0; while (get(r)?.mind && get(get(r)!.mind!) && n++ < 200) r = get(r)!.mind!; return r; };
/** Lays the branches out neatly on both sides of the middle, which stays where it is. */
export function tidyMind(items: It[], root: string): It[] {
  const get = new Map(items.map((i) => [i.id, i])), at = new Map<string, Pt>(), side = new Map<string, 1 | -1>(), GY = 18, GX = 64, r = get.get(root);
  if (!r) return items;
  const by = new Map<string, It[]>();
  for (const i of items) if (i.mind && i.k !== "line") by.set(i.mind, [...(by.get(i.mind) ?? []), i]);
  const seen = new Set<string>(), tall = new Map<string, number>();
  const size = (i: It): number => {
    if (seen.has(i.id)) return 0;
    seen.add(i.id);
    const k = by.get(i.id) ?? [], s = Math.max(i.h, k.reduce((n, x) => n + size(x), 0) + GY * Math.max(0, k.length - 1));
    tall.set(i.id, s);
    return s;
  };
  size(r);
  const lay = (list: It[], x: number, cy: number, dir: 1 | -1) => {
    let y = cy - (list.reduce((n, k) => n + tall.get(k.id)!, 0) + GY * (list.length - 1)) / 2;
    for (const k of list) {
      const t = tall.get(k.id)!, px = dir > 0 ? x : x - k.w;
      at.set(k.id, { x: px, y: y + t / 2 - k.h / 2 });
      side.set(k.id, dir);
      const next = by.get(k.id);
      if (next) lay(next, dir > 0 ? px + k.w + GX : px - GX, y + t / 2, dir);
      y += t + GY;
    }
  };
  const first = by.get(root) ?? [], c = mid(r), rt: It[] = [], lf: It[] = [];
  // Branches keep the side they are on; new ones go to the emptier side.
  for (const k of first) {
    const known = Math.abs(mid(k).x - c.x) > r.w / 2;
    (known ? mid(k).x > c.x : rt.length <= lf.length) ? rt.push(k) : lf.push(k);
  }
  const order = (l: It[]) => l.sort((a, b) => mid(a).y - mid(b).y);
  lay(order(rt), r.x + r.w + GX, c.y, 1);
  lay(order(lf), r.x - GX, c.y, -1);
  return items.map((i) => {
    const p = at.get(i.id);
    if (p) return p.x === i.x && p.y === i.y ? i : { ...i, ...p };
    const d = i.k === "line" && i.b?.id && get.get(i.b.id)?.mind === i.a?.id ? side.get(i.b.id) : undefined;
    return d ? { ...i, a: { ...i.a!, side: d > 0 ? "r" : "l" }, b: { ...i.b!, side: d > 0 ? "l" : "r" } } : i;
  });
}
