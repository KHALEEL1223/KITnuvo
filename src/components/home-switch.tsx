"use client";

import { motion } from "motion/react";
import { look, setLook } from "@/lib/look";
import { dur, ease } from "@/lib/motion";
import { cx } from "./ui";

/** Kitnuvo's own home page, or your dashboard. */
export function HomeSwitch() {
  const { home } = look.use();
  return (
    <div data-tour="home" role="radiogroup" aria-label="Home page" className="inline-flex rounded-xl border border-line bg-[var(--card)] p-1">
      {([["site", "Kitnuvo"], ["board", "My dashboard"]] as const).map(([id, name]) => (
        <button key={id} role="radio" aria-checked={home === id} onClick={() => setLook({ home: id })} className={cx("relative rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors", home === id ? "text-fg" : "text-muted hover:text-fg")}>
          {home === id && <motion.span layoutId="home-pill" transition={{ duration: dur.slow, ease }} className="absolute inset-0 rounded-lg bg-brand-500/14" />}
          <span className="relative">{name}</span>
        </button>
      ))}
    </div>
  );
}
