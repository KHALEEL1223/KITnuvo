"use client";

import { motion } from "motion/react";
import { Check, ChevronDown, Copy } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { dur, ease } from "@/lib/motion";

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");

export function Button({
  variant = "ghost",
  size = "md",
  className,
  children,
  ...p
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "soft" | "danger"; size?: "sm" | "md" | "lg" }) {
  return (
    <button
      {...p}
      className={cx(
        "relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-xl font-medium transition-[transform,background,box-shadow,opacity] duration-200 ease-[var(--ease-out-soft)] active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45",
        size === "sm" && "h-8 px-3 text-[13px]",
        size === "md" && "h-10 px-4 text-sm",
        size === "lg" && "h-12 px-6 text-[15px]",
        variant === "primary" &&
          "bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-[0_8px_24px_-8px_rgb(79_138_91/0.7),inset_0_1px_0_rgb(255_255_255/0.25)] hover:shadow-[0_12px_30px_-8px_rgb(79_138_91/0.85),inset_0_1px_0_rgb(255_255_255/0.25)] hover:brightness-110",
        variant === "ghost" && "text-fg hover:bg-surface",
        variant === "soft" && "border border-line bg-surface text-fg hover:bg-[var(--line)]",
        variant === "danger" && "bg-[var(--bad)]/10 text-[var(--bad)] hover:bg-[var(--bad)]/20",
        className,
      )}
    >
      {children}
    </button>
  );
}

export function Card({ className, children, ...p }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...p} className={cx("glass rounded-3xl", className)}>
      {children}
    </div>
  );
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return <kbd className={cx("inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-line bg-surface px-1.5 font-mono text-[11px] text-muted", className)}>{children}</kbd>;
}

export function Badge({ children, tone = "brand", className }: { children: React.ReactNode; tone?: "brand" | "ok" | "warn" | "india" | "muted"; className?: string }) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold tracking-wide",
        tone === "brand" && "bg-brand-500/12 text-brand-600 dark:text-brand-300",
        tone === "ok" && "bg-[var(--ok)]/12 text-[var(--ok)]",
        tone === "warn" && "bg-[var(--warn)]/12 text-[var(--warn)]",
        tone === "india" && "bg-gradient-to-r from-orange-500/15 via-white/5 to-green-600/15 text-orange-600 dark:text-orange-300",
        tone === "muted" && "bg-surface text-muted",
        className,
      )}
    >
      {children}
    </span>
  );
}

export function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <span className="mb-1.5 flex items-baseline justify-between gap-2 text-[13px] font-medium text-muted">
      <span>{children}</span>
      {hint && <span className="text-[11px] font-normal opacity-80">{hint}</span>}
    </span>
  );
}

export const inputCls =
  "h-10 w-full rounded-xl border border-line bg-[var(--glass-strong)] px-3 text-sm text-fg outline-none transition-[border,box-shadow] duration-200 placeholder:text-muted/70 focus:border-brand-400 focus:shadow-[0_0_0_4px_rgb(79_138_91/0.15)]";

export function Input(p: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(inputCls, p.className)} />;
}

export function NumberField({ label, value, onChange, min, max, step, suffix, prefix }: { label: string; value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; suffix?: string; prefix?: string }) {
  return (
    <label className="block">
      <Label>{label}</Label>
      <div className="relative">
        {prefix && <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-muted">{prefix}</span>}
        <input
          type="number"
          inputMode="decimal"
          value={Number.isFinite(value) ? value : ""}
          min={min}
          max={max}
          step={step}
          onChange={(e) => onChange(e.target.value === "" ? 0 : +e.target.value)}
          className={cx(inputCls, "tabular", prefix && "pl-7", suffix && "pr-14")}
        />
        {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted">{suffix}</span>}
      </div>
    </label>
  );
}

export function Select({ value, onChange, children, className }: { value: string; onChange: (v: string) => void; children: React.ReactNode; className?: string }) {
  return (
    <div className={cx("relative", className)}>
      <select value={value} onChange={(e) => onChange(e.target.value)} className={cx(inputCls, "appearance-none pr-9")}>
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
    </div>
  );
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (v: boolean) => void; label: string; hint?: string }) {
  return (
    <button type="button" role="switch" aria-checked={checked} onClick={() => onChange(!checked)} className="group flex w-full items-center justify-between gap-3 rounded-xl py-1.5 text-left">
      <span>
        <span className="block text-sm">{label}</span>
        {hint && <span className="block text-xs text-muted">{hint}</span>}
      </span>
      <span className={cx("relative h-6 w-10 shrink-0 rounded-full transition-colors duration-200", checked ? "bg-brand-500" : "bg-[var(--line)]")}>
        <motion.span layout transition={{ duration: dur.base, ease }} className={cx("absolute top-0.5 size-5 rounded-full bg-white shadow", checked ? "right-0.5" : "left-0.5")} />
      </span>
    </button>
  );
}

export function Range({ label, value, onChange, min, max, step = 1, suffix = "" }: { label: string; value: number; onChange: (v: number) => void; min: number; max: number; step?: number; suffix?: string }) {
  return (
    <label className="block">
      <span className="mb-1.5 flex justify-between text-[13px] font-medium text-muted">
        <span>{label}</span>
        <span className="tabular text-fg">
          {value}
          {suffix && <span className="ml-0.5 text-muted">{suffix}</span>}
        </span>
      </span>
      <input type="range" className="w-full" value={value} min={min} max={max} step={step} onChange={(e) => onChange(+e.target.value)} />
    </label>
  );
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: React.ReactNode }[]; className?: string }) {
  return (
    <div className={cx("relative flex rounded-xl border border-line bg-surface p-1", className)}>
      {options.map((o) => (
        <button key={o.value} type="button" onClick={() => onChange(o.value)} className={cx("relative z-10 flex-1 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors", value === o.value ? "text-fg" : "text-muted hover:text-fg")}>
          {value === o.value && <motion.span layoutId={`seg-${options.map((x) => x.value).join("")}`} transition={{ duration: dur.slow, ease }} className="absolute inset-0 -z-10 rounded-lg bg-[var(--glass-strong)] shadow-sm" />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function CopyButton({ text, label = "Copy", className }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      size="sm"
      variant="soft"
      className={className}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        toast.success("Copied to clipboard");
        setTimeout(() => setDone(false), 1400);
      }}
    >
      {done ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
      {label}
    </Button>
  );
}

export function Stat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="rounded-2xl border border-line bg-surface px-4 py-3">
      <div className="text-xs text-muted">{label}</div>
      <div className="tabular mt-0.5 text-lg font-semibold" style={tone ? { color: tone } : undefined}>
        {value}
      </div>
    </div>
  );
}

export function SectionTitle({ children, action, eyebrow, hue = "var(--color-brand-500)", big }: { children: React.ReactNode; action?: React.ReactNode; eyebrow?: string; hue?: string; big?: boolean }) {
  return (
    <div className={cx("flex items-end justify-between gap-3", big ? "mb-5" : "mb-3")}>
      <div>
        {eyebrow && (
          <div className="eyebrow mb-1.5 flex items-center gap-2" style={{ color: hue }}>
            <span className="size-1.5 rounded-full" style={{ background: hue }} />
            {eyebrow}
          </div>
        )}
        <h2 className={cx("font-display font-semibold tracking-tight", big ? "text-2xl sm:text-3xl" : "text-lg")}>{children}</h2>
      </div>
      {action}
    </div>
  );
}
