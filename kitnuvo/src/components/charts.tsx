"use client";

import { motion } from "motion/react";
import { useState } from "react";
import { ease } from "@/lib/motion";

export const inr = (n: number, compact = false) =>
  compact
    ? n >= 1e7
      ? `₹${(n / 1e7).toFixed(2)} Cr`
      : n >= 1e5
        ? `₹${(n / 1e5).toFixed(2)} L`
        : `₹${Math.round(n).toLocaleString("en-IN")}`
    : `₹${Math.round(n).toLocaleString("en-IN")}`;

export type Slice = { label: string; value: number; color: string };

export function Donut({ data, center, sub }: { data: Slice[]; center: string; sub: string }) {
  const total = data.reduce((s, d) => s + Math.max(0, d.value), 0) || 1;
  const R = 70,
    C = 2 * Math.PI * R;
  let acc = 0;
  return (
    <div className="flex flex-col items-center gap-4 sm:flex-row sm:gap-6">
      <div className="relative size-48 shrink-0">
        <svg viewBox="0 0 180 180" className="size-full -rotate-90">
          <circle cx="90" cy="90" r={R} fill="none" stroke="var(--line)" strokeWidth="22" />
          {data.map((d) => {
            const frac = Math.max(0, d.value) / total;
            const off = acc;
            acc += frac;
            return (
              <motion.circle
                key={d.label}
                cx="90"
                cy="90"
                r={R}
                fill="none"
                stroke={d.color}
                strokeWidth="22"
                strokeLinecap="butt"
                initial={false}
                animate={{ strokeDasharray: `${frac * C} ${C}`, strokeDashoffset: -off * C }}
                transition={{ duration: 0.5, ease }}
              />
            );
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
          <motion.div key={center} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="tabular font-display text-xl font-bold">
            {center}
          </motion.div>
          <div className="text-xs text-muted">{sub}</div>
        </div>
      </div>
      <ul className="w-full space-y-2">
        {data.map((d) => (
          <li key={d.label} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2">
              <span className="size-2.5 rounded-full" style={{ background: d.color }} />
              {d.label}
            </span>
            <span className="tabular font-medium">
              {inr(d.value)} <span className="text-xs text-muted">({Math.round((Math.max(0, d.value) / total) * 100)}%)</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Stacked bars over time (e.g. invested vs returns per year). */
export function StackBars({ labels, series, height = 200 }: { labels: string[]; series: { name: string; color: string; values: number[] }[]; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const totals = labels.map((_, i) => series.reduce((s, x) => s + Math.max(0, x.values[i] ?? 0), 0));
  const max = Math.max(1, ...totals);
  const n = labels.length;
  const show = n > 16 ? Math.ceil(n / 8) : 1;
  return (
    <div className="relative">
      <div className="flex items-end gap-[3px]" style={{ height }} onMouseLeave={() => setHover(null)}>
        {labels.map((l, i) => {
          let below = 0;
          return (
            <div key={l} className="relative flex h-full flex-1 flex-col-reverse" onMouseEnter={() => setHover(i)}>
              {series.map((s) => {
                const v = Math.max(0, s.values[i] ?? 0);
                const h = (v / max) * 100;
                below += h;
                return (
                  <motion.div
                    key={s.name}
                    initial={{ height: 0 }}
                    animate={{ height: `${h}%` }}
                    transition={{ duration: 0.45, ease, delay: i * 0.012 }}
                    className="w-full first:rounded-b-[3px] last:rounded-t-[4px]"
                    style={{ background: s.color, opacity: hover === null || hover === i ? 1 : 0.45 }}
                  />
                );
              })}
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-[3px] text-[10px] text-muted">
        {labels.map((l, i) => (
          <div key={l} className="flex-1 text-center tabular">
            {i % show === 0 ? l : ""}
          </div>
        ))}
      </div>
      {hover !== null && (
        <div className="glass-strong pointer-events-none absolute left-1/2 top-0 -translate-x-1/2 rounded-xl px-3 py-2 text-xs">
          <div className="mb-1 font-semibold">{labels[hover]}</div>
          {series.map((s) => (
            <div key={s.name} className="flex items-center gap-2">
              <span className="size-2 rounded-full" style={{ background: s.color }} />
              {s.name}: <span className="tabular font-medium">{inr(s.values[hover] ?? 0, true)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="mt-3 flex flex-wrap gap-4 text-xs text-muted">
        {series.map((s) => (
          <span key={s.name} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-sm" style={{ background: s.color }} />
            {s.name}
          </span>
        ))}
      </div>
    </div>
  );
}

/** Two horizontal bars to compare, e.g. old vs new tax regime. */
export function CompareBars({ items }: { items: { label: string; value: number; color: string; note?: string }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="space-y-3">
      {items.map((it) => (
        <div key={it.label}>
          <div className="mb-1 flex justify-between text-sm">
            <span>{it.label}</span>
            <span className="tabular font-semibold">{inr(it.value)}</span>
          </div>
          <div className="h-3 overflow-hidden rounded-full bg-surface">
            <motion.div className="h-full rounded-full" style={{ background: it.color }} initial={{ width: 0 }} animate={{ width: `${(it.value / max) * 100}%` }} transition={{ duration: 0.5, ease }} />
          </div>
          {it.note && <div className="mt-1 text-xs text-muted">{it.note}</div>}
        </div>
      ))}
    </div>
  );
}

export const CHART = { a: "#4f8a5b", b: "#8fb996", c: "#c9d77a", d: "#f472b6", e: "#fbbf24" };
