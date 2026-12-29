"use client";

// Spreadsheets kept in this browser (IndexedDB).
import type { State, Style } from "./book";

export type Saved = { id: string; name: string; at: number; st: State; styles: Style[]; thumb?: string; lost?: string[]; kind?: "csv" | "xlsx"; delim?: string; cells: number };
export type Card = Pick<Saved, "id" | "name" | "at" | "thumb" | "cells">;
let dbp: Promise<IDBDatabase> | null = null;
const db = () => (dbp ??= new Promise<IDBDatabase>((ok, no) => {
  const r = indexedDB.open("kitnuvo-sheets", 1);
  r.onupgradeneeded = () => { r.result.createObjectStore("books", { keyPath: "id" }); r.result.createObjectStore("cards", { keyPath: "id" }); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => no(r.error);
}));
const run = async <T,>(mode: IDBTransactionMode, f: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> => {
  const t = (await db()).transaction(["books", "cards"], mode), r = f(t);
  return new Promise((ok, no) => { t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error ?? new Error("Storage failed")); });
};
export const uid = () => Math.random().toString(36).slice(2, 10);
/** The list on the start screen only reads the small cards, never whole workbooks. */
export const listBooks = async () => ((await run("readonly", (t) => t.objectStore("cards").getAll() as IDBRequest<Card[]>)) ?? []).sort((a, b) => b.at - a.at);
export const loadBook = (id: string) => run("readonly", (t) => t.objectStore("books").get(id) as IDBRequest<Saved | undefined>);
export const saveBook = (b: Saved) => run("readwrite", (t) => { t.objectStore("books").put(b); t.objectStore("cards").put({ id: b.id, name: b.name, at: b.at, thumb: b.thumb, cells: b.cells }); });
export const dropBook = (id: string) => run("readwrite", (t) => { t.objectStore("books").delete(id); t.objectStore("cards").delete(id); });
