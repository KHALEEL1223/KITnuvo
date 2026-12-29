"use client";

// What a tool page needs beyond a tool's name: its search words, settings and samples.
// A tool's own page brings its own. Search, automations and the assistant need everyone's, which come in one file.
import { useEffect, useSyncExternalStore } from "react";
import { isTold, tell, type About } from "@/tools";

let all: Promise<void> | null = null, version = 0;
const subs = new Set<() => void>();
export const aboutAll = () => (all ??= import("@/tools/more").then(({ MORE }) => {
  for (const [id, a] of Object.entries(JSON.parse(MORE) as Record<string, About>)) tell(id, a);
  version++;
  subs.forEach((f) => f());
}).catch((e) => { all = null; throw e; }));
/** Before a tool runs or is planned with. */
export const about = (id: string) => (isTold(id) ? undefined : aboutAll());
/** Draws the page again once every tool's search words and settings are here. */
export function useAbout(want = true) {
  useEffect(() => void (want && aboutAll().catch(() => {})), [want]);
  return useSyncExternalStore((f) => (subs.add(f), () => void subs.delete(f)), () => version, () => 0);
}
