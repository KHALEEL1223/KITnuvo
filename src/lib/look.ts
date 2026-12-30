import { useSyncExternalStore } from "react";
import { cursorVars } from "./cursor";
import { DEFAULTS, NOTEBOOK, bootOf, cursorColours, slightNotebook, themeOf, untouched, type Look } from "./look-data";
import { persisted } from "./store";

/* The visitor's look. Saved on this device only. */

export * from "./look-data";

export const look = persisted<Look>("tv.look", DEFAULTS, (v) => {
  if (v && "theme" in v) v = null; // saved by the other test version, which used the same name for a different format
  // Saved before Notebook, with the old style never touched: move to the new one and keep the rest (name, start page…).
  // A dark choice is a choice, so it stays.
  if (v && !v.v) v = { ...v, ...(untouched(v) ? NOTEBOOK : {}), v: 3 };
  // Notebook used to have slight corners. A look changed in any other way keeps the corners it has.
  if (v?.v === 2) v = { ...v, ...(slightNotebook(v) ? { corners: "round" } : {}), v: 3 };
  const m = { ...DEFAULTS, ...v };
  if (!v && typeof localStorage !== "undefined" && !localStorage.getItem("tv.boot")) {
    // Carry over the light / dark choice from before there were themes. (With tv.boot there, it only mirrors what was painted.)
    const old = localStorage.getItem("tv.theme");
    if (old === "dark" || old === "light") {
      m.mode = old;
      localStorage.setItem("tv.look", JSON.stringify(m)); // kept, because tv.boot exists from now on
    }
  }
  return m;
});
export const setLook = (p: Partial<Look>) => {
  document.documentElement.classList.add("theme-anim");
  look.set((l) => ({ ...l, ...p }));
};

const osDark = () => typeof window !== "undefined" && matchMedia("(prefers-color-scheme: dark)").matches;
export const isDark = (l: Look) => {
  const dark = l.mode === "dark" || (l.mode === "auto" && osDark());
  return themeOf(l, dark ? l.dark : l.light).dark;
};

/** Paints the page and stores a ready-made copy that the head script applies before first paint. */
export function applyLook(l: Look) {
  const d = document.documentElement;
  const boot = bootOf(l);
  if (l.cursor === "kit") {
    Object.assign(boot.l.v, cursorVars(...cursorColours(themeOf(l, l.light), l.accent)));
    Object.assign(boot.d.v, cursorVars(...cursorColours(themeOf(l, l.dark), l.accent)));
  }
  const now = l.mode === "dark" || (l.mode === "auto" && osDark()) ? boot.d : boot.l;
  d.classList.toggle("dark", now.dark);
  for (const k of [...d.style]) if (k.startsWith("--") && k !== "--pop" && !(k in now.v)) d.style.removeProperty(k);
  for (const [k, v] of Object.entries(now.v)) d.style.setProperty(k, v);
  for (const [k, v] of Object.entries(boot.a)) d.setAttribute(`data-${k}`, v);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute("content", (now.v as Record<string, string>)["--bg"]));
  try {
    localStorage.setItem("tv.boot", JSON.stringify(boot));
    localStorage.setItem("tv.theme", now.dark ? "dark" : "light");
  } catch {}
}

/** Light ↔ dark, keeping the favourite theme of each kind. */
export function toggleDark() {
  setLook({ mode: isDark(look.get()) ? "light" : "dark" });
}

/** True while the page shows a dark theme. */
export const useDark = () =>
  useSyncExternalStore(
    (f) => {
      const mo = new MutationObserver(f);
      mo.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
      return () => mo.disconnect();
    },
    () => document.documentElement.classList.contains("dark"),
    () => false,
  );
