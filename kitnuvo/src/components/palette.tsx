"use client";

import { Command } from "cmdk";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, History, Home, Moon, Search, Sparkles, Workflow } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CATEGORIES } from "@/lib/categories";
import { dur, ease } from "@/lib/motion";
import { recents, workflows } from "@/lib/store";
import { BUILTIN_WORKFLOWS, TOOL, TOOLKITS, TOOLS } from "@/tools";
import { useTheme } from "./providers";
import { CatIcon, toolHref } from "./tool-card";
import { Kbd } from "./ui";

const looksLikeSentence = (q: string) => q.trim().split(/\s+/).length >= 3;

export function Palette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const { toggle } = useTheme();
  const [q, setQ] = useState("");
  const rec = recents.use();
  const saved = workflows.use();
  const go = (href: string) => {
    onClose();
    setQ("");
    router.push(href);
  };
  const item = "flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm aria-selected:bg-brand-500/12 aria-selected:text-fg";
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/30 p-4 pt-[12vh] backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.fast }} onClick={onClose}>
          <motion.div initial={{ opacity: 0, y: -10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.98 }} transition={{ duration: dur.base, ease }} className="glass-strong w-full max-w-xl overflow-hidden rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <Command
              loop
              onKeyDown={(e) => e.key === "Escape" && onClose()}
              filter={(value, search, keywords) => {
                const hay = `${value} ${keywords?.join(" ") ?? ""}`.toLowerCase();
                const words = search.toLowerCase().split(/\s+/).filter(Boolean);
                if (value.startsWith("ask:")) return 1;
                const hits = words.filter((w) => hay.includes(w)).length;
                return hits ? hits / words.length : 0;
              }}
            >
              <div className="flex items-center gap-3 border-b border-line px-4">
                <Search className="size-4 text-muted" />
                <Command.Input autoFocus value={q} onValueChange={setQ} placeholder="Search 70+ tools, or type what you want to do…" className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted" />
                <Kbd>Esc</Kbd>
              </div>
              <Command.List className="max-h-[56vh] overflow-auto scroll-thin p-2">
                <Command.Empty className="px-3 py-8 text-center text-sm text-muted">No tools match. Try “compress”, “cgpa” or “passport”.</Command.Empty>
                {q && looksLikeSentence(q) && (
                  <Command.Group heading="Ask Kitnuvo" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted">
                    <Command.Item value={`ask:${q}`} onSelect={() => go(`/ask?q=${encodeURIComponent(q)}`)} className={item}>
                      <span className="grid size-7 place-items-center rounded-lg bg-gradient-to-br from-brand-500 to-cyan-glow text-white">
                        <Sparkles className="size-3.5" />
                      </span>
                      <span className="flex-1 truncate">Plan it: “{q}”</span>
                      <ArrowRight className="size-4 text-muted" />
                    </Command.Item>
                  </Command.Group>
                )}
                {!q && rec.length > 0 && (
                  <Group heading="Recent">
                    {rec.slice(0, 5).map((id) =>
                      TOOL[id] ? (
                        <Command.Item key={id} value={`recent ${TOOL[id].name}`} onSelect={() => go(toolHref(id))} className={item}>
                          <CatIcon id={TOOL[id].category} size="sm" />
                          {TOOL[id].name}
                        </Command.Item>
                      ) : null,
                    )}
                  </Group>
                )}
                <Group heading="Tools">
                  {TOOLS.map((t) => (
                    <Command.Item key={t.id} value={t.name} keywords={[...t.keywords, t.category]} onSelect={() => go(toolHref(t.id))} className={item}>
                      <CatIcon id={t.category} size="sm" />
                      <span className="flex-1 truncate">{t.name}</span>
                      <span className="text-[11px] capitalize text-muted">{t.category}</span>
                    </Command.Item>
                  ))}
                </Group>
                <Group heading="Workflows">
                  {[...BUILTIN_WORKFLOWS, ...saved].map((w) => (
                    <Command.Item key={w.id} value={`workflow ${w.name}`} onSelect={() => go(`/workflows?run=${w.id}`)} className={item}>
                      <span className="grid size-7 place-items-center rounded-lg bg-surface">
                        <Workflow className="size-3.5 text-brand-500" />
                      </span>
                      {w.name}
                    </Command.Item>
                  ))}
                </Group>
                <Group heading="Categories & toolkits">
                  {TOOLKITS.map((k) => (
                    <Command.Item key={k.id} value={`toolkit ${k.name}`} keywords={[k.blurb]} onSelect={() => go(`/tools?kit=${k.id}`)} className={item}>
                      <span className="grid size-7 place-items-center rounded-lg bg-surface">{k.emoji}</span>
                      {k.name}
                    </Command.Item>
                  ))}
                  {CATEGORIES.map((c) => (
                    <Command.Item key={c.id} value={`category ${c.name}`} onSelect={() => go(`/tools?c=${c.id}`)} className={item}>
                      <CatIcon id={c.id} size="sm" />
                      {c.name}
                    </Command.Item>
                  ))}
                </Group>
                <Group heading="Actions">
                  <Command.Item value="home" onSelect={() => go("/")} className={item}>
                    <Home className="size-4" /> Home
                  </Command.Item>
                  <Command.Item value="history activity" onSelect={() => go("/history")} className={item}>
                    <History className="size-4" /> History
                  </Command.Item>
                  <Command.Item
                    value="toggle dark mode theme"
                    onSelect={() => {
                      toggle();
                      onClose();
                    }}
                    className={item}
                  >
                    <Moon className="size-4" /> Toggle dark mode <Kbd className="ml-auto">D</Kbd>
                  </Command.Item>
                </Group>
              </Command.List>
              <div className="flex items-center gap-3 border-t border-line px-4 py-2 text-[11px] text-muted">
                <span>
                  <Kbd>↑</Kbd> <Kbd>↓</Kbd> move
                </span>
                <span>
                  <Kbd>↵</Kbd> open
                </span>
                <span className="ml-auto">Type a sentence to plan a workflow</span>
              </div>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Group({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <Command.Group heading={heading} className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted">
      {children}
    </Command.Group>
  );
}
