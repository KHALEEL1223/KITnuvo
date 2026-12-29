"use client";

// The file shelf: recent files and results, kept in this browser (IndexedDB) and nowhere else.
import { useSyncExternalStore } from "react";
import { toast } from "@/lib/toast";
import { formatBytes, makeCanvas, openPdfAsIs } from "./helpers";
import { persisted } from "./store";

export type ShelfItem = { id: string; name: string; type: string; size: number; blob: Blob; at: number; pinned: boolean; auto: boolean; sig: string; thumb?: string };
type State = { items: ShelfItem[]; ready: boolean; /** Storage is blocked, so the shelf only lasts until the page closes. */ memory: boolean; open: boolean };

const MB = 1e6;
export const LIMITS = [100, 250, 500, 1024, 2048, 5120];
export const shelfPrefs = persisted<{ remember: boolean; limit: number }>("tv.shelf", { remember: false, limit: 500 }, (v) => ({ remember: v?.remember === true, limit: LIMITS.includes(v?.limit ?? 0) ? v!.limit : 500 }));

const EMPTY: State = { items: [], ready: false, memory: false, open: false };
let state = EMPTY;
const subs = new Set<() => void>();
const set = (p: Partial<State>) => {
  state = { ...state, ...p };
  subs.forEach((f) => f());
};
export const useShelf = () => useSyncExternalStore((f) => (subs.add(f), void load(), () => subs.delete(f)), () => state, () => EMPTY);
export const openShelf = (open?: boolean) => set({ open: open ?? !state.open });
export const shelfSize = (items: ShelfItem[]) => items.reduce((n, i) => n + i.size, 0);

/* ---------- storage ---------- */

let dbp: Promise<IDBDatabase> | null = null;
const db = () =>
  (dbp ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("kitnuvo-shelf", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("files", { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.onblocked = () => no(new Error("blocked"));
  }));
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const t = (await db()).transaction("files", mode);
  const r = f(t.objectStore("files"));
  return new Promise((ok, no) => {
    t.oncomplete = () => ok(r?.result);
    t.onerror = t.onabort = () => no(t.error ?? r?.error ?? new Error("Storage failed"));
  });
}

let channel: BroadcastChannel | null = null;
let loading: Promise<void> | null = null;
const byDate = (a: ShelfItem, b: ShelfItem) => b.at - a.at;
const read = async () => set({ items: ((await tx("readonly", (s) => s.getAll() as IDBRequest<ShelfItem[]>)) ?? []).sort(byDate), ready: true });
function load() {
  return (loading ??= (async () => {
    try {
      await read();
      channel = new BroadcastChannel("kitnuvo-shelf"); // other Kitnuvo tabs
      channel.onmessage = () => void read().catch(() => {});
    } catch {
      set({ ready: true, memory: true });
    }
  })());
}
const put = async (i: ShelfItem) => void (state.memory || (await tx("readwrite", (s) => s.put(i))));
const del = async (ids: string[]) => void (state.memory || (await tx("readwrite", (s) => ids.forEach((id) => s.delete(id)))));
const tell = () => channel?.postMessage(1);

// One change at a time, so two saves can't both think there is room.
let queue: Promise<unknown> = Promise.resolve();
const inTurn = <T,>(f: () => Promise<T>): Promise<T> => {
  const p = queue.then(load).then(f);
  queue = p.catch(() => {});
  return p;
};

/* ---------- pictures and fingerprints ---------- */

export async function thumbOf(blob: Blob, name: string): Promise<string | undefined> {
  try {
    if (blob.type.startsWith("image/")) {
      const b = await createImageBitmap(blob, { imageOrientation: "from-image" });
      const k = Math.min(1, 144 / Math.max(b.width, b.height));
      const { canvas, ctx } = makeCanvas(b.width * k, b.height * k);
      ctx.drawImage(b, 0, 0, canvas.width, canvas.height);
      b.close();
      return canvas.toDataURL("image/webp", 0.8);
    }
    if ((blob.type === "application/pdf" || /\.pdf$/i.test(name)) && blob.size < 60 * MB) {
      const page = await (await openPdfAsIs(blob)).getPage(1);
      const v = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: 144 / Math.max(v.width, v.height) });
      const { canvas, ctx } = makeCanvas(vp.width, vp.height);
      await page.render({ canvas, canvasContext: ctx, viewport: vp } as Parameters<typeof page.render>[0]).promise;
      return canvas.toDataURL("image/webp", 0.8);
    }
  } catch {}
}

async function sigOf(b: Blob) {
  try {
    const part = b.size <= 32 * MB ? b : new Blob([b.slice(0, MB), b.slice(b.size - MB)]);
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", await part.arrayBuffer()));
    return `${b.size}-${[...h].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
  } catch {
    return `${b.size}-${Math.random()}`;
  }
}

/* ---------- changes ---------- */

const oldest = () => state.items.filter((i) => !i.pinned).sort((a, b) => a.at - b.at)[0];
const isFull = (e: unknown) => (e as Error)?.name === "QuotaExceededError";

/** Save files. `auto` is for "Remember recent files": it stays quiet and skips very big files. */
export function keepOnShelf(files: { blob: Blob; name: string }[], auto = false) {
  if (!files.length) return Promise.resolve();
  return inTurn(async () => {
    const limit = shelfPrefs.get().limit * MB;
    let added = 0;
    const gone: ShelfItem[] = [];
    const drop = async (i: ShelfItem) => {
      await del([i.id]);
      gone.push(i);
      set({ items: state.items.filter((x) => x !== i) });
    };
    const problems = new Set<string>();
    for (const f of files) {
      const size = f.blob.size;
      if (auto && (size > limit / 2 || !size)) continue;
      if (size > limit) {
        problems.add(`${f.name} is ${formatBytes(size)}, more than the whole shelf (${formatBytes(limit)}). You can raise the limit in Settings → Your data.`);
        continue;
      }
      const sig = await sigOf(f.blob);
      const same = state.items.find((i) => i.sig === sig && i.name === f.name);
      const item: ShelfItem = same
        ? { ...same, at: Date.now(), auto: same.auto && auto }
        : { id: crypto.randomUUID?.() ?? `${Date.now()}-${Math.random()}`, name: f.name, type: f.blob.type, size, blob: new Blob([f.blob], { type: f.blob.type }), at: Date.now(), pinned: false, auto, sig };
      // Files that can never fit must not push others out first.
      if (!same && size + shelfSize(state.items.filter((i) => i.pinned)) > limit) {
        problems.add(`No room for ${f.name}: pinned files fill the shelf. Unpin or remove one, or raise the limit in Settings.`);
        continue;
      }
      while (!same && shelfSize(state.items) + size > limit) await drop(oldest());
      for (;;) {
        try {
          await put(item);
          break;
        } catch (e) {
          const o = oldest();
          if (isFull(e) && o && o.id !== item.id) await drop(o);
          else {
            problems.add(isFull(e) ? `This device has no space left for ${f.name}. Remove something from the shelf or free some disk space.` : `${f.name} couldn't be saved: ${(e as Error).message}`);
            item.id = "";
            break;
          }
        }
      }
      if (!item.id) continue;
      added++;
      set({ items: [item, ...state.items.filter((i) => i.id !== item.id)].sort(byDate) });
      if (!item.thumb) void thumbOf(item.blob, item.name).then((thumb) => void (thumb && patchShelf(item.id, { thumb })));
    }
    tell();
    if (gone.length) toast(`Made room on the shelf: ${gone.length === 1 ? `${gone[0].name} was` : `${gone.length} older files were`} removed`);
    if (auto) return;
    problems.forEach((p) => toast.error(p, { duration: 8000 }));
    // With the shelf open you can see it arrive.
    if (added && !state.open) toast.success(added === 1 ? `${files.length === 1 ? files[0].name : "1 file"} is on your shelf` : `${added} files are on your shelf`, { action: { label: "Open shelf", onClick: () => openShelf(true) } });
  });
}

export const patchShelf = (id: string, p: Partial<Pick<ShelfItem, "name" | "pinned" | "thumb">>) =>
  inTurn(async () => {
    const i = state.items.find((x) => x.id === id);
    if (!i) return;
    const next = { ...i, ...p };
    await put(next);
    set({ items: state.items.map((x) => (x.id === id ? next : x)) });
    tell();
  }).catch(() => void toast.error("That change couldn't be saved."));

export const removeFromShelf = (list: ShelfItem[]) =>
  inTurn(async () => {
    const ids = new Set(list.map((i) => i.id));
    await del([...ids]);
    set({ items: state.items.filter((i) => !ids.has(i.id)) });
    tell();
    toast(list.length === 1 ? `${list[0].name} removed` : `${list.length} files removed from the shelf`, {
      duration: 8000,
      action: {
        label: "Undo",
        onClick: () =>
          void inTurn(async () => {
            for (const i of list) await put(i);
            set({ items: [...list, ...state.items.filter((i) => !ids.has(i.id))].sort(byDate) });
            tell();
          }).catch(() => toast.error("There isn't enough space to bring that back.")),
      },
    });
  }).catch(() => void toast.error("That couldn't be removed. Please try again."));
