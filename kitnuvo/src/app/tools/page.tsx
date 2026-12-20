"use client";

import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { Search } from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import { CATEGORY, CATEGORIES } from "@/lib/categories";
import type { CategoryId } from "@/lib/types";
import { TOOL, TOOLKITS, TOOLS } from "@/tools";
import { CatIcon, HueIcon, ToolCard } from "@/components/tool-card";
import { Input, cx } from "@/components/ui";
import { dur } from "@/lib/motion";

function ToolsPage() {
  const sp = useSearchParams();
  const c = sp.get("c") as CategoryId | null;
  const kit = TOOLKITS.find((k) => k.id === sp.get("kit"));
  const cat = c ? CATEGORY[c] : null;
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "ai" | "india" | "apps">("all");
  const list = useMemo(() => {
    let l = kit ? kit.tools.map((id) => TOOL[id]).filter(Boolean) : cat ? TOOLS.filter((t) => t.category === cat.id) : TOOLS;
    if (filter === "ai") l = l.filter((t) => t.ai || t.badge === "ai" || t.category === "ai");
    if (filter === "india") l = l.filter((t) => t.badge === "india" || /neet|gst|tax|cgpa|upi|india/i.test(t.keywords.join(" ")));
    if (filter === "apps") l = l.filter((t) => t.app);
    const s = q.toLowerCase().trim();
    if (s) l = l.filter((t) => `${t.name} ${t.blurb} ${t.keywords.join(" ")}`.toLowerCase().includes(s));
    return l;
  }, [kit, cat, q, filter]);
  const title = kit ? kit.name : cat ? cat.name : "All tools";
  const hue = kit ? kit.hue : cat ? cat.hue : "#4f8a5b";
  const blurb = kit ? kit.blurb : cat ? cat.blurb : "Everything in Kitnuvo, in one place.";
  return (
    <div className="space-y-6">
      <motion.header key={title} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.base }} style={{ "--h": hue } as React.CSSProperties} className="tile relative flex flex-wrap items-center gap-4 overflow-hidden rounded-3xl p-5 sm:p-7">
        <span className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full opacity-30 blur-3xl" style={{ background: hue }} />
        {cat ? <CatIcon id={cat.id} size="xl" /> : <HueIcon hue={hue} size="xl"><span className="text-3xl">{kit?.emoji ?? "🌌"}</span></HueIcon>}
        <div className="relative flex-1">
          <div className="eyebrow mb-1 text-hue">{kit ? "Toolkit" : cat ? "Category" : "Everything"}</div>
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{title}</h1>
          <p className="text-sm text-muted">
            {blurb} {cat && <span className="tabular">· {list.length} tools</span>}
          </p>
        </div>
      </motion.header>
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Filter ${title.toLowerCase()}…`} className="pl-9" />
        </div>
        <div className="flex gap-1 rounded-xl border border-line bg-surface p-1">
          {(["all", "ai", "india", "apps"] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={cx("rounded-lg px-3 py-1.5 text-[13px] font-medium capitalize transition", filter === f ? "bg-[var(--glass-strong)] shadow-sm" : "text-muted hover:text-fg")}>
              {f === "apps" ? "Interactive" : f === "ai" ? "AI" : f}
            </button>
          ))}
        </div>
      </div>
      <AnimatePresence mode="popLayout">
        {list.length ? (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {list.map((t, i) => (
              <ToolCard key={t.id} t={t} i={i} />
            ))}
          </div>
        ) : (
          <div className="glass rounded-3xl p-10 text-center text-sm text-muted">Nothing matches “{q}”. Try the command palette (Ctrl K) and type what you want to do.</div>
        )}
      </AnimatePresence>
      {!kit && !cat && (
        <div className="flex flex-wrap gap-2">
          {CATEGORIES.map((x) => (
            <a key={x.id} href={`/tools?c=${x.id}`} style={{ "--h": x.hue } as React.CSSProperties} className="flex items-center gap-2 rounded-full border border-[color-mix(in_oklab,var(--h)_25%,var(--line))] bg-[var(--card)] px-1 py-1 pr-3 text-xs font-medium hover:bg-[color-mix(in_oklab,var(--h)_10%,var(--card))]">
              <CatIcon id={x.id} size="sm" /> {x.name}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <ToolsPage />
    </Suspense>
  );
}
