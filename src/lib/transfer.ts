"use client";

// Moving results between tools: drag and drop, "Send to…", the shelf and workspace panes all go through here.
import { readText } from "./helpers";
import { toast } from "@/lib/toast";
import { TOOL } from "@/tools";
import { embedded, go, here, localItems, root } from "./bridge";
import { accepts } from "./detect";
import { keepOnShelf } from "./shelf";
import { toolHref } from "./paths";
import { setPending } from "./store";
import type { FileItem, Item, Tool } from "./types";

const KIT = "application/x-kitnuvo";
const OPENS: Record<string, string> = { image: "image/*", video: "video/*,.mkv,.avi,.mov,.m4v,.wmv,.flv", pdf: "application/pdf,.pdf", csv: ".csv,.tsv,.txt,.json,.xlsx,text/csv,application/json", json: ".json,application/json", md: ".md,.markdown,.txt,text/plain", svg: ".svg,image/svg+xml", text: ".txt,.md,text/plain" };
const OPENS_ID: Record<string, string> = { "passport-photo": "image/*", "whiteboard": "image/*,.kitboard", "spreadsheet-studio": ".xlsx,.xlsm,.csv,.tsv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "study-room": ".pdf,.docx,.txt,.md,.markdown,.apkg,image/*,application/pdf,text/plain", "text-to-sql": ".csv,.sql,.db,.sqlite,.sqlite3" };
/** What an interactive tool can open, or "" when it doesn't work on files. */
const opens = (t: Tool) => OPENS_ID[t.id] ?? OPENS[(t.works ?? "").toLowerCase()] ?? "";

const matches = (accept: string, f: { type: string; name: string }) => !accept || accepts({ input: { kind: "files", accept } } as Tool, f);
const isTexty = (f: { type: string; name: string }) => /^text\/|json|xml|javascript/.test(f.type.replace("image/svg+xml", "text/svg").replace(/officedocument.*/, "")) || /\.(txt|md|csv|tsv|json|sql|log|xml|html?|css|js|ts|py|srt|vtt|ya?ml|svg)$/i.test(f.name);

/** A text result as a file, named so the next tool recognises it. */
export function asFile(i: Item): FileItem {
  if (i.kind === "file") return i;
  const name = i.name ?? (i.format === "json" ? "result.json" : "result.txt");
  return { kind: "file", name, blob: new Blob([i.text], { type: i.format === "json" ? "application/json" : /\.csv$/i.test(name) ? "text/csv" : "text/plain" }) };
}
const info = (i: Item) => ({ name: asFile(i).name, type: asFile(i).blob.type });

export function canTake(t: Tool, items: Item[]): boolean {
  if (!items.length) return false;
  const i = items[0];
  if (t.app) return !!opens(t) && matches(opens(t), info(i));
  if (t.input?.kind === "text") return i.kind === "text" || isTexty(info(i));
  return t.input?.kind === "files" && items.some((x) => accepts(t, info(x)));
}

/** Shape items the way this tool expects them. */
export async function prepare(t: Tool, items: Item[]): Promise<Item[]> {
  if (t.input?.kind === "text" && !t.app) {
    const parts = await Promise.all(items.map(async (i) => (i.kind === "text" ? i.text : isTexty(info(i)) ? readText(i.blob) : "")));
    const text = parts.filter(Boolean).join("\n\n");
    return text ? [{ kind: "text", text, name: items[0].name }] : [];
  }
  if (t.input?.kind === "files" && !t.app) return items.map(asFile).filter((f) => accepts(t, { name: f.name, type: f.blob.type }));
  return items;
}

/* ---------- giving items to the tool on this page ---------- */

let current: Tool | null = null;
let receiver: ((items: Item[]) => void) | null = null;
let peek: () => Item[] = () => [];
export const setCurrentTool = (t: Tool | null) => (current = t);
export const currentTool = () => current;
export const currentInput = () => peek();
/** Standard tools take items directly. The studios are reached through their own file pickers. */
export function setReceiver(take: (items: Item[]) => void, items: () => Item[]) {
  receiver = take;
  peek = items;
  return () => {
    if (receiver === take) (receiver = null), (peek = () => []);
  };
}

const withFiles = (items: Item[]) => {
  const dt = new DataTransfer();
  for (const i of items) {
    const f = asFile(i);
    dt.items.add(f.blob instanceof File && f.blob.name === f.name ? f.blob : new File([f.blob], f.name, { type: f.blob.type }));
  }
  return dt;
};
/** Drops made by code, so Smart Drop leaves them alone. */
export const relayed = new WeakSet<Event>();

function intoStudio(items: Item[], target?: Element | null): boolean {
  const main = document.querySelector("main");
  if (!main) return false;
  if (target && main.contains(target)) {
    const e = new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: withFiles(items) });
    relayed.add(e);
    if (!target.dispatchEvent(e)) return true; // a drop area took it
  }
  for (const el of main.querySelectorAll<HTMLInputElement>('input[type="file"]')) {
    if (el.disabled || el.webkitdirectory) continue;
    const ok = items.filter((i) => matches(el.accept, info(i)));
    if (!ok.length) continue;
    el.files = withFiles(el.multiple ? ok : ok.slice(0, 1)).files;
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  const text = items.find((i) => i.kind === "text");
  const area = main.querySelector<HTMLTextAreaElement>("textarea:not([readonly])");
  if (text?.kind === "text" && area) {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(area, text.text);
    area.dispatchEvent(new Event("input", { bubbles: true }));
    return true;
  }
  return false;
}

/** Hand items to the tool on this page. Waits while a big studio is still loading. */
export async function receive(raw: Item[], target?: Element | null) {
  const t = current;
  if (!t || !raw.length) return;
  const items = await prepare(t, raw);
  const what = raw.length > 1 ? "those files" : info(raw[0]).name;
  if (!items.length) return void toast.error(`${t.name} can't open ${what}.`);
  for (let i = 0; i < 60; i++) {
    if (current !== t) return;
    if (!t.app ? receiver : intoStudio(items, target)) {
      if (!t.app) {
        receiver!(items);
        if (items.length < raw.length && t.input?.kind === "files") toast(`${raw.length - items.length} skipped: ${t.name} can't open that type.`);
      }
      return;
    }
    if (i > 12 && document.querySelector('main input[type="file"], main textarea')) break; // it has loaded and has no place for this
    await new Promise((r) => setTimeout(r, 150));
  }
  toast.error(`${t.name} can't open ${what}.`);
}

/** Open a tool with these items: in the workspace when that's where we are, otherwise on its own page. */
export async function openWith(t: Tool, items: Item[]) {
  const ws = root().kitWs;
  const ready = await prepare(t, items);
  if (ws) return ws.open(t.id, ready);
  if (current?.id === t.id) return receive(ready);
  setPending(ready);
  go(toolHref(t.id));
}
export const sendTo = (items: Item[]) => root().kitSend?.(items);
export const keep = (items: Item[], auto = false) => {
  if (auto && document.documentElement.hasAttribute("data-private")) return; // nothing is remembered from the security tools
  const f = items.map(asFile);
  return embedded ? root().kitKeep?.(f, auto) : void keepOnShelf(f, auto);
};

/* ---------- drag and drop ---------- */

export function dragProps(items: () => Item[], from?: string) {
  return {
    draggable: true,
    onDragStart: (e: React.DragEvent) => {
      e.stopPropagation();
      const list = items();
      root().kitDrag = { items: list, from };
      const dt = e.dataTransfer;
      dt.effectAllowed = "copy";
      dt.setData(KIT, "1");
      const f = asFile(list[0]);
      if (list[0].kind === "text") dt.setData("text/plain", list[0].text);
      else if (list.length === 1) {
        // Chrome and Edge can also drop it straight onto the desktop.
        const url = URL.createObjectURL(f.blob);
        dt.setData("DownloadURL", `${f.blob.type || "application/octet-stream"}:${f.name.replace(/:/g, "-")}:${url}`);
        setTimeout(() => URL.revokeObjectURL(url), 120_000);
      }
      const chip = document.createElement("div");
      chip.className = "kit-chip";
      chip.textContent = list.length > 1 ? `${list.length} files` : f.name;
      document.body.append(chip);
      dt.setDragImage(chip, -8, 14);
      setTimeout(() => chip.remove(), 0);
    },
    onDragEnd: () => {
      root().kitDrag = null;
      delete document.documentElement.dataset.kitdrop;
    },
  };
}

/** Lets every tool on this page accept a dragged result, wherever it is dropped. */
export function installDrops() {
  const doc = document.documentElement;
  const mine = (e: DragEvent) => (e.dataTransfer?.types.includes(KIT) ? root().kitDrag : null);
  const shelf = (e: DragEvent) => !!(e.target as Element | null)?.closest?.("[data-shelf]");
  const clear = () => void delete doc.dataset.kitdrop;
  const fits = (d: { items: Item[] }) => (current ? (current.app ? !opens(current) || canTake(current, d.items) : canTake(current, d.items)) : !document.querySelector("[data-workspace]"));
  const over = (e: DragEvent) => {
    const d = mine(e);
    if (!d || relayed.has(e)) return;
    const ok = shelf(e) ? d.from !== "shelf" : !!(e.target as Element | null)?.closest?.("[data-assistant]") || fits(d);
    if (!ok) {
      e.stopPropagation();
      if (!shelf(e) && current) doc.dataset.kitdrop = "no";
      return;
    }
    e.preventDefault();
    e.dataTransfer!.dropEffect = "copy";
    if (shelf(e) || !current) clear();
    else doc.dataset.kitdrop = "yes";
  };
  const leave = (e: DragEvent) => void (e.relatedTarget || clear());
  const drop = (e: DragEvent) => {
    clear();
    if (relayed.has(e)) return;
    const d = mine(e);
    if (!d) return;
    e.preventDefault();
    const target = e.target as Element;
    // Let drop areas clear their highlight, without them seeing an empty drop.
    e.stopImmediatePropagation();
    target.dispatchEvent(new DragEvent("dragleave", { bubbles: true }));
    root().kitDrag = null;
    const items = localItems(d.items);
    if (shelf(e)) return void (d.from !== "shelf" && keep(items));
    const chat = target.closest("[data-assistant]");
    if (chat) return void chat.dispatchEvent(new CustomEvent("kit:give", { detail: items }));
    if (current) return void receive(items, target);
    window.dispatchEvent(new CustomEvent("tv:smartdrop", { detail: items.map((i) => new File([asFile(i).blob], asFile(i).name, { type: asFile(i).blob.type })) }));
  };
  window.addEventListener("dragover", over, true);
  window.addEventListener("dragleave", leave);
  window.addEventListener("drop", drop, true);
  return () => {
    window.removeEventListener("dragover", over, true);
    window.removeEventListener("dragleave", leave);
    window.removeEventListener("drop", drop, true);
  };
}

/** In a pane: files dropped from the computer anywhere go to the tool, and items sent by the page arrive here. */
export function installPane() {
  const over = (e: DragEvent) => void (e.dataTransfer?.types.includes("Files") && e.preventDefault());
  const drop = (e: DragEvent) => {
    if (e.defaultPrevented || relayed.has(e) || !e.dataTransfer?.files.length) return;
    e.preventDefault();
    void receive([...e.dataTransfer.files].map((f) => ({ kind: "file", blob: f, name: f.name })));
  };
  window.addEventListener("dragover", over);
  window.addEventListener("drop", drop);
  here().kitReceive = (items) => void receive(localItems(items));
  return () => {
    window.removeEventListener("dragover", over);
    window.removeEventListener("drop", drop);
  };
}

/** Items left for this pane before it had finished loading. */
export function takeMail(tab: number): Item[] | null {
  const box = root().kitMail;
  const m = box?.[tab];
  if (!m) return null;
  delete box![tab];
  return localItems(m);
}
export const toolOf = (id: string) => TOOL[id];
