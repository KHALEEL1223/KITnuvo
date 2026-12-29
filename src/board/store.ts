"use client";

// Boards and their pictures, kept in this browser (IndexedDB).
import { drawTo, canvasBlob, loadBitmap } from "@/lib/helpers";
import { uid, type It } from "./model";

export type View = { x: number; y: number; z: number };
export type Paper = "white" | "cream" | "dark";
export type Grid = "dots" | "lines" | "none";
export type Saved = { id: string; name: string; at: number; items: It[]; view?: View; paper: Paper; grid: Grid; thumb?: string };
export const PAPER: Record<Paper, { bg: string; dark: boolean }> = { white: { bg: "#ffffff", dark: false }, cream: { bg: "#fbf6e9", dark: false }, dark: { bg: "#1d2320", dark: true } };

let dbp: Promise<IDBDatabase> | null = null;
const db = () => (dbp ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open("kitnuvo-board", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("boards", { keyPath: "id" }); r.result.createObjectStore("pics"); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
}));
async function tx<T>(store: "boards" | "pics", mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const t = (await db()).transaction(store, mode), r = f(t.objectStore(store));
  return new Promise((ok, no) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error ?? new Error("Storage failed")); });
}
export const listBoards = async () => ((await tx("boards", "readonly", (s) => s.getAll() as IDBRequest<Saved[]>)) ?? []).sort((a, b) => b.at - a.at);
export const saveBoard = (b: Saved) => tx("boards", "readwrite", (s) => s.put(b));
/** Deletes a board; its pictures go too, unless another board uses them. */
export async function dropBoard(id: string) {
  await tx("boards", "readwrite", (s) => s.delete(id));
}
export async function sweep() {
  const used = new Set((await listBoards()).flatMap((b) => b.items.flatMap((i) => (i.img ? [i.img] : [])))), keys = ((await tx("pics", "readonly", (s) => s.getAllKeys())) ?? []) as string[], old = keys.filter((k) => !used.has(k));
  if (old.length) await tx("pics", "readwrite", (s) => old.forEach((k) => s.delete(k)));
}

/* ---------- pictures ---------- */

const pics = new Map<string, ImageBitmap | "wait" | "gone">(), blobs = new Map<string, Blob>();
let ping = () => {};
export const onPic = (f: () => void) => void (ping = f);
export function pic(id: string): ImageBitmap | null {
  const p = pics.get(id);
  if (p === undefined) {
    pics.set(id, "wait");
    void picBlob(id).then(async (b) => { pics.set(id, b ? await createImageBitmap(b) : "gone"); ping(); }).catch(() => pics.set(id, "gone"));
  }
  return p instanceof ImageBitmap ? p : null;
}
export const picBlob = async (id: string) => blobs.get(id) ?? (await tx("pics", "readonly", (s) => s.get(id) as IDBRequest<Blob>).catch(() => undefined));
export async function addPic(f: Blob): Promise<{ id: string; w: number; h: number }> {
  const b = await loadBitmap(f), id = uid(), k = Math.min(1, 2400 / Math.max(b.width, b.height));
  // Big photos are made smaller, so a board full of them stays quick.
  const png = f.type === "image/png" || f.type === "image/svg+xml" || f.type === "image/webp" || f.type === "image/gif";
  const blob = k < 1 || !/^image\/(png|jpe?g|webp)$/.test(f.type) ? await canvasBlob(drawTo(b, b.width * k, b.height * k).canvas, png ? "image/png" : "image/jpeg", 0.88) : f;
  blobs.set(id, blob);
  pics.set(id, k < 1 ? await createImageBitmap(blob) : b);
  await tx("pics", "readwrite", (s) => s.put(blob, id)).catch(() => {});
  return { id, w: b.width, h: b.height };
}
export async function putPic(id: string, blob: Blob) {
  blobs.set(id, blob);
  pics.delete(id);
  await tx("pics", "readwrite", (s) => s.put(blob, id)).catch(() => {});
}
