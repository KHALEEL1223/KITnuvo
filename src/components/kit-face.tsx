"use client";

import { motion } from "motion/react";
import { dur } from "@/lib/motion";
import { cx } from "./ui";

/** A small face for the assistant: the K mark's sparkle, blinking while it works. */
export function KitFace({ busy, className = "size-8" }: { busy?: boolean; className?: string }) {
  return (
    <span className={cx("grid shrink-0 place-items-center rounded-xl bg-[var(--btn)] text-[var(--on-btn)]", className)}>
      <motion.svg viewBox="0 0 24 24" className="size-[62%]" aria-hidden animate={busy ? { rotate: 90, scale: [1, 0.82, 1] } : { rotate: 0, scale: 1 }} transition={busy ? { duration: 1.4, repeat: Infinity, ease: "easeInOut" } : { duration: dur.slow }}>
        <path fill="currentColor" d="M12 2l2.3 6.6a2 2 0 001.2 1.2L22 12l-6.5 2.2a2 2 0 00-1.2 1.2L12 22l-2.3-6.6a2 2 0 00-1.2-1.2L2 12l6.5-2.2a2 2 0 001.2-1.2z" />
      </motion.svg>
    </span>
  );
}
