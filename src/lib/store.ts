"use client";

import { useSyncExternalStore } from "react";
import type { Item, Workflow } from "./types";

/* A tiny localStorage-backed store with React subscriptions. */
export function persisted<T>(key: string, initial: T, read: (saved: T | null) => T = (v) => v ?? initial) {
  let value: T = initial;
  let loaded = false;
  const subs = new Set<() => void>();
  const load = () => {
    if (loaded || typeof window === "undefined") return;
    loaded = true;
    try {
      const raw = localStorage.getItem(key);
      value = read(raw ? JSON.parse(raw) : null);
    } catch {}
  };
  // Another tab or workspace pane changed it: take the new value, so nobody writes back an old one.
  if (typeof window !== "undefined")
    window.addEventListener("storage", (e) => {
      if (e.key !== key || !loaded) return;
      loaded = false;
      if (e.newValue === null) value = initial;
      load();
      subs.forEach((f) => f());
    });
  return {
    get: () => (load(), value),
    set(next: T | ((v: T) => T)) {
      load();
      value = typeof next === "function" ? (next as (v: T) => T)(value) : next;
      try {
        localStorage.setItem(key, JSON.stringify(value));
      } catch {}
      subs.forEach((f) => f());
    },
    use(): T {
      return useSyncExternalStore(
        (f) => (subs.add(f), () => subs.delete(f)),
        () => (load(), value),
        () => initial,
      );
    },
  };
}

export const favorites = persisted<string[]>("tv.favorites", []);
export const recents = persisted<string[]>("tv.recents", []);
export type HistoryEntry = { id: string; at: number; toolId: string; label: string; inputs: string; outputs: string; ms: number; ok: boolean };
export const history = persisted<HistoryEntry[]>("tv.history", []);
export const workflows = persisted<Workflow[]>("tv.workflows", []);
export const settings = persisted<{ keepHistory: boolean }>("tv.settings", { keepHistory: true });

export function toggleFavorite(id: string) {
  favorites.set((f) => (f.includes(id) ? f.filter((x) => x !== id) : [id, ...f]));
}
export function touchRecent(id: string) {
  recents.set((r) => [id, ...r.filter((x) => x !== id)].slice(0, 12));
}
export function logRun(e: Omit<HistoryEntry, "id" | "at">) {
  if (e.ms > 1500 && typeof window !== "undefined") window.dispatchEvent(new CustomEvent("kit:done", { detail: e.ok }));
  if (!settings.get().keepHistory) return;
  history.set((h) => [{ ...e, id: Math.random().toString(36).slice(2), at: Date.now() }, ...h].slice(0, 200));
}

/* Hand files from Smart Drop / workflows to the next page (memory only, never stored). */
let pending: Item[] | null = null;
let chain: string[] = [];
/** `steps` lists the tools these items have been through so far. */
export const setPending = (items: Item[] | null, steps: string[] = []) => {
  pending = items;
  chain = steps;
};
export const takeChain = () => {
  const c = chain;
  chain = [];
  return c;
};
export const takePending = () => {
  const p = pending;
  pending = null;
  return p;
};
