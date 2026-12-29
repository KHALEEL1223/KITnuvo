// Move a finished page to another size without squashing it.
import { naturalW } from "@/lib/paint";
import { fit, toObj } from "./draw";
import { bounds, type Box, type Layer, type Page } from "./model";

/** The words themselves, not the empty part of their box. */
const real = (l: Layer): Box => {
  if (l.k !== "text" || l.curve || l.r) return bounds([l]);
  const w = Math.min(l.w, naturalW(toObj(l))), al = l.align ?? "left";
  return { x: l.x + (al === "left" ? 0 : al === "center" ? (l.w - w) / 2 : l.w - w), y: l.y, w, h: l.h };
};
const join = (bs: Box[]): Box => {
  const x = Math.min(...bs.map((b) => b.x)), y = Math.min(...bs.map((b) => b.y));
  return { x, y, w: Math.max(...bs.map((b) => b.x + b.w)) - x, h: Math.max(...bs.map((b) => b.y + b.h)) - y };
};
const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const holds = (b: Box, a: Box) => shared(a, b) > a.w * a.h * 0.96;

/**
 * Panels that run to the edge of the page keep running to the edge. Everything else is placed inside the panel (or page)
 * it sits on, and things that overlap or are grouped move as one.
 */
export function refit(p: Page, w: number, h: number, W: number, H: number): Page {
  if (w === W && h === H) return p;
  const s = Math.min(W / w, H / h), kx = W / w, ky = H / h, e = 0.012;
  const out = new Map<string, Layer>();
  const size = (l: Layer): Layer => ({ ...l, size: l.size && l.size * s, sw: l.sw && l.sw * s, radius: l.radius && l.radius * s });
  type Panel = { from: Box; to: Box; at: number };
  const page: Panel = { from: { x: 0, y: 0, w, h }, to: { x: 0, y: 0, w: W, h: H }, at: -1 };
  const panels: Panel[] = [page], rest: Layer[] = [];

  p.layers.forEach((l, at) => {
    const solid = l.k === "shape" || l.k === "pic";
    if (!solid || l.g) return rest.push(l);
    const b = bounds([l]), L = b.x <= w * e, R = b.x + b.w >= w * (1 - e), T = b.y <= h * e, B = b.y + b.h >= h * (1 - e);
    if (l.r) {
      // A tilted band: stretch it with the page, so it still runs from side to side.
      if (!(L && R) && !(T && B)) return rest.push(l);
      const n = { ...size(l), w: l.w * kx, h: l.h * ky };
      return void out.set(l.id, { ...n, x: (l.x + l.w / 2) * kx - n.w / 2, y: (l.y + l.h / 2) * ky - n.h / 2 });
    }
    // An outline around the whole page keeps the same margin.
    if (l.k === "shape" && (!l.fill || l.fill === "none") && l.w > w * 0.8 && l.h > h * 0.8) {
      const to = { x: l.x * s, y: l.y * s, w: W - (w - l.w) * s, h: H - (h - l.h) * s };
      return void (panels.push({ from: b, to, at }), out.set(l.id, { ...size(l), ...to }));
    }
    const box = !l.shape || l.shape === "rect", wide = l.w >= w * 0.94 || (box && (L || R) && l.w >= w * 0.3), tall = l.h >= h * 0.94 || (box && (T || B) && l.h >= h * 0.3);
    if (!wide && !tall) return rest.push(l);
    const nw = l.w * (wide ? kx : s), nh = l.h * (tall ? ky : s);
    const side = (v: number, len: number, full: number, F: number, n: number, on: boolean, k: number) => (on ? v * k : v <= full * e ? v * s : v + len >= full * (1 - e) ? F - (full - v) * s : (v / Math.max(1, full - len)) * (F - n));
    const to = { x: side(l.x, l.w, w, W, nw, wide, kx), y: side(l.y, l.h, h, H, nh, tall, ky), w: nw, h: nh };
    out.set(l.id, { ...size(l), ...to });
    if (box) panels.push({ from: b, to, at });
  });

  // Join what overlaps or is grouped.
  const box = new Map(rest.map((l) => [l.id, real(l)])), home = new Map<string, Panel>();
  const order = new Map(p.layers.map((l, i) => [l.id, i]));
  for (const l of rest) {
    const b = box.get(l.id)!;
    home.set(l.id, panels.filter((q) => q.at < order.get(l.id)! && holds(q.from, b)).sort((a, c) => a.from.w * a.from.h - c.from.w * c.from.h)[0] ?? page);
  }
  const sets: Layer[][] = [];
  for (const l of rest) {
    const b = box.get(l.id)!, near = sets.filter((x) => x.some((o) => {
      if (l.g && o.g === l.g) return true;
      const c = box.get(o.id)!;
      return !(l.k === "text" && o.k === "text") && shared(b, c) > Math.min(b.w * b.h, c.w * c.h) * 0.35;
    }));
    const one = [...near.flat(), l];
    for (const x of near) sets.splice(sets.indexOf(x), 1);
    sets.push(one);
  }
  for (const set of sets) {
    const B = join(set.map((l) => box.get(l.id)!)), q = set.map((l) => home.get(l.id)!).sort((a, b) => b.from.w * b.from.h - a.from.w * a.from.h)[0], { from: f, to: t } = q;
    const axis = (v: number, len: number, a: number, full: number, A: number, F: number, spread: number) => {
      const o = v - a, mid = A + (F - full * s) / 2 + o * s;
      const lo = o <= full * e, hi = o + len >= full * (1 - e);
      if (lo && !hi) return A + o * s; // hangs off this edge
      if (hi && !lo) return A + F - (full - o) * s;
      const free = full - len;
      return free < full * 0.05 ? mid : mid * (1 - spread) + (A + (o / free) * (F - len * s)) * spread;
    };
    const X = axis(B.x, B.w, f.x, f.w, t.x, t.w, 0), Y = axis(B.y, B.h, f.y, f.h, t.y, t.h, 0.65);
    for (const l of set) {
      const n = { ...size(l), w: l.w * s, h: l.h * s, x: X + (l.x - B.x) * s, y: Y + (l.y - B.y) * s };
      out.set(l.id, l.curve ? n : fit(n));
    }
  }
  return { ...p, layers: p.layers.map((l) => out.get(l.id)!) };
}
