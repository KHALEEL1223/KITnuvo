"use client";

// Studio projects and the pictures, clips and sounds in them. Kept in this browser (IndexedDB) and nowhere else.
import { useSyncExternalStore } from "react";
import { toast } from "@/lib/toast";
import { loadBitmap } from "@/lib/helpers";
import { persisted } from "@/lib/store";
import { uid, type Design } from "./model";

export type Asset = { id: string; blob: Blob; name: string; type: string };
export type Project = { id: string; kind: "design" | "video"; name: string; at: number; w: number; h: number; n: number; thumb?: string; data: unknown; assets: string[] };

/* ---------- database ---------- */

let dbp: Promise<IDBDatabase> | null = null;
const db = () =>
  (dbp ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("kitnuvo-studio", 1);
    r.onupgradeneeded = () => (r.result.createObjectStore("projects", { keyPath: "id" }), r.result.createObjectStore("assets", { keyPath: "id" }));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.onblocked = () => no(new Error("blocked"));
  }));
async function tx<T>(store: "projects" | "assets", mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const t = (await db()).transaction(store, mode), r = f(t.objectStore(store));
  return new Promise((ok, no) => {
    t.oncomplete = () => ok(r?.result);
    t.onerror = t.onabort = () => no(t.error ?? r?.error ?? new Error("Storage failed"));
  });
}

/** Storage is blocked (private window): work goes on, but only until the page closes. */
let memory = false;
let warned = 0;
function trouble(e: unknown) {
  if ((e as Error)?.name === "QuotaExceededError") {
    if (Date.now() - warned > 30_000) toast.error("This device has no space left, so your latest changes aren't saved. Export your work, or delete an old project.", { duration: 9000 });
    warned = Date.now();
  } else memory = true;
}
export const isMemory = () => memory;

/* ---------- projects ---------- */

let list: Project[] = [];
let ready = false;
const subs = new Set<() => void>();
let snap = { list, ready };
const tell = () => ((snap = { list, ready }), subs.forEach((f) => f()));
const EMPTY = { list: [] as Project[], ready: false };
export async function refresh() {
  try {
    const n = memory ? null : readNote();
    if (n) {
      const old = await tx("projects", "readonly", (s) => s.get(n.id) as IDBRequest<Project>);
      if (!old || old.at < n.at) await tx("projects", "readwrite", (s) => s.put(n));
    }
    if (!memory) list = ((await tx("projects", "readonly", (s) => s.getAll() as IDBRequest<Project[]>)) ?? []).sort((a, b) => b.at - a.at);
  } catch (e) {
    trouble(e);
  }
  ready = true;
  tell();
}
export const useProjects = () => useSyncExternalStore((f) => (subs.add(f), ready || void refresh(), () => subs.delete(f)), () => snap, () => EMPTY);
export async function saveProject(p: Project): Promise<boolean> {
  list = [p, ...list.filter((x) => x.id !== p.id)];
  tell();
  if (memory) return false;
  try {
    await tx("projects", "readwrite", (s) => s.put(p));
    return true;
  } catch (e) {
    trouble(e);
    return false;
  }
}
const NOTE = "tv.studio.note";
export function leaveNote(p: Project) {
  try {
    localStorage.setItem(NOTE, JSON.stringify(p));
  } catch {}
}
/** The last change of a page that closed before it could be saved. */
function readNote(): Project | null {
  try {
    const p = JSON.parse(localStorage.getItem(NOTE) ?? "null") as Project | null;
    localStorage.removeItem(NOTE);
    return p?.id && p.data ? p : null;
  } catch {
    return null;
  }
}
export async function getProject(id: string): Promise<Project | undefined> {
  const here = list.find((p) => p.id === id);
  if (here || memory) return here;
  try {
    const p = await tx("projects", "readonly", (s) => s.get(id) as IDBRequest<Project>);
    return p;
  } catch (e) {
    trouble(e);
  }
}
export async function copyProject(p: Project) {
  await saveProject({ ...p, id: uid(), name: `${p.name} copy`, at: Date.now() });
}
/** Hides it at once, and really deletes it (with files no other project uses) once the undo has passed. */
export function deleteProject(p: Project) {
  list = list.filter((x) => x.id !== p.id);
  tell();
  let undone = false;
  const back = () => ((undone = true), (list = [p, ...list].sort((a, b) => b.at - a.at)), tell());
  toast(`${p.name} deleted`, { duration: 7000, action: { label: "Undo", onClick: back } });
  setTimeout(async () => {
    if (undone || memory) return;
    try {
      await tx("projects", "readwrite", (s) => s.delete(p.id));
      const rest = (await tx("projects", "readonly", (s) => s.getAll() as IDBRequest<Project[]>)) ?? [];
      const used = new Set([...rest.flatMap((x) => x.assets), brand.get().logo]);
      await tx("assets", "readwrite", (s) => p.assets.filter((a) => !used.has(a)).forEach((a) => s.delete(a)));
    } catch (e) {
      trouble(e);
    }
  }, 7500);
}

/* ---------- files inside projects ---------- */

const blobs = new Map<string, Asset>();
export async function addAsset(blob: Blob, name: string): Promise<string> {
  const a: Asset = { id: uid() + uid(), blob: new Blob([blob], { type: blob.type }), name, type: blob.type };
  blobs.set(a.id, a);
  if (!memory)
    try {
      await tx("assets", "readwrite", (s) => s.put(a));
    } catch (e) {
      trouble(e);
    }
  return a.id;
}
export async function getAsset(id: string): Promise<Asset | undefined> {
  if (blobs.has(id)) return blobs.get(id);
  try {
    const a = await tx("assets", "readonly", (s) => s.get(id) as IDBRequest<Asset>);
    if (a) blobs.set(id, a);
    return a;
  } catch (e) {
    trouble(e);
  }
}

/** Decoded pictures, ready to draw. */
const pics = new Map<string, HTMLCanvasElement | "wait" | "gone">();
const waiting = new Map<string, Promise<HTMLCanvasElement | null>>();
const drawn = new Set<() => void>();
let ver = 0;
/** Changes whenever a picture has finished loading, so canvases know to redraw. */
export const usePics = () => useSyncExternalStore((f) => (drawn.add(f), () => drawn.delete(f)), () => ver, () => 0);
const MAX = 4600;
export function setPic(id: string, c: HTMLCanvasElement) {
  pics.set(id, c);
  ver++;
  drawn.forEach((f) => f());
}
export function loadPic(id: string): Promise<HTMLCanvasElement | null> {
  const p = pics.get(id);
  if (p instanceof HTMLCanvasElement) return Promise.resolve(p);
  if (!waiting.has(id))
    waiting.set(
      id,
      (async () => {
        try {
          const a = await getAsset(id);
          if (!a) throw new Error("missing");
          const c = toCanvas(await loadBitmap(a.blob));
          setPic(id, c);
          return c;
        } catch {
          pics.set(id, "gone");
          ver++;
          drawn.forEach((f) => f());
          return null;
        } finally {
          waiting.delete(id);
        }
      })(),
    );
  return waiting.get(id)!;
}
function toCanvas(b: ImageBitmap): HTMLCanvasElement {
  const k = Math.min(1, MAX / Math.max(b.width, b.height)), c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(b.width * k));
  c.height = Math.max(1, Math.round(b.height * k));
  const x = c.getContext("2d")!;
  x.imageSmoothingQuality = "high";
  x.drawImage(b, 0, 0, c.width, c.height);
  b.close();
  return c;
}
/** The picture if it is loaded; otherwise starts loading it. */
export function pic(id: string): HTMLCanvasElement | null {
  const p = pics.get(id);
  if (p instanceof HTMLCanvasElement) return p;
  if (!p) (pics.set(id, "wait"), void loadPic(id));
  return null;
}
export const isGone = (id: string) => pics.get(id) === "gone";
/** Store a picture file and have it ready to draw. */
export async function addPicture(f: Blob, name: string): Promise<{ id: string; w: number; h: number }> {
  let c: HTMLCanvasElement;
  try {
    c = toCanvas(await loadBitmap(f));
  } catch {
    throw new Error(`${name} couldn't be opened as a picture.`);
  }
  const id = await addAsset(f, name);
  setPic(id, c);
  return { id, w: c.width, h: c.height };
}
export async function addCanvas(c: HTMLCanvasElement, name: string): Promise<string> {
  const b = await new Promise<Blob>((ok, no) => c.toBlob((x) => (x ? ok(x) : no(new Error("The picture couldn't be saved."))), "image/png"));
  const id = await addAsset(b, name);
  setPic(id, c);
  return id;
}

/* ---------- your brand ---------- */

export type Brand = { colors: string[]; head?: string; body?: string; logo?: string };
export const brand = persisted<Brand>("tv.brand", { colors: [] }, (v) => ({ ...(v ?? {}), colors: Array.isArray(v?.colors) ? v!.colors.filter((c) => /^#[0-9a-f]{6}$/i.test(c)).slice(0, 12) : [] }));

/* ---------- project files ---------- */

/** One file with the project and everything in it, to back up or open on another device. */
export async function packProject(p: Project): Promise<Blob> {
  const { zipSync, strToU8 } = await import("fflate");
  const files: Record<string, [Uint8Array, { level: 0 | 6 }]> = {};
  const meta: { id: string; name: string; type: string }[] = [];
  const used = JSON.stringify(p.data);
  for (const id of p.assets) {
    if (!used.includes(id)) continue; // left over from undone steps
    const a = await getAsset(id);
    if (!a) continue;
    meta.push({ id, name: a.name, type: a.type });
    files[`files/${id}`] = [new Uint8Array(await a.blob.arrayBuffer()), { level: 0 }];
  }
  files["project.json"] = [strToU8(JSON.stringify({ app: "kitnuvo-studio", v: 1, project: { ...p, assets: meta.map((m) => m.id) }, files: meta })), { level: 6 }];
  return new Blob([zipSync(files) as BlobPart], { type: "application/octet-stream" });
}
export async function unpackProject(f: Blob): Promise<Project> {
  const bad = new Error("This isn't a Kitnuvo Studio project, or the file is damaged.");
  try {
    const { unzipSync, strFromU8 } = await import("fflate");
    const z = unzipSync(new Uint8Array(await f.arrayBuffer()));
    const j = JSON.parse(strFromU8(z["project.json"])) as { app: string; project: Project; files: { id: string; name: string; type: string }[] };
    if (j.app !== "kitnuvo-studio" || !["design", "video"].includes(j.project.kind)) throw bad;
    if (j.project.kind === "design" && !(j.project.data as Design).pages.every((p) => Array.isArray(p.layers))) throw bad;
    // New ids, so opening the same file twice never mixes two projects.
    let data = JSON.stringify(j.project.data);
    const assets: string[] = [];
    for (const m of j.files) {
      if (!z[`files/${m.id}`] || !/^[a-z0-9]{6,}$/.test(m.id)) continue;
      const id = await addAsset(new Blob([z[`files/${m.id}`] as BlobPart], { type: String(m.type) }), String(m.name));
      data = data.replaceAll(m.id, id);
      assets.push(id);
    }
    return { ...j.project, id: uid(), at: Date.now(), data: JSON.parse(data), assets };
  } catch {
    throw bad;
  }
}
