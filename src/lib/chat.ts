"use client";

// The Kit Assistant's conversation: keeps the files at hand, runs the plan with the real tools, and checks what came out.
// It lives in memory only, so nothing said or dropped here is stored.
import { useSyncExternalStore } from "react";
import { TOOL } from "@/tools";
import { NOUN, IDEAS, fits, isRedo, isUndo, outOf, wantsTool, plan, smallTalk, typeOf, type Ask, type DT, type Plan, type PlanStep } from "./assistant";
import { aboutAll } from "./about";
import { formatBytes, openPdf } from "./helpers";
import { describeItems, runStep, type StepState } from "./run";
import { keepOnShelf, shelfPrefs } from "./shelf";
import { logRun, persisted } from "./store";
import type { FileItem, Item, Options } from "./types";

export type Step = PlanStep & { /** Apply to this type only and pass the rest along. */ only?: DT };
export type Fact = { ok: boolean; text: string };
export type Turn = {
  id: number;
  who: "you" | "kit";
  text?: string;
  files?: Item[];
  steps?: Step[];
  states?: Record<number, StepState>;
  status?: "ready" | "waiting" | "running" | "done" | "error" | "stopped";
  /** What the steps start from. */
  input?: Item[];
  result?: Item[];
  /** Sizes before and after, when the same file got smaller. */
  gain?: [number, number];
  facts?: Fact[];
  notes?: string[];
  chips?: string[];
  tools?: string[];
  studio?: { toolId: string; say: string };
  /** Models to download first. */
  models?: string[];
  saved?: boolean;
};
type State = { turns: Turn[]; busy: boolean; open: boolean; tray: Item[]; draft: string };

let state: State = { turns: [], busy: false, open: false, tray: [], draft: "" };
const EMPTY = state;
const subs = new Set<() => void>();
const set = (p: Partial<State>) => {
  state = { ...state, ...p };
  subs.forEach((f) => f());
};
export const useChat = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => state, () => EMPTY);
export const openKit = (open?: boolean) => set({ open: open ?? !state.open });
export const setDraft = (draft: string) => set({ draft });
/** Models already on this device, so we only ask once. */
const got = persisted<string[]>("tv.models", []);

let seq = 0;
let abort: AbortController | null = null;
/** Every version so far, newest last, for “undo” and “instead”. */
let versions: Item[][] = [];
let asking: Ask | null = null;
let waitingFor: string | null = null;
const cur = () => versions.at(-1) ?? [];
const push = (t: Omit<Turn, "id">) => {
  const turn = { ...t, id: ++seq };
  set({ turns: [...state.turns, turn] });
  return turn.id;
};
const patch = (id: number, p: Partial<Turn> | ((t: Turn) => Partial<Turn>)) => set({ turns: state.turns.map((t) => (t.id === id ? { ...t, ...(typeof p === "function" ? p(t) : p) } : t)) });

export const addToTray = (items: Item[]) => items.length && set({ tray: [...state.tray, ...items] });
export const dropFromTray = (i: number) => set({ tray: state.tray.filter((_, k) => k !== i) });
export const markSaved = (id: number) => patch(id, { saved: true });
export const unsaved = () => state.turns.filter((t) => t.result?.some((r) => r.kind === "file") && !t.saved).length;
export function newChat() {
  abort?.abort();
  versions = [];
  asking = waitingFor = null;
  set({ turns: [], tray: [], busy: false, draft: "" });
}
export const stopRun = () => abort?.abort();

const sizeOf = (l: Item[]) => l.reduce((n, i) => n + (i.kind === "file" ? i.blob.size : 0), 0);
const kinds = (l: Item[]) => [...new Set(l.map(typeOf))];
const listOf = (a: string[]) => (a.length < 2 ? (a[0] ?? "") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);
export function naming(l: Item[]): string {
  if (l.length === 1) return l[0].kind === "text" ? "your text" : l[0].name;
  return listOf(kinds(l).map((k) => {
    const n = l.filter((i) => typeOf(i) === k).length;
    return `${n} ${NOUN[k][n > 1 ? 1 : 0]}`;
  }));
}

/* ---------- planning with the files at hand ---------- */

const JOIN = /\b(merge|combine|join|together|one pdf|single pdf|into (?:a )?pdf|to pdf)\b/i;
const TO_PDF: Partial<Record<DT, string>> = { image: "images-to-pdf", word: "word-to-pdf", ppt: "powerpoint-to-pdf", excel: "excel-to-pdf" };

async function planFor(text: string, items: Item[]): Promise<Plan & { steps: Step[] }> {
  const k = kinds(items);
  const names = items.map((i) => (i.kind === "file" ? i.name : (i.name ?? "")));
  let pages: number | undefined;
  if (items.length === 1 && k[0] === "pdf" && /\blast\b/i.test(text) && items[0].kind === "file") pages = await openPdf(items[0].blob).then((d) => d.numPages, () => undefined);
  if (k.length < 2) return plan(text, { dt: k[0] ?? "none", count: items.length, names, pages });

  // Different kinds together: one PDF, or tools that take anything.
  if (JOIN.test(text) && k.every((x) => x === "pdf" || TO_PDF[x])) {
    const p = plan(text.replace(/\b(?:in)?to (?:an?|one|a single)? ?pdf\b/i, "one"), { dt: "pdf", count: items.length, names });
    if (p.steps.some((s) => s.toolId === "merge-pdf") || !p.steps.length || /pdf/i.test(text)) {
      const rest = p.steps.filter((s) => s.toolId !== "merge-pdf");
      const pre: Step[] = k.filter((x) => x !== "pdf").map((x) => ({ toolId: TO_PDF[x]!, options: {}, say: `Turn the ${NOUN[x][1]} into PDF pages`, only: x }));
      return { ...p, missing: [], tools: [], unsure: false, steps: [...pre, { toolId: "merge-pdf", options: {}, say: "Join everything into one PDF, in this order" }, ...rest] };
    }
  }
  const p = plan(text, { dt: "other", count: items.length, names });
  if (p.steps.length && !p.missing.length && fits(TOOL[p.steps[0].toolId], "other") && TOOL[p.steps[0].toolId].input?.kind === "files") return p;
  return { ...p, steps: [], studio: undefined, missing: [], tools: [], ask: { question: `These are different kinds of files (${naming(items)}). Which should I use?`, chips: k.map((x) => `Only the ${NOUN[x][1]}`), fill: () => text } };
}

/* ---------- talking ---------- */

export async function send(raw: string) {
  const files = state.tray;
  let text = raw.trim();
  if (state.busy || (!text && !files.length)) return;
  set({ draft: "" });
  await aboutAll(); // planning reads every tool's search words and settings

  // “Summarise this: …” carries its own text.
  const own = !files.length && /^([^\n:]{4,90}):\s*([\s\S]{25,})$/.exec(text);
  const paste = own ? own[2] : !files.length && text.length > 320 ? text : null;
  push({ who: "you", text: own ? `${own[1]}: “${own[2].slice(0, 90)}${own[2].length > 90 ? "…" : ""}”` : paste ? `“${text.slice(0, 160)}…”` : hide(text), files: files.length ? files : undefined });
  if (paste) {
    versions = [[{ kind: "text", text: paste }]];
    asking = waitingFor = null;
    text = own ? own[1] : "";
  } else if (files.length) {
    versions = asking?.more ? [[...cur(), ...files]] : [files];
    if (asking && !asking.more && text) asking = null;
    set({ tray: [] });
    if (!text) text = asking ? asking.fill("") : (waitingFor ?? "");
    if (asking?.more) asking = null;
  }
  waitingFor = null;

  const only = /^only the (.+)$/i.exec(text);
  if (asking) {
    const a = asking;
    asking = null;
    if (only) {
      const pick = (Object.keys(NOUN) as DT[]).find((k) => NOUN[k][1] === only[1]);
      if (pick) versions = [cur().filter((i) => typeOf(i) === pick)];
    }
    if (!files.length && !paste) {
      // A fresh request instead of an answer is fine too.
      const fresh = !only && text.split(/\s+/).length > 2 && plan(text, { dt: kinds(cur())[0] ?? "none", count: cur().length });
      if (!fresh || (!fresh.steps.length && !fresh.studio)) text = a.fill(text);
    }
  }
  if (!text) return push({ who: "kit", text: `Got ${naming(cur())}${cur()[0].kind === "file" ? ` (${formatBytes(sizeOf(cur()))})` : ""}. What should I do with ${cur().length > 1 ? "them" : "it"}?`, chips: ideas(cur()) });

  const talk = !files.length && !paste && smallTalk(text);
  if (talk) return push({ who: "kit", text: talk, chips: ideas(cur()) });
  if (isUndo(text)) {
    if (versions.length < 2) return push({ who: "kit", text: cur().length ? "This is the first version, so there is nothing to undo." : "There is nothing to undo yet." });
    versions = versions.slice(0, -1);
    return push({ who: "kit", text: `Back to ${naming(cur())}. What next?`, files: cur(), chips: ideas(cur()) });
  }
  let input = cur();
  if (isRedo(text) && !files.length && versions.length > 1) {
    versions = /start over|original/i.test(text) ? versions.slice(0, 1) : versions.slice(0, -1);
    input = cur();
    text = text.replace(/\b(?:instead|rather|actually|i meant|not that|start over|from the original(?: file)?|with the original(?: file)?)\b,?/gi, " ").trim();
    if (!text) return push({ who: "kit", text: `Back to ${naming(input)}. What should I do with ${input.length > 1 ? "them" : "it"}?`, chips: ideas(input) });
  }

  const p = await planFor(text, input);
  if (p.ask) {
    asking = p.ask;
    return push({ who: "kit", text: p.ask.question, chips: p.ask.chips, status: p.ask.more ? "waiting" : undefined });
  }
  const steps: Step[] = p.steps;
  const missing = p.missing.length ? `I can't do ${listOf(p.missing.map((m) => (m.startsWith("“") ? m : `“${m}”`)))}${steps.length ? ", but I can do the rest" : ""}.` : "";
  if (!steps.length && !p.studio) {
    const nothing = !p.missing.length && !p.notes.length;
    return push({
      who: "kit",
      text: [p.tools.length && (wantsTool(text) || !input.length) ? "There is a tool for that." : nothing ? "Okay, I'll leave it as it is." : p.notes.length && !p.missing.length ? "" : input.length || p.tools.length ? missing || "I didn't catch that." : "I didn't catch that. Drop a file and tell me what it should become, or name a tool.", p.tools.length && input.length && !wantsTool(text) ? "These might help:" : ""].filter(Boolean).join(" ") || undefined,
      notes: p.notes,
      tools: p.tools.map((t) => t.id),
      chips: p.tools.length ? undefined : ideas(input),
    });
  }
  // The steps are clear but there is nothing to work on yet.
  const first = steps[0] && TOOL[steps[0].toolId];
  const needs = steps.length ? first.input?.kind !== "none" && steps[0].options.__text === undefined : true;
  if (needs && !input.length) {
    waitingFor = text;
    if (!steps.length) return push({ who: "kit", text: p.studio!.say, studio: p.studio });
    return push({ who: "kit", text: `${missing ? `${missing} ` : ""}Sure. ${first.input?.kind === "text" ? "Paste the text or drop the file" : `Drop the ${NOUN[p.start][/\b(pdfs|photos|pictures|images|files|pics|videos|recordings|these|them|merge|combine|join)\b/i.test(text) ? 1 : 0]}`} here and I'll start.`, steps, notes: p.notes, status: "waiting" });
  }
  if (!steps.length) return push({ who: "kit", text: [missing, p.studio!.say].filter(Boolean).join(" "), studio: p.studio, input });

  const models = [...new Set(steps.map((s) => TOOL[s.toolId].ai).filter((a) => a && !got.get().includes(a.model)).map((a) => `${a!.model} (${a!.size})`))];
  const sure = !p.unsure && !p.missing.length && !models.length;
  const id = push({ who: "kit", text: missing || (p.unsure ? "I think you mean this. Shall I go ahead?" : undefined), steps, notes: p.notes, input, status: "ready", studio: p.studio, models: models.length ? models : undefined });
  if (sure) await run(id);
}
/** Never show a password back. */
const hide = (t: string) => t.replace(/(\b(?:password|passcode|pin)\b\s*(?:is|to|as|:|=)?\s*)(["“]?)([^\s"”]+[^"”]*?)(["”]?)$/i, (m, a, _b, w) => (/^(?:it|this|the|on|from|and|then|protect|please)\b/i.test(w) ? m : `${a}••••••`));
export const ideas = (items: Item[]) => {
  const k = kinds(items);
  return k.length > 1 ? ["Join them into one PDF", "Zip them"] : k[0] === "pdf" && items.length > 1 ? ["Merge them", ...IDEAS.pdf.slice(0, 2)] : k[0] === "image" && items.length > 1 ? ["Put them in one PDF", "Make each under 100 KB", "Combine side by side", "Make a collage"] : IDEAS[k[0] ?? "none"];
};

/* ---------- running ---------- */

export const setStepOptions = (id: number, i: number, options: Options) => patch(id, (t) => ({ steps: t.steps!.map((s, k) => (k === i ? { ...s, options } : s)) }));
export const removeStep = (id: number, i: number) => patch(id, (t) => ({ steps: t.steps!.filter((_, k) => k !== i) }));

export async function run(id: number) {
  const turn = state.turns.find((t) => t.id === id);
  if (!turn?.steps?.length || state.busy) return;
  const ctl = (abort = new AbortController());
  const input = turn.input ?? [];
  const t0 = performance.now();
  // Running an earlier turn again continues from what it started with.
  const at = versions.indexOf(input);
  if (at >= 0) versions = versions.slice(0, at + 1);
  set({ busy: true });
  patch(id, { status: "running", states: {}, result: undefined, facts: undefined, gain: undefined });
  const on = (i: number, s: StepState) => !ctl.signal.aborted && patch(id, (t) => ({ states: { ...t.states, [i]: s } }));
  let i = 0;
  try {
    let data = input;
    for (; i < turn.steps.length; i++) {
      const { toolId, options, only } = turn.steps[i];
      const t = TOOL[toolId];
      const { __text, ...opts } = options;
      if (__text !== undefined) data = [{ kind: "text", text: String(__text) }];
      on(i, { status: "running", progress: 0 });
      const ctx = { signal: ctl.signal, progress: (p: number, note?: string) => on(i, { status: "running", progress: p, note }) };
      if (only) {
        const out: Item[] = [];
        for (const d of data) out.push(...(typeOf(d) === only ? await runStep(t, [d], opts, ctx) : [d]));
        data = out;
      } else data = await runStep(t, data, opts, ctx);
      const next = turn.steps[i + 1] && TOOL[turn.steps[i + 1].toolId];
      if (next?.input?.kind === "files" && data.some((d) => d.kind === "file")) data = data.filter((d) => d.kind === "file");
      if (ctl.signal.aborted) throw new DOMException("Cancelled", "AbortError");
      if (!data.length || data.every((d) => (d.kind === "text" ? !d.text.trim() : !d.blob.size))) throw new Error(t.output === "text" ? "There was no text to find." : "Nothing came out of this step.");
      if (t.ai && !got.get().includes(t.ai.model)) got.set((m) => [...m, t.ai!.model]);
      on(i, { status: "done", progress: 1 });
    }
    const { facts, gain } = await check(turn.steps, input, data);
    if (ctl.signal.aborted) throw new DOMException("Cancelled", "AbortError");
    if (input.length) versions = [...versions, data];
    else versions = [data];
    patch(id, { status: "done", result: data, facts, gain, saved: false, chips: turn.studio ? undefined : next(data, turn.steps) });
    if (shelfPrefs.get().remember && !turn.steps.some((s) => TOOL[s.toolId].category === "security")) void keepOnShelf(data.filter((d): d is FileItem => d.kind === "file"), true);
    logRun({ toolId: turn.steps.at(-1)!.toolId, label: `Assistant · ${turn.steps.map((s) => TOOL[s.toolId].name).join(" → ")}`, inputs: describeItems(input), outputs: describeItems(data), ms: Math.round(performance.now() - t0), ok: true });
  } catch (e) {
    const stopped = ctl.signal.aborted || (e as Error).name === "AbortError";
    patch(id, (t) => ({
      status: stopped ? "stopped" : "error",
      states: { ...t.states, [i]: { status: stopped ? "idle" : "error", progress: 0, note: stopped ? undefined : (e as Error).message } },
      facts: [{ ok: false, text: stopped ? "Stopped. Your file is unchanged." : `${(e as Error).message}${/[.!?]$/.test((e as Error).message) ? "" : "."} Your original is unchanged.` }],
    }));
  } finally {
    if (abort === ctl) set({ busy: false });
  }
}
const next = (data: Item[], done: Step[]) => {
  const small = done.some((s) => /^compress/.test(s.toolId));
  return ideas(data).filter((x) => !(small && /under|smaller/i.test(x)) && !(done.at(-1)?.toolId === "summarize" && /summar/i.test(x)) && !(done.at(-1)?.toolId === "remove-background" && /background/i.test(x))).slice(0, 4);
};

/* ---------- checking the result against the request ---------- */

async function check(steps: Step[], input: Item[], out: Item[]): Promise<{ facts: Fact[]; gain?: [number, number] }> {
  const facts: Fact[] = [];
  const files = out.filter((o): o is FileItem => o.kind === "file");
  const size = steps.findLast((s) => /^compress/.test(s.toolId));
  let gain: [number, number] | undefined;
  if (size && files.length) {
    // Counted the way upload forms do, 1,000 bytes to a KB.
    const o = size.options, KB = 1000, say = (n: number) => (n >= 1e6 ? `${+(n / 1e6).toFixed(2)} MB` : `${+(n / 1000).toFixed(n < 1e4 ? 1 : 0)} KB`);
    const min = o.mode === "range" ? Number(o.minKb) * KB : 0;
    const max = o.mode === "kb" ? Number(o.kb) * KB : o.mode === "range" ? Number(o.maxKb) * KB : Infinity;
    const over = files.filter((f) => f.blob.size > max), under = files.filter((f) => f.blob.size < min);
    if (max < Infinity) {
      const lim = min ? `${say(min)} to ${say(max)}` : say(max);
      if (over.length) facts.push({ ok: false, text: `The smallest I could make ${files.length > 1 ? `${over.length} of ${files.length} files` : "it"} is ${say(Math.max(...over.map((f) => f.blob.size)))}, still over ${say(max)}.` });
      else if (under.length) facts.push({ ok: false, text: `${files.length > 1 ? `${under.length} of ${files.length} files are` : "It is"} already below ${say(min)}, at full quality.` });
      else facts.push({ ok: true, text: files.length > 1 ? `Checked: all ${files.length} files are ${min ? "between" : "under"} ${lim}` : `Checked: ${say(files[0].blob.size)}, ${min ? `within ${lim}` : `under ${lim}`}` });
    }
  }
  // The result should be the kind of file the last step promises.
  let want = typeOf(input[0] ?? { kind: "text", text: "" });
  for (const s of steps) want = outOf(TOOL[s.toolId], s.options.__text !== undefined ? "text" : want);
  if (files.length && ["image", "pdf", "audio", "video", "word", "excel", "zip"].includes(want) && files.some((f) => typeOf(f) !== want)) facts.push({ ok: false, text: `This came out as ${files[0].name.split(".").pop()?.toUpperCase()}, not what I expected. Please look before you use it.` });
  const a = sizeOf(input), b = sizeOf(files);
  if (a && b && b < a * 0.97 && files.length <= input.length && (size || kinds(input)[0] === kinds(out)[0])) gain = [a, b];
  return { facts, gain };
}

/** Short, true details of a result, read from the file itself. */
export async function detailsOf(f: FileItem): Promise<string> {
  const parts = [formatBytes(f.blob.size)];
  try {
    if (f.blob.type.startsWith("image/")) {
      const b = await createImageBitmap(f.blob);
      parts.push(`${b.width} × ${b.height}`);
      b.close();
    } else if (f.blob.type === "application/pdf" && f.blob.size < 60e6) {
      const d = await openPdf(f.blob);
      parts.push(`${d.numPages} page${d.numPages > 1 ? "s" : ""}`);
    }
  } catch {}
  return parts.join(" · ");
}
