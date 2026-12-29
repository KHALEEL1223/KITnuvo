"use client";

import { motion } from "motion/react";
import { ArrowRight, Check } from "lucide-react";
import { formatBytes } from "@/lib/helpers";
import { dur, ease } from "@/lib/motion";

/** The calm “done” moment: what went in, what came out, and what was gained. */
export function Gain({ from, to, label }: { from: number; to: number; label?: string }) {
  const k = Math.max(0.02, to / from), pct = Math.round((1 - to / from) * 100);
  return (
    <motion.div data-gain initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.slow, ease }} className="rounded-2xl border border-line bg-surface px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <span className="grid size-5 place-items-center rounded-full bg-[var(--ok)] text-[var(--card)]"><Check className="size-3.5" strokeWidth={3} /></span>
        <span className="tabular text-sm text-muted">{formatBytes(from)}</span>
        <ArrowRight className="size-3.5 text-muted" />
        <span className="tabular font-display text-lg font-bold leading-none">{formatBytes(to)}</span>
        <span className="tabular ml-auto text-sm font-semibold text-[var(--ok)]">{pct >= 1 ? `${pct}% smaller` : "Slightly smaller"}</span>
      </div>
      <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-[var(--line)]" aria-hidden>
        <motion.div className="h-full origin-left rounded-full bg-[var(--ok)]" initial={{ scaleX: 1 }} animate={{ scaleX: k }} transition={{ duration: 0.6, ease, delay: 0.1 }} />
      </div>
      {label && <p className="mt-2 text-xs text-muted">{label}</p>}
    </motion.div>
  );
}

/** Total size change, when the same number of files came back smaller. */
export function gainOf(before: { blob: Blob }[], after: { blob: Blob }[]): [number, number] | null {
  const a = before.reduce((n, f) => n + f.blob.size, 0), b = after.reduce((n, f) => n + f.blob.size, 0);
  return before.length && before.length === after.length && b > 0 && b < a * 0.97 ? [a, b] : null;
}
