"use client";

import { useAbout } from "@/lib/about";
import { finds } from "@/lib/i18n";
import { Command } from "cmdk";
import { AnimatePresence, motion } from "motion/react";
import { Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { rank } from "@/lib/meta";
import { dur, ease } from "@/lib/motion";
import { recents } from "@/lib/store";
import type { Tool } from "@/lib/types";
import { TOOL, TOOLS } from "@/tools";
import { ToolIcon } from "./tool-card";
import { Kbd } from "./ui";

export type PickerExtra = { key: string; label: string; hint?: string; icon: React.ReactNode; run: () => void };

/** A search box over tools, used by the workspace and by “Send to…”. */
export function ToolPicker({ open, onClose, title, note, only, extra, extraTitle, onPick }: { open: boolean; onClose: () => void; title: string; note?: string; only?: (t: Tool) => boolean; extra?: PickerExtra[]; extraTitle?: string; onPick: (t: Tool) => void }) {
  useAbout(open);
  const [q, setQ] = useState("");
  const rec = recents.use();
  useEffect(() => setQ(""), [open]);
  const list = useMemo(() => {
    if (!open) return [];
    const all = (only ? TOOLS.filter(only) : TOOLS).slice().sort((a, b) => rank(a.id) - rank(b.id));
    const recent = rec.map((id) => TOOL[id]).filter((t) => t && (!only || only(t))).slice(0, 4);
    return [...recent, ...all.filter((t) => !recent.includes(t))];
  }, [open, only, rec]);
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = list.filter((t) => {
    return finds(q, t.name, t.keywords.join(" "), t.category);
  });
  // Name matches first.
  if (words.length) shown.sort((a, b) => +!words.every((w) => a.name.toLowerCase().includes(w)) - +!words.every((w) => b.name.toLowerCase().includes(w)));
  const item = "flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm aria-selected:bg-brand-500/12";
  const group = "[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted";
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/30 p-4 pt-[10vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.fast }} onClick={onClose}>
          <motion.div role="dialog" aria-label={title} initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: dur.base, ease }} className="glass-strong w-full max-w-lg overflow-hidden rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <Command loop shouldFilter={false} onKeyDown={(e) => e.key === "Escape" && (e.stopPropagation(), onClose())}>
              <div className="px-5 pb-1 pt-4">
                <div className="font-display text-lg font-semibold">{title}</div>
                {note && <div className="truncate text-[13px] text-muted">{note}</div>}
              </div>
              <div className="flex items-center gap-3 border-b border-line px-5">
                <Search className="size-4 text-muted" />
                <Command.Input autoFocus value={q} onValueChange={setQ} placeholder="Search tools" className="h-12 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted" />
                <Kbd>Esc</Kbd>
              </div>
              <Command.List className="max-h-[52vh] overflow-auto scroll-thin p-2">
                {!q && !!extra?.length && (
                  <Command.Group heading={extraTitle} className={group}>
                    {extra.map((x) => (
                      <Command.Item key={x.key} value={`x-${x.key}`} onSelect={x.run} className={item}>
                        {x.icon}
                        <span className="min-w-0 flex-1 truncate">{x.label}</span>
                        {x.hint && <span className="text-[11px] text-muted">{x.hint}</span>}
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
                <Command.Group heading={only ? "Tools that can use this" : q ? "Tools" : "Recent and popular"} className={group}>
                  {shown.slice(0, 60).map((t) => (
                    <Command.Item key={t.id} value={t.id} onSelect={() => onPick(t)} className={item}>
                      <ToolIcon t={t} size="sm" />
                      <span className="min-w-0 flex-1 truncate">{t.name}</span>
                      <span className="text-[11px] capitalize text-muted">{t.category}</span>
                    </Command.Item>
                  ))}
                </Command.Group>
                {!shown.length && <p className="px-3 py-8 text-center text-sm text-muted">{list.length ? "No tools match that search." : "No tool opens this type of file yet."}</p>}
              </Command.List>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
