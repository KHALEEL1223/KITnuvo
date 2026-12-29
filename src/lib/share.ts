"use client";

// Handing results to other apps with the device's own share sheet, and reading what other apps shared with us.
import { toast } from "@/lib/toast";
import type { FileItem, Item } from "./types";

const file = (i: FileItem) => (i.blob instanceof File && i.blob.name === i.name && i.blob.type ? i.blob : new File([i.blob], i.name, { type: i.blob.type || "application/octet-stream" }));
/** True when this browser can pass exactly these on. Most allow pictures, PDFs, sound, video and text, but not ZIP or Word files. */
export function canShare(items: Item[]): boolean {
  if (typeof navigator === "undefined" || !navigator.canShare || !items.length) return false;
  const f = items.filter((i): i is FileItem => i.kind === "file");
  try { return f.length ? f.length === items.length && navigator.canShare({ files: f.map(file) }) : navigator.canShare({ text: "a" }); } catch { return false; }
}
export async function share(items: Item[]) {
  const f = items.filter((i): i is FileItem => i.kind === "file");
  try { await navigator.share(f.length ? { files: f.map(file) } : { text: items.map((i) => (i.kind === "text" ? i.text : "")).join("\n\n") }); }
  catch (e) { if ((e as Error).name !== "AbortError") toast.error("Sharing didn't open. Download it and share it from there."); }
}
export const touchy = () => typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches;

/* ---------- shared with us: public/sw.js puts it in this cache ---------- */
const BOX = "tv-share";
export async function sharedIn(): Promise<{ files: File[]; text: string } | null> {
  if (!("caches" in window) || !(await caches.has(BOX))) return null;
  const c = await caches.open(BOX), m = await (await c.match("/__share/about"))?.json() as { title: string; text: string; url: string; names: string[]; types: string[] } | undefined;
  if (!m) return null;
  const files = (await Promise.all(m.names.map(async (n, i) => { const r = await c.match(`/__share/${i}`); return r && new File([await r.blob()], n, { type: m.types[i] }); }))).filter((f): f is File => !!f);
  // Many apps put the same link in two places.
  const parts = [m.title, m.text, m.url].map((s) => s.trim()).filter(Boolean);
  return { files, text: parts.filter((p, i) => !parts.some((q, j) => j !== i && q.includes(p) && (q.length > p.length || j < i))).join("\n") };
}
export const forgetShared = () => ("caches" in window ? caches.delete(BOX).catch(() => false) : Promise.resolve(false));
