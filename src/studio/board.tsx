"use client";

// The page you work on: pick, move, turn, resize, line things up, write and draw.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { cx } from "@/components/ui";
import { drawObj, fontOf, fromPoints, type Kind } from "@/lib/paint";
import { fit, hit, placed, sourceOf, toObj } from "./draw";
import { bounds, uid, withGroups, type Box, type Layer } from "./model";

export type BoardTool = "select" | "draw" | "mark" | "erase";
type Pt = [number, number];
type Drag =
  | { m: "move"; at: Pt; from: Layer[]; moved: boolean; tap?: string }
  | { m: "size"; c: Pt; from: Layer }
  | { m: "scale"; c: Pt; from: Layer[]; b: Box }
  | { m: "turn"; from: Layer[]; b: Box; a0: number }
  | { m: "end"; i: 0 | 1; from: Layer }
  | { m: "crop"; at: Pt; from: Layer }
  | { m: "ink"; pts: Pt[] }
  | { m: "box"; at: Pt; add: string[] };

const rot = (x: number, y: number, a: number): Pt => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const isLine = (l: Layer) => l.k === "line" || l.k === "arrow";
const KEEP = ["pic", "icon", "emoji", "text"];
export const grow = (l: Layer, k: number, fx: number, fy: number): Layer => ({ ...l, x: fx + (l.x - fx) * k, y: fy + (l.y - fy) * k, w: l.w * k, h: l.h * k, size: l.size && l.size * k, sw: l.sw && l.sw * k, radius: l.radius && l.radius * k });

export function Board({ w, h, layers, paint, rev, change, seal, sel, onSel, tool, brush, crop, onCrop, edit, onEdit, onInk, zoom, onZoom, bar, onFiles, checker, className }: {
  w: number;
  h: number;
  layers: Layer[];
  /** Draw the finished page; `skip` is a layer to leave out while it is being typed in. */
  paint: (c: CanvasRenderingContext2D, skip: string | null, px: number) => void;
  rev: unknown;
  change: (f: (l: Layer[]) => Layer[], tag?: string) => void;
  seal: () => void;
  sel: string[];
  onSel: (ids: string[]) => void;
  tool: BoardTool;
  brush: Partial<Layer>;
  crop: string | null;
  onCrop: (id: string | null) => void;
  edit: string | null;
  onEdit: (id: string | null) => void;
  /** A finished erase stroke, in page units. */
  onInk?: (pts: Pt[], sw: number) => void;
  zoom: number;
  onZoom: (z: number) => void;
  /** Buttons that follow the selection. */
  bar?: React.ReactNode;
  onFiles?: (f: File[], at: Pt, on: string | null) => void;
  checker?: boolean;
  className?: string;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [room, setRoom] = useState<[number, number]>([0, 0]);
  const [ink, setInk] = useState<Pt[]>([]);
  const [lasso, setLasso] = useState<Box | null>(null);
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const [tip, setTip] = useState("");
  const [over, setOver] = useState<string | null>(null);
  const drag = useRef<Drag | null>(null);
  const fingers = useRef(new Map<number, Pt>());
  const pinch = useRef<{ d: number; z: number } | null>(null);

  useLayoutEffect(() => {
    const el = wrap.current!;
    const f = () => setRoom([el.clientWidth, el.clientHeight]);
    f();
    const ro = new ResizeObserver(f);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const pad = room[0] < 600 ? 18 : 44;
  const S = room[0] ? Math.max(0.02, Math.min((room[0] - pad * 2) / w, (room[1] - pad * 2) / h)) * zoom : 0;
  const dpr = typeof window === "undefined" ? 1 : Math.min(2, devicePixelRatio || 1);
  const q = Math.min(dpr, 3200 / Math.max(1, w * S, h * S));
  const cw = Math.max(1, Math.round(w * S * q)), ch = Math.max(1, Math.round(h * S * q));

  useLayoutEffect(() => {
    if (!S || !cv.current) return;
    const c = cv.current.getContext("2d")!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cw, ch);
    c.scale(cw / w, ch / h);
    c.imageSmoothingQuality = "high";
    paint(c, edit, Math.max(cw, ch));
    if (ink.length) drawObj(c, fromPoints((tool === "erase" ? "draw" : tool) as Kind, ink, tool === "erase" ? { color: "rgb(229 72 77 / .55)", sw: brush.sw } : { color: brush.color, sw: brush.sw, o: brush.o }, "ink"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rev, layers, ink, edit, cw, ch, w, h, S]);

  const mine = layers.filter((l) => sel.includes(l.id) && !l.hide);
  const one = mine.length === 1 ? mine[0] : null;
  const locked = mine.some((l) => l.lock);
  const area = mine.length ? bounds(mine) : null;

  const at = useCallback((e: { clientX: number; clientY: number }): Pt => {
    const b = cv.current!.getBoundingClientRect();
    return [((e.clientX - b.left) / b.width) * w, ((e.clientY - b.top) / b.height) * h];
  }, [w, h]);
  const top = (p: Pt) => [...layers].reverse().find((l) => hit(l, p[0], p[1], 7 / S));
  const patch = (from: Layer[], f: (l: Layer) => Layer, tag: string) => {
    const m = new Map(from.map((l) => [l.id, l]));
    change((ls) => ls.map((l) => (m.has(l.id) ? f(m.get(l.id)!) : l)), tag);
  };

  /* ---------- pointer ---------- */

  const down = (e: React.PointerEvent) => {
    if (e.button > 0) return;
    fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.current.size === 2) {
      const [a, b] = [...fingers.current.values()];
      pinch.current = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z: zoom };
      drag.current = null;
      setInk([]);
      setLasso(null);
      return seal();
    }
    const p = at(e);
    if (edit) return onEdit(null);
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    if (crop) {
      const l = layers.find((x) => x.id === crop);
      if (l && hit(l, p[0], p[1], 7 / S)) return void (drag.current = { m: "crop", at: p, from: l });
      return onCrop(null);
    }
    if (tool !== "select") {
      drag.current = { m: "ink", pts: [p] };
      return setInk([p]);
    }
    const l = top(p);
    if (!l) {
      if (!e.shiftKey) onSel([]);
      drag.current = { m: "box", at: p, add: e.shiftKey ? sel : [] };
      return;
    }
    const set = withGroups(layers, [l.id]);
    if (e.shiftKey) return onSel(sel.includes(l.id) ? sel.filter((i) => !set.includes(i)) : [...new Set([...sel, ...set])]);
    const now = sel.includes(l.id) ? sel : set;
    if (now !== sel) onSel(now);
    drag.current = { m: "move", at: p, from: layers.filter((x) => now.includes(x.id) && !x.lock), moved: false, tap: sel.length > set.length ? l.id : undefined };
  };
  const handle = (e: React.PointerEvent, d: Drag) => {
    e.stopPropagation();
    e.preventDefault();
    drag.current = d;
    wrap.current!.querySelector<HTMLElement>("[data-board]")!.setPointerCapture(e.pointerId);
  };

  /** Lines that things can click onto: the page, and everything that isn't moving. */
  const rails = (moving: string[]) => {
    const xs = [0, w / 2, w], ys = [0, h / 2, h];
    for (const l of layers) {
      if (moving.includes(l.id) || l.hide || isLine(l)) continue;
      const b = bounds([l]);
      xs.push(b.x, b.x + b.w / 2, b.x + b.w);
      ys.push(b.y, b.y + b.h / 2, b.y + b.h);
    }
    return [xs, ys];
  };
  const snap = (vals: number[], to: number[], near: number) => {
    let best = near, by = 0, line: number | undefined;
    for (const v of vals) for (const t of to) if (Math.abs(t - v) < best) (best = Math.abs(t - v)), (by = t - v), (line = t);
    return { by, line };
  };

  const move = (e: React.PointerEvent) => {
    if (fingers.current.has(e.pointerId)) fingers.current.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch.current && fingers.current.size === 2) {
      const [a, b] = [...fingers.current.values()];
      return onZoom(Math.max(0.25, Math.min(8, (pinch.current.z * Math.hypot(a[0] - b[0], a[1] - b[1])) / pinch.current.d)));
    }
    const d = drag.current;
    if (!d) return;
    let p = at(e);
    const near = 6 / S;
    if (d.m === "ink") {
      const l = d.pts.at(-1)!;
      if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 2 / S) return;
      if (e.shiftKey) d.pts = [d.pts[0], p];
      else d.pts.push(p);
      setInk([...d.pts]);
    } else if (d.m === "box") {
      const b = { x: Math.min(p[0], d.at[0]), y: Math.min(p[1], d.at[1]), w: Math.abs(p[0] - d.at[0]), h: Math.abs(p[1] - d.at[1]) };
      if (Math.max(b.w, b.h) < 4 / S) return;
      setLasso(b);
      const got = layers.filter((l) => {
        if (l.hide || l.lock) return false;
        const q = bounds([l]);
        return q.x < b.x + b.w && q.x + q.w > b.x && q.y < b.y + b.h && q.y + q.h > b.y && !(q.w >= w * 0.98 && q.h >= h * 0.98);
      });
      onSel(withGroups(layers, [...new Set([...d.add, ...got.map((l) => l.id)])]));
    } else if (d.m === "move") {
      let dx = p[0] - d.at[0], dy = p[1] - d.at[1];
      if (!d.moved && Math.hypot(dx, dy) < 3 / S) return;
      if (!d.from.length) return;
      d.moved = true;
      if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
      if (!e.altKey) {
        const b = bounds(d.from), [xs, ys] = rails(d.from.map((l) => l.id));
        const sx = snap([b.x + dx, b.x + b.w / 2 + dx, b.x + b.w + dx], xs, near), sy = snap([b.y + dy, b.y + b.h / 2 + dy, b.y + b.h + dy], ys, near);
        dx += sx.by;
        dy += sy.by;
        setGuides({ x: sx.line, y: sy.line });
      } else setGuides({});
      patch(d.from, (l) => ({ ...l, x: l.x + dx, y: l.y + dy }), "move");
    } else if (d.m === "crop") {
      const l = d.from, [dx, dy] = rot(p[0] - d.at[0], p[1] - d.at[1], (-(l.r ?? 0) * Math.PI) / 180), src = sourceOf(l);
      if (!src) return;
      const a = placed(l, src.width, src.height), lim = (v: number) => Math.max(-1, Math.min(1, v));
      patch([l], (x) => ({ ...x, px: a.w - l.w > 1 ? lim((x.px ?? 0) + (2 * dx * (l.fx ? -1 : 1)) / (a.w - l.w)) : 0, py: a.h - l.h > 1 ? lim((x.py ?? 0) + (2 * dy * (l.fy ? -1 : 1)) / (a.h - l.h)) : 0 }), "crop");
    } else if (d.m === "turn") {
      const X = d.b.x + d.b.w / 2, Y = d.b.y + d.b.h / 2, solo = d.from.length === 1;
      let a = (Math.atan2(p[1] - Y, p[0] - X) * 180) / Math.PI + 90 - (solo ? 0 : d.a0);
      const s = Math.round(a / 15) * 15;
      if (e.shiftKey || Math.abs(a - s) < 3) a = s;
      a = Math.round(a);
      setTip(`${((a % 360) + 360) % 360}°`);
      patch(d.from, (l) => {
        if (solo) return { ...l, r: ((a % 360) + 360) % 360 };
        const c = rot(l.x + l.w / 2 - X, l.y + l.h / 2 - Y, (a * Math.PI) / 180);
        return { ...l, x: X + c[0] - l.w / 2, y: Y + c[1] - l.h / 2, r: (((l.r ?? 0) + a + 360) % 360) };
      }, "turn");
    } else if (d.m === "end") {
      const f = d.from, P = f.pts!.map(([x, y]) => [f.x + x * f.w, f.y + y * f.h] as Pt);
      if (e.shiftKey) {
        const o = P[1 - d.i], a = Math.round(Math.atan2(p[1] - o[1], p[0] - o[0]) / (Math.PI / 4)) * (Math.PI / 4), L = Math.hypot(p[0] - o[0], p[1] - o[1]);
        p = [o[0] + Math.cos(a) * L, o[1] + Math.sin(a) * L];
      }
      P[d.i] = p;
      const n = fromPoints(f.k as Kind, P, {}, f.id);
      patch([f], (l) => ({ ...l, x: n.x, y: n.y, w: n.w, h: n.h, pts: n.pts }), "end");
    } else if (d.m === "scale") {
      const { b, c } = d, fx = c[0] > 0 ? b.x : b.x + b.w, fy = c[1] > 0 ? b.y : b.y + b.h;
      const k = Math.max(0.05, ((p[0] - fx) * c[0]) / b.w, ((p[1] - fy) * c[1]) / b.h);
      setTip(`${Math.round(b.w * k)} × ${Math.round(b.h * k)}`);
      patch(d.from, (l) => fit(grow(l, k, fx, fy)), "scale");
    } else if (d.m === "size") {
      const f = d.from, a = ((f.r ?? 0) * Math.PI) / 180, [cxh, cyh] = d.c;
      if (!f.r && !e.altKey) {
        const [xs, ys] = rails([f.id]);
        const sx = cxh ? snap([p[0]], xs, near) : { by: 0, line: undefined }, sy = cyh ? snap([p[1]], ys, near) : { by: 0, line: undefined };
        p = [p[0] + sx.by, p[1] + sy.by];
        setGuides({ x: sx.line, y: sy.line });
      }
      // The opposite corner stays still, also when the layer is turned.
      const C: Pt = [f.x + f.w / 2, f.y + f.h / 2], v = rot((-cxh * f.w) / 2, (-cyh * f.h) / 2, a), fix: Pt = [C[0] + v[0], C[1] + v[1]];
      const l = rot(p[0] - fix[0], p[1] - fix[1], -a), min = 8 / S;
      let nw = cxh ? Math.max(min, l[0] * cxh) : f.w, nh = cyh ? Math.max(min, l[1] * cyh) : f.h;
      const corner = !!cxh && !!cyh;
      let n: Layer;
      if (corner && (KEEP.includes(f.k) ? !e.shiftKey || f.k !== "pic" : e.shiftKey)) {
        const k = Math.max(nw / f.w, nh / f.h);
        [nw, nh] = [f.w * k, f.h * k];
        n = { ...f, w: nw, h: nh, size: f.size && f.size * k };
      } else n = { ...f, w: nw, h: nh };
      if (f.k === "text") n = fit(n);
      const c = rot((cxh * n.w) / 2, (cyh * n.h) / 2, a);
      setTip(`${Math.round(n.w)} × ${Math.round(n.h)}`);
      patch([f], () => ({ ...n, x: fix[0] + c[0] - n.w / 2, y: fix[1] + c[1] - n.h / 2 }), "size");
    }
  };
  const up = (e: React.PointerEvent) => {
    fingers.current.delete(e.pointerId);
    if (pinch.current) {
      if (!fingers.current.size) pinch.current = null;
      return;
    }
    const d = drag.current;
    drag.current = null;
    setGuides({});
    setLasso(null);
    setTip("");
    if (d?.m === "ink") {
      if (tool === "erase") onInk?.(d.pts, brush.sw ?? 30);
      else change((ls) => [...ls, fromPoints(tool as Kind, d.pts, { color: brush.color, sw: brush.sw, o: brush.o }, uid()) as Layer]);
      setInk([]);
    }
    // A plain click on one of several selected layers picks just that one.
    if (d?.m === "move" && !d.moved && d.tap) onSel(withGroups(layers, [d.tap]));
    seal();
  };
  const twice = (e: React.MouseEvent) => {
    if (tool !== "select") return;
    const l = top(at(e));
    if (l?.k === "text") (onSel([l.id]), onEdit(l.id));
    else if (l?.k === "pic") (onSel([l.id]), onCrop(l.id));
    else if (l) onSel([l.id]); // reach inside a group
  };

  // Ctrl + wheel (and trackpad pinch) zooms. It needs a listener that may stop the page from zooming.
  const z = useRef({ zoom, onZoom, crop, layers, change });
  z.current = { zoom, onZoom, crop, layers, change };
  useEffect(() => {
    const el = wrap.current!;
    const f = (e: WheelEvent) => {
      const { zoom, onZoom, crop, change } = z.current;
      const k = Math.exp(-e.deltaY * 0.0022);
      if (crop) {
        e.preventDefault();
        change((ls) => ls.map((l) => (l.id === crop ? { ...l, zoom: Math.max(1, Math.min(6, (l.zoom ?? 1) * k)) } : l)), "zoom");
      } else if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        onZoom(Math.max(0.25, Math.min(8, zoom * k)));
      }
    };
    el.addEventListener("wheel", f, { passive: false });
    return () => el.removeEventListener("wheel", f);
  }, []);

  const eo = layers.find((l) => l.id === edit);
  const done = () => {
    if (eo && !eo.text?.trim()) (change((ls) => ls.filter((l) => l.id !== eo.id)), onSel([]));
    onEdit(null);
    seal();
  };
  const hs = "absolute z-10 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand-500 bg-white shadow pointer-events-auto touch-none after:absolute after:-inset-2 after:content-[''] [@media(pointer:coarse)]:size-4 [@media(pointer:coarse)]:after:-inset-3.5";
  const cursor = (c: Pt) => (c[0] && c[1] ? (c[0] === c[1] ? "nwse-resize" : "nesw-resize") : c[0] ? "ew-resize" : "ns-resize");
  const frame = one ?? null;
  const showHandles = mine.length > 0 && !edit && !crop && tool === "select";
  const box = one ? { x: one.x, y: one.y, w: one.w, h: one.h } : area;
  const cropping = layers.find((l) => l.id === crop);

  return (
    <div
      ref={wrap}
      className={cx("relative h-full w-full overflow-auto overscroll-contain [scrollbar-width:thin]", className)}
      onPointerDown={(e) => e.target === e.currentTarget && (edit ? done() : (onSel([]), onCrop(null)))}
      onDragOver={(e) => {
        if (!onFiles || !e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        e.stopPropagation();
        const l = top(at(e));
        setOver(l?.k === "pic" ? l.id : "");
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(null)}
      onDrop={(e) => {
        if (!onFiles || !e.dataTransfer.files.length) return;
        e.preventDefault();
        const p = at(e), l = top(p);
        setOver(null);
        onFiles([...e.dataTransfer.files], p, l?.k === "pic" ? l.id : null);
      }}
    >
      <div className="grid min-h-full min-w-full place-items-center" style={{ width: w * S + pad * 2, height: h * S + pad * 2, padding: pad }} onPointerDown={(e) => e.target === e.currentTarget && (edit ? done() : (onSel([]), onCrop(null)))}>
        <div
          data-board
          className={cx("relative touch-none select-none shadow-[0_10px_40px_-18px_rgb(0_0_0/.55)]", checker && "[background:repeating-conic-gradient(#d8ddd6_0_25%,#fff_0_50%)_0_0/20px_20px]")}
          style={{ width: w * S, height: h * S, cursor: crop ? "var(--cur-grab, grab)" : tool === "select" ? "var(--cur, default)" : "crosshair" }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onDoubleClick={twice}
        >
          <canvas ref={cv} width={cw} height={ch} className="absolute inset-0 size-full" role="img" aria-label="Your design" />
          {guides.x !== undefined && <span className="pointer-events-none absolute inset-y-0 z-10 w-px bg-[#ff3d81]" style={{ left: guides.x * S }} />}
          {guides.y !== undefined && <span className="pointer-events-none absolute inset-x-0 z-10 h-px bg-[#ff3d81]" style={{ top: guides.y * S }} />}
          {lasso && <span className="pointer-events-none absolute z-10 border border-brand-500 bg-brand-500/12" style={{ left: lasso.x * S, top: lasso.y * S, width: lasso.w * S, height: lasso.h * S }} />}
          {over !== null && (() => {
            const l = layers.find((x) => x.id === over);
            return <span className="pointer-events-none absolute z-10 rounded-sm outline-3 outline-dashed outline-brand-500" style={l ? { left: l.x * S, top: l.y * S, width: l.w * S, height: l.h * S, transform: `rotate(${l.r ?? 0}deg)` } : { inset: 0 }} />;
          })()}
          {mine.length > 1 && !crop && mine.map((l) => <span key={l.id} className="pointer-events-none absolute outline outline-1 outline-brand-400" style={{ left: l.x * S, top: l.y * S, width: l.w * S, height: l.h * S, transform: `rotate(${l.r ?? 0}deg)` }} />)}
          {cropping && (
            <span className="pointer-events-none absolute z-10 outline outline-2 outline-white [box-shadow:0_0_0_4px_var(--color-brand-500)]" style={{ left: cropping.x * S, top: cropping.y * S, width: cropping.w * S, height: cropping.h * S, transform: `rotate(${cropping.r ?? 0}deg)`, background: "linear-gradient(90deg,transparent 33.2%,rgb(255 255 255/.6) 33.2% 33.5%,transparent 33.5% 66.5%,rgb(255 255 255/.6) 66.5% 66.8%,transparent 66.8%),linear-gradient(transparent 33.2%,rgb(255 255 255/.6) 33.2% 33.5%,transparent 33.5% 66.5%,rgb(255 255 255/.6) 66.5% 66.8%,transparent 66.8%)" }} />
          )}
          {eo && (
            <textarea
              autoFocus
              aria-label="Text"
              value={eo.text}
              onFocus={(e) => e.target.select()}
              onChange={(e) => change((ls) => ls.map((l) => (l.id === eo.id ? fit({ ...l, text: e.target.value }) : l)), "type" + eo.id)}
              onBlur={done}
              onKeyDown={(e) => (e.stopPropagation(), e.key === "Escape" && done())}
              onPointerDown={(e) => e.stopPropagation()}
              placeholder="Type here"
              className="absolute z-20 resize-none overflow-hidden border-0 bg-transparent p-0 outline outline-2 outline-offset-4 outline-brand-500 select-text"
              style={{ left: eo.x * S, top: eo.y * S, width: eo.w * S, height: Math.max(eo.h, (eo.size ?? 40) * 1.2) * S, font: fontOf({ ...toObj(eo), size: (eo.size ?? 40) * S }), lineHeight: eo.lh ?? 1.2, color: typeof eo.fill === "object" ? eo.fill.a : eo.color, caretColor: "var(--color-brand-500)", textAlign: eo.curve ? "center" : eo.align, background: eo.bg, padding: eo.bg ? `${(eo.size ?? 40) * 0.18 * S}px ${(eo.size ?? 40) * 0.35 * S}px` : 0, transform: eo.r ? `rotate(${eo.r}deg)` : undefined, letterSpacing: `${(eo.ls ?? 0) * (eo.size ?? 40) * S}px`, textTransform: eo.caps ? "uppercase" : undefined }}
            />
          )}
          {showHandles && box && (
            <>
              <div className={cx("pointer-events-none absolute", !(frame && isLine(frame)) && (locked ? "outline-2 outline-dashed outline-muted" : "outline outline-2 outline-brand-500"))} style={{ left: box.x * S, top: box.y * S, width: box.w * S, height: box.h * S, transform: one?.r ? `rotate(${one.r}deg)` : undefined }}>
                {!locked &&
                  (one && isLine(one)
                    ? one.pts!.map((p, i) => <span key={i} className={cx(hs, "cursor-move")} style={{ left: `${p[0] * 100}%`, top: `${p[1] * 100}%` }} onPointerDown={(e) => handle(e, { m: "end", i: i as 0 | 1, from: one })} />)
                    : (
                      <>
                        {([[-1, -1], [1, -1], [1, 1], [-1, 1], [1, 0], [-1, 0], [0, 1], [0, -1]] as Pt[])
                          .filter(([a, b]) => (a && b) || (one && !["emoji", "icon"].includes(one.k) && (one.k === "text" ? a && !one.curve : (a ? box.h : box.w) * S > 34)))
                          .map((c) => <span key={c.join()} data-h={c.join()} className={hs} style={{ left: `${(c[0] + 1) * 50}%`, top: `${(c[1] + 1) * 50}%`, cursor: cursor(c) }} onPointerDown={(e) => handle(e, one ? { m: "size", c, from: one } : { m: "scale", c, from: mine, b: area! })} />)}
                        {!(one && ["blur", "pixel"].includes(one.k)) && (
                          <span className={cx(hs, "cursor-grab !bg-brand-500")} data-h="turn" style={{ left: "50%", top: box.y * S > 26 || box.h * S < 60 ? -22 : 26 }} title="Turn" onPointerDown={(e) => { const p = at(e), b = one ? { x: one.x, y: one.y, w: one.w, h: one.h } : area!; handle(e, { m: "turn", from: mine, b, a0: (Math.atan2(p[1] - b.y - b.h / 2, p[0] - b.x - b.w / 2) * 180) / Math.PI + 90 }); }} />
                        )}
                      </>
                    ))}
              </div>
              {tip ? (
                <span className="tabular pointer-events-none absolute z-20 -translate-x-1/2 rounded-lg bg-brand-600 px-2 py-0.5 text-xs font-semibold text-white" style={{ left: (area!.x + area!.w / 2) * S, top: (area!.y + area!.h) * S + 12 }}>{tip}</span>
              ) : (
                bar && !lasso && (
                  <div data-bar className="absolute z-20 -translate-x-1/2 whitespace-nowrap" onPointerDown={(e) => e.stopPropagation()} onDoubleClick={(e) => e.stopPropagation()} style={{ left: Math.max(Math.min(150, (w * S) / 2), Math.min(Math.max(w * S - 150, (w * S) / 2), (area!.x + area!.w / 2) * S)), top: (area!.y + area!.h) * S + 56 < h * S + pad ? Math.max(4, (area!.y + area!.h) * S + 12) : Math.max(4, area!.y * S > 74 ? area!.y * S - 78 : h * S - 56) }}>
                    {bar}
                  </div>
                )
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
