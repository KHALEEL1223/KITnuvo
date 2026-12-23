"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import { ChevronRight, Star } from "lucide-react";
import { Suspense, useEffect, useMemo, useState, lazy } from "react";
import { CATEGORY } from "@/lib/categories";
import { dur, ease } from "@/lib/motion";
import { favorites, toggleFavorite, touchRecent } from "@/lib/store";
import type { Tool } from "@/lib/types";
import { TOOL, TOOLS } from "@/tools";
import { ToolBadge, ToolCard, ToolIcon } from "@/components/tool-card";
import { ToolRunner } from "@/components/tool-runner";
import { Button, cx } from "@/components/ui";

function AppSkeleton() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[380px_1fr]">
      <div className="glass space-y-3 rounded-3xl p-5">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="skeleton h-10" />
        ))}
      </div>
      <div className="space-y-3">
        <div className="skeleton h-24" />
        <div className="skeleton h-64" />
      </div>
    </div>
  );
}

const words = (t: Tool) => new Set(`${t.name} ${t.keywords.join(" ")}`.toLowerCase().match(/[a-z0-9]{3,}/g)?.filter((w) => !/^(the|and|for|with|from|tool|maker|generator|calculator|online|file|files)$/.test(w)));
/** Tools that share the most words with this one, same category first. */
function relatedTo(tool: Tool): Tool[] {
  const w = words(tool);
  return TOOLS.filter((t) => t.id !== tool.id)
    .map((t) => ({ t, s: [...words(t)].reduce((a, x) => a + (w.has(x) ? 1 : 0), 0) / Math.sqrt(t.keywords.length + 3) + (t.category === tool.category ? 0.55 : 0) + (t.badge === "star" ? 0.1 : 0) }))
    .sort((a, b) => b.s - a.s)
    .slice(0, 6)
    .map((x) => x.t);
}

function ToolPage() {
  const id = useSearchParams().get("id") ?? "";
  const tool = TOOL[id];
  const favs = favorites.use();
  const App = useMemo(() => (tool?.app ? lazy(tool.app) : null), [tool]);
  const [ready, setReady] = useState(false); // the big apps need the browser, so they start after the page does
  useEffect(() => setReady(true), []);
  const related = useMemo(() => (tool ? relatedTo(tool) : []), [tool]);
  useEffect(() => {
    if (tool) {
      touchRecent(tool.id);
      document.title = `${tool.name} · Kitnuvo`;
    }
  }, [tool]);
  if (!tool)
    return (
      <div className="glass rounded-3xl p-10 text-center">
        <p className="mb-4 text-muted">That tool doesn&apos;t exist (yet).</p>
        <Link href="/tools" className="text-brand-500">
          Browse all tools →
        </Link>
      </div>
    );
  const cat = CATEGORY[tool.category];
  const fav = favs.includes(tool.id);
  return (
    <div className="space-y-6">
      <motion.header key={tool.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.slow, ease }} style={{ "--h": cat.hue } as React.CSSProperties} className="tile relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <nav className="mb-3 flex items-center gap-1 text-xs text-muted">
          <Link href="/" className="hover:text-fg">
            Home
          </Link>
          <ChevronRight className="size-3" />
          <Link href={`/tools?c=${cat.id}`} className="font-semibold text-hue hover:underline">
            {cat.name}
          </Link>
        </nav>
        <div className="relative flex flex-wrap items-start gap-4">
          <ToolIcon t={tool} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{tool.name}</h1>
              <ToolBadge t={tool} />
            </div>
            <p className="mt-1 text-[15px] text-muted">{tool.blurb}</p>
          </div>
          <Button variant="soft" onClick={() => toggleFavorite(tool.id)} aria-pressed={fav} aria-label="Favourite" className="max-sm:absolute max-sm:-right-2 max-sm:-top-9">
            <Star className={cx("size-4", fav && "fill-amber-400 text-amber-400")} /> <span className="hidden sm:inline">{fav ? "Favourite" : "Add to favourites"}</span>
          </Button>
        </div>
      </motion.header>
      {App ? (
        <Suspense fallback={<AppSkeleton />}>
          {ready ? <App /> : <AppSkeleton />}
        </Suspense>
      ) : (
        <ToolRunner key={`run-${tool.id}`} tool={tool} />
      )}
      {related.length > 0 && (
        <section className="pt-4">
          <h2 className="mb-3 font-display text-lg font-semibold">You might also need</h2>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {related.map((t, i) => (
              <ToolCard key={t.id} t={t} i={i} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <ToolPage />
    </Suspense>
  );
}
