"use client";

// What sits over the page while a tab is open: lines to change, words to mark, boxes to fill in, notes.
import { MessageSquare, Trash2 } from "lucide-react";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { cx } from "@/components/ui";
import type { Line } from "./content";
import { similar } from "./fonts";
import { answer, invert, put, seenToUser, stripBox, turned, uid, type Edit, type Field, type Frame, type Note, type Pg, type Val, type Widget } from "./model";
import { between, spotAt, type Spot } from "./words";

type XY = [number, number];
const local = (e: { clientX: number; clientY: number }, el: Element, S: number): XY => {
  const b = el.getBoundingClientRect();
  return [(e.clientX - b.left) / S, (e.clientY - b.top) / S];
};
export const cssFont = (s: { name: string; serif: boolean; mono: boolean; family?: string }) => s.family ?? `"${s.name.replace(/^[A-Z]{6}\+/, "").replace(/[-,](bold|italic|regular|roman|medium|light|semibold|oblique|mt|ps).*$/i, "").replace(/(PS)?MT$/, "").replace(/["\\]/g, "")}", ${similar(s.name, s.serif, s.mono)}`;

/* ---------- changing text ---------- */

const editBox = (e: Edit, m: ReturnType<typeof invert>, wide: number, rows: number) => {
  const s = e.runs[0]?.[1], size = Math.max(...e.runs.map((r) => r[1].size)), b = stripBox({ x: e.x, y: e.y, ang: e.ang, len: wide, size, asc: 0.92, desc: 0.28 }, m);
  return { ...b, h: b.h + (rows - 1) * e.lead, size, s };
};
const ruler = () => document.createElement("canvas").getContext("2d")!;
let rc: CanvasRenderingContext2D | null = null;
export function widthOf(e: Edit, text: string) {
  rc ??= ruler();
  const s = e.runs[0]?.[1];
  if (!s) return 40;
  rc.font = `${s.italic ? "italic " : ""}${s.bold ? 700 : 400} ${s.size}px ${cssFont(s)}`;
  return Math.max(...text.split("\n").map((t) => rc!.measureText(t).width), s.size);
}

export function EditLayer({ groups, edits, cur, typing, frame, p, S, paper, pending, onPick, onType, onDone, onMove, onAway }: {
  groups: Line[][];
  edits: Edit[];
  cur: Edit | null;
  typing: boolean;
  frame: Frame;
  p: Pg;
  S: number;
  paper: string;
  /** The page picture doesn't show the latest change yet. */
  pending: boolean;
  onPick: (g: Line[] | Edit, type: boolean) => void;
  onType: () => void;
  onDone: (text: string | null) => void;
  onMove: (g: Line[] | Edit, dx: number, dy: number) => void;
  onAway: () => void;
}) {
  const m = useMemo(() => invert(seenToUser(frame, p.r)), [frame, p.r]);
  const drag = useRef<{ g: Line[] | Edit; at: XY; el: HTMLElement; moved: boolean } | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const live = cur ? (edits.find((e) => e.id === cur.id) ?? cur) : null;
  const down = (g: Line[] | Edit) => (e: React.PointerEvent) => {
    if (e.button) return;
    e.stopPropagation();
    drag.current = { g, at: [e.clientX, e.clientY], el: e.currentTarget as HTMLElement, moved: false };
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
  };
  const move = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.at[0], dy = e.clientY - d.at[1];
    if (!d.moved && Math.hypot(dx, dy) < 5) return;
    d.moved = true;
    d.el.style.translate = `${dx}px ${dy}px`;
  };
  const up = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    d.el.style.translate = "";
    if (!d.moved) return onPick(d.g, true);
    const a = put(seenToUser(frame, p.r), 0, 0), b = put(seenToUser(frame, p.r), (e.clientX - d.at[0]) / S, (e.clientY - d.at[1]) / S);
    onMove(d.g, b[0] - a[0], b[1] - a[1]);
  };
  const ev = (g: Line[] | Edit) => ({ onPointerDown: down(g), onPointerMove: move, onPointerUp: up, onPointerCancel: () => ((drag.current = null), undefined) });
  const boxOf = (e: Edit, text = e.text) => editBox(e, m, e.wrap || widthOf(e, text), Math.max(text.split("\n").length, e.wrap ? Math.ceil((widthOf(e, text) * 1.02) / e.wrap) : 1));
  const css = (b: ReturnType<typeof stripBox>, grow = 1.5) => ({ left: (b.x - grow) * S, top: (b.y - grow) * S, width: (b.w + grow * 2) * S, height: (b.h + grow * 2) * S, transform: b.deg ? `rotate(${b.deg}deg)` : undefined, transformOrigin: `${grow * S}px ${grow * S}px` });
  return (
    <div ref={root} className="absolute inset-0 z-10 touch-pan-x touch-pan-y" onPointerDown={(e) => e.target === e.currentTarget && onAway()}>
      {groups.map((g) => {
        const [x0, x1] = [Math.min(...g.map((l) => l.x)), 0];
        void x1;
        const box = g.length === 1 ? stripBox(g[0], m) : (() => {
          const bs = g.map((l) => stripBox(l, m)), a = bs[0], k = (a.deg * Math.PI) / 180, U = (x: number, y: number) => [(x - a.x) * Math.cos(k) + (y - a.y) * Math.sin(k), -(x - a.x) * Math.sin(k) + (y - a.y) * Math.cos(k)];
          const us = bs.map((b) => U(b.x, b.y)), l = Math.min(...us.map((u) => u[0])), r = Math.max(...us.map((u, i) => u[0] + bs[i].w)), h = Math.max(...us.map((u, i) => u[1] + bs[i].h));
          return { ...a, x: a.x + l * Math.cos(k), y: a.y + l * Math.sin(k), w: r - l, h };
        })();
        return <button key={`${g[0].id}${x0}`} data-line aria-label={`Change: ${g.map((l) => l.text).join(" ").slice(0, 80)}`} className="absolute cursor-text rounded-[3px] outline-1 outline-dashed outline-transparent transition-colors hover:bg-brand-500/12 hover:outline-brand-500 focus-visible:outline-brand-500" style={css(box)} {...ev(g)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), onPick(g, true))} />;
      })}
      {edits.map((e) => {
        if (e.id === live?.id && typing) return null;
        const on = e.id === live?.id, b = boxOf(e), s = e.runs[0]?.[1];
        return (
          <button key={e.id} data-edit aria-label={`Changed text: ${e.text.slice(0, 80) || "removed"}`} className={cx("absolute cursor-text overflow-visible whitespace-pre rounded-[3px] text-left outline-1", on ? "outline outline-2 outline-brand-500" : "outline-dashed outline-brand-400/60 hover:bg-brand-500/12")} style={css(b)} {...ev(e)} onKeyDown={(k) => k.key === "Enter" && (k.preventDefault(), onPick(e, true))}>
            {on && pending && s && <span className="pointer-events-none absolute inset-0" style={{ background: paper, color: s.color, font: `${s.italic ? "italic " : ""}${s.bold ? 700 : 400} ${b.size * S}px/${(e.wrap || e.text.includes("\n") ? e.lead : b.size * 1.2) * S}px ${cssFont(s)}`, whiteSpace: e.wrap ? "pre-wrap" : "pre" }} translate="no">{e.text}</span>}
          </button>
        );
      })}
      {live && typing && <Typing key={live.id} e={live} box={(t) => css(boxOf(live, t), 2)} paper={paper} S={S} onDone={onDone} />}
      {live && !typing && !edits.includes(live) && <span className="pointer-events-none absolute rounded-[3px] outline outline-2 outline-brand-500" style={css(boxOf(live))} onClick={onType} />}
    </div>
  );
}
function Typing({ e, box, paper, S, onDone }: { e: Edit; box: (text: string) => React.CSSProperties; paper: string; S: number; onDone: (t: string | null) => void }) {
  const [t, setT] = useState(e.text), ref = useRef<HTMLTextAreaElement>(null), off = useRef(false);
  const s = e.runs[0][1], b = box(t), lead = (e.wrap || t.includes("\n") ? e.lead : s.size * 1.2) * S;
  useLayoutEffect(() => {
    const el = ref.current!;
    el.style.height = "0px";
    el.style.height = `${Math.max(el.scrollHeight, lead)}px`;
  });
  useLayoutEffect(() => {
    ref.current!.focus({ preventScroll: true });
    ref.current!.select();
  }, []);
  return (
    <textarea
      ref={ref}
      aria-label="Change this text"
      spellCheck={false}
      value={t}
      onChange={(x) => setT(x.target.value)}
      onPointerDown={(x) => x.stopPropagation()}
      onBlur={() => !off.current && onDone(t)}
      onKeyDown={(x) => {
        x.stopPropagation();
        if (x.key === "Escape") ((off.current = true), onDone(null));
        if (x.key === "Enter" && !x.shiftKey) (x.preventDefault(), (off.current = true), onDone(t));
      }}
      className="absolute z-20 m-0 resize-none overflow-hidden rounded-[3px] border-0 p-0 outline outline-2 outline-offset-1 outline-brand-500"
      style={{ ...b, height: undefined, width: e.wrap ? b.width : (b.width as number) + 14 * S, paddingLeft: 2 * S, background: paper, color: s.color, font: `${s.italic ? "italic " : ""}${s.bold ? 700 : 400} ${s.size * S}px ${cssFont(s)}`, lineHeight: `${lead}px`, textAlign: e.align, whiteSpace: e.wrap ? "pre-wrap" : "pre" }}
    />
  );
}

/* ---------- choosing words ---------- */

export function WordLayer({ lines, frame, p, S, color, onPick }: { lines: Line[]; frame: Frame; p: Pg; S: number; color: string; onPick: (r: ReturnType<typeof between>) => void }) {
  const from = useRef<Spot | null>(null), root = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState<ReturnType<typeof between> | null>(null);
  const M = useMemo(() => seenToUser(frame, p.r), [frame, p.r]), m = useMemo(() => invert(M), [M]);
  const at = (e: React.PointerEvent) => spotAt(lines, ...put(M, ...local(e, root.current!, S)));
  return (
    <div
      ref={root}
      data-words
      className="absolute inset-0 z-10 cursor-text touch-none"
      onPointerDown={(e) => {
        const a = at(e);
        if (!a || e.button) return;
        from.current = a;
        e.currentTarget.setPointerCapture(e.pointerId);
        setNow(between(lines, a, a));
      }}
      onPointerMove={(e) => {
        const b = from.current && at(e);
        if (b) setNow(between(lines, from.current!, b));
      }}
      onPointerUp={(e) => {
        const b = from.current && at(e);
        if (b) {
          const r = between(lines, from.current!, b);
          if (r.cuts.length) onPick(r);
        }
        from.current = null;
        setNow(null);
      }}
      onPointerCancel={() => ((from.current = null), setNow(null))}
    >
      {now?.cuts.map((c, i) => {
        const b = stripBox({ ...c, asc: 0.86, desc: 0.24 }, m);
        return <span key={i} className="pointer-events-none absolute" style={{ left: b.x * S, top: b.y * S, width: b.w * S, height: b.h * S, transform: `rotate(${b.deg}deg)`, transformOrigin: "0 0", background: color, opacity: 0.4 }} />;
      })}
    </div>
  );
}
/** Found words, shown on the page. */
export function Boxes({ cuts, on, frame, p, S }: { cuts: { x: number; y: number; ang: number; len: number; size: number }[][]; on: number; frame: Frame; p: Pg; S: number }) {
  const m = invert(seenToUser(frame, p.r));
  return cuts.map((cs, i) => cs.map((c, k) => {
    const b = stripBox({ ...c, asc: 0.86, desc: 0.24 }, m);
    return <span key={`${i}-${k}`} data-found className={cx("pointer-events-none absolute z-10 rounded-[2px] mix-blend-multiply", i === on ? "bg-orange-400" : "bg-yellow-300")} style={{ left: b.x * S, top: b.y * S, width: b.w * S, height: b.h * S, transform: `rotate(${b.deg}deg)`, transformOrigin: "0 0" }} />;
  }));
}

/* ---------- forms ---------- */

export function FormLayer({ ws, vals, p, S, onVal }: { ws: Widget[]; vals?: Record<string, Val>; p: Pg; S: number; onVal: (name: string, v: Val) => void }) {
  const [a, b, c, d, e, f] = turned(p);
  return (
    <div className="pointer-events-none absolute left-0 top-0 z-10 origin-top-left [&>*]:pointer-events-auto" style={{ width: p.w * S, height: p.h * S, transform: `matrix(${a},${b},${c},${d},${e * S},${f * S})` }}>
      {ws.map((w, i) => {
        const v = answer(w, vals), st = { left: w.x * S, top: w.y * S, width: w.w * S, height: w.h * S }, size = Math.min(w.size || (w.lines ? 11 : 12), w.lines ? 99 : w.h * 0.68) * S;
        const cls = "absolute rounded-[2px] border border-sky-500/50 bg-[#eef6ff] px-0.5 text-[#111] outline-none focus:border-sky-600 focus:bg-white focus:ring-2 focus:ring-sky-400/50 disabled:bg-neutral-100 disabled:opacity-70";
        const font = { fontFamily: "Helvetica, Arial, sans-serif", fontSize: size, lineHeight: 1.16 };
        if (w.type === "button" || w.type === "sign") return w.type === "sign" ? <span key={i} className="absolute grid place-items-center rounded border border-dashed border-sky-500/70 bg-sky-100/60 text-[#234] " style={{ ...st, fontSize: Math.min(12, w.h * 0.5) * S }}>Sign here</span> : null;
        if (w.type === "check") return <button key={i} type="button" role="checkbox" aria-checked={v === true} aria-label={w.name} disabled={w.ro} onClick={() => onVal(w.name, v === true ? false : (w.on ?? true))} className={cx(cls, "grid place-items-center !p-0")} style={st}>{v === true && <svg viewBox="0 0 10 10" className="size-full"><path d="M2 5.3 4.2 7.6 8 2.4" fill="none" stroke="#111" strokeWidth="1.3" /></svg>}</button>;
        if (w.type === "radio") return <button key={i} type="button" role="radio" aria-checked={v === w.on} aria-label={`${w.name}: ${w.on}`} disabled={w.ro} onClick={() => onVal(w.name, w.on!)} className={cx(cls, "grid place-items-center !rounded-full !p-0")} style={st}>{v === w.on && <span className="size-1/2 rounded-full bg-[#111]" />}</button>;
        if (w.type === "choice")
          return w.multi ? (
            <select key={i} multiple aria-label={w.name} disabled={w.ro} value={v as string[]} onChange={(x) => onVal(w.name, [...x.target.selectedOptions].map((o) => o.value))} className={cls} style={{ ...st, ...font }}>{w.options!.map((o) => <option key={o.v} value={o.v} translate="no">{o.t}</option>)}</select>
          ) : (
            <select key={i} aria-label={w.name} disabled={w.ro} value={String(v)} onChange={(x) => onVal(w.name, x.target.value)} className={cls} style={{ ...st, ...font }}>
              {!w.options!.some((o) => o.v === v) && <option value={String(v)}>{String(v)}</option>}
              {w.options!.map((o) => <option key={o.v} value={o.v} translate="no">{o.t}</option>)}
            </select>
          );
        return w.lines ? <textarea key={i} aria-label={w.name} disabled={w.ro} maxLength={w.max} value={String(v)} onChange={(x) => onVal(w.name, x.target.value)} className={cx(cls, "resize-none")} style={{ ...st, ...font }} /> : <input key={i} type={w.pw ? "password" : "text"} autoComplete="off" aria-label={w.name} disabled={w.ro} maxLength={w.max} value={String(v)} onChange={(x) => onVal(w.name, x.target.value)} className={cls} style={{ ...st, ...font }} />;
      })}
    </div>
  );
}

/** New boxes to fill in: drag on the page to make one, drag a box to move it. */
export function FieldLayer({ fields, kind, sel, S, size, onSel, onAdd, onSet }: { fields: Field[]; kind: Field["type"] | null; sel: string | null; S: number; size: [number, number]; onSel: (id: string | null) => void; onAdd: (f: Field) => void; onSet: (id: string, q: Partial<Field>, done?: boolean) => void }) {
  const root = useRef<HTMLDivElement>(null), drag = useRef<{ m: "new" | "move" | "size"; at: XY; f?: Field } | null>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const def: Record<Field["type"], XY> = { text: [180, 22], lines: [260, 80], check: [14, 14], list: [160, 22], date: [100, 22] };
  return (
    <div
      ref={root}
      data-fields
      className={cx("absolute inset-0 z-[11] touch-none", kind ? "cursor-crosshair" : "pointer-events-none")}
      onPointerDown={(e) => {
        if (e.target !== e.currentTarget || !kind) return;
        drag.current = { m: "new", at: local(e, root.current!, S) };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        const d = drag.current;
        if (!d) return;
        const q = local(e, root.current!, S);
        if (d.m === "new") setBox({ x: Math.min(q[0], d.at[0]), y: Math.min(q[1], d.at[1]), w: Math.abs(q[0] - d.at[0]), h: Math.abs(q[1] - d.at[1]) });
        else if (d.m === "move") onSet(d.f!.id, { x: Math.max(0, Math.min(size[0] - d.f!.w, d.f!.x + q[0] - d.at[0])), y: Math.max(0, Math.min(size[1] - d.f!.h, d.f!.y + q[1] - d.at[1])) });
        else onSet(d.f!.id, { w: Math.max(10, d.f!.w + q[0] - d.at[0]), h: Math.max(10, d.f!.h + q[1] - d.at[1]) });
      }}
      onPointerUp={(e) => {
        const d = drag.current;
        drag.current = null;
        setBox(null);
        if (d?.m === "new" && kind) {
          const q = local(e, root.current!, S), big = Math.abs(q[0] - d.at[0]) > 8 && Math.abs(q[1] - d.at[1]) > 6, [w, h] = def[kind];
          const b = big && kind !== "check" ? { x: Math.min(q[0], d.at[0]), y: Math.min(q[1], d.at[1]), w: Math.abs(q[0] - d.at[0]), h: Math.abs(q[1] - d.at[1]) } : { x: d.at[0], y: d.at[1] - (kind === "lines" ? 0 : h / 2), w, h };
          onAdd({ id: uid(), type: kind, name: { text: "Text", lines: "Long answer", check: "Tick box", list: "Choice", date: "Date" }[kind], ...b, ...(kind === "list" ? { options: ["First choice", "Second choice"] } : {}) });
        } else if (d) onSet(d.f!.id, {}, true);
      }}
    >
      {box && <span className="pointer-events-none absolute border-2 border-dashed border-brand-500 bg-brand-500/10" style={{ left: box.x * S, top: box.y * S, width: box.w * S, height: box.h * S }} />}
      {fields.map((f) => {
        const grab = (m: "move" | "size") => (e: React.PointerEvent) => (e.stopPropagation(), onSel(f.id), (drag.current = { m, at: local(e, root.current!, S), f }), root.current!.setPointerCapture(e.pointerId));
        return (
          <span key={f.id} data-field className={cx("pointer-events-auto absolute flex cursor-move items-center overflow-visible border bg-[#eef6ff]/90 px-1 text-[#1c3550]", sel === f.id ? "border-2 border-brand-500" : "border-sky-600/70")} style={{ left: f.x * S, top: f.y * S, width: f.w * S, height: f.h * S }} onPointerDown={grab("move")}>
            <span className="pointer-events-none truncate" style={{ fontSize: Math.min(12 * S, f.h * 0.55 * S) }} translate="no">{f.type === "check" ? "✓" : f.name}</span>
            {sel === f.id && <span className="absolute -bottom-2 -right-2 size-3.5 cursor-nwse-resize rounded-full border-2 border-brand-500 bg-white [@media(pointer:coarse)]:size-5" onPointerDown={grab("size")} />}
          </span>
        );
      })}
    </div>
  );
}

/* ---------- notes ---------- */

export function NoteLayer({ notes, sel, S, size, active, onSel, onText, onMove, onDel }: { notes: Note[]; sel: string | null; S: number; size: [number, number]; active: boolean; onSel: (id: string | null) => void; onText: (id: string, t: string) => void; onMove: (id: string, x: number, y: number) => void; onDel: (id: string) => void }) {
  const root = useRef<HTMLDivElement>(null), drag = useRef<{ id: string; at: XY; from: XY; moved: boolean } | null>(null);
  return (
    <div ref={root} className="pointer-events-none absolute inset-0 z-[12]">
      {notes.map((n) => (
        <div key={n.id} className="absolute" style={{ left: n.x * S, top: n.y * S }}>
          <button
            type="button"
            data-note
            aria-label={`Comment: ${n.text.slice(0, 60) || "empty"}`}
            className={cx("absolute grid size-6 -translate-x-1/2 -translate-y-1/2 touch-none place-items-center rounded-md border border-[#a98300] bg-[#ffd23f] text-[#4d3b00] shadow-sm", active && "pointer-events-auto")}
            onPointerDown={(e) => (e.stopPropagation(), (drag.current = { id: n.id, at: [e.clientX, e.clientY], from: [n.x, n.y], moved: false }), e.currentTarget.setPointerCapture(e.pointerId))}
            onPointerMove={(e) => {
              const d = drag.current;
              if (!d || (!d.moved && Math.hypot(e.clientX - d.at[0], e.clientY - d.at[1]) < 4)) return;
              d.moved = true;
              onMove(n.id, Math.max(0, Math.min(size[0], d.from[0] + (e.clientX - d.at[0]) / S)), Math.max(0, Math.min(size[1], d.from[1] + (e.clientY - d.at[1]) / S)));
            }}
            onPointerUp={() => (drag.current?.moved || onSel(sel === n.id ? null : n.id), (drag.current = null))}
          >
            <MessageSquare className="size-3.5" />
          </button>
          {sel === n.id && active && (
            <div className="pointer-events-auto absolute w-56 rounded-xl border border-line bg-[var(--glass-strong)] p-2 shadow-lg" style={{ left: n.x * S > size[0] * S - 250 ? -236 : 18, top: n.y * S > size[1] * S - 150 ? -120 : 0 }} onPointerDown={(e) => e.stopPropagation()}>
              <textarea autoFocus aria-label="Comment" value={n.text} onChange={(e) => onText(n.id, e.target.value)} onKeyDown={(e) => e.key === "Escape" && onSel(null)} rows={3} placeholder="Write a comment" className="w-full resize-none rounded-lg bg-transparent p-1 text-sm text-fg outline-none" />
              <div className="flex justify-between">
                <button type="button" aria-label="Delete comment" onClick={() => onDel(n.id)} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-surface hover:text-fg"><Trash2 className="size-4" /></button>
                <button type="button" onClick={() => onSel(null)} className="rounded-lg px-2.5 text-sm font-medium text-fg hover:bg-surface">Done</button>
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
