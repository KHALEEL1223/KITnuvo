"use client";

import { useAbout } from "@/lib/about";
import { finds, tr, translated } from "@/lib/i18n";
import { Command } from "cmdk";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, BookOpen, History, Home, Layers, LayoutDashboard, Moon, PanelsTopLeft, Search, Settings2, Sparkles, UserRound, Workflow } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CATEGORIES } from "@/lib/categories";
import { THEMES, setLook, toggleDark } from "@/lib/look";
import { dur, ease } from "@/lib/motion";
import { openShelf } from "@/lib/shelf";
import { aboutHref, guideHref, catHref, toolAt } from "@/lib/paths";
import { recents, workflows } from "@/lib/store";
import { openInWorkspace } from "@/lib/workspace";
import { BUILTIN_WORKFLOWS, TOOL, TOOLKITS, TOOLS } from "@/tools";
import { Duo, HueIcon, CatIcon, toolHref, ToolIcon } from "./tool-card";
import { Kbd } from "./ui";

const looksLikeSentence = (q: string) => q.trim().split(/\s+/).length >= 3;

export function Palette({ open, onClose }: { open: boolean; onClose: () => void }) {
  useAbout(open);
  const router = useRouter();
  const [q, setQ] = useState("");
  const rec = recents.use();
  const saved = workflows.use();
  const go = (href: string) => {
    onClose();
    setQ("");
    // In the workspace, a tool opens as a tab.
    const tool = location.pathname === "/workspace" && toolAt(href);
    if (tool) openInWorkspace(tool);
    else router.push(href);
  };
  const item = "flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm aria-selected:bg-brand-500/12 aria-selected:text-fg";
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex items-start justify-center bg-black/30 p-4 pt-[12vh] " initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.fast }} onClick={onClose}>
          <motion.div initial={{ opacity: 0, y: -10, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -8, scale: 0.98 }} transition={{ duration: dur.base, ease }} className="glass-strong w-full max-w-xl overflow-hidden rounded-3xl" onClick={(e) => e.stopPropagation()}>
            <Command
              loop
              onKeyDown={(e) => e.key === "Escape" && onClose()}
              filter={(value, search, keywords) => {
                const hay = `${value} ${keywords?.join(" ") ?? ""}`.toLowerCase();
                const words = search.toLowerCase().split(/\s+/).filter(Boolean);
                if (value.startsWith("ask:")) return 1;
                const here = translated() ? `${hay} ${tr(value)} ${tr(value.replace(/^(recent|workflow|toolkit|category|theme) /, ""))} ${keywords?.slice(-2).map(tr).join(" ") ?? ""}`.toLowerCase() : hay;
                if (translated() && finds(search, value, keywords?.join(" ") ?? "")) return 1;
                const hits = words.filter((w) => here.includes(w)).length;
                // Short searches must match every word; sentences may miss a few.
                return hits === words.length ? 1 : words.length > 2 && hits > 1 ? hits / words.length : 0;
              }}
            >
              <div className="flex items-center gap-3 border-b border-line px-4">
                <Search className="size-4 text-muted" />
                <Command.Input autoFocus value={q} onValueChange={setQ} placeholder="Search every tool, or type what you want to do…" className="h-14 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted" />
                <Kbd>Esc</Kbd>
              </div>
              <Command.List className="max-h-[56vh] overflow-auto scroll-thin p-2">
                <Command.Empty className="px-3 py-8 text-center text-sm text-muted">No tools match. Try “compress”, “cgpa” or “passport”.</Command.Empty>
                {q && looksLikeSentence(q) && (
                  <Command.Group heading="Ask Kitnuvo" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted">
                    <Command.Item value={`ask:${q}`} onSelect={() => go(`/assistant?q=${encodeURIComponent(q)}`)} className={item}>
                      <span className="grid size-7 place-items-center rounded-lg bg-gradient-to-br from-brand-500 to-cyan-glow text-white">
                        <Sparkles className="size-3.5" />
                      </span>
                      <span className="flex-1 truncate">Ask the Kit Assistant: “{q}”</span>
                      <ArrowRight className="size-4 text-muted" />
                    </Command.Item>
                  </Command.Group>
                )}
                {!q && rec.length > 0 && (
                  <Group heading="Recent">
                    {rec.slice(0, 5).map((id) =>
                      TOOL[id] ? (
                        <Command.Item key={id} value={`recent ${TOOL[id].name}`} onSelect={() => go(toolHref(id))} className={item}>
                          <ToolIcon t={TOOL[id]} size="sm" />
                          {TOOL[id].name}
                        </Command.Item>
                      ) : null,
                    )}
                  </Group>
                )}
                <Group heading="Tools">
                  {TOOLS.map((t) => (
                    <Command.Item key={t.id} value={t.name} keywords={[...t.keywords, t.category, t.blurb]} onSelect={() => go(toolHref(t.id))} className={item}>
                      <ToolIcon t={t} size="sm" />
                      <span className="flex-1 truncate">{t.name}</span>
                      <span className="text-[11px] capitalize text-muted">{t.category}</span>
                    </Command.Item>
                  ))}
                </Group>
                <Group heading="Automations">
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
                      <HueIcon hue={k.hue} size="sm"><Duo name={k.glyph} /></HueIcon>
                      {k.name}
                    </Command.Item>
                  ))}
                  {CATEGORIES.map((c) => (
                    <Command.Item key={c.id} value={`category ${c.name}`} onSelect={() => go(catHref(c.id))} className={item}>
                      <CatIcon id={c.id} size="sm" />
                      {c.name}
                    </Command.Item>
                  ))}
                </Group>
                <Group heading="Actions">
                  <Command.Item value="home" onSelect={() => go("/")} className={item}>
                    <Home className="size-4" /> Home
                  </Command.Item>
                  <Command.Item value="my dashboard widgets notes to-do timer" onSelect={() => (setLook({ home: "board" }), go("/"))} className={item}>
                    <LayoutDashboard className="size-4" /> My dashboard
                  </Command.Item>
                  <Command.Item value="kit assistant chat ask" onSelect={() => go("/assistant")} className={item}>
                    <Sparkles className="size-4" /> Kit Assistant <Kbd className="ml-auto">A</Kbd>
                  </Command.Item>
                  <Command.Item value="workspace tabs side by side split" onSelect={() => go("/workspace")} className={item}>
                    <PanelsTopLeft className="size-4" /> Workspace
                  </Command.Item>
                  <Command.Item value="file shelf recent files" onSelect={() => (onClose(), openShelf(true))} className={item}>
                    <Layers className="size-4" /> File shelf <Kbd className="ml-auto">F</Kbd>
                  </Command.Item>
                  <Command.Item value="history activity" onSelect={() => go("/history")} className={item}>
                    <History className="size-4" /> History
                  </Command.Item>
                  <Command.Item value="settings customise appearance theme" onSelect={() => go("/settings")} className={item}>
                    <Settings2 className="size-4" /> Settings
                  </Command.Item>
                  <Command.Item value="guide help how to use steps instructions" onSelect={() => go(guideHref())} className={item}>
                    <BookOpen className="size-4" /> Guide
                  </Command.Item>
                  <Command.Item value="about khaleel who made kitnuvo contact github linkedin" onSelect={() => go(aboutHref())} className={item}>
                    <UserRound className="size-4" /> About
                  </Command.Item>
                  {THEMES.map((t) => (
                    <Command.Item key={t.id} value={`theme ${t.name}`} onSelect={() => (setLook(t.dark ? { mode: "dark", dark: t.id } : { mode: "light", light: t.id }), onClose())} className={item}>
                      <span className="size-4 rounded-full border border-[var(--line-strong)]" style={{ background: `linear-gradient(135deg, ${t.bg} 50%, ${t.accent} 50%)` }} /> {t.name} theme
                    </Command.Item>
                  ))}
                  <Command.Item
                    value="toggle dark mode theme"
                    onSelect={() => {
                      toggleDark();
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
                <span className="ml-auto">Type a sentence to plan the steps</span>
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
