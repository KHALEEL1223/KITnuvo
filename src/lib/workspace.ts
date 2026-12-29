"use client";

import { toast } from "@/lib/toast";
import { TOOL } from "@/tools";
import { go, root } from "./bridge";
import { persisted } from "./store";
import type { Item } from "./types";

export type Tab = { id: number; tool: string; name?: string };
export type Layout = { tabs: Tab[]; panes: { ids: number[]; active: number | null }[]; /** Divider positions in %. */ x: number; y: number; focus: number };
export const MAX_TABS = 12;

const EMPTY: Layout = { tabs: [], panes: [{ ids: [], active: null }], x: 50, y: 50, focus: 0 };
const clamp = (n: unknown) => Math.min(80, Math.max(20, typeof n === "number" && Number.isFinite(n) ? n : 50));

/** Whatever was saved, return a layout that can be shown: known tools only, each tab in exactly one pane. */
function clean(v: Layout | null): Layout {
  if (!v || !Array.isArray(v.tabs) || !Array.isArray(v.panes)) return EMPTY;
  const seen = new Set<number>();
  const tabs = v.tabs.filter((t) => t && Number.isInteger(t.id) && TOOL[t.tool] && !seen.has(t.id) && seen.add(t.id)).slice(0, MAX_TABS);
  const left = new Set(tabs.map((t) => t.id));
  const count = v.panes.length >= 4 ? 4 : v.panes.length >= 2 ? 2 : 1;
  const panes = Array.from({ length: count }, (_, i) => {
    const ids = (Array.isArray(v.panes[i]?.ids) ? v.panes[i].ids : []).filter((id) => left.delete(id));
    return { ids, active: v.panes[i]?.active ?? null };
  });
  panes[0].ids.push(...left);
  return { tabs, panes: panes.map(fix), x: clamp(v.x), y: clamp(v.y), focus: Math.min(count - 1, Math.max(0, v.focus | 0)) };
}
const fix = (p: { ids: number[]; active: number | null }) => ({ ids: p.ids, active: p.active !== null && p.ids.includes(p.active) ? p.active : (p.ids.at(-1) ?? null) });

export const workspace = persisted<Layout>("tv.workspace", EMPTY, clean);
const edit = (f: (l: Layout) => void) =>
  workspace.set((old) => {
    const l = structuredClone(old);
    f(l);
    l.panes = l.panes.map(fix);
    l.focus = Math.min(l.panes.length - 1, l.focus);
    return l;
  });
const paneOf = (l: Layout, id: number) => l.panes.findIndex((p) => p.ids.includes(id));

/** Adds a tab and returns its id, or null when the workspace is full. */
export function addTab(tool: string, pane?: number): number | null {
  const l = workspace.get();
  if (l.tabs.length >= MAX_TABS) {
    toast.error(`The workspace holds ${MAX_TABS} tools at once. Close one first.`);
    return null;
  }
  const id = Math.max(0, ...l.tabs.map((t) => t.id)) + 1;
  edit((n) => {
    const empty = n.panes.findIndex((p) => !p.ids.length);
    const at = pane ?? (empty >= 0 ? empty : n.focus);
    n.tabs.push({ id, tool });
    n.panes[at].ids.push(id);
    n.panes[at].active = id;
    n.focus = at;
  });
  return id;
}
export const focusPane = (i: number) => workspace.get().focus !== i && edit((l) => void (l.focus = i));
export const showTab = (id: number) =>
  edit((l) => {
    const p = paneOf(l, id);
    if (p >= 0) (l.panes[p].active = id), (l.focus = p);
  });
export const closeTab = (id: number) =>
  edit((l) => {
    const p = l.panes[paneOf(l, id)];
    if (!p) return;
    const i = p.ids.indexOf(id);
    p.ids.splice(i, 1);
    if (p.active === id) p.active = p.ids[Math.min(i, p.ids.length - 1)] ?? null;
    l.tabs = l.tabs.filter((t) => t.id !== id);
  });
export const renameTab = (id: number, name: string) => edit((l) => l.tabs.forEach((t) => t.id === id && (t.name = name.trim().slice(0, 40) || undefined)));
/** Move a tab to a pane, before the tab `before` (or to the end). */
export const moveTab = (id: number, pane: number, before?: number) =>
  edit((l) => {
    if (id === before || !l.panes[pane]) return;
    const from = l.panes[paneOf(l, id)];
    if (!from) return;
    const was = from.ids.indexOf(id);
    from.ids.splice(was, 1);
    if (from.active === id) from.active = from.ids[Math.min(was, from.ids.length - 1)] ?? null;
    const to = l.panes[pane];
    const at = before === undefined ? -1 : to.ids.indexOf(before);
    to.ids.splice(at < 0 ? to.ids.length : at, 0, id);
    to.active = id;
    l.focus = pane;
  });
export const nudgeTab = (id: number, by: -1 | 1) =>
  edit((l) => {
    const p = l.panes[paneOf(l, id)];
    const i = p.ids.indexOf(id);
    const j = i + by;
    if (j >= 0 && j < p.ids.length) [p.ids[i], p.ids[j]] = [p.ids[j], p.ids[i]];
  });
export const setSplit = (x: number, y: number) => edit((l) => ((l.x = clamp(x)), (l.y = clamp(y))));
export const setPanes = (n: 1 | 2 | 4) =>
  edit((l) => {
    while (l.panes.length > n) {
      const p = l.panes.pop()!;
      l.panes[l.panes.length > n ? l.panes.length - 1 : n - 1].ids.push(...p.ids);
    }
    while (l.panes.length < n) l.panes.push({ ids: [], active: null });
    // Fill new panes with tabs that are waiting behind others.
    for (const p of l.panes)
      if (!p.ids.length) {
        const rich = l.panes.find((q) => q.ids.length > 1);
        const id = rich?.ids.filter((i) => i !== rich.active).at(-1);
        if (rich && id) rich.ids.splice(rich.ids.indexOf(id), 1), p.ids.push(id);
      }
  });
export const clearWorkspace = () => {
  const old = workspace.get();
  workspace.set({ ...EMPTY, panes: old.panes.map(() => ({ ids: [], active: null })), x: old.x, y: old.y });
};
export const openSet = (tools: string[]) => {
  const n = tools.length > 2 ? 4 : 2;
  workspace.set({ tabs: tools.map((tool, i) => ({ id: i + 1, tool })), panes: Array.from({ length: n }, (_, i) => ({ ids: tools[i] ? [i + 1] : [], active: tools[i] ? i + 1 : null })), x: 50, y: 50, focus: 0 });
};

/** "Open in workspace" from anywhere on the site. */
export function openInWorkspace(tool: string, items?: Item[]) {
  const r = root();
  const id = addTab(tool);
  if (id === null) return;
  if (items?.length) (r.kitMail ??= {})[id] = items;
  if (location.pathname !== "/workspace") go("/workspace");
}
