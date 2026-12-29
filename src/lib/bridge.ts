// Workspace panes are same-origin frames, one per open tool. This file is how a pane and the page around it talk.
import type { Item } from "./types";

export type WorkspaceApi = {
  /** Open a tool (or bring its tab forward) and hand it these items. */
  open: (toolId: string, items?: Item[]) => void;
  send: (tabId: number, items: Item[]) => void;
};
type KitWindow = Window & {
  kitDrag?: { items: Item[]; from?: string } | null;
  kitMail?: Record<number, Item[]>;
  kitWs?: WorkspaceApi;
  /** `swap` changes the address without a new step in the history. */
  kitGo?: (href: string, swap?: boolean) => void;
  kitSend?: (items: Item[]) => void;
  /** Asks for a PDF's password. null when closed. */
  kitPass?: (name: string, wrong: boolean) => Promise<string | null>;
  kitKeep?: (files: { blob: Blob; name: string }[], auto?: boolean) => void;
  kitPrivacy?: (url: string, bytes: number, how: string) => void;
  kitModel?: (bytes: number, note: string) => void;
  kitReceive?: (items: Item[]) => void;
};

/** True inside a workspace pane. */
export const embedded = (() => {
  if (typeof window === "undefined" || window.parent === window) return false;
  try {
    return new URLSearchParams(location.search).has("embed") && window.parent.location.origin === location.origin;
  } catch {
    return false;
  }
})();
export const here = () => window as KitWindow;
/** The main page: this window, or the one around the pane. */
export const root = () => (typeof window === "undefined" ? {} : embedded ? window.parent : window) as KitWindow;

/** Files made in another pane belong to that pane's window. Wrapping them again makes them safe to use (and keep) here. */
export const localItems = (items: Item[]): Item[] =>
  [...items].map((i) => (i.kind === "file" ? { kind: "file", name: i.name, blob: new File([i.blob], i.name, { type: i.blob.type }) } : { ...i }));

export const go = (href: string) => root().kitGo?.(href);
