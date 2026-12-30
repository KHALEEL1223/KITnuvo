"use client";

import { MotionConfig } from "motion/react";
import { Fragment, use, useEffect } from "react";
import { firstWords, startLang, useWords } from "@/lib/i18n";
import { Toaster } from "sonner";
import { embedded } from "@/lib/bridge";
import { watchTimers } from "@/lib/board";
import { installRipple } from "@/lib/cursor";
import { applyLook, look, useDark } from "@/lib/look";
import { installPrivacyMeter } from "@/lib/privacy";

if (typeof window !== "undefined") installPrivacyMeter();

/** Two soft notes when a long job finishes (Settings → Extras). */
export function chime(ok = true) {
  const ac = new AudioContext();
  (ok ? [659, 988] : [440, 330]).forEach((f, i) => {
    const o = ac.createOscillator();
    const g = ac.createGain();
    const t = ac.currentTime + i * 0.13;
    o.type = "sine";
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16, t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + 0.55);
  });
  setTimeout(() => ac.close(), 1000);
}

export function Providers({ children }: { children: React.ReactNode }) {
  if (firstWords) use(firstWords);
  const l = look.use();
  const dark = useDark();
  const words = useWords();
  useEffect(startLang, []);
  useEffect(installRipple, []);
  useEffect(() => {
    const saved = look.get();
    applyLook(saved);
    const mq = matchMedia("(prefers-color-scheme: dark)");
    const os = () => applyLook(look.get());
    mq.addEventListener("change", os);
    return () => mq.removeEventListener("change", os);
  }, [l]);
  useEffect(() => {
    if (!l.sound) return;
    const done = (e: Event) => chime((e as CustomEvent<boolean>).detail);
    window.addEventListener("kit:done", done);
    return () => window.removeEventListener("kit:done", done);
  }, [l.sound]);
  // Dashboard timers ring on whichever page is open.
  useEffect(() => (embedded ? undefined : watchTimers(() => void import("@/apps/clock").then((m) => m.chime(2)))), []);
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
    // Once the page is quiet, save the rest of the site's code, so every tool also opens offline.
    const t = embedded ? undefined : setTimeout(() => void navigator.serviceWorker?.ready.then((r) => r.active?.postMessage("keep-all")), 8000);
    return () => clearTimeout(t);
  }, []);
  return (
    <MotionConfig reducedMotion={l.motion === "calm" ? "always" : "user"}>
      <Fragment key={words}>{children}</Fragment>
      <Toaster
        position="bottom-center"
        theme={dark ? "dark" : "light"}
        offset={24}
        toastOptions={{ className: "!rounded-2xl !border-[var(--line)] !bg-[var(--glass-strong)] !text-[var(--fg)]" }}
      />
    </MotionConfig>
  );
}
