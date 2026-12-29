"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check, X } from "lucide-react";
import { useEffect, useState } from "react";
import { device, onInstallHelp, useInstall, watchInstall, type Device } from "@/lib/install";
import { dur, ease } from "@/lib/motion";
import { Button } from "./ui";

export const HOW: Record<Device, string[]> = {
  iphone: ["Open Kitnuvo in Safari.", "Press the Share button, the square with an arrow.", "Choose “Add to Home Screen”, then Add."],
  android: ["Open Kitnuvo in Chrome.", "Press the three dots at the top.", "Choose “Install app” or “Add to Home screen”."],
  "mac-safari": ["Open the File menu in Safari.", "Choose “Add to Dock”."],
  firefox: ["Firefox on a computer can't install sites as apps.", "Open Kitnuvo in Chrome or Edge to install it. Everything still works in this tab, offline too."],
  desktop: ["Look for the small install icon at the right end of the address bar.", "Or open the browser menu. In Chrome it's under “Cast, save and share”, and in Edge under “Apps”.", "Choose “Install Kitnuvo”."],
};

/** The steps for this device, for browsers that don't offer a question of their own. */
export function InstallHelp() {
  const [open, setOpen] = useState(false), state = useInstall();
  useEffect(() => (watchInstall(), onInstallHelp(() => setOpen(true))), []);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, [open]);
  const d = open ? device() : "desktop";
  return (
    <AnimatePresence>
      {open && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.fast }} className="fixed inset-0 z-[95] flex items-end justify-center bg-black/35 p-3 sm:items-center" onClick={() => setOpen(false)}>
          <motion.div role="dialog" aria-modal aria-label="Install Kitnuvo" initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 8, opacity: 0 }} transition={{ duration: dur.base, ease }} className="w-full max-w-md rounded-3xl border border-[var(--line-strong)] bg-[var(--card)] p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-start justify-between gap-3"><h2 className="font-display text-2xl font-bold">{state === "in" ? "Already installed" : "Install Kitnuvo"}</h2><button autoFocus aria-label="Close" onClick={() => setOpen(false)} className="rounded-lg p-1.5 text-muted hover:bg-surface"><X className="size-5" /></button></div>
            {state === "in" ? <p className="mt-2 text-muted">You're using the installed app now.</p> : <ol className="mt-4 space-y-3">{HOW[d].map((s, i) => <li key={s} className="flex gap-3"><b className="grid size-7 shrink-0 place-items-center rounded-lg bg-brand-500/18 text-sm">{i + 1}</b><span className="pt-0.5">{s}</span></li>)}</ol>}
            <p className="mt-5 flex gap-2 text-sm text-muted"><Check className="mt-0.5 size-4 shrink-0" />{d === "iphone" ? "It opens full screen and works offline. iPhones don't let web apps appear in the Share list, so open Kitnuvo and pick the photo or file there." : d === "firefox" ? "Your files stay on this device either way." : "It gets its own window, works offline, and can open files from your other apps."}</p>
            <Button variant="soft" className="mt-5 w-full" onClick={() => setOpen(false)}>Got it</Button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
