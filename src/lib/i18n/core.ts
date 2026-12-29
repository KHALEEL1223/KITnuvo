// The words of the chosen language. English is what the code is written in, so anything without a translation simply stays English.
// Every piece of text passes through tr() on its way to the page (see jsx-runtime.ts), so screens need no special code.

export type Pack = { /** English → translation. "{}" stands for a changing part. */ words: Record<string, string>; /** Words people type → English, for search and the assistant. */ ask: [string, string][] };
type Rule = { re: () => RegExp; to: string; hint: string };
type Words = { words: Map<string, string>; rules: Rule[]; /** Made ready the first time someone searches or asks, so opening a page stays quick. */ asks: [RegExp, string][]; rawAsks: [string, string][]; memo: Map<string, string> };
let mine: Words | null = null, missed: Set<string> | null = null;

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
function make(p: Pack): Words {
  const words = new Map(Object.entries(p.words).filter(([k]) => !k.includes("{}")));
  const rules = Object.entries(p.words).filter(([k]) => k.includes("{}")).map(([k, to]) => {
    const parts = k.split("{}"), solid = parts.join("").replace(/[^\p{L}]/gu, "").length, hint = parts.reduce((a, b) => (b.length > a.length ? b : a), "");
    // A short pattern such as "{} files" only fits numbers and sizes, or it would catch ordinary sentences.
    let re: RegExp | undefined;
    return { re: () => (re ??= new RegExp(`^${parts.map(esc).join(solid < 12 && !/^(Drop|Hear|Change:|Colour:|Last save:|Save \.|American|British|Colour|Accent|Close|Read|More for|\{\} (exam|deleted|downloaded)$)/.test(k) ? "([\\d.,−+%×~ ]*\\d[\\d.,%×~ ]*(?:[KMG]?B)?)" : "(.+?)")}$`, "su")), to, hint };
  }).sort((a, b) => b.hint.length - a.hint.length);
  return { words, rules, asks: [], rawAsks: p.ask, memo: new Map() };
}
export function use(p: Pack | null) {
  mine = p && make(p);
  if (p) try { missed = localStorage.getItem("tv.miss") ? ((window as unknown as { kitMiss: Set<string> }).kitMiss ??= new Set()) : null; } catch {}
}

// On the server, a page at /hi/… or /ta/… is drawn in that language from the start. Several pages can be drawn at the same time,
// so the language comes from the page being drawn, never from a shared setting.
type Store = { getStore(): { route?: string } | undefined };
let store: Store | null = null;
if (typeof window === "undefined") try { store = require("next/dist/server/app-render/work-async-storage.external").workAsyncStorage as Store; } catch {} // the build scripts run without Next
/** The language in the address of the page being drawn on the server. */
export const routeLang = (): "hi" | "ta" | null => (/^\/(hi|ta)(\/|$)/.exec(store?.getStore()?.route ?? "")?.[1] as "hi" | "ta") ?? null;
const drawn: Record<string, Words> = {};
function here(): Words | null {
  const l = routeLang(), p = l && (globalThis as unknown as { kitPacks?: Record<string, Pack> }).kitPacks?.[l];
  return p ? (drawn[l] ??= make(p)) : null;
}
const now = typeof window === "undefined" ? () => mine ?? here() : () => mine;
export const active = () => now() !== null;

export function tr(s: string): string {
  const w = now();
  if (!w || !s) return s;
  const { words, rules, memo } = w, known = memo.get(s);
  if (known !== undefined) return known;
  let out = s;
  const core = s.replace(/\s+/g, " ").trim();
  if (/[A-Za-z]{2}/.test(core) && core.length < 600) {
    let hit = words.get(core);
    if (hit === undefined) for (const r of rules) {
      if (!core.includes(r.hint)) continue;
      const m = r.re().exec(core);
      if (!m) continue;
      let n = 0;
      hit = r.to.replace(/\{(\d?)\}/g, (_, i) => tr(m[i ? +i : ++n] ?? ""));
      break;
    }
    // ", even offline" may start with a word in the other language, which then needs its space.
    if (hit !== undefined) out = (/^\s/.test(s) || (/^[,.]/.test(core) && /^\p{L}/u.test(hit)) ? " " : "") + hit + (/\s$/.test(s) ? " " : "");
    else missed?.add(core);
  }
  if (memo.size > 5000) memo.clear();
  memo.set(s, out);
  return out;
}
/** A request typed in the chosen language, with the words Kitnuvo knows put into English. */
export function toEnglish(q: string): string {
  const w = now();
  if (!w?.rawAsks.length || !/[^\x00-\x7F]/.test(q)) return q;
  if (!w.asks.length) w.asks = w.rawAsks.map(([a, b]) => [new RegExp(`(?<![\\p{L}\\p{M}])${esc(a)}(?![\\p{L}\\p{M}])`, "giu"), ` ${b} `]);
  // १०० and ௧௦௦ count as 100.
  let s = q.normalize("NFC").replace(/[०-९]/g, (d) => String(d.charCodeAt(0) - 0x966)).replace(/[௦-௯]/g, (d) => String(d.charCodeAt(0) - 0xbe6));
  for (const [re, to] of w.asks) s = s.replace(re, to);
  return s.replace(/\s+/g, " ").replace(/ ,/g, ",").trim();
}
/** For search boxes: true when every word typed is in the English or the translated text. */
export function finds(q: string, ...text: string[]): boolean {
  const list = q.toLowerCase().normalize("NFC").split(/\s+/).filter(Boolean);
  if (!list.length) return true;
  const hay = text.join(" ").toLowerCase(), said = active() ? `${hay} ${text.map(tr).join(" ").toLowerCase()}` : hay;
  if (list.every((w) => said.includes(w))) return true;
  const e = active() && /[^\x00-\x7F]/.test(q) ? toEnglish(q).toLowerCase().split(/\s+/).filter((w) => /[a-z]/.test(w) && !/^(the|a|an|it|this|to|my)$/.test(w)) : [];
  return e.length > 0 && !/[^\x00-\x7F]/.test(toEnglish(q)) && e.every((w) => hay.includes(w));
}
