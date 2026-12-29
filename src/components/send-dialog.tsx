"use client";

import { Layers } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { embedded, root } from "@/lib/bridge";
import { keepOnShelf } from "@/lib/shelf";
import { asFile, canTake, openWith } from "@/lib/transfer";
import type { Item, Tool } from "@/lib/types";
import { workspace } from "@/lib/workspace";
import { TOOL } from "@/tools";
import { ToolIcon } from "./tool-card";
import { ToolPicker, type PickerExtra } from "./tool-picker";

/** “Send to…”: one dialog on the main page, also used by the panes. */
export function SendDialog() {
  const [items, setItems] = useState<Item[] | null>(null);
  const l = workspace.use();
  useEffect(() => {
    if (embedded) return; // a pane uses the dialog of the page around it
    const r = root();
    r.kitSend = (i) => setItems([...i]);
    r.kitKeep = (f, auto) => void keepOnShelf(f, auto);
  }, []);
  const only = useCallback((t: Tool) => !!items && canTake(t, items), [items]);
  const ws = root().kitWs;
  const close = () => setItems(null);
  const extra: PickerExtra[] = items && ws ? l.tabs.filter((t) => canTake(TOOL[t.tool], items)).map((t) => ({ key: String(t.id), label: t.name ?? TOOL[t.tool].name, hint: "Open tab", icon: <ToolIcon t={TOOL[t.tool]} size="sm" />, run: () => (ws.send(t.id, items), close()) })) : [];
  if (items)
    extra.push({ key: "shelf", label: "File shelf", hint: "Keep for later", icon: <span className="grid size-7 place-items-center rounded-lg bg-surface"><Layers className="size-4 text-brand-500" /></span>, run: () => (void keepOnShelf(items.map(asFile)), close()) });
  return <ToolPicker open={!!items} onClose={close} title="Send to…" note={items ? (items.length > 1 ? `${items.length} files` : items[0].kind === "text" ? "Text result" : items[0].name) : ""} only={only} extraTitle={ws ? "In this workspace" : "Keep it"} extra={extra} onPick={(t) => (void openWith(t, items!), close())} />;
}
