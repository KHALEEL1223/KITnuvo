"use client";

// Unfinished PDFs, kept in this browser so a closed tab loses nothing. Locked files are never kept.
import { canvasBlob, loadBitmap, drawTo } from "@/lib/helpers";
import type { Obj } from "@/lib/paint";
import { addSrc, srcs, type Doc, type Val } from "./model";

export type Draft = { id: string; name: string; at: number; pages: number; data: string; files: { key: string; name: string }[]; pics: string[] };
let dbp: Promise<IDBDatabase> | null = null;
const db = () =>
  (dbp ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("kitnuvo-pdf", 1);
    r.onupgradeneeded = () => (r.result.createObjectStore("drafts", { keyPath: "id" }), r.result.createObjectStore("blobs"));
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }));
async function tx<T>(store: "drafts" | "blobs", mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const t = (await db()).transaction(store, mode), r = f(t.objectStore(store));
  return new Promise((ok, no) => {
    t.oncomplete = () => ok(r?.result);
    t.onerror = t.onabort = () => no(t.error ?? new Error("Storage failed"));
  });
}
export const drafts = async (): Promise<Draft[]> => ((await tx("drafts", "readonly", (s) => s.getAll() as IDBRequest<Draft[]>)) ?? []).sort((a, b) => b.at - a.at);
async function tidy() {
  const keep = new Set((await drafts()).flatMap((d) => [...d.files.map((f) => f.key), ...d.pics])), all = ((await tx("blobs", "readonly", (s) => s.getAllKeys() as IDBRequest<IDBValidKey[]>)) ?? []) as string[];
  for (const k of all) if (!keep.has(k)) await tx("blobs", "readwrite", (s) => s.delete(k));
}
export async function dropDraft(id: string) {
  await tx("drafts", "readwrite", (s) => s.delete(id));
  await tidy();
}
const picKeys = new WeakMap<object, string>();
/** Returns false when this file must not be kept. */
export async function saveDraft(id: string, name: string, d: Doc): Promise<boolean> {
  const ids = [...new Set(d.pages.map((p) => p.src).filter((x): x is number => x !== null))], ss = ids.map((i) => srcs.get(i)!);
  if (ss.some((s) => !s || s.wasLocked)) return false;
  const have = new Set((await tx("blobs", "readonly", (s) => s.getAllKeys() as IDBRequest<IDBValidKey[]>)) as string[]), pics: string[] = [];
  for (const s of ss) if (!have.has(s.key)) await tx("blobs", "readwrite", (b) => b.put(s.blob, s.key));
  const pic = async (img: NonNullable<Obj["img"]>) => {
    let k = picKeys.get(img);
    if (!k) picKeys.set(img, (k = `pic-${crypto.randomUUID()}`));
    if (!have.has(k)) {
      const b = img instanceof HTMLCanvasElement ? img : drawTo(img as ImageBitmap, img.width, img.height).canvas, blob = await canvasBlob(b);
      await tx("blobs", "readwrite", (s) => s.put(blob, k!));
      have.add(k);
    }
    pics.push(k);
    return k;
  };
  const pages: object[] = [];
  for (const p of d.pages) {
    const objs = [];
    for (const o of p.objs) objs.push(o.img ? { ...o, img: await pic(o.img) } : o);
    pages.push({ ...p, src: p.src === null ? null : ids.indexOf(p.src), objs });
  }
  const vals = ids.map((i) => d.vals[i] ?? {});
  await tx("drafts", "readwrite", (s) => s.put({ id, name, at: Date.now(), pages: pages.length, data: JSON.stringify({ pages, vals }), files: ss.map((s) => ({ key: s.key, name: s.name })), pics: [...new Set(pics)] } satisfies Draft));
  const all = await drafts();
  for (const old of all.slice(4)) await tx("drafts", "readwrite", (s) => s.delete(old.id));
  if (all.length > 4) await tidy();
  return true;
}
export async function openDraft(d: Draft): Promise<Doc> {
  const get = async (k: string) => {
    const b = await tx("blobs", "readonly", (s) => s.get(k) as IDBRequest<Blob>);
    if (!b) throw new Error("Part of this file is missing, so it can't be opened again. Open the original PDF.");
    return b;
  };
  const ss: Awaited<ReturnType<typeof addSrc>>[] = [];
  for (const f of d.files) ss.push(await addSrc(await get(f.key), f.name, { key: f.key }));
  const pics = new Map<string, HTMLCanvasElement>();
  for (const k of d.pics) {
    const b = await loadBitmap(await get(k)), c = drawTo(b, b.width, b.height).canvas;
    picKeys.set(c, k);
    pics.set(k, c);
  }
  const { pages, vals } = JSON.parse(d.data) as { pages: (Omit<Doc["pages"][0], "objs"> & { objs: (Omit<Obj, "img"> & { img?: string })[] })[]; vals: Record<string, Val>[] };
  return { pages: pages.map((p) => ({ ...p, src: p.src === null ? null : ss[p.src].id, objs: p.objs.map((o) => ({ ...o, img: o.img ? pics.get(o.img) : undefined }) as Obj) })), vals: Object.fromEntries(vals.map((v, i) => [ss[i].id, v])) };
}
