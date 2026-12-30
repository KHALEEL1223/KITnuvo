"use client";

import { ArrowDownToLine, ArrowUpToLine, Copy, Trash2 } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { drawObj, fitText, fontOf, fromPoints, hit, readyFonts, textH, type Kind, type Obj } from "@/lib/paint";
import { cx } from "./ui";

const uid = () => Math.random().toString(36).slice(2, 9);

/** State with undo and redo. `set(v, tag)`: changes that share a tag in a row become one step. */
export function useHistory<T>(initial: T) {
  const [s, setS] = useState<{ past: T[]; now: T; next: T[]; tag: string }>({ past: [], now: initial, next: [], tag: "" });
  const set = useCallback((v: T | ((o: T) => T), tag = "") => {
    setS((h) => {
      const now = typeof v === "function" ? (v as (o: T) => T)(h.now) : v;
      if (now === h.now) return h;
      return tag && tag === h.tag ? { ...h, now, next: [] } : { past: [...h.past.slice(-60), h.now], now, next: [], tag };
    });
  }, []);
  /** Ends a drag, so the next change is a new undo step. */
  const seal = useCallback(() => setS((h) => (h.tag ? { ...h, tag: "" } : h)), []);
  const undo = useCallback(() => setS((h) => (h.past.length ? { past: h.past.slice(0, -1), now: h.past.at(-1)!, next: [h.now, ...h.next], tag: "" } : h)), []);
  const redo = useCallback(() => setS((h) => (h.next.length ? { past: [...h.past, h.now], now: h.next[0], next: h.next.slice(1), tag: "" } : h)), []);
  const reset = useCallback((v: T) => setS({ past: [], now: v, next: [], tag: "" }), []);
  return { now: s.now, set, seal, undo, redo, reset, canUndo: s.past.length > 0, canRedo: s.next.length > 0 };
}

export const typing = (e: KeyboardEvent) => /INPUT|TEXTAREA|SELECT/.test((e.target as HTMLElement)?.tagName) || (e.target as HTMLElement)?.isContentEditable || !!(e.target as HTMLElement)?.closest?.("[role=combobox]");

type Drag =
  | { m: "move"; at: [number, number]; from: Obj; moved: boolean }
  | { m: "size"; c: [number, number]; from: Obj }
  | { m: "turn"; from: Obj }
  | { m: "end"; i: 0 | 1; from: Obj }
  | { m: "new"; at: [number, number]; id: string }
  | { m: "ink"; pts: [number, number][] };

export type StageTool = "select" | Kind;

/**
 * A picture with movable objects on top. `paint` draws the picture; it runs again whenever `rev` changes.
 * All positions are in document pixels, so the export can use the same objects at any scale.
 */
export function Stage({
  w, h, rev, paint, objs, onObjs, onSeal, sel, onSel, tool = "select", onTool, style, maxH = "68vh", className, children, onPaintDown, checker,
}: {
  w: number;
  h: number;
  rev: unknown;
  paint: (c: CanvasRenderingContext2D, scale: number) => void;
  objs: Obj[];
  onObjs: (f: (o: Obj[]) => Obj[], tag?: string) => void;
  onSeal?: () => void;
  sel: string | null;
  onSel: (id: string | null) => void;
  tool?: StageTool;
  onTool?: (t: StageTool) => void;
  /** Look of new objects. */
  style?: Partial<Obj>;
  maxH?: string;
  className?: string;
  children?: React.ReactNode;
  onPaintDown?: () => void;
  checker?: boolean;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [scale, setScale] = useState(0);
  const [ink, setInk] = useState<[number, number][]>([]);
  const [edit, setEdit] = useState<string | null>(null);
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const [fonts, setFonts] = useState(0);
  const drag = useRef<Drag | null>(null);
  const cur = objs.find((o) => o.id === sel) ?? null;

  useLayoutEffect(() => {
    const el = wrap.current!;
    const fit = () => {
      const vh = maxH.endsWith("vh") ? (innerHeight * parseFloat(maxH)) / 100 : parseFloat(maxH);
      setScale(Math.min(el.clientWidth / w, vh / h, 4));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    addEventListener("resize", fit);
    return () => (ro.disconnect(), removeEventListener("resize", fit));
  }, [w, h, maxH]);

  const fkey = objs.filter((o) => o.text).map(fontOf).join("|");
  useEffect(() => {
    void readyFonts(objs).then(() => setFonts((x) => x + 1));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fkey]);

  const dpr = typeof window === "undefined" ? 1 : Math.min(2, devicePixelRatio || 1);
  const cw = Math.max(1, Math.round(w * scale * dpr)), ch = Math.max(1, Math.round(h * scale * dpr));
  // The picture underneath is cached, so moving an object never re-runs its filters.
  const base = useMemo(() => {
    if (!scale) return null;
    const c = document.createElement("canvas");
    c.width = cw;
    c.height = ch;
    const x = c.getContext("2d")!;
    x.imageSmoothingQuality = "high";
    x.scale(cw / w, ch / h);
    paint(x, cw / w);
    return c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rev, cw, ch, w, h, !scale]);

  useLayoutEffect(() => {
    if (!base || !cv.current) return;
    const c = cv.current.getContext("2d")!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, cw, ch);
    c.drawImage(base, 0, 0);
    c.scale(cw / w, ch / h);
    c.imageSmoothingQuality = "high";
    for (const o of objs) if (o.id !== edit) drawObj(c, o);
    if (ink.length) drawObj(c, fromPoints(tool as Kind, ink, style ?? {}, "ink"));
  }, [base, objs, ink, edit, cw, ch, w, h, tool, style, fonts]);

  const at = (e: { clientX: number; clientY: number }): [number, number] => {
    const b = cv.current!.getBoundingClientRect();
    return [((e.clientX - b.left) / b.width) * w, ((e.clientY - b.top) / b.height) * h];
  };
  const patch = (id: string, f: (o: Obj) => Obj, tag?: string) => onObjs((os) => os.map((o) => (o.id === id ? f(o) : o)), tag);

  const down = (e: React.PointerEvent) => {
    if (e.button > 0) return;
    const p = at(e);
    onPaintDown?.();
    if (edit) return setEdit(null);
    if (tool === "draw" || tool === "mark") {
      drag.current = { m: "ink", pts: [p] };
      setInk([p]);
    } else if (tool !== "select") {
      const id = uid();
      const base = Math.min(w, h);
      const seg = tool === "line" || tool === "arrow";
      let o: Obj = { id, k: tool, x: p[0], y: p[1], w: 1, h: 1, ...style, ...(seg ? { pts: [[0, 0], [1, 1]] as [number, number][] } : {}) };
      if (tool === "text") {
        o = fitText({ ...o, w: Math.min(w * 0.6, w - p[0]) || w * 0.4, text: "", size: style?.size ?? base * 0.07 });
        o.y -= o.h / 2;
        onObjs((os) => [...os, o]);
        onSel(id);
        setEdit(id);
        onTool?.("select");
        return e.preventDefault();
      }
      if (tool === "emoji" || tool === "step" || tool === "check" || tool === "cross") {
        const s = base * (tool === "emoji" ? 0.16 : tool === "step" ? 0.08 : 0.06);
        o = { ...o, x: p[0] - s / 2, y: p[1] - s / 2, w: s, h: s, ...(tool === "step" ? { text: String(objs.filter((x) => x.k === "step").length + 1) } : {}) };
        onObjs((os) => [...os, o]);
        onSel(id);
        if (tool !== "step") onTool?.("select");
        return;
      }
      onObjs((os) => [...os, o], "new" + id);
      onSel(id);
      drag.current = { m: "new", at: p, id };
    } else {
      const o = [...objs].reverse().find((x) => hit(x, p[0], p[1], 8 / scale));
      onSel(o?.id ?? null);
      if (!o) return;
      drag.current = { m: "move", at: p, from: o, moved: false };
    }
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };

  const handle = (e: React.PointerEvent, d: Drag) => {
    e.stopPropagation();
    e.preventDefault();
    drag.current = d;
    wrap.current!.querySelector<HTMLElement>("[data-stage]")!.setPointerCapture(e.pointerId);
  };

  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const p = at(e);
    if (d.m === "ink") {
      const l = d.pts.at(-1)!;
      if (Math.hypot(p[0] - l[0], p[1] - l[1]) < 2 / scale) return;
      if (e.shiftKey) d.pts = [d.pts[0], p];
      else d.pts.push(p);
      setInk([...d.pts]);
    } else if (d.m === "new") {
      const seg = tool === "line" || tool === "arrow";
      let [dx, dy] = [p[0] - d.at[0], p[1] - d.at[1]];
      if (e.shiftKey) {
        if (seg) {
          const a = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4), L = Math.hypot(dx, dy);
          [dx, dy] = [Math.cos(a) * L, Math.sin(a) * L];
        } else dx = Math.sign(dx || 1) * Math.max(Math.abs(dx), Math.abs(dy)), (dy = Math.sign(dy || 1) * Math.abs(dx));
      }
      patch(d.id, (o) => ({ ...o, x: Math.min(d.at[0], d.at[0] + dx), y: Math.min(d.at[1], d.at[1] + dy), w: Math.max(1, Math.abs(dx)), h: Math.max(1, Math.abs(dy)), ...(seg ? { pts: [[dx < 0 ? 1 : 0, dy < 0 ? 1 : 0], [dx < 0 ? 0 : 1, dy < 0 ? 0 : 1]] as [number, number][] } : {}) }), "new" + d.id);
    } else if (d.m === "move") {
      let dx = p[0] - d.at[0], dy = p[1] - d.at[1];
      if (!d.moved && Math.hypot(dx, dy) < 3 / scale) return;
      d.moved = true;
      if (e.shiftKey) Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
      const f = d.from, g: { x?: number; y?: number } = {}, near = 6 / scale;
      if (!e.altKey) {
        // Snap to the middle and the edges.
        for (const [v, line] of [[f.x + f.w / 2 + dx, w / 2], [f.x + dx, 0], [f.x + f.w + dx, w]]) if (Math.abs(v - line) < near) { dx += line - v; g.x = line; break; }
        for (const [v, line] of [[f.y + f.h / 2 + dy, h / 2], [f.y + dy, 0], [f.y + f.h + dy, h]]) if (Math.abs(v - line) < near) { dy += line - v; g.y = line; break; }
      }
      setGuides(g);
      patch(f.id, (o) => ({ ...o, x: f.x + dx, y: f.y + dy }), "move" + f.id);
    } else if (d.m === "turn") {
      const f = d.from;
      let a = (Math.atan2(p[1] - f.y - f.h / 2, p[0] - f.x - f.w / 2) * 180) / Math.PI + 90;
      const s = Math.round(a / 15) * 15;
      if (e.shiftKey || Math.abs(a - s) < 3) a = s;
      patch(f.id, (o) => ({ ...o, r: ((Math.round(a) % 360) + 360) % 360 }), "turn" + f.id);
    } else if (d.m === "end") {
      const f = d.from;
      const P = f.pts!.map(([x, y]) => [f.x + x * f.w, f.y + y * f.h] as [number, number]);
      P[d.i] = p;
      patch(f.id, (o) => ({ ...fromPoints(o.k, P, {}, o.id), color: o.color, sw: o.sw, o: o.o, shadow: o.shadow }), "end" + f.id);
    } else if (d.m === "size") {
      const f = d.from, a = ((f.r ?? 0) * Math.PI) / 180, [cxh, cyh] = d.c;
      // The opposite corner stays still, also when the object is turned.
      const C = [f.x + f.w / 2, f.y + f.h / 2];
      const rot = (x: number, y: number, t: number) => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
      const fx = rot((-cxh * f.w) / 2, (-cyh * f.h) / 2, a);
      const fix = [C[0] + fx[0], C[1] + fx[1]];
      const l = rot(p[0] - fix[0], p[1] - fix[1], -a);
      const min = 8 / scale;
      let nw = cxh ? Math.max(min, l[0] * cxh) : f.w, nh = cyh ? Math.max(min, l[1] * cyh) : f.h;
      const corner = cxh !== 0 && cyh !== 0;
      const keep = corner && (["image", "emoji", "step", "text", "check", "cross"].includes(f.k) ? !e.shiftKey : e.shiftKey);
      let size = f.size;
      if (keep) {
        const k = Math.max(nw / f.w, nh / f.h);
        [nw, nh] = [f.w * k, f.h * k];
        if (f.k === "text") size = (f.size ?? 40) * k;
      }
      let n: Obj = { ...f, w: nw, h: nh, size };
      if (f.k === "text") n = { ...n, h: textH(n) };
      const c = rot((cxh * n.w) / 2, (cyh * n.h) / 2, a);
      patch(f.id, () => ({ ...n, x: fix[0] + c[0] - n.w / 2, y: fix[1] + c[1] - n.h / 2 }), "size" + f.id);
    }
  };

  const up = () => {
    const d = drag.current;
    drag.current = null;
    setGuides({});
    if (!d) return;
    if (d.m === "ink") {
      const o = fromPoints(tool as Kind, d.pts, style ?? {}, uid());
      onObjs((os) => [...os, o]);
      setInk([]);
    } else if (d.m === "new") {
      const o = objs.find((x) => x.id === d.id);
      // A click without a drag gives a sensible default size.
      if (o && Math.max(o.w, o.h) < 10 / scale) {
        const s = Math.min(w, h) * 0.25;
        patch(d.id, (x) => ({ ...x, x: x.x - s / 2, y: x.y - s / 3, w: s, h: s * (x.k === "line" || x.k === "arrow" ? 0.4 : 0.66) }), "new" + d.id);
      }
      if (!["blur", "pixel", "cover"].includes(tool)) onTool?.("select");
    }
    onSeal?.();
  };

  const act = useRef({ del: () => {}, dup: () => {}, z: (_: 1 | -1) => {}, nudge: (_x: number, _y: number) => {} });
  act.current = {
    del: () => cur && (onObjs((os) => os.filter((o) => o.id !== cur.id)), onSel(null)),
    dup: () => {
      if (!cur) return;
      const id = uid(), s = Math.min(w, h) * 0.03;
      onObjs((os) => [...os, { ...cur, id, x: cur.x + s, y: cur.y + s }]);
      onSel(id);
    },
    z: (d) => cur && onObjs((os) => (d > 0 ? [...os.filter((o) => o.id !== cur.id), cur] : [cur, ...os.filter((o) => o.id !== cur.id)])),
    nudge: (x, y) => cur && patch(cur.id, (o) => ({ ...o, x: o.x + x, y: o.y + y }), "nudge" + cur.id),
  };
  useEffect(() => {
    if (!sel || edit) return;
    const k = (e: KeyboardEvent) => {
      if (typing(e)) return;
      const n = (e.shiftKey ? 10 : 1) / scale;
      const go: Record<string, () => void> = { Delete: act.current.del, Backspace: act.current.del, ArrowLeft: () => act.current.nudge(-n, 0), ArrowRight: () => act.current.nudge(n, 0), ArrowUp: () => act.current.nudge(0, -n), ArrowDown: () => act.current.nudge(0, n), Escape: () => onSel(null) };
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") (e.preventDefault(), act.current.dup());
      else if (go[e.key] && !e.ctrlKey && !e.metaKey) (e.preventDefault(), go[e.key]());
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [sel, edit, scale, onSel]);

  const eo = objs.find((o) => o.id === edit);
  const finish = () => {
    if (eo && !eo.text?.trim()) (onObjs((os) => os.filter((o) => o.id !== eo.id)), onSel(null));
    setEdit(null);
  };
  const S = scale;
  const seg = cur && (cur.k === "line" || cur.k === "arrow");
  const hs = "absolute z-10 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-brand-500 bg-white shadow [@media(pointer:coarse)]:size-5";
  return (
    <div ref={wrap} className={cx("relative grid w-full grid-cols-[minmax(0,1fr)] place-items-center", className)}>
      <div
        data-stage
        className={cx("relative touch-none select-none", checker && "[background:repeating-conic-gradient(#d8ddd6_0_25%,#fff_0_50%)_0_0/20px_20px]")}
        style={{ width: w * S || "100%", height: h * S || 200, cursor: tool === "select" ? "var(--cur, default)" : tool === "text" ? "text" : "crosshair" }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onDoubleClick={(e) => {
          const p = at(e);
          const o = [...objs].reverse().find((x) => hit(x, p[0], p[1], 6 / scale));
          if (o?.k === "text" && tool === "select") (onSel(o.id), setEdit(o.id));
        }}
      >
        <canvas ref={cv} width={cw} height={ch} className="absolute inset-0 size-full" role="img" aria-label="Canvas" />
        {guides.x !== undefined && <span className="pointer-events-none absolute inset-y-0 z-10 w-px bg-[#ff3d81]" style={{ left: guides.x * S }} />}
        {guides.y !== undefined && <span className="pointer-events-none absolute inset-x-0 z-10 h-px bg-[#ff3d81]" style={{ top: guides.y * S }} />}
        {children}
        {eo && (
          <textarea
            autoFocus
            aria-label="Text"
            value={eo.text}
            onFocus={(e) => e.target.select()}
            onChange={(e) => patch(eo.id, (o) => fitText({ ...o, text: e.target.value }), "type" + eo.id)}
            onBlur={finish}
            onKeyDown={(e) => e.key === "Escape" && finish()}
            onPointerDown={(e) => e.stopPropagation()}
            placeholder="Type here"
            className="absolute z-20 resize-none overflow-hidden border-0 bg-transparent p-0 outline outline-2 outline-offset-2 outline-brand-400"
            style={{ left: eo.x * S, top: eo.y * S, width: eo.w * S, height: Math.max(eo.h, (eo.size ?? 40) * 1.2) * S, font: fontOf({ ...eo, size: (eo.size ?? 40) * S }), lineHeight: eo.lh ?? 1.2, color: eo.color, textAlign: eo.align, background: eo.bg, padding: eo.bg ? `${(eo.size ?? 40) * 0.18 * S}px ${(eo.size ?? 40) * 0.35 * S}px` : 0, transform: eo.r ? `rotate(${eo.r}deg)` : undefined, letterSpacing: `${(eo.ls ?? 0) * (eo.size ?? 40) * S}px`, textTransform: eo.caps ? "uppercase" : undefined }}
          />
        )}
        {cur && !edit && !cur.lock && tool === "select" && (
          <>
            <div className={cx("pointer-events-none absolute", !seg && "outline outline-2 outline-brand-400")} style={{ left: cur.x * S, top: cur.y * S, width: cur.w * S, height: cur.h * S, transform: `rotate(${cur.r ?? 0}deg)` }}>
              {seg
                ? cur.pts!.map((p, i) => <span key={i} className={cx(hs, "pointer-events-auto cursor-move")} style={{ left: `${p[0] * 100}%`, top: `${p[1] * 100}%` }} onPointerDown={(e) => handle(e, { m: "end", i: i as 0 | 1, from: cur })} />)
                : (
                  <>
                    {([[-1, -1], [1, -1], [1, 1], [-1, 1], [1, 0], [-1, 0], [0, 1], [0, -1]] as [number, number][])
                      .filter(([a, b]) => (a && b) || (["emoji", "step", "check", "cross"].includes(cur.k) ? false : cur.k === "text" ? a : true))
                      .map((c) => <span key={c.join()} className={cx(hs, "pointer-events-auto")} style={{ left: `${(c[0] + 1) * 50}%`, top: `${(c[1] + 1) * 50}%`, cursor: c[0] && c[1] ? (c[0] === c[1] ? "nwse-resize" : "nesw-resize") : c[0] ? "ew-resize" : "ns-resize" }} onPointerDown={(e) => handle(e, { m: "size", c, from: cur })} />)}
                    {!["blur", "pixel"].includes(cur.k) && <span className={cx(hs, "pointer-events-auto cursor-grab !bg-brand-500")} style={{ left: "50%", top: -24 }} title="Turn" onPointerDown={(e) => handle(e, { m: "turn", from: cur })} />}
                  </>
                )}
            </div>
            <div className="absolute z-20 flex -translate-x-1/2 gap-0.5 rounded-xl border border-line bg-[var(--glass-strong)] p-1 shadow-lg" onPointerDown={(e) => e.stopPropagation()} style={{ left: Math.max(76, Math.min(w * S - 76, (cur.x + cur.w / 2) * S)), top: (cur.y + cur.h) * S + 50 < h * S ? (cur.y + cur.h) * S + 12 : Math.max(4, cur.y * S - 78) }}>
              {([[Copy, "Duplicate", () => act.current.dup()], [ArrowUpToLine, "Bring to front", () => act.current.z(1)], [ArrowDownToLine, "Send to back", () => act.current.z(-1)], [Trash2, "Delete", () => act.current.del()]] as const).map(([I, n, f]) => (
                <button key={n} type="button" title={n} aria-label={n} onClick={f} className="grid size-8 place-items-center rounded-lg text-fg hover:bg-surface">
                  <I className="size-4" />
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
