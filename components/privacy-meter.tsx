"use client";

import { AnimatePresence, motion } from "motion/react";
import { ShieldCheck, X } from "lucide-react";
import { useState } from "react";
import { formatBytes } from "@/lib/helpers";
import { dur, ease } from "@/lib/motion";
import { usePrivacy } from "@/lib/privacy";
import { cx } from "./ui";

export function PrivacyMeter({ compact }: { compact?: boolean }) {
  const p = usePrivacy();
  const [open, setOpen] = useState(false);
  const clean = p.uploaded === 0;
  return (
    <div className="relative">
      <button
        onClick={() => setOpen((o) => !o)}
        className={cx("flex items-center gap-2 rounded-xl border px-2.5 py-1.5 text-left text-xs transition hover:bg-surface", clean ? "border-[var(--ok)]/30" : "border-[var(--warn)]/40", compact ? "" : "w-full")}
        aria-label="Privacy meter"
      >
        <span className={cx("size-2 shrink-0 rounded-full", clean ? "pulse-dot bg-[var(--ok)]" : "bg-[var(--warn)]")} />
        <span className="min-w-0">
          <span className="tabular block font-semibold">{formatBytes(p.uploaded)} uploaded</span>
          {!compact && <span className="block text-[11px] text-muted">Your files never leave this device</span>}
        </span>
      </button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: dur.base, ease }}
            className={cx("glass-strong absolute z-50 w-80 rounded-2xl p-4 text-sm", compact ? "right-0 top-11" : "bottom-12 left-0")}
          >
            <div className="mb-3 flex items-center justify-between">
              <span className="flex items-center gap-2 font-semibold">
                <ShieldCheck className="size-4 text-[var(--ok)]" /> Privacy meter
              </span>
              <button onClick={() => setOpen(false)} aria-label="Close">
                <X className="size-4 text-muted" />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-xl bg-surface p-2">
                <div className="tabular font-bold" style={{ color: clean ? "var(--ok)" : "var(--warn)" }}>
                  {formatBytes(p.uploaded)}
                </div>
                <div className="text-[10px] text-muted">sent out</div>
              </div>
              <div className="rounded-xl bg-surface p-2">
                <div className="tabular font-bold">{p.requests}</div>
                <div className="text-[10px] text-muted">requests</div>
              </div>
              <div className="rounded-xl bg-surface p-2">
                <div className="tabular font-bold">{formatBytes(p.modelBytes)}</div>
                <div className="text-[10px] text-muted">AI models in</div>
              </div>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-muted">
              Kitnuvo watches every request this page makes and counts the bytes it sends. Processing happens in your browser, so this stays at <b>0 B</b>. The only thing that ever arrives is an AI model, the first time you use it. Only the API Tester sends data, because you ask it to.
            </p>
            {p.events.length > 0 && (
              <ul className="mt-3 max-h-40 space-y-1 overflow-auto scroll-thin text-[11px]">
                {p.events.map((e, i) => (
                  <li key={i} className="flex justify-between gap-2 rounded-lg bg-surface px-2 py-1">
                    <span className="truncate">
                      {e.kind === "upload" ? "↑" : "↓"} {e.note}
                    </span>
                    <span className="tabular shrink-0">{formatBytes(e.bytes)}</span>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
