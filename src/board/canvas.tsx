"use client";

// The drawing surface: pointer, touch, stylus, wheel and keys.
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui";
import { typing } from "@/components/stage";
import { cssFont, drawItems, fit, FAMILY, forgetWords, LH, room, words, type Look } from "./draw";
import type { Board } from "./engine";
import { boxOf, copies, halfway, HAS_ENDS, hit, light, meets, mid, rectOf, route, rootOf, sidePt, tidyMind, uid, union, within, DARK, LIGHT, type End, type It, type Pt, type R, type Shape, type Side } from "./model";
import { onPic, PAPER, pic } from "./store";
import { BRANCH, frame, link, mindLine, mindNode, note, words as textItem } from "./templates";

export type Tool = "select" | "hand" | "pen" | "marker" | "eraser" | "note" | "shape" | "text" | "line" | "frame";
export type Style = { note: string; pen: string; penW: number; mark: string; markW: number; sh: Shape; shape: string; fill: NonNullable<It["fill"]>; sw: number; line: string; lineW: number; route: NonNullable<It["route"]>; hb: boolean };
export const START: Style = { note: "#e6b400", pen: "ink", penW: 4, mark: "#e6b400", markW: 20, sh: "round", shape: "#2f6fdb", fill: "tint", sw: 2, line: "ink", lineW: 2, route: "elbow", hb: true };
const SIDES: Side[] = ["t", "r", "b", "l"];
const MIME = "application/x-kitnuvo-board";

type G =
  | { m: "pan"; p: Pt; v: Pt }
  | { m: "pinch"; d: number; z: number; at: Pt }
  | { m: "marquee"; a: Pt; b: Pt; was: Set<string> }
  | { m: "move"; a: Pt; from: It[]; ids: Set<string>; box: R; near: R[]; on: boolean; copy: boolean; click?: string }
  | { m: "size"; h: string; from: It[]; box: R; near: R[] }
  | { m: "pen"; pts: number[]; press: boolean; mark: boolean }
  | { m: "erase"; gone: Set<string> }
  | { m: "make"; k: "shape" | "frame"; a: Pt; b: Pt }
  | { m: "line"; a: End; b: Pt; to?: End; plus?: { id: string; side: Side }; sp: Pt }
  | { m: "end"; id: string; which: "a" | "b" };

/** Adds a branch to a mind map and lays it out again. */
export function branch(b: Board, id: string, beside = false): string | null {
  const me = b.get(id);
  if (!me || me.mind === undefined) return null;
  const up = beside && me.mind ? b.get(me.mind)! : me, root = rootOf(up.id, b.get), n = b.items.filter((i) => i.mind === up.id).length, c = up.id === root ? BRANCH[n % BRANCH.length] : (up.c ?? BRANCH[0]);
  const r = b.get(root)!, left = up.id !== root && mid(up).x < mid(r).x, below = beside && me.mind ? me.y + 0.5 : 1e6, k: It = { ...mindNode(up.id, "", c), y: below };
  if (up.id === root) {
    const sib = b.items.filter((i) => i.mind === root), rights = sib.filter((i) => mid(i).x > mid(r).x).length;
    k.x = beside && me.mind ? me.x : rights <= sib.length - rights ? r.x + r.w + 60 : r.x - 200;
  } else k.x = left ? up.x - 200 : up.x + up.w + 60;
  b.change((x) => tidyMind([...x, k, mindLine(up, k)], root));
  b.pick([k.id]);
  return k.id;
}
/** The same shape again on one side, joined with an arrow. */
function neighbour(b: Board, i: It, s: Side, st: Style) {
  if (i.mind !== undefined) { const id = branch(b, i.id); if (id) { b.editing = id; b.tell(); } return; }
  const gap = 72, d = { t: [0, -i.h - gap], b: [0, i.h + gap], l: [-i.w - gap, 0], r: [i.w + gap, 0] }[s];
  const n: It = { ...i, id: uid(), text: "", x: i.x + d[0], y: i.y + d[1], g: undefined, lock: undefined };
  for (let k = 0; k < 40 && b.items.some((o) => HAS_ENDS(o) && meets(o, n)); k++) d[0] ? (n.y += i.h + 24) : (n.x += i.w + 24);
  const op: Side = ({ t: "b", b: "t", l: "r", r: "l" } as const)[s];
  b.add([n, link(i, n, { c: st.line, sw: st.lineW, route: st.route, hb: st.hb }, s, op)], false);
  b.pick([n.id]);
  b.editing = n.id;
  b.tell();
}

export function Surface({ b, tool, setTool, st, full, onOpenFiles }: { b: Board; tool: Tool; setTool: (t: Tool) => void; st: Style; full: boolean; onOpenFiles: (f: File[], at: Pt) => void }) {
  const wrap = useRef<HTMLDivElement>(null), main = useRef<HTMLCanvasElement>(null), over = useRef<HTMLCanvasElement>(null), g = useRef<G | null>(null), ptrs = useRef(new Map<number, Pt>()), last = useRef<Pt>({ x: 200, y: 200 }), seenPen = useRef(false), space = useRef(false), hold = useRef(0), tap = useRef<{ t: number; p: Pt; id?: string }>({ t: 0, p: { x: 0, y: 0 } });
  const [cursor, setCursor] = useState(""), guide = useRef<{ x?: number; y?: number }>({}), hot = useRef<{ side?: Side; id?: string } | null>(null);
  useSyncExternalStore(b.on, b.version, b.version);
  const S = useRef({ tool, st, setTool, onOpenFiles });
  S.current = { tool, st, setTool, onOpenFiles };
  const look = (): Look => PAPER[b.paper];

  /* ---------- painting ---------- */
  const paint = useRef<(only?: boolean) => void>(() => {});
  useEffect(() => {
    let raf = 0, all = false;
    const draw = () => {
      raf = 0;
      const c = main.current, o = over.current;
      if (!c || !o) return;
      const k = Math.min(2, devicePixelRatio || 1), { z } = b.view, l = look();
      if (all) {
        all = false;
        const x = c.getContext("2d", { alpha: false })!;
        x.setTransform(1, 0, 0, 1, 0, 0);
        x.fillStyle = l.bg;
        x.fillRect(0, 0, c.width, c.height);
        grid(x, k);
        x.setTransform(k * z, 0, 0, k * z, -b.view.x * k * z, -b.view.y * k * z);
        drawItems(x, b.items, b.get, b.see(), l, z * k, pic, b.editing ?? undefined);
      }
      const x = o.getContext("2d")!;
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, o.width, o.height);
      x.setTransform(k, 0, 0, k, 0, 0);
      extras(x, k);
    };
    paint.current = (only) => { if (!only) all = true; if (!raf) raf = requestAnimationFrame(draw); };
    b.redraw = () => paint.current();
    onPic(() => paint.current());
    const size = () => {
      const r = wrap.current!.getBoundingClientRect(), k = Math.min(2, devicePixelRatio || 1);
      if (!r.width) return;
      const c = mid(b.see()), first = b.w === 800 && b.h === 600;
      b.w = r.width; b.h = r.height;
      if (!first) b.view = { ...b.view, x: c.x - r.width / 2 / b.view.z, y: c.y - r.height / 2 / b.view.z };
      for (const e of [main.current!, over.current!]) { e.width = Math.round(r.width * k); e.height = Math.round(r.height * k); }
      b.tell();
    };
    const ro = new ResizeObserver(size);
    ro.observe(wrap.current!);
    size();
    // Handwriting and Geist arrive a moment later: measure the words again then.
    void Promise.all(Object.values(FAMILY).map((_, i) => document.fonts.load(cssFont((["sans", "hand", "serif"] as const)[i], 20)))).then(() => { forgetWords(); b.put(b.items.map((i) => (i.text ? { ...i } : i))); paint.current(); }).catch(() => {});
    return () => { ro.disconnect(); cancelAnimationFrame(raf); b.redraw = () => {}; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b]);
  const grid = (x: CanvasRenderingContext2D, k: number) => {
    if (b.grid === "none") return;
    let s = 24;
    while (s * b.view.z < 14) s *= 4;
    const { z } = b.view, dark = look().dark, step = s * z * k, ox = (-b.view.x * z * k) % step, oy = (-b.view.y * z * k) % step;
    x.fillStyle = dark ? "rgba(255,255,255,.13)" : "rgba(30,50,40,.17)";
    if (b.grid === "lines") {
      x.fillStyle = dark ? "rgba(255,255,255,.06)" : "rgba(30,50,40,.075)";
      for (let i = ox; i < b.w * k; i += step) x.fillRect(Math.round(i), 0, 1, b.h * k);
      for (let i = oy; i < b.h * k; i += step) x.fillRect(0, Math.round(i), b.w * k, 1);
      return;
    }
    const d = Math.max(1, Math.round(1.3 * k));
    for (let i = ox; i < b.w * k; i += step) for (let j = oy; j < b.h * k; j += step) x.fillRect(Math.round(i), Math.round(j), d, d);
  };
  const ACC = "#2f6fdb";
  const extras = (x: CanvasRenderingContext2D, k: number) => {
    const { z } = b.view, sel = b.chosen(), s = g.current, busy = s && s.m !== "marquee" && s.m !== "pan" && s.m !== "pinch";
    const box = (r: R, pad = 0) => { const p = b.toScreen(r); x.strokeRect(p.x - pad, p.y - pad, r.w * z + pad * 2, r.h * z + pad * 2); };
    x.lineWidth = 1.5; x.strokeStyle = ACC; x.setLineDash([]);
    if (sel.length < 300) for (const i of sel) {
      if (i.k === "line") { const r = route(i, b.get); x.save(); x.translate(-b.view.x * z, -b.view.y * z); x.scale(z, z); x.globalAlpha = 0.35; x.lineWidth = 6 / z; x.stroke(new Path2D(r.d)); x.restore(); }
      else if (sel.length > 1) (x.globalAlpha = 0.6, box(i), x.globalAlpha = 1);
    }
    const one = sel.length === 1 ? sel[0] : null;
    if (one?.k === "line") { const r = route(one, b.get); for (const p of [r.a, r.b]) dot(x, b.toScreen(p), 6); }
    else if (sel.length && !b.editing) {
      const u = b.bounds(sel)!;
      box(u);
      if (!sel.every((i) => i.lock)) for (const h of handles(u, sel)) dot(x, h.p, h.small ? 4 : 5.5, true);
      if (one && !busy && plusOk(one)) for (const q of SIDES) { const p = plusAt(one, q), on = hot.current?.side === q; x.beginPath(); x.arc(p.x, p.y, on ? 11 : 9, 0, 7); x.fillStyle = on ? ACC : "#dbe7fb"; x.fill(); x.strokeStyle = on ? "#fff" : ACC; x.lineWidth = 1.8; x.beginPath(); x.moveTo(p.x - 4, p.y); x.lineTo(p.x + 4, p.y); x.moveTo(p.x, p.y - 4); x.lineTo(p.x, p.y + 4); x.stroke(); }
    }
    x.strokeStyle = ACC; x.lineWidth = 1.5;
    if (hot.current?.id) { const t = b.get(hot.current.id); if (t) { x.lineWidth = 2.5; box(t, 3); for (const q of SIDES) dot(x, b.toScreen(sidePt(t, q)), hot.current.side === q ? 6 : 3.5); } }
    if (s?.m === "marquee") { const r = rectOf(b.toScreen(s.a), b.toScreen(s.b)); x.fillStyle = "rgba(47,111,219,.1)"; x.fillRect(r.x, r.y, r.w, r.h); x.strokeRect(r.x, r.y, r.w, r.h); }
    const live = (items: It[]) => { x.save(); x.translate(-b.view.x * z, -b.view.y * z); x.scale(z, z); drawItems(x, items, (id) => b.get(id), { x: -1e7, y: -1e7, w: 2e7, h: 2e7 }, look(), z * k, pic); x.restore(); };
    if (s?.m === "pen") live([ink(s)]);
    if (s?.m === "make") live([shapeOf(s)]);
    if (s?.m === "line") live([lineOf(s)]);
    if (guide.current.x !== undefined || guide.current.y !== undefined) {
      x.strokeStyle = "#d94f8a"; x.lineWidth = 1; x.beginPath();
      if (guide.current.x !== undefined) { const p = (guide.current.x - b.view.x) * z; x.moveTo(p, 0); x.lineTo(p, b.h); }
      if (guide.current.y !== undefined) { const p = (guide.current.y - b.view.y) * z; x.moveTo(0, p); x.lineTo(b.w, p); }
      x.stroke();
    }
  };
  const dot = (x: CanvasRenderingContext2D, p: Pt, r: number, sq = false) => { x.beginPath(); if (sq) x.roundRect(p.x - r, p.y - r, r * 2, r * 2, 2.5); else x.arc(p.x, p.y, r, 0, 7); x.fillStyle = "#fff"; x.fill(); x.strokeStyle = ACC; x.lineWidth = 1.8; x.stroke(); };
  const handles = (u: R, sel: It[]): { h: string; p: Pt; small?: boolean }[] => {
    const a = b.toScreen(u), w = u.w * b.view.z, h = u.h * b.view.z, out: { h: string; p: Pt; small?: boolean }[] = [];
    for (const [n, px, py] of [["nw", 0, 0], ["ne", 1, 0], ["se", 1, 1], ["sw", 0, 1]] as const) out.push({ h: n, p: { x: a.x + w * px, y: a.y + h * py } });
    if (sel.length === 1 && sel[0].k !== "image") {
      if (h > 44) out.push({ h: "w", p: { x: a.x, y: a.y + h / 2 }, small: true }, { h: "e", p: { x: a.x + w, y: a.y + h / 2 }, small: true });
      if (w > 44 && sel[0].k !== "text") out.push({ h: "n", p: { x: a.x + w / 2, y: a.y }, small: true }, { h: "s", p: { x: a.x + w / 2, y: a.y + h }, small: true });
    }
    return out;
  };
  const plusOk = (i: It) => (i.k === "shape" || i.k === "note") && !i.lock && S.current.tool === "select" && Math.min(i.w, i.h) * b.view.z > 26;
  const plusAt = (i: It, s: Side): Pt => { const p = b.toScreen(sidePt(i, s)), o = 24; return { x: p.x + (s === "r" ? o : s === "l" ? -o : 0), y: p.y + (s === "b" ? o : s === "t" ? -o : 0) }; };

  /* ---------- making things ---------- */
  const ink = (s: Extract<G, { m: "pen" }>): It => {
    const { st } = S.current, p = s.pts;
    let a = Infinity, c = Infinity, d = -Infinity, e = -Infinity;
    for (let i = 0; i < p.length; i += 3) ((a = Math.min(a, p[i])), (c = Math.min(c, p[i + 1])), (d = Math.max(d, p[i])), (e = Math.max(e, p[i + 1])));
    const w = Math.max(0.5, d - a), h = Math.max(0.5, e - c);
    return { id: uid(), k: "draw", x: a, y: c, w, h, w0: w, h0: h, c: s.mark ? st.mark : st.pen, sw: s.mark ? st.markW : st.penW, mark: s.mark || undefined, press: (s.press && !s.mark) || undefined, pts: p.map((v, i) => +(i % 3 === 0 ? v - a : i % 3 === 1 ? v - c : v).toFixed(i % 3 === 2 ? 2 : 1)) };
  };
  const shapeOf = (s: Extract<G, { m: "make" }>): It => { const r = rectOf(s.a, s.b), { st } = S.current; return s.k === "frame" ? frame(r.x, r.y, r.w, r.h, "Frame") : { id: "new", k: "shape", ...r, sh: st.sh, c: st.shape, fill: st.fill, sw: st.sw }; };
  const lineOf = (s: Extract<G, { m: "line" }>): It => { const { st } = S.current; return { id: "new", k: "line", x: 0, y: 0, w: 0, h: 0, c: st.line, sw: st.lineW, route: st.route, hb: st.hb, a: s.a, b: s.to ?? s.b }; };
  const under = (p: Pt, slack: number, not?: string): It | undefined => {
    // Small things win over the frame around them.
    for (let n = b.items.length - 1; n >= 0; n--) { const i = b.items[n]; if (i.id !== not && i.k !== "frame" && hit(i, p, b.get, slack)) return i; }
    for (let n = b.items.length - 1; n >= 0; n--) { const i = b.items[n]; if (i.id !== not && i.k === "frame" && (hit(i, p, b.get, slack) || (p.x > i.x && p.x < i.x + Math.max(60, (i.text ?? "").length * 9) && p.y > i.y - 26 && p.y < i.y))) return i; }
  };
  const sticks = (p: Pt, not?: string): End | undefined => {
    const z = b.view.z;
    for (let n = b.items.length - 1; n >= 0; n--) {
      const i = b.items[n];
      if (!HAS_ENDS(i) || i.id === not || !hit(i, p, b.get, 12 / z)) continue;
      const side = SIDES.find((s) => { const q = sidePt(i, s); return Math.hypot(q.x - p.x, q.y - p.y) < 18 / z; });
      return { x: p.x, y: p.y, id: i.id, side };
    }
  };
  const place = (k: "note" | "text", p: Pt) => {
    const { st } = S.current, i = k === "note" ? note(p.x - 84, p.y - 84, "", st.note) : { ...textItem(p.x, p.y - 15, "", 24), c: st.pen };
    b.add([i]);
    b.editing = i.id;
    S.current.setTool("select");
    b.tell();
  };
  const edit = (i: It) => { if (i.lock || i.k === "draw" || i.k === "image") return; b.pick([i.id]); b.editing = i.id; b.tell(); };

  /* ---------- snapping ---------- */
  const around = (ids: Set<string>): R[] => { const s = b.see(), out: R[] = []; for (const i of b.items) if (!ids.has(i.id) && i.k !== "line" && i.k !== "draw" && meets(i, s)) { out.push(i); if (out.length > 250) break; } return out; };
  const snap = (r: R, near: R[], xs: number[], ys: number[]): Pt => {
    const t = 6 / b.view.z;
    let bx = t, by = t, dx = 0, dy = 0;
    guide.current = {};
    for (const o of near) {
      for (const e of [o.x, o.x + o.w / 2, o.x + o.w]) for (const f of xs) { const d = e - (r.x + r.w * f); if (Math.abs(d) < bx) ((bx = Math.abs(d)), (dx = d), (guide.current.x = e)); }
      for (const e of [o.y, o.y + o.h / 2, o.y + o.h]) for (const f of ys) { const d = e - (r.y + r.h * f); if (Math.abs(d) < by) ((by = Math.abs(d)), (dy = d), (guide.current.y = e)); }
    }
    return { x: dx, y: dy };
  };

  /* ---------- pointers ---------- */
  const at = (e: { clientX: number; clientY: number }): Pt => { const r = wrap.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: React.PointerEvent) => {
    if ((e.target as HTMLElement).tagName === "TEXTAREA") return;
    if (e.button === 2) return;
    const sp = at(e), p = b.toBoard(sp), { tool: t, st } = S.current, touch = e.pointerType === "touch", r = (touch ? 20 : 9), z = b.view.z;
    (document.activeElement as HTMLElement)?.blur?.();
    if (b.editing) { b.editing = null; b.tell(); }
    over.current!.setPointerCapture(e.pointerId);
    ptrs.current.set(e.pointerId, sp);
    last.current = sp;
    if (e.pointerType === "pen") seenPen.current = true;
    if (ptrs.current.size === 2) {
      // Two fingers move and zoom, whatever the tool; what the first finger began is dropped.
      if (g.current && ["move", "size", "end", "erase"].includes(g.current.m)) b.cancel();
      clearTimeout(hold.current);
      const [q, w] = [...ptrs.current.values()];
      g.current = { m: "pinch", d: Math.hypot(q.x - w.x, q.y - w.y) || 1, z, at: b.toBoard({ x: (q.x + w.x) / 2, y: (q.y + w.y) / 2 }) };
      return paint.current();
    }
    if (ptrs.current.size > 2) return;
    const pan = () => (g.current = { m: "pan", p: sp, v: { x: b.view.x, y: b.view.y } });
    if (e.button === 1 || space.current || t === "hand" || (touch && seenPen.current && ["pen", "marker", "eraser"].includes(t))) return void (pan(), setCursor("grabbing"));
    if (t === "pen" || t === "marker") { if (e.pointerType === "pen" && e.buttons === 32) g.current = { m: "erase", gone: new Set() }; else g.current = { m: "pen", pts: [p.x, p.y, e.pressure || 0.5], press: e.pointerType === "pen", mark: t === "marker" }; return paint.current(true); }
    if (t === "eraser") { b.begin(); g.current = { m: "erase", gone: new Set() }; return rub(p); }
    if (t === "note" || t === "text") return place(t, p);
    if (t === "shape" || t === "frame") return void (g.current = { m: "make", k: t, a: p, b: p });
    if (t === "line") { g.current = { m: "line", a: sticks(p) ?? p, b: p, sp }; return; }
    // Choosing
    const sel = b.chosen(), one = sel.length === 1 ? sel[0] : null, near = (q: Pt, k = r) => Math.hypot(q.x - sp.x, q.y - sp.y) <= k;
    if (one?.k === "line" && !one.lock) { const q = route(one, b.get), w = near(b.toScreen(q.b), r + 3) ? "b" : near(b.toScreen(q.a), r + 3) ? "a" : null; if (w) { b.begin(); g.current = { m: "end", id: one.id, which: w }; return; } }
    if (one && plusOk(one)) for (const s of SIDES) if (near(plusAt(one, s), touch ? 20 : 13)) { g.current = { m: "line", a: { ...sidePt(one, s), id: one.id, side: s }, b: p, plus: { id: one.id, side: s }, sp }; return; }
    if (sel.length && one?.k !== "line" && !sel.every((i) => i.lock)) { const u = b.bounds(sel)!, h = handles(u, sel).find((q) => near(q.p)); if (h) { b.begin(); g.current = { m: "size", h: h.h, from: b.items, box: u, near: around(b.sel) }; return; } }
    const slack = (touch ? 12 : 5) / z, u = sel.length > 1 ? b.bounds(sel) : null;
    let i = under(p, slack);
    if (!i && u && within({ ...p, w: 0, h: 0 }, u)) i = sel.find((q) => q.k !== "line");
    const now = Date.now(), dbl = now - tap.current.t < 380 && Math.hypot(tap.current.p.x - sp.x, tap.current.p.y - sp.y) < 8 && tap.current.id === i?.id;
    tap.current = { t: dbl ? 0 : now, p: sp, id: i?.id };
    if (dbl) { if (i) return edit(i); return place("text", p); }
    if (!i) {
      if (touch) { pan(); hold.current = window.setTimeout(() => { if (g.current?.m === "pan") { g.current = { m: "marquee", a: p, b: p, was: new Set() }; navigator.vibrate?.(10); paint.current(true); } }, 420); if (b.sel.size) b.pick([]); return; }
      g.current = { m: "marquee", a: p, b: p, was: e.shiftKey ? new Set(b.sel) : new Set() };
      if (!e.shiftKey && b.sel.size) b.pick([]);
      return;
    }
    let click: string | undefined;
    if (e.shiftKey) { const s = new Set(b.sel); s.has(i.id) ? s.delete(i.id) : s.add(i.id); b.pick(s); if (!b.sel.has(i.id)) return; }
    else if (!b.sel.has(i.id)) b.pick([i.id]);
    else if (b.sel.size > 1) click = i.id;
    const ids = b.carried(b.sel);
    if (!ids.size) return;
    b.begin();
    g.current = { m: "move", a: p, from: b.items, ids, box: b.bounds(b.items.filter((q) => ids.has(q.id) && (q.k !== "line" || ids.size === 1))) ?? { ...p, w: 0, h: 0 }, near: around(ids), on: false, copy: e.altKey, click };
  };
  const rub = (p: Pt) => {
    const s = g.current;
    if (s?.m !== "erase") return;
    const r = 8 / b.view.z, out = b.items.filter((i) => (i.k === "draw" || i.k === "line") && !i.lock && hit(i, p, b.get, r));
    if (out.length) { const x = new Set(out.map((i) => i.id)); b.put(b.items.filter((i) => !x.has(i.id))); b.sel = new Set([...b.sel].filter((i) => !x.has(i))); b.tell(); }
  };
  const move = (e: React.PointerEvent) => {
    const sp = at(e), s = g.current;
    if (ptrs.current.has(e.pointerId)) ptrs.current.set(e.pointerId, sp);
    if (!s) return hover(sp, e.pointerType);
    const p = b.toBoard(sp);
    last.current = sp;
    if (s.m === "pinch") {
      const [q, w] = [...ptrs.current.values()];
      if (!w) return;
      const z = Math.max(0.05, Math.min(6, (s.z * Math.hypot(q.x - w.x, q.y - w.y)) / s.d));
      b.view = { z, x: s.at.x - (q.x + w.x) / 2 / z, y: s.at.y - (q.y + w.y) / 2 / z };
      b.tell();
    } else if (s.m === "pan") {
      if (Math.hypot(sp.x - s.p.x, sp.y - s.p.y) > 6) clearTimeout(hold.current);
      b.view = { ...b.view, x: s.v.x - (sp.x - s.p.x) / b.view.z, y: s.v.y - (sp.y - s.p.y) / b.view.z };
      b.tell();
    } else if (s.m === "marquee") {
      s.b = p;
      const r = rectOf(s.a, p), ids = new Set(s.was);
      for (const i of b.items) if (!i.lock) { const q = boxOf(i, b.get); if (i.k === "frame" ? within(q, r) : meets(q, r) && (i.k !== "line" || route(i, b.get).flat.some((f) => within({ ...f, w: 0, h: 0 }, r)))) ids.add(i.id); }
      if (ids.size !== b.sel.size || [...ids].some((i) => !b.sel.has(i))) b.pick(ids);
      paint.current(true);
    } else if (s.m === "pen") {
      for (const q of (e.nativeEvent.getCoalescedEvents?.() ?? []).concat(e.nativeEvent.getCoalescedEvents?.().length ? [] : [e.nativeEvent])) {
        const w = b.toBoard(at(q)), n = s.pts.length;
        if (Math.hypot(w.x - s.pts[n - 3], w.y - s.pts[n - 2]) * b.view.z > 1.4) s.pts.push(w.x, w.y, q.pressure || 0.5);
      }
      if (e.shiftKey && s.pts.length > 6) s.pts.splice(3, s.pts.length - 6);
      paint.current(true);
    } else if (s.m === "erase") rub(p);
    else if (s.m === "make") { let q = p; if (e.shiftKey) { const n = Math.max(Math.abs(p.x - s.a.x), Math.abs(p.y - s.a.y)); q = { x: s.a.x + Math.sign(p.x - s.a.x) * n, y: s.a.y + Math.sign(p.y - s.a.y) * n }; } s.b = q; paint.current(true); }
    else if (s.m === "line") { s.to = sticks(p, s.a.id); s.b = e.shiftKey ? straight(s.a, p) : p; hot.current = s.to ? { id: s.to.id, side: s.to.side } : null; paint.current(true); }
    else if (s.m === "end") {
      const l = b.get(s.id)!, o = s.which === "a" ? l.b! : l.a!, to: End = sticks(p, o.id) ?? p;
      hot.current = to.id ? { id: to.id, side: to.side } : null;
      b.put(b.items.map((i) => (i.id === s.id ? { ...i, [s.which]: { ...to } } : i)));
      b.tell();
    } else if (s.m === "move") {
      let dx = p.x - s.a.x, dy = p.y - s.a.y;
      if (!s.on) {
        if (Math.hypot(dx, dy) * b.view.z < (e.pointerType === "touch" ? 8 : 3)) return;
        s.on = true;
        if (s.copy) {
          const l = s.from.filter((i) => s.ids.has(i.id) || (i.k === "line" && i.a!.id && i.b!.id && s.ids.has(i.a!.id) && s.ids.has(i.b!.id))), n = copies(l, 0, 0, b.get);
          b.put([...s.from, ...n]);
          s.from = b.items;
          s.ids = new Set(n.map((i) => i.id));
          b.sel = new Set(n.map((i) => i.id));
        }
      }
      if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
      guide.current = {};
      if (!e.ctrlKey && !e.metaKey && s.near.length) { const q = snap({ ...s.box, x: s.box.x + dx, y: s.box.y + dy }, s.near, [0, 0.5, 1], [0, 0.5, 1]); dx += q.x; dy += q.y; }
      b.moved(s.from, s.ids, dx, dy);
    } else if (s.m === "size") resize(s, p, e.shiftKey, e.ctrlKey || e.metaKey);
  };
  const straight = (a: Pt, p: Pt): Pt => { const n = Math.round(Math.atan2(p.y - a.y, p.x - a.x) / (Math.PI / 12)) * (Math.PI / 12), l = Math.hypot(p.x - a.x, p.y - a.y); return { x: a.x + Math.cos(n) * l, y: a.y + Math.sin(n) * l }; };
  const resize = (s: Extract<G, { m: "size" }>, q: Pt, shiftKey: boolean, free: boolean) => {
    const o = s.box, sel = s.from.filter((i) => b.sel.has(i.id) && !i.lock), one = sel.length === 1 ? sel[0] : null, W = s.h.includes("w"), E = s.h.includes("e"), Nn = s.h.includes("n"), Ss = s.h.includes("s"), corner = s.h.length === 2;
    const p = { ...q };
    guide.current = {};
    if (!free && s.near.length) { const d = snap({ x: p.x, y: p.y, w: 0, h: 0 }, s.near, W || E ? [0] : [], Nn || Ss ? [0] : []); p.x += d.x; p.y += d.y; }
    let x0 = o.x, y0 = o.y, x1 = o.x + o.w, y1 = o.y + o.h;
    if (W) x0 = Math.min(p.x, x1 - 12); if (E) x1 = Math.max(p.x, x0 + 12); if (Nn) y0 = Math.min(p.y, y1 - 12); if (Ss) y1 = Math.max(p.y, y0 + 12);
    const keep = corner && (sel.length > 1 || ["image", "text", "draw", "note"].includes(one!.k)) !== shiftKey;
    if (keep) { const k = Math.max((x1 - x0) / o.w, (y1 - y0) / o.h); if (W) x0 = x1 - o.w * k; else x1 = x0 + o.w * k; if (Nn) y0 = y1 - o.h * k; else y1 = y0 + o.h * k; guide.current = {}; }
    const kx = (x1 - x0) / o.w, ky = (y1 - y0) / o.h, ids = new Set(sel.map((i) => i.id));
    b.put(s.from.map((i) => {
      if (!ids.has(i.id)) return i;
      const f = (e: End): End => (e.id ? e : { x: x0 + (e.x - o.x) * kx, y: y0 + (e.y - o.y) * ky });
      if (i.k === "line") return { ...i, a: f(i.a!), b: f(i.b!) };
      const n: It = { ...i, x: x0 + (i.x - o.x) * kx, y: y0 + (i.y - o.y) * ky, w: i.w * kx, h: i.h * ky };
      if (i.k === "text") return fit(corner ? { ...n, size: Math.max(6, Math.round((i.size ?? 24) * ky * 10) / 10), w: n.w } : { ...n, wrap: true });
      if (i.k === "shape" && sel.length > 1 && i.size) n.size = Math.max(6, Math.round(i.size * ky * 10) / 10);
      return n;
    }));
    b.tell();
  };
  const up = (e: React.PointerEvent) => {
    ptrs.current.delete(e.pointerId);
    clearTimeout(hold.current);
    const s = g.current;
    if (!s) return;
    if (s.m === "pinch") { g.current = null; return; }
    g.current = null;
    guide.current = {};
    hot.current = null;
    setCursor("");
    const { setTool, st } = S.current;
    if (s.m === "pen") { const i = ink(s); b.change((x) => [...x, i]); }
    else if (s.m === "erase") b.end();
    else if (s.m === "make") {
      const i = shapeOf(s), small = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y) * b.view.z < 8, w = s.k === "frame" ? 480 : 160, h = s.k === "frame" ? 320 : ["ellipse", "diamond", "triangle"].includes(st.sh) ? 120 : 90, n = { ...i, id: uid(), ...(small ? { x: s.a.x - w / 2, y: s.a.y - h / 2, w, h } : {}) };
      if (s.k === "frame") b.change((x) => [n, ...x]); else b.add([n], false);
      b.pick([n.id]);
      setTool("select");
    } else if (s.m === "line") {
      const far = Math.hypot(at(e).x - s.sp.x, at(e).y - s.sp.y) > 8;
      if (s.plus && !far) { const i = b.get(s.plus.id); if (i) neighbour(b, i, s.plus.side, st); }
      else if (far) { const i = { ...lineOf(s), id: uid() }; b.add([i]); setTool("select"); }
    } else if (s.m === "end") b.end();
    else if (s.m === "size") b.end();
    else if (s.m === "move") {
      if (s.on) {
        b.end();
      } else { b.cancel(); if (s.click) { const i = b.get(s.click); if (i && !i.g) b.pick([i.id]); } }
    }
    paint.current();
  };
  const lost = () => { ptrs.current.clear(); clearTimeout(hold.current); if (g.current && ["move", "size", "end", "erase"].includes(g.current.m)) b.end(); g.current = null; guide.current = {}; hot.current = null; paint.current(); };
  const hover = (sp: Pt, kind: string) => {
    if (kind === "touch") return;
    last.current = sp;
    const t = S.current.tool, was = JSON.stringify(hot.current);
    let c = t === "hand" || space.current ? "grab" : t === "select" ? "default" : t === "text" ? "text" : "crosshair";
    hot.current = null;
    if (t === "line") { const e = sticks(b.toBoard(sp)); hot.current = e ? { id: e.id, side: e.side } : null; }
    else if (t === "select" && !space.current) {
      const sel = b.chosen(), one = sel.length === 1 ? sel[0] : null, near = (q: Pt, r: number) => Math.hypot(q.x - sp.x, q.y - sp.y) <= r;
      const s = one && plusOk(one) ? SIDES.find((s) => near(plusAt(one, s), 13)) : undefined;
      const h = !s && sel.length && one?.k !== "line" && !sel.every((i) => i.lock) ? handles(b.bounds(sel)!, sel).find((q) => near(q.p, 9)) : undefined;
      if (s) ((hot.current = { side: s }), (c = "pointer"));
      else if (h) c = { nw: "nwse-resize", se: "nwse-resize", ne: "nesw-resize", sw: "nesw-resize", w: "ew-resize", e: "ew-resize", n: "ns-resize", s: "ns-resize" }[h.h]!;
      else if (under(b.toBoard(sp), 5 / b.view.z)) c = "move";
    }
    setCursor(c);
    if (was !== JSON.stringify(hot.current)) paint.current(true);
  };

  /* ---------- wheel, keys, clipboard, drops ---------- */
  useEffect(() => {
    const w = wrap.current!;
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      const p = at(e), u = e.deltaMode === 1 ? 18 : 1;
      if (e.ctrlKey || e.metaKey) b.zoom(b.view.z * Math.exp((-e.deltaY * u) / (Math.abs(e.deltaY * u) > 50 ? 420 : 120)), p);
      else { const dx = (e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX) * u, dy = (e.shiftKey && !e.deltaX ? 0 : e.deltaY) * u; b.view = { ...b.view, x: b.view.x + dx / b.view.z, y: b.view.y + dy / b.view.z }; b.tell(); }
    };
    w.addEventListener("wheel", wheel, { passive: false });
    const stop = (e: Event) => e.preventDefault();
    w.addEventListener("gesturestart", stop);
    return () => { w.removeEventListener("wheel", wheel); w.removeEventListener("gesturestart", stop); };
  }, [b]);
  useEffect(() => {
    const off = (e: Event) => typing(e as KeyboardEvent) || !!document.querySelector('[role="dialog"]');
    const key = (e: KeyboardEvent) => {
      if (off(e)) return;
      const c = e.ctrlKey || e.metaKey, k = e.key.toLowerCase(), done = () => (e.preventDefault(), e.stopPropagation()), one = b.sel.size === 1 ? b.chosen()[0] : null;
      // Enter and Space still press a focused button.
      if ((k === " " || k === "enter") && (e.target as HTMLElement).closest?.("button,a,select")) return;
      if (k === " ") { done(); space.current = true; if (!g.current) setCursor("grab"); return; }
      if (c) {
        if (k === "z") (done(), e.shiftKey ? b.redo() : b.undo());
        else if (k === "y") (done(), b.redo());
        else if (k === "a") (done(), b.pick(b.items.filter((i) => !i.lock).map((i) => i.id)));
        else if (k === "d") (done(), b.duplicate());
        else if (k === "g") (done(), b.sel.size && (e.shiftKey ? b.ungroup() : b.group()));
        else if (k === "=" || k === "+") (done(), b.zoom(b.view.z * 1.25));
        else if (k === "-") (done(), b.zoom(b.view.z / 1.25));
        else if (k === "0") (done(), b.zoom(1));
        return;
      }
      if (e.altKey) return;
      const tools: Record<string, Tool> = { v: "select", h: "hand", p: "pen", m: "marker", e: "eraser", n: "note", s: "shape", t: "text", l: "line", f: "frame" };
      if (tools[k] && !e.shiftKey) (done(), S.current.setTool(tools[k]));
      else if (k === "delete" || k === "backspace") (done(), b.remove(b.sel));
      else if (k === "escape") { if (g.current || b.sel.size || S.current.tool !== "select") { done(); if (g.current) (b.cancel(), (g.current = null), paint.current()); else if (S.current.tool !== "select") S.current.setTool("select"); else b.pick([]); } }
      else if (k.startsWith("arrow") && b.sel.size) { done(); const n = e.shiftKey ? 24 : 2, dx = k === "arrowleft" ? -n : k === "arrowright" ? n : 0, dy = k === "arrowup" ? -n : k === "arrowdown" ? n : 0, ids = b.carried(b.sel); b.change((x) => x.map((i) => { if (!ids.has(i.id)) return i; return i.k === "line" ? { ...i, a: { ...i.a!, x: i.a!.x + dx, y: i.a!.y + dy }, b: { ...i.b!, x: i.b!.x + dx, y: i.b!.y + dy } } : { ...i, x: i.x + dx, y: i.y + dy }; }), "nudge"); }
      else if (k === "tab" && one?.mind !== undefined) { done(); const id = branch(b, one!.id); if (id) ((b.editing = id), b.tell()); }
      else if (k === "enter" && one) { done(); if (one.mind) { const id = branch(b, one.id, true); if (id) ((b.editing = id), b.tell()); } else edit(one); }
      else if (k === "f2" && one) (done(), edit(one));
      else if (k === "]") (done(), b.order(true));
      else if (k === "[") (done(), b.order(false));
      else if (e.key === "!" || (e.shiftKey && e.code === "Digit1")) (done(), b.fitView());
    };
    const upKey = (e: KeyboardEvent) => { if (e.key === " ") ((space.current = false), setCursor("")); };
    const copy = (e: ClipboardEvent) => {
      if (off(e) || !b.sel.size || String(getSelection())) return;
      const l = b.items.filter((i) => b.sel.has(i.id) || (i.k === "line" && i.a!.id && i.b!.id && b.sel.has(i.a!.id) && b.sel.has(i.b!.id)));
      e.preventDefault();
      e.clipboardData!.setData(MIME, JSON.stringify(l));
      e.clipboardData!.setData("text/plain", l.map((i) => i.text).filter(Boolean).join("\n") || " ");
      if (e.type === "cut") b.remove(b.sel);
    };
    let step = 0;
    const paste = (e: ClipboardEvent) => {
      if (off(e)) return;
      const d = e.clipboardData!, files = [...d.files], raw = d.getData(MIME), t = d.getData("text/plain").trim(), p = b.toBoard(last.current);
      if (files.length) { e.preventDefault(); e.stopPropagation(); return S.current.onOpenFiles(files, p); }
      if (raw) {
        e.preventDefault();
        try {
          const l = JSON.parse(raw) as It[], m = new Map(l.map((i) => [i.id, i])), u = union(l.map((i) => boxOf(i, (id) => m.get(id))))!, c = mid(b.see()), seen = meets(u, b.see());
          step = seen ? step + 1 : 0;
          b.add(copies(l, seen ? 24 * step : c.x - u.x - u.w / 2, seen ? 24 * step : c.y - u.y - u.h / 2, (id) => m.get(id)));
        } catch {}
      } else if (t) { e.preventDefault(); const one = t.length > 60 || t.includes("\n"); b.add([textItem(p.x, p.y, t.slice(0, 20000), 20, false, "ink", one ? 420 : undefined)]); }
    };
    addEventListener("keydown", key, true);
    addEventListener("keyup", upKey);
    document.addEventListener("copy", copy);
    document.addEventListener("cut", copy);
    document.addEventListener("paste", paste, true);
    return () => { removeEventListener("keydown", key, true); removeEventListener("keyup", upKey); document.removeEventListener("copy", copy); document.removeEventListener("cut", copy); document.removeEventListener("paste", paste, true); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [b]);
  const e = b.editing ? b.get(b.editing) : undefined;
  return (
    <div ref={wrap} className={cx("relative min-h-0 flex-1 touch-none select-none overflow-hidden", full && "h-full")} style={{ background: PAPER[b.paper].bg }} data-board onDragOver={(x) => x.preventDefault()} onDrop={(x) => { if (!x.dataTransfer.files.length) return; x.preventDefault(); x.stopPropagation(); onOpenFiles([...x.dataTransfer.files], b.toBoard(at(x))); }}>
      <canvas ref={main} className="absolute inset-0 size-full" aria-hidden />
      <canvas ref={over} role="application" aria-label={`Whiteboard with ${b.items.length} items`} className="absolute inset-0 size-full outline-none" style={{ cursor: { grab: "var(--cur-grab, grab)", grabbing: "var(--cur-grabbing, grabbing)" }[cursor || (tool === "hand" ? "grab" : "")] ?? (cursor || (tool === "select" ? "var(--cur, default)" : "crosshair")) }} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={lost} onMouseDown={(x) => x.preventDefault()} onContextMenu={(x) => x.preventDefault()} />
      {e && <Writer key={e.id} b={b} i={e} />}
    </div>
  );
}

/** The typing box, laid exactly over the item it changes. */
function Writer({ b, i }: { b: Board; i: It }) {
  const ref = useRef<HTMLTextAreaElement>(null), { z } = b.view, line = i.k === "line", fr = i.k === "frame", w = line || fr ? null : words(i), r = line || fr ? null : room(i), size = w?.size ?? (line ? (i.size ?? 14) : 16), dark = PAPER[b.paper].dark;
  const p = line ? halfway(route(i, b.get).flat) : { x: i.x, y: i.y }, text = i.text ?? "";
  const W = line ? 200 : fr ? Math.max(160, i.w) : i.k === "text" ? (i.wrap ? i.w : Math.max(i.w + size * 1.2, 30)) : r!.w, H = line ? Math.max(1, text.split("\n").length) * size * LH : fr ? 22 : Math.max(w!.h, size * LH);
  const x = line ? p.x - 100 : fr ? p.x + 2 : p.x + (i.k === "text" ? 0 : r!.x), y = line ? p.y - H / 2 : fr ? p.y - 26 : i.k === "text" ? p.y : p.y + r!.y + (i.k === "note" && i.al === "left" ? 0 : Math.max(0, (r!.h - H) / 2));
  const c = i.c ?? "ink", inkC = dark ? LIGHT : DARK, col = i.k === "note" ? DARK : i.k === "shape" ? (i.fill === "solid" ? (c === "ink" ? (dark ? DARK : "#fff") : light(c) ? DARK : "#fff") : i.fill === "tint" ? DARK : inkC) : i.k === "text" && c !== "ink" ? c : inkC, s = b.toScreen({ x, y }), was = useRef(i.text ?? "");
  useEffect(() => { const t = ref.current!; t.focus({ preventScroll: true }); t.select(); }, []);
  useEffect(() => () => {
    // An empty text box is no use to anyone.
    const n = b.get(i.id);
    if (n?.k === "text" && !n.text?.trim()) b.remove(new Set([i.id]));
    else if (n?.mind !== undefined && n.text !== was.current) b.change((l) => tidyMind(l, rootOf(i.id, b.get)), `text${i.id}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const close = () => { b.editing = null; b.tell(); };
  return (
    <textarea
      ref={ref}
      aria-label="Text on the board"
      dir="auto"
      spellCheck
      value={text}
      onChange={(e) => b.text(i.id, fr || line ? e.target.value.replace(/\n/g, " ") : e.target.value)}
      onBlur={close}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey || fr || line || (i.mind !== undefined && !e.shiftKey)))) (e.preventDefault(), close());
        else if (e.key === "Tab") { e.preventDefault(); close(); if (i.mind !== undefined) setTimeout(() => { const id = branch(b, i.id); if (id) ((b.editing = id), b.tell()); }); }
      }}
      className="absolute m-0 block resize-none overflow-hidden border-0 bg-transparent p-0 outline-none selection:bg-[#2f6fdb55]"
      style={{ outline: "none", left: s.x, top: s.y, width: W, height: H + 2, transform: `scale(${z})`, transformOrigin: "0 0", font: cssFont(i.font ?? "sans", size, i.bold || fr), lineHeight: `${size * LH}px`, color: col, caretColor: col, textAlign: line ? "center" : (i.al ?? (i.k === "text" || fr ? "left" : "center")), whiteSpace: i.k === "text" && !i.wrap ? "pre" : "pre-wrap", overflowWrap: "anywhere", background: line ? PAPER[b.paper].bg : undefined }}
    />
  );
}
