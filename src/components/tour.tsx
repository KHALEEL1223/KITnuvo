"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, X } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { dur, ease } from "@/lib/motion";
import { bare } from "@/lib/paths";
import { TOOLS } from "@/tools";
import { Button, cx } from "./ui";

/** Each step points at whatever carries data-tour with that name and is on screen. A missing one is skipped. */
const STEPS: { at: string; title: string; body: string }[] = [
  { at: "search", title: "Find any tool", body: `There are ${TOOLS.length} of them. Open search and type what you want in your own words.` },
  { at: "drop", title: "Or start with a file", body: "Drop any file anywhere on the page and Kitnuvo shows the tools that fit it." },
  { at: "kit", title: "Let Kit do the work", body: "Say “make this PDF under 100 KB”. Kit picks the tools, runs them and checks the result." },
  { at: "shelf", title: "Keep files close", body: "Put a result on the shelf, then use it in the next tool. It never leaves this device." },
  { at: "home", title: "Make it yours", body: "Switch to your own dashboard with notes, a timer, pinned tools and more." },
];
const KEY = "tv.tour";
const target = (at: string) => [...document.querySelectorAll<HTMLElement>(`[data-tour="${at}"]`)].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden");
export const startTour = () => window.dispatchEvent(new Event("kit:tour"));

/** A short look around on the first visit. Shown once, after the opening; Settings can play it again. */
export function Tour() {
  const path = bare(usePathname());
  const router = useRouter();
  const [n, setN] = useState(-1);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const wanted = useRef(false);
  const card = useRef<HTMLDivElement>(null);
  const back = useRef<Element | null>(null);

  const step = useCallback((from: number, by: 1 | -1) => {
    let i = from + by;
    while (i >= 0 && i < STEPS.length && !target(STEPS[i].at)) i += by;
    if (i < 0) return;
    if (i >= STEPS.length) return setN(-1);
    target(STEPS[i].at)!.scrollIntoView({ block: "center" });
    setN(i);
  }, []);

  useEffect(() => {
    if (path !== "/") return setN(-1);
    let seen = true;
    try {
      seen = !!localStorage.getItem(KEY);
    } catch {} // nothing can be remembered here, so don't show it on every visit
    if (seen && !wanted.current) return;
    // Wait until the opening has finished and the page has settled.
    const t = setInterval(() => {
      if (document.documentElement.classList.contains("intro-on") || document.hidden || document.querySelector("[role=dialog]")) return;
      clearInterval(t);
      wanted.current = false;
      try {
        localStorage.setItem(KEY, "1");
      } catch {}
      back.current = document.activeElement;
      step(-1, 1);
    }, 700);
    return () => clearInterval(t);
  }, [path, step]);
  useEffect(() => {
    const again = () => {
      wanted.current = true;
      if (bare(location.pathname) === "/") (wanted.current = false), step(-1, 1);
      else router.push("/");
    };
    window.addEventListener("kit:tour", again);
    return () => window.removeEventListener("kit:tour", again);
  }, [router, step]);

  const on = n >= 0;
  useEffect(() => {
    if (!on) return void (back.current as HTMLElement | null)?.focus?.();
    const place = () => {
      const r = target(STEPS[n].at)?.getBoundingClientRect();
      if (r) setBox((b) => (b && Math.abs(b.x - r.x) + Math.abs(b.y - r.y) + Math.abs(b.w - r.width) + Math.abs(b.h - r.height) < 1 ? b : { x: r.x, y: r.y, w: r.width, h: r.height }));
    };
    place();
    const t = setInterval(place, 120);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setN(-1);
      else if (e.key === "ArrowRight") step(n, 1);
      else if (e.key === "ArrowLeft") step(n, -1);
      else if (e.key === "Tab") {
        const b = [...(card.current?.querySelectorAll("button") ?? [])], i = b.indexOf(document.activeElement as HTMLButtonElement);
        b[(i + (e.shiftKey ? b.length - 1 : 1)) % b.length]?.focus();
        e.preventDefault();
      } else if (e.key !== "Enter" && e.key !== " ") return void e.stopPropagation();
      if (e.key !== "Enter" && e.key !== " ") e.preventDefault();
      e.stopPropagation();
    };
    window.addEventListener("keydown", key, true);
    return () => (clearInterval(t), window.removeEventListener("keydown", key, true));
  }, [n, on, step]);
  useEffect(() => {
    if (on) card.current?.querySelector<HTMLButtonElement>("[data-next]")?.focus({ preventScroll: true });
  }, [n, on]);

  const s = STEPS[Math.max(0, n)];
  const W = 320, pad = 8;
  let pos: React.CSSProperties = {};
  if (box) {
    const vw = innerWidth, vh = innerHeight, w = Math.min(W, vw - 24);
    const mid = Math.max(12, Math.min(vw - w - 12, box.x + box.w / 2 - w / 2));
    const side = Math.max(12, Math.min(vh - 210, box.y + box.h / 2 - 90));
    if (box.y + box.h + 200 < vh) pos = { left: mid, top: box.y + box.h + 20 };
    else if (box.y > 210) pos = { left: mid, bottom: vh - box.y + 20 };
    else if (box.x > w + 40) pos = { left: box.x - w - 20, top: side };
    else if (box.x + box.w + w + 40 < vw) pos = { left: box.x + box.w + 20, top: side };
    else pos = { left: mid, bottom: 16 };
    pos.width = w;
  }
  return (
    <AnimatePresence>
      {on && box && (
        <motion.div key="tour" className="fixed inset-0 z-[95]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.slow }}>
          <motion.div aria-hidden className="absolute left-0 top-0 rounded-2xl shadow-[0_0_0_200vmax_rgb(0_0_0/0.5)] ring-2 ring-brand-400" initial={false} animate={{ x: box.x - pad, y: box.y - pad, width: box.w + pad * 2, height: box.h + pad * 2 }} transition={{ duration: dur.slow, ease }} />
          <motion.div key={n} ref={card} role="dialog" aria-modal aria-label={s.title} aria-describedby="tour-body" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.slow, ease }} style={pos} className="absolute rounded-3xl border border-[var(--line-strong)] bg-[var(--raise)] p-5 shadow-2xl">
            <button onClick={() => setN(-1)} aria-label="Close the tour" className="absolute right-3 top-3 rounded-lg p-1.5 text-muted hover:bg-surface hover:text-fg"><X className="size-4" /></button>
            <h2 className="pr-8 font-display text-lg font-semibold">{s.title}</h2>
            <p id="tour-body" className="mt-1 text-[14.5px] leading-relaxed text-muted">{s.body}</p>
            <div className="mt-4 flex items-center gap-1">
              <span className="flex flex-1 gap-1.5" aria-label={`Step ${n + 1} of ${STEPS.length}`}>{STEPS.map((x, i) => <span key={x.at} className={cx("h-1.5 rounded-full transition-all duration-200", i === n ? "w-5 bg-brand-500" : "w-1.5 bg-[var(--line-strong)]")} />)}</span>
              {n < STEPS.length - 1 && <Button size="sm" variant="ghost" onClick={() => setN(-1)}>Skip</Button>}
              <Button data-next size="sm" variant="primary" onClick={() => step(n, 1)}>{n < STEPS.length - 1 ? <>Next <ArrowRight className="size-3.5" /></> : "Got it"}</Button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
