"use client";

import { AnimatePresence, motion } from "motion/react";
import { CalendarDays, Calculator, Check, ChevronLeft, ChevronRight, Clock, FolderOpen, GripVertical, Hand, Layers, LayoutGrid, ListTodo, Maximize2, Pencil, Pin, Plus, RotateCcw, Sparkles, StickyNote, Timer, Trash2, Workflow, X, History, Hourglass } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { KINDS, MAX_H, board, changeBoard, moveWidget, newWidget, setData, sizeWidget, starter, type Widget, type WidgetType } from "@/lib/board";
import { setLook } from "@/lib/look";
import { dur, ease } from "@/lib/motion";
import { TOOLKITS } from "@/tools";
import { HomeSwitch } from "./home-switch";
import { Button, cx } from "./ui";
import { TINTS, WidgetBody, openAll } from "./widgets";

const ICON: Record<WidgetType, typeof Pin> = { hello: Hand, ask: Sparkles, drop: FolderOpen, tools: Pin, kit: LayoutGrid, recent: History, shelf: Layers, note: StickyNote, todo: ListTodo, timer: Timer, calc: Calculator, clock: Clock, month: CalendarDays, days: Hourglass, flows: Workflow };
const ROW = 58, GAP = 14;
const titleOf = (w: Widget) => (w.type === "kit" ? (TOOLKITS.find((k) => k.id === w.data.kit)?.name ?? "Toolkit") : w.type === "note" || w.type === "timer" ? w.data.name || KINDS[w.type].name : KINDS[w.type].name);
/** Widgets that look better without a title above them. */
const BARE = new Set<WidgetType>(["hello", "clock", "days", "month"]);

function Tile({ w, i, n, edit, cols, held, onGrab, onSize, say }: { w: Widget; i: number; n: number; edit: boolean; cols: number; held: boolean; onGrab: (e: React.PointerEvent, id: string) => void; onSize: (e: React.PointerEvent, w: Widget) => void; say: (s: string) => void }) {
  const k = KINDS[w.type], Icon = ICON[w.type], name = titleOf(w);
  const span = cols === 12 ? w.w : cols === 6 ? Math.max(2, Math.min(6, Math.ceil(w.w / 2))) : w.w <= 3 ? 2 : 4;
  const tint = TINTS[w.data.tint ?? ""] ?? "";
  const move = (d: number) => {
    const to = Math.max(0, Math.min(n - 1, i + d));
    moveWidget(w.id, to);
    say(`${name} moved to place ${to + 1} of ${n}`);
  };
  const size = (dw: number, dh: number) => {
    sizeWidget(w.id, w.w + dw, w.h + dh);
    const now = board.get().find((x) => x.id === w.id);
    if (now) say(`${name} is ${now.w} wide and ${now.h} tall`);
  };
  const remove = () => changeBoard(board.get().filter((x) => x.id !== w.id), `${name} removed`);
  const btn = "grid size-7 place-items-center rounded-lg text-muted hover:bg-[var(--line)] hover:text-fg disabled:opacity-30";
  const title = openAll(w.type);
  return (
    <motion.section
      layout
      transition={{ layout: { duration: dur.slow, ease }, duration: dur.base, ease }}
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: held ? 0.35 : 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.97 }}
      data-widget={w.id}
      aria-label={name}
      tabIndex={edit ? 0 : undefined}
      onKeyDown={(e) => {
        if (!edit || e.target !== e.currentTarget) return;
        const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
        if (d) {
          e.preventDefault();
          if (e.shiftKey) size(d[0], d[1]);
          else move(d[0] + d[1]);
        } else if (e.key === "Delete" || e.key === "Backspace") (e.preventDefault(), remove());
      }}
      style={{ gridColumn: `span ${span}`, gridRow: `span ${w.h}`, ...(tint && { background: `color-mix(in oklab, ${tint} 16%, var(--card))`, borderColor: `color-mix(in oklab, ${tint} 45%, transparent)` }) }}
      className={cx("@container group/tile relative flex min-h-0 min-w-0 flex-col rounded-3xl outline-none transition-[border-color,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-brand-400", w.type === "hello" && !edit ? "" : "border bg-[var(--card)] p-3.5", edit ? "border-dashed border-[var(--line-strong)]" : "border-line")}
    >
      {edit ? (
        <div className="mb-2 flex items-center gap-0.5">
          <button onPointerDown={(e) => onGrab(e, w.id)} aria-label={`Drag ${name}`} title="Drag to move" className={cx(btn, "cursor-grab touch-none active:cursor-grabbing")}><GripVertical className="size-4" /></button>
          {w.type === "note" || w.type === "timer" ? (
            <input value={w.data.name ?? ""} maxLength={80} onChange={(e) => setData(w.id, { name: e.target.value })} placeholder={KINDS[w.type].name} aria-label="Title" className="min-w-0 flex-1 rounded-lg bg-surface px-2 py-1 text-[13px] font-semibold outline-none focus:ring-1 focus:ring-brand-400" />
          ) : (
            <span onPointerDown={(e) => e.pointerType === "mouse" && onGrab(e, w.id)} className="min-w-0 flex-1 cursor-grab select-none truncate px-1 text-[13px] font-semibold">{name}</span>
          )}
          <button disabled={i === 0} onClick={() => move(-1)} aria-label={`Move ${name} back`} title="Move back" className={btn}><ChevronLeft className="size-4" /></button>
          <button disabled={i === n - 1} onClick={() => move(1)} aria-label={`Move ${name} forward`} title="Move forward" className={btn}><ChevronRight className="size-4" /></button>
          <button onClick={remove} aria-label={`Remove ${name}`} title="Remove" className={cx(btn, "hover:!text-[var(--bad)]")}><Trash2 className="size-3.5" /></button>
        </div>
      ) : (
        !BARE.has(w.type) && (
          <div className="mb-2 flex items-center gap-2 text-[13px] font-semibold">
            <Icon className="size-4 text-brand-500" />
            <span className="min-w-0 flex-1 truncate">{name}</span>
            {title && <button onClick={title} aria-label={`Open ${name}`} className="rounded-lg p-1 text-muted opacity-0 transition hover:text-fg focus:opacity-100 group-hover/tile:opacity-100"><Maximize2 className="size-3.5" /></button>}
          </div>
        )
      )}
      <div className={cx("min-h-0 flex-1", edit && w.type === "hello" && "overflow-hidden [&_h1]:!text-xl [&_.font-display]:!text-xl")}><WidgetBody w={w} edit={edit} /></div>
      {edit && (
        <div className="mt-2 flex items-center gap-1 pr-6">
          {w.type === "note" && Object.entries(TINTS).map(([t, c]) => <button key={t} onClick={() => setData(w.id, { tint: t })} aria-label={`${t} note`} aria-pressed={(w.data.tint ?? "plain") === t} className="size-5 rounded-full border border-[var(--line-strong)] aria-pressed:ring-2 aria-pressed:ring-brand-400" style={{ background: c || "var(--card)" }} />)}
          <span className="ml-auto flex items-center gap-0.5 text-[11px] text-muted" title="Shift + arrow keys also resize">
            <button className={btn} disabled={w.w <= k.minW} onClick={() => size(-1, 0)} aria-label={`Make ${name} narrower`}>–</button>
            <span className="tabular">{w.w}×{w.h}</span>
            <button className={btn} disabled={w.w >= 12} onClick={() => size(1, 0)} aria-label={`Make ${name} wider`}>+</button>
            <button className={btn} disabled={w.h <= k.minH} onClick={() => size(0, -1)} aria-label={`Make ${name} shorter`}>↑</button>
            <button className={btn} disabled={w.h >= MAX_H} onClick={() => size(0, 1)} aria-label={`Make ${name} taller`}>↓</button>
          </span>
        </div>
      )}
      {edit && (
        <span onPointerDown={(e) => onSize(e, w)} aria-hidden title="Drag to resize" className="absolute bottom-0 right-0 size-8 cursor-nwse-resize touch-none">
          <svg viewBox="0 0 20 20" className="absolute bottom-2 right-2 size-4 text-muted"><path d="M18 8v4a6 6 0 01-6 6H8" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" /></svg>
        </span>
      )}
    </motion.section>
  );
}

function AddSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const list = board.use();
  useEffect(() => {
    if (!open) return;
    const f = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.base }} onClick={onClose} className="fixed inset-0 z-[70] grid place-items-end bg-black/30 sm:place-items-center sm:p-4">
          <motion.div role="dialog" aria-label="Add a widget" initial={{ y: 14 }} animate={{ y: 0 }} exit={{ y: 10 }} transition={{ duration: dur.slow, ease }} onClick={(e) => e.stopPropagation()} className="max-h-[82dvh] w-full overflow-y-auto scroll-thin rounded-t-3xl border border-[var(--line-strong)] bg-[var(--raise)] p-5 sm:max-w-2xl sm:rounded-3xl">
            <div className="mb-3 flex items-center justify-between"><h2 className="font-display text-lg font-semibold">Add a widget</h2><button autoFocus onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-muted hover:bg-surface"><X className="size-5" /></button></div>
            <div className="grid gap-2 sm:grid-cols-2">
              {(Object.keys(KINDS) as WidgetType[]).map((t) => {
                const I = ICON[t], n = list.filter((w) => w.type === t).length;
                return (
                  <button key={t} onClick={() => (board.set((l) => (l.length < 60 ? [...l, newWidget(t)] : l)), onClose(), setTimeout(() => window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }), 250))} className="flex items-center gap-3 rounded-2xl border border-line p-3 text-left transition hover:border-brand-400 hover:bg-brand-500/8">
                    <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand-500/14 text-brand-600 dark:text-brand-300"><I className="size-5" /></span>
                    <span className="min-w-0 flex-1"><span className="block text-[14.5px] font-semibold">{KINDS[t].name}</span><span className="block text-[12.5px] text-muted">{KINDS[t].blurb}</span></span>
                    {n > 0 && <span className="text-[11px] text-muted">{n} on board</span>}
                  </button>
                );
              })}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Dashboard() {
  const list = board.use();
  const [edit, setEdit] = useState(false);
  const [add, setAdd] = useState(false);
  const [held, setHeld] = useState<string | null>(null);
  const [said, say] = useState("");
  const [cols, setCols] = useState(12);
  const grid = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = grid.current!;
    const ro = new ResizeObserver(() => setCols(el.clientWidth >= 900 ? 12 : el.clientWidth >= 560 ? 6 : 4));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const grab = useCallback((e: React.PointerEvent, id: string) => {
    if (e.button) return;
    e.preventDefault();
    const el = grid.current!.querySelector<HTMLElement>(`[data-widget="${CSS.escape(id)}"]`)!;
    const r = el.getBoundingClientRect(), ox = e.clientX - r.left, oy = e.clientY - r.top;
    const copy = el.cloneNode(true) as HTMLElement;
    copy.removeAttribute("data-widget");
    copy.setAttribute("aria-hidden", "true");
    Object.assign(copy.style, { position: "fixed", left: "0", top: "0", width: `${el.offsetWidth}px`, height: `${el.offsetHeight}px`, margin: "0", zIndex: "90", pointerEvents: "none", opacity: "0.96", boxShadow: "0 24px 50px -20px rgb(0 0 0 / .45)", transform: `translate(${r.left}px, ${r.top}px)` });
    document.body.append(copy);
    setHeld(id);
    let x = e.clientX, y = e.clientY, over = "", at = 0, raf = 0;
    const step = () => {
      copy.style.transform = `translate(${x - ox}px, ${y - oy}px) scale(1.01)`;
      // Near the top or bottom edge the page scrolls along.
      const pull = y < 80 ? y - 80 : y > innerHeight - 80 ? y - innerHeight + 80 : 0;
      if (pull) window.scrollBy(0, pull / 5);
      const t = document.elementsFromPoint(x, y).map((n) => n.closest<HTMLElement>("[data-widget]")).find(Boolean)?.dataset.widget ?? "";
      if (t === id) over = "";
      // Let the others settle before moving anything again.
      else if (t && t !== over && performance.now() - at > 260) {
        over = t;
        at = performance.now();
        moveWidget(id, board.get().findIndex((w) => w.id === t));
      } else if (!t) over = "";
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const move = (m: PointerEvent) => ((x = m.clientX), (y = m.clientY));
    const end = () => {
      cancelAnimationFrame(raf);
      copy.remove();
      setHeld(null);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }, []);

  const size = useCallback((e: React.PointerEvent, w: Widget) => {
    if (e.button) return;
    e.preventDefault();
    const c = grid.current!, el = c.querySelector<HTMLElement>(`[data-widget="${CSS.escape(w.id)}"]`)!;
    const r = el.getBoundingClientRect(), zoom = r.width / el.offsetWidth || 1;
    const unit = ((c.clientWidth + GAP) / 12) * zoom, row = (ROW + GAP) * zoom;
    const move = (m: PointerEvent) => sizeWidget(w.id, Math.round((m.clientX - r.left + GAP) / unit), Math.round((m.clientY - r.top + GAP) / row));
    const end = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", end);
      window.removeEventListener("pointercancel", end);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", end);
    window.addEventListener("pointercancel", end);
  }, []);

  const close = useCallback(() => setAdd(false), []);
  useEffect(() => {
    if (!edit) return;
    const f = (e: KeyboardEvent) => e.key === "Escape" && !add && setEdit(false);
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, [edit, add]);

  return (
    <div data-board>
      <div className={cx("z-20 mb-4 flex flex-wrap items-center gap-2 transition-colors", edit && "sticky top-16 rounded-2xl border border-line bg-[var(--raise)] p-2 pl-4 shadow-lg lg:top-4")}>
        {edit ? <span className="min-w-32 flex-1 text-sm font-medium">Drag to move, pull a corner to resize</span> : <span className="flex-1"><HomeSwitch /></span>}
        {edit && <Button size="sm" variant="ghost" onClick={() => changeBoard(starter(), "Dashboard reset")}><RotateCcw className="size-3.5" /> Reset</Button>}
        {edit && <Button size="sm" variant="soft" onClick={() => setAdd(true)}><Plus className="size-4" /> Add widget</Button>}
        <Button size="sm" variant={edit ? "primary" : "soft"} onClick={() => setEdit(!edit)}>{edit ? <><Check className="size-4" /> Done</> : <><Pencil className="size-3.5" /> Edit</>}</Button>
      </div>
      <div ref={grid} className={cx("grid grid-flow-row-dense", edit && "select-none")} style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, gridAutoRows: ROW, gap: GAP }}>
        <AnimatePresence mode="popLayout" initial={false}>
          {list.map((w, i) => <Tile key={w.id} w={w} i={i} n={list.length} edit={edit} cols={cols} held={held === w.id} onGrab={grab} onSize={size} say={say} />)}
        </AnimatePresence>
      </div>
      {!list.length && (
        <div className="grid place-items-center gap-3 rounded-3xl border-2 border-dashed border-line py-20 text-center">
          <p className="font-display text-lg font-semibold">An empty board</p>
          <div className="flex gap-2"><Button variant="primary" onClick={() => (setEdit(true), setAdd(true))}><Plus className="size-4" /> Add a widget</Button><Button variant="soft" onClick={() => board.set(starter())}>Use the starter board</Button></div>
        </div>
      )}
      <p className="sr-only" aria-live="polite">{said}</p>
      <p className="mt-10 text-center text-xs text-muted">Saved on this device only · <button className="underline decoration-dotted underline-offset-4 hover:text-fg" onClick={() => setLook({ home: "site" })}>Back to the Kitnuvo home page</button></p>
      <AddSheet open={add} onClose={close} />
    </div>
  );
}
