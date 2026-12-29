"use client";

// Small pieces the Study Room screens share.
import { Check, ChevronDown, Pencil, Quote, Sparkles, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, Input, cx, inputCls } from "@/components/ui";
import type { Kind } from "./make";
import type { Card, Subject } from "./store";

export const KINDS: Record<Kind, string> = { meaning: "Meaning", name: "Name", list: "List", why: "Reason", who: "Who and when", gap: "Fill the gap", formula: "Formula", own: "Card" };
export const Box = ({ title, action, children, className }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string }) => (
  <section className={cx("glass min-w-0 rounded-3xl p-4 sm:p-5", className)}>
    {(title || action) && (
      <div className="mb-3 flex min-h-8 flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-semibold">{title}</h2>
        {action}
      </div>
    )}
    {children}
  </section>
);
export const Dot = ({ c, className }: { c: string; className?: string }) => <i aria-hidden className={cx("inline-block size-2.5 shrink-0 rounded-full", className)} style={{ background: c }} />;

export function Area({ value, onChange, label, min = 2, className, ...p }: { value: string; onChange: (v: string) => void; label: string; min?: number } & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "onChange" | "value">) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const e = ref.current!;
    e.style.height = "auto";
    e.style.height = `${Math.min(e.scrollHeight + 2, innerHeight * 0.6)}px`;
  }, [value]);
  return <textarea ref={ref} aria-label={label} rows={min} dir="auto" value={value} onChange={(e) => onChange(e.target.value)} className={cx(inputCls, "h-auto resize-none py-2 leading-relaxed", className)} {...p} />;
}

/** The line a card came from, with its neighbours. */
export function Source({ s, c, open: first = false, onNote }: { s: Subject; c: Card; open?: boolean; onNote?: (note: string, line: string) => void }) {
  const [open, setOpen] = useState(first);
  if (!c.src) return null;
  const n = s.notes.find((x) => x.id === c.src!.note), i = n?.lines.indexOf(c.src.line) ?? -1;
  return (
    <div className="text-left text-sm">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="inline-flex items-center gap-1.5 rounded-lg py-1 text-muted hover:text-fg">
        <Quote className="size-3.5" /> Where this came from <ChevronDown className={cx("size-3.5 transition-transform", open && "rotate-180")} />
      </button>
      {open && (
        <div className="mt-1 rounded-xl border border-line bg-surface p-3 leading-relaxed" dir="auto">
          <div className="mb-1 text-xs font-medium text-muted">{n ? n.title : "These notes were deleted"}{n && i < 0 && " · this line has changed since"}</div>
          {i > 0 && <span className="text-muted"><span translate="no">{n!.lines[i - 1]}</span> </span>}
          <mark className="rounded bg-brand-500/22 px-0.5 text-fg [box-decoration-break:clone]" translate="no">{c.src.line}</mark>
          {n && i >= 0 && n.lines[i + 1] && <span className="text-muted"> <span translate="no">{n.lines[i + 1]}</span></span>}
          {n && onNote && <button type="button" onClick={() => onNote(n.id, c.src!.line)} className="ml-2 font-medium text-brand-700 underline-offset-2 hover:underline dark:text-brand-300">Open notes</button>}
        </div>
      )}
    </div>
  );
}

export function CardEditor({ q: q0, a: a0, about: b0, onSave, onClose, save = "Save", children }: { q: string; a: string; about?: string; onSave: (v: { q: string; a: string; about?: string }) => void; onClose: () => void; save?: string; children?: React.ReactNode }) {
  const [q, setQ] = useState(q0), [a, setA] = useState(a0), [about, setAbout] = useState(b0 ?? "");
  const ok = q.trim() && a.trim(), done = () => ok && onSave({ q: q.trim(), a: a.trim(), about: about.trim() || undefined });
  return (
    <form
      onSubmit={(e) => (e.preventDefault(), done())}
      onKeyDown={(e) => (e.key === "Escape" ? (e.stopPropagation(), onClose()) : e.key === "Enter" && (e.ctrlKey || e.metaKey) && (e.preventDefault(), done()))}
      className="space-y-2.5 text-left"
    >
      <label className="block space-y-1 text-[13px] font-medium">Question<Area autoFocus label="Question" value={q} onChange={setQ} /></label>
      <label className="block space-y-1 text-[13px] font-medium">Answer<Area label="Answer" value={a} onChange={setA} /></label>
      <label className="block space-y-1 text-[13px] font-medium">Topic, if it helps<Input dir="auto" aria-label="Topic" value={about} onChange={(e) => setAbout(e.target.value)} /></label>
      {children}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" size="sm" variant="primary" disabled={!ok}><Check className="size-3.5" /> {save}</Button>
        <Button type="button" size="sm" onClick={onClose}><X className="size-3.5" /> Cancel</Button>
      </div>
    </form>
  );
}
export const Made = ({ c, onOk }: { c: Pick<Card, "made">; onOk?: () => void }) =>
  c.made ? (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      {c.made === "ai" ? <Sparkles className="size-3" /> : <Pencil className="size-3" />} {c.made === "ai" ? "Written by AI, not checked" : "Made from your notes, not checked"}
      {onOk && <button type="button" onClick={onOk} className="rounded-md border border-line bg-surface px-1.5 py-0.5 font-medium text-fg hover:bg-[var(--line)]">Looks right</button>}
    </span>
  ) : null;
export const Empty = ({ children, action }: { children: React.ReactNode; action?: React.ReactNode }) => (
  <div className="grid place-items-center gap-4 px-4 py-12 text-center text-[15px] text-muted">
    <p className="max-w-sm">{children}</p>
    {action}
  </div>
);
/** Bold gap in "fill the gap" questions. */
export const Ask = ({ q }: { q: string }) => <span translate="no">{q.split("_____").flatMap((x, i) => (i ? [<span key={i} className="mx-1 inline-block w-16 translate-y-[-2px] border-b-2 border-brand-500" aria-label="blank" />, x] : [x]))}</span>;
