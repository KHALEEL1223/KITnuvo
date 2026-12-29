"use client";

// Small parts shared by the spreadsheet screens.
import { AnimatePresence, motion } from "motion/react";
import { X, type LucideIcon } from "lucide-react";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui";
import { dur, ease } from "@/lib/motion";

export const card = "rounded-2xl border border-[var(--line-strong)] bg-[var(--card)] shadow-lg";
export function Icon({ icon: I, label, on, className, ...p }: { icon: LucideIcon; label: string; on?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" title={label} aria-label={label} aria-pressed={on} onPointerDown={(e) => e.preventDefault()} {...p} className={cx("grid size-9 shrink-0 place-items-center rounded-lg transition-colors disabled:opacity-35", on ? "bg-brand-500/22" : "hover:bg-surface", className)}><I className="size-[18px]" /></button>;
}
export const Rule = () => <i className="mx-1 h-6 w-px shrink-0 bg-[var(--line-strong)]" />;
/** A list or little form at a point on the screen. It closes on Escape or a press anywhere else. */
export function Float({ at, onClose, children, width = 230, className }: { at: { x: number; y: number; top?: number }; onClose: () => void; children: React.ReactNode; width?: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null), [pos, setPos] = useState<React.CSSProperties>({ visibility: "hidden", left: 0, top: 0 }), shut = useRef(onClose);
  shut.current = onClose;
  useEffect(() => {
    const el = ref.current!, h = el.scrollHeight, w = Math.min(width, innerWidth - 16), below = innerHeight - at.y - 12, above = (at.top ?? at.y) - 12, up = h > below && above > below;
    setPos({ left: Math.max(8, Math.min(innerWidth - w - 8, at.x)), width: w, ...(up ? { bottom: innerHeight - (at.top ?? at.y) + 4, maxHeight: above } : { top: at.y, maxHeight: Math.max(180, below) }) });
    const f = (e: PointerEvent) => !el.contains(e.target as Node) && shut.current(), k = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[data-menu]") && (e.stopPropagation(), e.preventDefault(), shut.current());
    const t = setTimeout(() => document.addEventListener("pointerdown", f, true));
    document.addEventListener("keydown", k, true);
    return () => { clearTimeout(t); document.removeEventListener("pointerdown", f, true); document.removeEventListener("keydown", k, true); };
  }, [at.x, at.y, at.top, width]);
  return createPortal(<motion.div ref={ref} data-float initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: dur.fast, ease }} className={cx(card, "fixed z-[70] overflow-y-auto overscroll-contain p-1.5 text-sm text-fg", className)} style={pos}>{children}</motion.div>, document.body);
}
export function Pop({ label, face, children, width, disabled }: { label: string; face: React.ReactNode; children: (close: () => void) => React.ReactNode; width?: number; disabled?: boolean }) {
  const [at, setAt] = useState<{ x: number; y: number; top: number } | null>(null), ref = useRef<HTMLButtonElement>(null), was = useRef(0);
  return (
    <>
      <button ref={ref} type="button" title={label} aria-label={label} aria-expanded={!!at} disabled={disabled} onPointerDown={(e) => { e.preventDefault(); was.current = at ? 1 : 0; }} onClick={() => { if (was.current) { was.current = 0; setAt(null); return; } const r = ref.current!.getBoundingClientRect(); setAt({ x: r.left, y: r.bottom + 6, top: r.top - 6 }); }} className={cx("flex h-9 min-w-9 shrink-0 items-center justify-center gap-1.5 rounded-lg px-1.5 text-sm transition-colors disabled:opacity-35", at ? "bg-brand-500/22" : "hover:bg-surface")}>{face}</button>
      {at && <Float at={at} width={width} onClose={() => setAt(null)}>{children(() => setAt(null))}</Float>}
    </>
  );
}
export function Item({ icon: I, children, keys, danger, on, ...p }: { icon?: LucideIcon; keys?: string; danger?: boolean; on?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...p} className={cx("flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left disabled:opacity-40", on ? "bg-brand-500/18" : "hover:bg-surface", danger && "text-[var(--bad)]")}>{I && <I className="size-4 shrink-0 opacity-70" />}<span className="min-w-0 flex-1">{children}</span>{keys && <kbd className="shrink-0 font-sans text-[12px] text-muted">{keys}</kbd>}</button>;
}
export const Line = () => <hr className="my-1.5 border-line" />;
/** The panel on the right, or at the bottom of a phone. */
export function Panel({ title, onClose, children, foot }: { title: string; onClose: () => void; children: React.ReactNode; foot?: React.ReactNode }) {
  return (
    <motion.aside role="dialog" aria-label={title} data-panel initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.base, ease }} onKeyDown={(e) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } }} className="z-30 flex shrink-0 flex-col border-line bg-[var(--card)] max-md:absolute max-md:inset-x-0 max-md:bottom-0 max-md:max-h-[72%] max-md:rounded-t-2xl max-md:border-t max-md:shadow-[0_-8px_30px_-12px_rgb(0_0_0/0.35)] md:w-80 md:border-l">
      <div className="flex items-center justify-between border-b border-line py-1.5 pl-4 pr-1.5"><h2 className="font-display text-lg font-semibold">{title}</h2><Icon icon={X} label="Close" onClick={onClose} /></div>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4">{children}</div>
      {foot && <div className="flex flex-wrap gap-2 border-t border-line p-3">{foot}</div>}
    </motion.aside>
  );
}
export { AnimatePresence };
export const field = "h-9 w-full rounded-lg border border-line bg-[var(--card)] px-2 text-sm text-fg outline-none focus:border-brand-400";
export const Field = ({ label, children }: { label: string; children: React.ReactNode }) => <label className="block text-[13px]"><span className="mb-1 block">{label}</span>{children}</label>;
export const Tick = ({ on, set, children }: { on: boolean; set: (v: boolean) => void; children: React.ReactNode }) => <label className="flex cursor-pointer items-center gap-2.5 text-sm"><input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} className="size-4 accent-[var(--btn)]" />{children}</label>;
