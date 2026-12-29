// What the ready-made pages need to know about the tools, without the code behind them.
import hi from "../../public/lang/hi.json";
import ta from "../../public/lang/ta.json";
import { CATEGORIES } from "@/lib/categories";
import { tr, use, type Pack } from "@/lib/i18n/core";
import type { Tool } from "@/lib/types";
import type { About } from "@/tools";
import { LIST } from "@/tools/list";
import { MORE } from "@/tools/more";

export type L = "en" | "hi" | "ta";
export type T = Omit<Tool, "run" | "app"> & { app?: 1 };
export const ABOUT = JSON.parse(MORE) as Record<string, About>;
export const LISTED = (JSON.parse(LIST) as T[]).map((t) => { const a = ABOUT[t.id] ?? {}; return { ...t, keywords: a.k ?? [], ...(a.o && { options: a.o }), ...(t.input && { input: { ...t.input, ...a.i } as T["input"] }) }; });
export const TOTAL = LISTED.length;
export const BY = new Map(LISTED.map((t) => [t.id, t]));
export const inCat = (c: string) => LISTED.filter((t) => t.category === c || t.also?.includes(c as T["category"]));
export const CAT = new Map<string, (typeof CATEGORIES)[number]>(CATEGORIES.map((c) => [c.id, c]));

const PACK = { hi: hi as unknown as Pack, ta: ta as unknown as Pack };
// The screens drawn on the server for /hi/ and /ta/ addresses find their words here (lib/i18n/core.ts).
(globalThis as unknown as { kitPacks?: typeof PACK }).kitPacks = PACK;
/** Runs `f` with Kitnuvo's own words in that language. It must finish at once: the words are put away again afterwards. */
export function inWords<R>(lang: L, f: (say: (s: string) => string) => R): R {
  if (lang === "en") return f((s) => s);
  use(PACK[lang]);
  try { return f(tr); } finally { use(null); }
}

const words = new Map(LISTED.map((t) => [t.id, new Set(`${t.name} ${t.keywords.join(" ")}`.toLowerCase().match(/[a-z0-9]{3,}/g)?.filter((w) => !/^(the|and|for|with|from|tool|maker|generator|calculator|online|file|files)$/.test(w)))]));
/** Tools that share the most words with this one, same section first. */
export function near(id: string): string[] {
  const me = BY.get(id)!, w = words.get(id)!;
  return LISTED.filter((t) => t.id !== id)
    .map((t) => ({ t, s: [...words.get(t.id)!].reduce((a, x) => a + (w.has(x) ? 1 : 0), 0) / Math.sqrt(t.keywords.length + 3) + (t.category === me.category ? 0.55 : 0) + (t.badge === "star" ? 0.1 : 0) }))
    .sort((a, b) => b.s - a.s).slice(0, 6).map((x) => x.t.id);
}
