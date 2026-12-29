"use client";

import { useSyncExternalStore } from "react";
import { active, routeLang, use, type Pack } from "./core";

export { finds, toEnglish, tr } from "./core";
export type Lang = "en" | "hi" | "ta";
export const LANGS: { id: Lang; name: string; english: string }[] = [{ id: "en", name: "English", english: "English" }, { id: "hi", name: "हिन्दी", english: "Hindi" }, { id: "ta", name: "தமிழ்", english: "Tamil" }];
const KEY = "tv.lang";
const subs = new Set<() => void>(), sub = (f: () => void) => (subs.add(f), () => void subs.delete(f));
/** /hi/… and /ta/… pages are in that language whatever was chosen before. */
const inPath = (): Lang | null => (/^\/(hi|ta)(\/|$)/.exec(location.pathname)?.[1] as Lang) ?? null;
/** The page arrived already written in Hindi or Tamil. (Offline, an English page can stand in for one: see public/sw.js.) */
const sent = typeof window !== "undefined" && (window as unknown as { kitSent?: string }).kitSent === inPath() ? inPath() : null;
let lang: Lang = sent ?? "en", version = 0, begun = !!sent;
const first = lang;
const early = () => { const w = window as unknown as { kitLang?: Promise<Pack | null> }, p = w.kitLang; delete w.kitLang; return p?.catch(() => null); };
/** The words such a page is written in. React waits for them before taking the page over, and the page can be read meanwhile. */
export const firstWords: Promise<void> | null = sent ? Promise.resolve(early()).then((p) => p ?? fetch(`/lang/${sent}.json`).then((r) => (r.ok ? (r.json() as Promise<Pack>) : null))).then((p) => void (p && use(p)), () => {}) : null;
if (firstWords) void firstWords.then(() => ((firstWords as { status?: string }).status = "fulfilled"));
/** False until the first language is on the page. */
export const started = () => begun;
const saved = (): Lang => { const p = inPath(); if (p) return p; try { const l = localStorage.getItem(KEY); return l === "hi" || l === "ta" ? l : "en"; } catch { return "en"; } };
/** Changes when the words change, so the whole page is drawn again. */
export const useWords = () => useSyncExternalStore(sub, () => version, () => 0);
export const useLang = () => useSyncExternalStore(sub, () => lang, () => (typeof window === "undefined" ? routeLang() ?? "en" : first));
export const getLang = (): Lang => (typeof window === "undefined" ? routeLang() ?? "en" : lang);

async function show(l: Lang) {
  const d = document.documentElement;
  try {
    if (l === "en") use(null);
    else {
      const pack = (await early()) ?? (await fetch(`/lang/${l}.json`).then((r) => (r.ok ? (r.json() as Promise<Pack>) : Promise.reject(new Error("language")))));
      use(pack ?? null);
    }
    if (l !== lang) version++;
    lang = l;
    d.lang = l;
    return true;
  } catch {
    d.lang = lang;
    return false;
  } finally {
    begun = true;
    subs.forEach((f) => f());
    // Two frames later the new words are on the page.
    requestAnimationFrame(() => requestAnimationFrame(() => d.removeAttribute("data-lang-wait")));
  }
}
/** On the first load: puts the saved language on. Another tab changing it changes this one too. */
export function startLang() {
  if (saved() !== lang) void show(saved()); else (begun = true), document.documentElement.removeAttribute("data-lang-wait");
  const other = (e: StorageEvent) => void (e.key === KEY && saved() !== lang && void show(saved()));
  addEventListener("storage", other);
  return () => removeEventListener("storage", other);
}
/** Gets a language's words ready, so the change itself is quick. */
export async function preload(l: Lang): Promise<boolean> {
  if (l === "en") return true;
  const w = window as unknown as { kitLang?: Promise<Pack | null> };
  w.kitLang = fetch(`/lang/${l}.json`).then((r) => (r.ok ? (r.json() as Promise<Pack>) : null)).catch(() => null);
  if (await w.kitLang) return true;
  delete w.kitLang;
  return false;
}
/** False when the words couldn't be fetched, for example offline the first time. */
export async function setLang(l: Lang): Promise<boolean> {
  if (!(await show(l))) return false;
  try { localStorage.setItem(KEY, l); } catch {}
  return true;
}
export const translated = active;
/** For dates: day and month names in the chosen language, with 0-9 digits. */
export const dateLang = (en?: string) => (getLang() === "en" ? en : `${getLang()}-IN-u-nu-latn`);
