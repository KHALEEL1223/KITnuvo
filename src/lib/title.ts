import { useEffect } from "react";
import { tr } from "./i18n/core";

/** Names the browser tab. The framework writes its own title a moment after loading, so ours is put back once if that happens. */
export function useTitle(name: string | undefined) {
  useEffect(() => {
    if (!name) return;
    const want = name === "Kitnuvo" ? `Kitnuvo · ${tr("Every tool. Zero uploads.")}` : `${tr(name)} · Kitnuvo`;
    const set = () => document.title !== want && (document.title = want);
    set();
    const mo = new MutationObserver(set);
    mo.observe(document.head, { childList: true, subtree: true, characterData: true });
    const t = setTimeout(() => mo.disconnect(), 2500);
    return () => (clearTimeout(t), mo.disconnect());
  }, [name]);
}
