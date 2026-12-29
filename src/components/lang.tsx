"use client";

import { MotionGlobalConfig } from "motion/react";
import { ChevronDown, Languages } from "lucide-react";
import { LANGS, preload, setLang, useLang, type Lang } from "@/lib/i18n";
import { root } from "@/lib/bridge";
import { samePage } from "@/lib/paths";
import { look } from "@/lib/look";
import { toast } from "@/lib/toast";
import { Menu } from "./menu";
import { cx } from "./ui";

/** Fetches the words first, then lets the old text fade into the new. */
async function change(l: Lang, from: string) {
  const sorry = () => void toast.error("That language couldn't be loaded. Go online once and choose it again.");
  if (!(await preload(l))) return sorry();
  let ok = true;
  const swap = async () => {
    // The page is drawn again in the new language. Its entrance movements would only get in the way.
    const was = MotionGlobalConfig.skipAnimations;
    MotionGlobalConfig.skipAnimations = true;
    const kept = [...document.querySelectorAll<HTMLElement>(".kit-side nav, .kit-side")].map((e) => e.scrollTop);
    ok = await setLang(l);
    await new Promise((r) => setTimeout(r, 30));
    [...document.querySelectorAll<HTMLElement>(".kit-side nav, .kit-side")].forEach((e, i) => (e.scrollTop = kept[i] ?? 0));
    document.querySelector<HTMLElement>(`[data-lang-pick="${from}"] button`)?.focus({ preventScroll: true });
    setTimeout(() => (MotionGlobalConfig.skipAnimations = was), 60);
  };
  const doc = document as Document & { startViewTransition?: (f: () => Promise<void>) => { finished: Promise<void>; updateCallbackDone: Promise<void>; ready: Promise<void> } };
  if (doc.startViewTransition && look.get().motion !== "calm" && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const t = doc.startViewTransition(swap);
    t.ready.catch(() => {});
    await t.updateCallbackDone.catch(() => {});
  } else await swap();
  if (!ok) return sorry();
  const to = samePage(location.pathname);
  if (to) root().kitGo?.(to, true);
}

/** The language menu, in the side menu and in Settings. */
export function LangPick({ className, big }: { className?: string; big?: boolean }) {
  const lang = useLang(), from = big ? "big" : "side";
  return (
    <div data-lang-pick={from} className={className}>
      <Menu
        label="Language" up={!big} value={lang} onPick={(l) => void change(l as Lang, from)}
        items={LANGS.map((l) => ({ value: l.id, face: l.name, text: `${l.name} · ${l.english}`, lang: l.id }))}
        className={cx("flex w-full cursor-pointer items-center gap-2 rounded-xl border border-line px-3 font-medium leading-[1.7] outline-none transition-colors hover:bg-surface focus-visible:ring-2 focus-visible:ring-brand-500", big ? "h-12 text-[15px]" : "h-9 text-[13px] pointer-coarse:h-11")}
        face={(open, now) => (
          <>
            <Languages className={cx("size-4 shrink-0 transition-transform duration-200 ease-[var(--ease-out-soft)]", open && "-rotate-6 scale-110")} />
            <span translate="no" lang={lang} className="min-w-0 flex-1 truncate text-left">{now?.face}</span>
            <ChevronDown className={cx("size-4 shrink-0 text-muted transition-transform duration-200 ease-[var(--ease-out-soft)]", open && "rotate-180")} />
          </>
        )}
      />
    </div>
  );
}
export function LangCards() {
  const lang = useLang();
  return (
    <>
      <LangPick big className="max-w-sm" />
      {lang !== "en" && <p className="text-[13px] text-muted">These translations were made by a computer and haven't been checked by a native speaker yet. Some detailed settings inside the bigger tools are still in English.</p>}
    </>
  );
}
