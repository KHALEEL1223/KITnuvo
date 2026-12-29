"use client";

// Automations: the same steps over many files, one after the other. It lives outside the page,
// so the queue keeps going while you look at something else in Kitnuvo.
import { useSyncExternalStore } from "react";
import { TOOL } from "@/tools";
import { fits, outOf, typeOf, type DT } from "./assistant";
import { go } from "./bridge";
import { accepts } from "./detect";
import { announceSaved, baseName, holdBitmaps } from "./helpers";
import { describeItems, runTool } from "./run";
import { logRun } from "./store";
import { toast } from "./toast";
import { asFile } from "./transfer";
import type { FileItem, Item, Options, Tool, Workflow } from "./types";

export type Step = { id: string; toolId: string; options?: Options };
export type Group = NonNullable<Workflow["group"]>;
export type Source = FileItem & { /** Folder it came from, without a leading slash. */ dir?: string };
export type Job = {
  id: number;
  label: string;
  dir: string;
  items: Item[];
  size: number;
  status: "waiting" | "running" | "done" | "error";
  step: number;
  p: number;
  note?: string;
  error?: string;
  out: { name: string; item: Item }[];
  outSize: number;
  /** Files that failed inside a joined job, while the rest went on. */
  left: { name: string; why: string }[];
  ms: number;
  saved?: boolean;
};
type State = { jobs: Job[]; steps: Step[]; phase: "idle" | "running" | "paused" | "stopping"; title: string; naming: string; group: Group; folder: string | null; saveError?: string };

let state: State = { jobs: [], steps: [], phase: "idle", title: "", naming: "{name}", group: "each", folder: null };
const EMPTY = state;
const subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
const set = (p: Partial<State>) => ((state = { ...state, ...p }), tell());
export const useBatch = () => useSyncExternalStore((f) => (subs.add(f), () => subs.delete(f)), () => state, () => EMPTY);
const patch = (id: number, p: Partial<Job>, quiet = false) => {
  state = { ...state, jobs: state.jobs.map((j) => (j.id === id ? { ...j, ...p } : j)) };
  if (!quiet) tell();
};

/* ---------- what the steps need ---------- */

/** Tools that turn several files into one result. */
const JOINS = new Set("images-to-pdf jpg-to-pdf png-to-pdf webp-to-pdf merge-pdf pdf-interleave compare-pdf zip-files tar-create file-joiner merge-csv merge-text-files bulk-rename audio-joiner merge-videos add-audio-to-video image-collage combine-images compare-images images-to-gif images-to-video sprite-sheet-generator stitch-screenshots compare-files duplicate-file-finder file-list-to-csv media-duration-total file-checksum media-info".split(" "));
export const joins = (id: string) => JOINS.has(id);
export const groupFor = (steps: { toolId: string }[]): Group => (steps.some((s) => joins(s.toolId)) ? "all" : "each");

const startOf = (t?: Tool): DT => (["image", "pdf", "audio", "video", "excel", "word", "ppt", "csv", "json", "zip", "text"] as DT[]).find((d) => t && fits(t, d)) ?? "other";
/** What each step is given, and whether it can use it. */
export function flow(steps: { toolId: string }[]): { gets: DT; ok: boolean }[] {
  let dt = startOf(TOOL[steps[0]?.toolId]);
  return steps.map(({ toolId }, i) => {
    const t = TOOL[toolId], gets = dt, ok = i === 0 || dt === "other" || fits(t, dt) || (t.input?.kind === "files" && dt === "text" && fits(t, "csv"));
    dt = outOf(t, dt);
    return { gets, ok };
  });
}
export const typeAfter = (steps: { toolId: string }[]): DT => steps.reduce((dt, s) => outOf(TOOL[s.toolId], dt), startOf(TOOL[steps[0]?.toolId]));
/** A step that turns what comes out into what the next tool needs. */
export function bridge(from: DT, to: Tool): string | null {
  const m: [DT, DT, string][] = [["pdf", "image", "pdf-to-images"], ["image", "pdf", "images-to-pdf"], ["word", "pdf", "word-to-pdf"], ["excel", "pdf", "excel-to-pdf"], ["ppt", "pdf", "powerpoint-to-pdf"], ["text", "pdf", "text-to-pdf"], ["pdf", "text", "pdf-to-text"], ["image", "text", "image-to-text"], ["audio", "text", "speech-to-text"], ["video", "audio", "video-to-mp3"], ["excel", "csv", "excel-to-csv"]];
  return m.find(([a, b, id]) => a === from && fits(to, b) && TOOL[id])?.[2] ?? null;
}

/** Passwords are never written down with an automation. */
export const isSecret = (toolId: string, key: string) => /^(pw|pass|old|owner)$/.test(key) || (/^(hmac|jwt)-generator$/.test(toolId) && key === "key") || (toolId === "steganography" && key === "msg");
export const withoutSecrets = (steps: { toolId: string; options?: Options }[]) => steps.map(({ toolId, options }) => ({ toolId, ...(options && { options: Object.fromEntries(Object.entries(options).filter(([k]) => !isSecret(toolId, k))) }) }));

/* ---------- files in ---------- */

const JUNK = /(^|\/)(\.[^/]*|thumbs\.db|desktop\.ini|__macosx(\/.*)?)$/i;
const src = (f: File, dir: string): Source => ({ kind: "file", blob: f, name: f.name, dir });
export const fromInput = (l: Iterable<File>): Source[] => [...l].filter((f) => !JUNK.test(f.webkitRelativePath || f.name)).map((f) => src(f, f.webkitRelativePath ? f.webkitRelativePath.split("/").slice(0, -1).join("/") : ""));
/** Files and whole folders dropped from the computer. */
export async function fromDrop(d: DataTransfer): Promise<Source[]> {
  const entries = [...d.items].map((i) => i.webkitGetAsEntry?.()).filter((e): e is FileSystemEntry => !!e);
  if (!entries.length) return fromInput(d.files);
  const out: Source[] = [];
  const walk = async (e: FileSystemEntry, dir: string): Promise<void> => {
    if (JUNK.test(e.name)) return;
    if (e.isFile) return void out.push(src(await new Promise<File>((ok, no) => (e as FileSystemFileEntry).file(ok, no)), dir));
    const r = (e as FileSystemDirectoryEntry).createReader(), here = dir ? `${dir}/${e.name}` : e.name;
    // A folder hands out 100 names at a time.
    for (;;) {
      const part = await new Promise<FileSystemEntry[]>((ok, no) => r.readEntries(ok, no));
      if (!part.length) break;
      for (const x of part) await walk(x, here);
    }
  };
  for (const e of entries) await walk(e, "");
  return out;
}
export const canUse = (t: Tool | undefined, f: FileItem) => !t || t.input?.kind !== "files" || accepts(t, { name: f.name, type: f.blob.type }) || (!f.blob.type && fits(t, typeOf(f)));

/* ---------- names out ---------- */

const clean = (s: string) => s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/\s+/g, " ").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 150);
const pad = (n: number, w: number) => String(n).padStart(w, "0");
/** {name} the first file's name, {n} its number, {date} today, {folder} the folder it was in. */
export function nameFor(pattern: string, job: { label: string; dir: string }, n: number, total: number, made: string, k: number, of: number): string {
  const d = new Date(), ext = /\.[a-z0-9]{1,8}$/i.exec(made)?.[0] ?? "";
  const base = clean((pattern.trim() || "{name}").replace(/\{(name|n|date|folder)\}/gi, (_, t: string) => ({ name: baseName(job.label), n: pad(n, Math.max(2, String(total).length)), date: `${d.getFullYear()}-${pad(d.getMonth() + 1, 2)}-${pad(d.getDate(), 2)}`, folder: job.dir.split("/").pop() || "files" })[t.toLowerCase() as "n"])) || pad(n, 2);
  return `${/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(base) ? `${base}-file` : base}${of > 1 ? `-${pad(k + 1, String(of).length)}` : ""}${ext}`;
}
/** The same name twice in one folder gets a number, whatever its capitals. */
export function unique(name: string, taken: Set<string>): string {
  let out = name;
  for (let i = 2; taken.has(out.toLowerCase()); i++) out = `${baseName(name)} (${i})${/\.[^.]+$/.exec(name)?.[0] ?? ""}`;
  taken.add(out.toLowerCase());
  return out;
}

/* ---------- the queue ---------- */

let seq = 0;
let ctl: AbortController | null = null;
/** The engines are shared, so a cancelled step must really end before the next one starts. */
let tail: Promise<unknown> = Promise.resolve();
let folder: FileSystemDirectoryHandle | null = null;
let looping = false;

export const canSaveToFolder = () => typeof window !== "undefined" && "showDirectoryPicker" in window && window.self === window.top;
export async function pickFolder() {
  try {
    folder = await (window as unknown as { showDirectoryPicker(o: object): Promise<FileSystemDirectoryHandle> }).showDirectoryPicker({ mode: "readwrite", id: "kitnuvo-out" });
    set({ folder: folder.name, saveError: undefined });
    return true;
  } catch {
    return false;
  }
}
export const forgetFolder = () => ((folder = null), set({ folder: null }));

export function load(items: Item[], group: Group) {
  const files = items.filter((i): i is Source => i.kind === "file");
  const make = (list: Item[], label: string, dir: string): Job => ({ id: ++seq, label, dir, items: list, size: list.reduce((n, i) => n + (i.kind === "file" ? i.blob.size : i.text.length), 0), status: "waiting", step: 0, p: 0, out: [], outSize: 0, left: [], ms: 0 });
  let jobs: Job[];
  if (!files.length) jobs = items.length ? [make(items, items[0].kind === "text" ? (items[0].name ?? "text.txt") : "text.txt", "")] : [];
  else if (group === "each") jobs = files.map((f) => make([f], f.name, f.dir ?? ""));
  else {
    const by = new Map<string, Source[]>();
    for (const f of files) by.set(group === "folder" ? (f.dir ?? "") : "", [...(by.get(group === "folder" ? (f.dir ?? "") : "") ?? []), f]);
    jobs = [...by].map(([dir, l]) => make(l, group === "folder" && dir ? `${dir.split("/").pop()!.replace(/\./g, "_")}` : l[0].name, group === "folder" ? dir.split("/").slice(0, -1).join("/") : ""));
  }
  set({ jobs, group, phase: "idle", saveError: undefined });
}
export const clear = () => state.phase === "idle" && set({ jobs: [], saveError: undefined });
export const remove = (id: number) => state.jobs.find((j) => j.id === id)?.status !== "running" && set({ jobs: state.jobs.filter((j) => j.id !== id) });

async function runJob(job: Job, steps: Step[], signal: AbortSignal): Promise<{ out: Item[]; left: Job["left"] }> {
  let data = job.items;
  const left: Job["left"] = [];
  let last = 0;
  const say = (step: number, p: number, note?: string) => {
    const now = performance.now();
    if (signal.aborted || now - last < 120) return;
    last = now;
    patch(job.id, { step, p, note });
  };
  for (const [i, s] of steps.entries()) {
    const t = TOOL[s.toolId];
    if (!t?.run) throw new Error("One of these steps no longer exists.");
    patch(job.id, { step: i, p: 0, note: undefined });
    const files = data.filter((d): d is FileItem => d.kind === "file");
    // Joining tools get everything at once. The others go file by file, so one bad file can't stop the rest.
    const parts: Item[][] = files.length > 1 && !joins(t.id) && t.input?.kind === "files" ? files.map((f) => [f]) : [data];
    const next: Item[] = [];
    for (const [k, part] of parts.entries()) {
      const free = holdBitmaps(part.flatMap((d) => (d.kind === "file" ? [d.blob] : [])));
      try {
        next.push(...(await runTool(t, part, s.options ?? {}, { signal, progress: (p, note) => say(i, (k + p) / parts.length, parts.length > 1 ? `${k + 1} of ${parts.length}${note ? ` · ${note}` : ""}` : note) }, undefined, true)));
      } catch (e) {
        if (signal.aborted || parts.length === 1) throw e;
        left.push({ name: (part[0] as FileItem).name, why: (e as Error).message });
      } finally {
        free();
      }
      if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
    }
    if (!next.length && left.length) throw new Error(left[0].why);
    data = i < steps.length - 1 && TOOL[steps[i + 1].toolId]?.input?.kind === "files" && next.some((d) => d.kind === "file") ? next.filter((d) => d.kind === "file") : next;
    if (!data.length || data.every((d) => (d.kind === "text" ? !d.text.trim() : !d.blob.size))) throw new Error(t.output === "text" ? "There was no text to find." : "Nothing came out of this step.");
  }
  return { out: data, left };
}

/** Rename results by the pattern. Runs again when the pattern changes, so names always match it. */
function named(jobs: Job[], pattern: string): Job[] {
  const taken = new Map<string, Set<string>>();
  return jobs.map((j, n) => {
    if (!j.out.length || j.saved) {
      if (j.saved) j.out.forEach((o) => (taken.get(j.dir) ?? taken.set(j.dir, new Set()).get(j.dir)!).add(o.name.toLowerCase()));
      return j;
    }
    const t = taken.get(j.dir) ?? taken.set(j.dir, new Set()).get(j.dir)!;
    return { ...j, out: j.out.map((o, k) => ({ ...o, name: unique(nameFor(pattern, j, n + 1, jobs.length, asFile(o.item).name, k, j.out.length), t) })) };
  });
}
export const setNaming = (naming: string) => set({ naming, jobs: named(state.jobs, naming) });

async function writeOut(job: Job) {
  if (!folder) return;
  let dir = folder;
  for (const d of job.dir.split("/").filter(Boolean)) dir = await dir.getDirectoryHandle(clean(d) || "folder", { create: true });
  const out: Job["out"] = [];
  for (const o of job.out) {
    // Never write over a file that is already there, the original least of all.
    let name = o.name;
    for (let i = 2; await dir.getFileHandle(name).then(() => true, (e: Error) => e.name === "TypeMismatchError"); i++) name = `${baseName(o.name)} (${i})${/\.[^.]+$/.exec(o.name)?.[0] ?? ""}`;
    const h = await dir.getFileHandle(name, { create: true });
    const w = await h.createWritable();
    try {
      await w.write(asFile(o.item).blob);
      await w.close();
    } catch (e) {
      await w.abort().catch(() => {});
      await dir.removeEntry(name).catch(() => {});
      throw e;
    }
    // From here on the copy on disk is used, so it stops taking up memory.
    out.push({ name, item: o.item.kind === "file" ? { kind: "file", name, blob: await h.getFile() } : o.item });
  }
  patch(job.id, { out, saved: true });
}

export async function saveDone(jobs: Job[]): Promise<number> {
  let n = 0;
  try {
    for (const j of jobs) if (state.jobs.some((x) => x.id === j.id)) (await writeOut(state.jobs.find((x) => x.id === j.id)!), (n += j.out.length));
  } catch {
    set({ saveError: "That folder can't be written to any more. The results are still here, so you can download them as a ZIP." });
  } finally {
    forgetFolder();
  }
  return n;
}

/** Run everything that is still waiting. `only` runs one file, to try the steps out. */
export async function start(steps: Step[], title: string, only?: number) {
  if (state.phase === "running" || state.phase === "stopping") return;
  // Resumed while the last file was still being finished: the same queue simply goes on.
  if (looping) return set({ phase: "running" });
  looping = true;
  const c = (ctl = new AbortController());
  set({ phase: "running", steps, title, saveError: undefined });
  const t0 = performance.now();
  let ran = 0;
  await tail;
  const first = steps[0] && TOOL[steps[0].toolId];
  while (!c.signal.aborted && (state.phase as string) === "running") {
    const job = only !== undefined ? (ran ? undefined : state.jobs.find((j) => j.id === only)) : state.jobs.find((j) => j.status === "waiting");
    if (!job) break;
    ran++;
    const t = performance.now();
    patch(job.id, { status: "running", step: 0, p: 0, error: undefined, note: undefined, out: [], left: [], saved: false });
    const work = runJob(job, steps, c.signal);
    tail = work.catch(() => {});
    try {
      const bad = job.items.find((i) => i.kind === "file" && !canUse(first, i));
      const r = await Promise.race([work, new Promise<never>((_, no) => c.signal.addEventListener("abort", () => no(new DOMException("Cancelled", "AbortError"))))]).catch((e: Error) => {
        if (bad && bad.kind === "file" && e.name !== "AbortError") throw new Error(`${first.name} can't open this kind of file.`);
        throw e;
      });
      patch(job.id, { status: "done", p: 1, step: steps.length, note: undefined, left: r.left, out: r.out.map((item) => ({ name: asFile(item).name, item })), outSize: r.out.reduce((n, i) => n + asFile(i).blob.size, 0), ms: performance.now() - t }, true);
      set({ jobs: named(state.jobs, state.naming) });
      if (folder && only === undefined)
        await writeOut(state.jobs.find((j) => j.id === job.id)!).catch((e: Error) => {
          set({ saveError: e.name === "QuotaExceededError" ? "That disk is full. The results are still here, so you can download them as a ZIP." : "That folder can't be written to any more. The results are still here, so you can download them as a ZIP." });
          folder = null;
        });
    } catch (e) {
      const stopped = c.signal.aborted || (e as Error).name === "AbortError";
      patch(job.id, stopped ? { status: "waiting", p: 0, step: 0, note: undefined } : { status: "error", error: (e as Error).message || "Something went wrong with this file.", ms: performance.now() - t });
    }
  }
  if (c.signal.aborted) await tail;
  looping = false;
  const paused = (state.phase as string) === "paused";
  if (!paused) set({ phase: "idle", folder: folder?.name ?? null });
  const done = state.jobs.filter((j) => j.status === "done"), bad = state.jobs.filter((j) => j.status === "error").length;
  if (ran && !paused && !c.signal.aborted && only === undefined) {
    logRun({ toolId: steps.at(-1)!.toolId, label: `Automation · ${title || steps.map((s) => TOOL[s.toolId].name).join(" → ")}`, inputs: describeItems(state.jobs.flatMap((j) => j.items)), outputs: `${done.length} done${bad ? `, ${bad} failed` : ""}`, ms: Math.round(performance.now() - t0), ok: !bad });
    const away = !window.location.pathname.startsWith("/workflows");
    (bad ? toast.error : toast.success)(bad ? `Automation finished. ${bad} of ${state.jobs.length} failed` : "Automation finished", away ? { action: { label: "Open", onClick: () => go("/workflows?run=now") } } : undefined);
  }
}
/** The file being worked on is finished first. */
export const pause = () => state.phase === "running" && set({ phase: "paused" });
export const cancel = () => {
  if (state.phase === "paused" && !looping) return set({ phase: "idle" });
  if (state.phase !== "running" && state.phase !== "paused") return;
  set({ phase: "stopping" });
  ctl?.abort();
};
export const retry = (id?: number) => set({ jobs: state.jobs.map((j) => (j.status === "error" && (id === undefined || j.id === id) ? { ...j, status: "waiting", error: undefined } : j)) });
/** Steps changed: earlier results no longer match them. */
export const again = () => set({ jobs: state.jobs.map((j) => ({ ...j, status: "waiting", out: [], outSize: 0, left: [], error: undefined, saved: false })) });

export const results = (jobs = state.jobs): FileItem[] => jobs.flatMap((j) => j.out.map((o) => ({ ...asFile(o.item), name: o.name })));
export const markSaved = (ids: number[]) => set({ jobs: state.jobs.map((j) => (ids.includes(j.id) ? { ...j, saved: true } : j)) });
export const unsaved = () => state.jobs.some((j) => j.status === "done" && !j.saved);

if (typeof window !== "undefined")
  window.addEventListener("beforeunload", (e) => {
    if (state.phase === "running" || state.phase === "paused") e.preventDefault();
  });

/* ---------- ZIP, a little at a time ---------- */

/** Reads one file at a time, so a big ZIP doesn't need all of them in memory. Over about 3.9 GB it becomes several ZIPs. */
export async function zipResults(jobs: Job[], name: string, onP: (p: number) => void): Promise<FileItem[]> {
  const { Zip, ZipPassThrough, ZipDeflate } = await import("fflate");
  const all = jobs.flatMap((j) => j.out.map((o) => ({ path: [...j.dir.split("/").filter(Boolean).map((d) => clean(d) || "folder"), o.name].join("/"), blob: asFile(o.item).blob })));
  const total = all.reduce((n, f) => n + f.blob.size, 0) || 1;
  const zips: Blob[] = [];
  let seen = 0, at = 0;
  while (at < all.length) {
    let parts: BlobPart[] = [], held = 0, size = 0;
    const blobs: Blob[] = [];
    let fail: Error | null = null;
    const z = new Zip((err, chunk) => {
      if (err) return void (fail = err);
      parts.push(chunk as BlobPart);
      held += chunk.length;
      if (held > 32e6) (blobs.push(new Blob(parts)), (parts = []), (held = 0));
    });
    do {
      const f = all[at++], e = /^text\/|json|svg/.test(f.blob.type) ? new ZipDeflate(f.path, { level: 6 }) : new ZipPassThrough(f.path);
      z.add(e);
      const r = f.blob.stream().getReader();
      for (;;) {
        const { done, value } = await r.read();
        if (done) break;
        e.push(value);
        seen += value.length;
        onP(seen / total);
      }
      e.push(new Uint8Array(0), true);
      size += f.blob.size;
      if (fail) throw fail;
    } while (at < all.length && size + all[at].blob.size < 3.9e9);
    z.end();
    zips.push(new Blob([...blobs, ...parts], { type: "application/zip" }));
  }
  const base = clean(name) || "kitnuvo-results";
  return zips.map((blob, i) => ({ kind: "file", blob, name: zips.length > 1 ? `${base}-part-${i + 1}.zip` : `${base}.zip` }));
}
export const saidSaved = (f: FileItem) => announceSaved(f.blob, f.name);

/* ---------- recipes as files ---------- */

export type Recipe = Pick<Workflow, "name" | "steps" | "group" | "naming">;
export const recipeFile = (l: Recipe[]) => new Blob([JSON.stringify({ kitnuvo: "automations", version: 1, automations: l.map((r) => ({ name: r.name, group: r.group, naming: r.naming, steps: withoutSecrets(r.steps) })) }, null, 2)], { type: "application/json" });

/** Only known tools and settings that fit them are taken from the file. */
export function readRecipes(text: string): { list: Recipe[]; notes: string[] } {
  let j: { kitnuvo?: string; automations?: unknown };
  try {
    j = JSON.parse(text);
  } catch {
    throw new Error("This isn't a Kitnuvo automation file.");
  }
  if (j?.kitnuvo !== "automations" || !Array.isArray(j.automations)) throw new Error("This isn't a Kitnuvo automation file.");
  const notes: string[] = [], list: Recipe[] = [];
  for (const r of j.automations.slice(0, 100) as Record<string, unknown>[]) {
    const steps: Recipe["steps"] = [];
    let gone = 0;
    for (const s of (Array.isArray(r?.steps) ? r.steps.slice(0, 30) : []) as { toolId?: unknown; options?: Record<string, unknown> }[]) {
      const t = typeof s?.toolId === "string" && Object.hasOwn(TOOL, s.toolId) ? TOOL[s.toolId] : null;
      if (!t?.run) { gone++; continue; }
      const options: Options = {};
      for (const f of t.options ?? []) {
        const v = s.options && Object.hasOwn(s.options, f.key) ? s.options[f.key] : undefined;
        if (v === undefined || isSecret(t.id, f.key)) continue;
        if (f.type === "toggle") typeof v === "boolean" && (options[f.key] = v);
        else if (f.type === "select") f.choices.some((c) => c.value === String(v)) && (options[f.key] = String(v));
        else if (f.type === "number" || f.type === "range" || f.type === "size") {
          const n = Number(v);
          if (Number.isFinite(n)) options[f.key] = "min" in f ? Math.min(f.max ?? Infinity, Math.max(f.min ?? -Infinity, n)) : Math.max(1, n);
        } else if (f.type === "color") /^#[0-9a-f]{6}$/i.test(String(v)) && (options[f.key] = String(v));
        else options[f.key] = String(v).slice(0, 5000);
      }
      steps.push({ toolId: t.id, options });
    }
    const name = clean(String(r?.name ?? "")).slice(0, 80) || "Automation";
    if (gone) notes.push(`${name}: ${gone} step${gone > 1 ? "s" : ""} left out, because this Kitnuvo doesn't have ${gone > 1 ? "them" : "it"}.`);
    if (steps.length) list.push({ name, steps, group: ["each", "folder", "all"].includes(String(r.group)) ? (r.group as Group) : groupFor(steps), naming: typeof r.naming === "string" ? r.naming.slice(0, 120) : undefined });
  }
  if (!list.length) throw new Error("There are no automations in this file that work here.");
  return { list, notes };
}

/** Steps handed over by the assistant, waiting for the page to open. */
let draft: Workflow | null = null;
export const setDraftFlow = (w: Workflow) => (draft = w);
export const draftFlow = () => draft;
