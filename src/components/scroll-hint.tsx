"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { dur, ease } from "@/lib/motion";

/**
 * A round arrow at the bottom of the window while there is more page below. It is the last thing on the page and
 * sticks to the bottom edge, so it stays in the middle of the page at any zoom, window height or side menu width.
 */
export function ScrollHint() {
  const line = useRef<HTMLDivElement>(null), [at, setAt] = useState<{ x: number; up: number; size: number; z: number } | null>(null);
  useEffect(() => {
    const page = line.current!.parentElement!;
    let ready = false, frame = 0;
    const place = () => {
      const doc = document.documentElement;
      if (!ready || scrollY > 40 || doc.scrollHeight - innerHeight < 90) return setAt(null);
      const row = line.current!.getBoundingClientRect(), mid = row.left + row.width / 2;
      const z = parseFloat(getComputedStyle(document.querySelector(".kit-main")!).zoom) || 1; // the text size setting enlarges the page
      const near = (l: DOMRect[]) => l.filter((r) => r.width && r.bottom > innerHeight - 200 && r.top < innerHeight), all = (css: string) => [...document.querySelectorAll<HTMLElement>(css)].filter((e) => !line.current!.contains(e));
      const lines = (e: HTMLElement) => { const r = document.createRange(); r.selectNodeContents(e); return [...r.getClientRects()]; };
      const press = near(all(".kit-main :is(a,button,input,textarea,select,[role=button],[data-w]), [data-tour=kit], [data-tour=shelf]").map((e) => e.getBoundingClientRect())), read = near(all(".kit-main :is(h1,h2,h3,p)").flatMap(lines));
      // The middle if nothing is there, otherwise the nearest free place, smaller or a little higher when it is tight.
      for (const list of [[...press, ...read], press])
       for (const up of [0, 8, 16, 24, 32, 40, 48, 56, 64, 72, 80, 96, 112, 128])
        for (const size of [44, 34, 26])
          for (let d = 0; d < row.width / 2 - size; d += 8)
            for (const x of d ? [d, -d] : [0]) {
              const l = mid + x - size / 2 - 6, r = l + size + 12, b = innerHeight - 8 - up, t = b - size - 14;
              if (!list.some((k) => k.left < r && k.right > l && k.top < b && k.bottom > t)) return setAt({ x: x / z, up: up / z, size: size / z, z });
            }
      // No gap at all: a small one in the middle is better than none.
      setAt({ x: 0, up: 0, size: 26 / z, z });
    };
    const soon = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(place); };
    // Not before the opening and the first look around are over.
    const wait = setInterval(() => {
      let toured = true;
      try { toured = !!localStorage.getItem("tv.tour"); } catch {}
      if (!toured || document.documentElement.classList.contains("intro-on") || document.querySelector("[role=dialog]")) return;
      clearInterval(wait);
      ready = true;
      place();
      // Things on the page may still be sliding into place.
      setTimeout(place, 900);
    }, 400);
    const ro = new ResizeObserver(soon);
    ro.observe(page);
    addEventListener("scroll", soon, { passive: true });
    addEventListener("resize", soon);
    return () => { clearInterval(wait); cancelAnimationFrame(frame); ro.disconnect(); removeEventListener("scroll", soon); removeEventListener("resize", soon); };
  }, []);
  const down = () => {
    const top = document.querySelector<HTMLElement>(".kit-top")?.offsetHeight ?? 0;
    // The next part of the page, or one screen on when that is further away.
    const next = [...line.current!.parentElement!.querySelectorAll<HTMLElement>(":scope > section, :scope > * > section")].slice(1).map((e) => e.getBoundingClientRect().top).find((y) => y > innerHeight * 0.3);
    const calm = document.documentElement.dataset.motion === "calm" || matchMedia("(prefers-reduced-motion: reduce)").matches;
    scrollBy({ top: next === undefined || next > innerHeight * 1.15 ? innerHeight * 0.8 : next - top - 24, behavior: calm ? "auto" : "smooth" });
  };
  return (
    <div ref={line} data-scroll-hint className="pointer-events-none sticky bottom-0 z-20 !mt-0 flex h-0 items-end justify-center">
      <AnimatePresence>
        {at && (
          <motion.div key="hint" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.slow, ease }} className="absolute bottom-3" style={{ left: `calc(50% + ${at.x}px)`, marginLeft: -at.size / 2, marginBottom: at.up }}>
            <button type="button" onClick={down} aria-label="More below" title="More below" className="kit-bob pointer-events-auto relative grid place-items-center rounded-full border border-[var(--line-strong)] bg-[var(--card)] text-brand-500 shadow-[0_8px_22px_-10px_rgb(0_0_0/0.45)] outline-none transition-colors duration-200 after:absolute after:-inset-1.5 after:rounded-full hover:bg-[var(--raise)] focus-visible:ring-2 focus-visible:ring-brand-500" style={{ width: at.size, height: at.size }}>
              <ArrowDown style={{ width: at.size * 0.45, height: at.size * 0.45 }} />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
