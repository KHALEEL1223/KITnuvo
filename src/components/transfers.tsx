"use client";

import { useEffect } from "react";
import { toast } from "@/lib/toast";
import { shelfPrefs } from "@/lib/shelf";
import { currentTool, installDrops, keep, sendTo } from "@/lib/transfer";
import { canShare, share, touchy } from "@/lib/share";
import type { Item } from "@/lib/types";

/** Runs on every page and in every pane: drag and drop, remembering files, and handing on what a studio saves. */
export function Transfers() {
  useEffect(installDrops, []);
  useEffect(() => {
    const saved = (e: Event) => {
      const { blob, name } = (e as CustomEvent<{ blob: Blob; name: string }>).detail;
      const item: Item = { kind: "file", blob, name };
      if (!currentTool()) return;
      if (shelfPrefs.get().remember) void keep([item], true);
      // Studios save straight to a download, so this is where their results can move on.
      if (currentTool()?.app)
        toast(`${name} downloaded`, { id: "kit-saved", duration: 7000, action: touchy() && canShare([item]) ? { label: "Share", onClick: () => void share([item]) } : { label: "Send to…", onClick: () => sendTo([item]) }, cancel: { label: "Shelf", onClick: () => void keep([item]) } });
    };
    const opened = (list?: FileList | null) => {
      if (list?.length && currentTool() && shelfPrefs.get().remember) void keep([...list].map((f) => ({ kind: "file", blob: f, name: f.name })), true);
    };
    const change = (e: Event) => {
      const t = e.target as HTMLInputElement;
      if (t.type === "file" && !t.webkitdirectory && t.closest("main")) opened(t.files);
    };
    const drop = (e: DragEvent) => void ((e.target as Element).closest?.("main") && opened(e.dataTransfer?.files));
    window.addEventListener("kit:saved", saved);
    document.addEventListener("change", change, true);
    document.addEventListener("drop", drop, true);
    return () => {
      window.removeEventListener("kit:saved", saved);
      document.removeEventListener("change", change, true);
      document.removeEventListener("drop", drop, true);
    };
  }, []);
  return null;
}
