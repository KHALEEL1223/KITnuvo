"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import { ChevronRight, Star } from "lucide-react";
import { Suspense, useEffect, useMemo, lazy } from "react";
import { CATEGORY } from "@/lib/categories";
import { dur, ease } from "@/lib/motion";
import { favorites, toggleFavorite, touchRecent } from "@/lib/store";
import { TOOL, TOOLS } from "@/tools";
import { CatIcon, ToolBadge, ToolCard } from "@/components/tool-card";
import { ToolRunner } from "@/components/tool-runner";
import { Badge, Button, cx } from "@/components/ui";

function AppSkeleton() {
  return (
    <div className="grid gap-4 lg:grid-cols-[380px_1fr]">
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

function ToolPage() {
  const id = useSearchParams().get("id") ?? "";
  const tool = TOOL[id];
  const favs = favorites.use();
  const App = useMemo(() => (tool?.app ? lazy(tool.app) : null), [tool]);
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
  const related = TOOLS.filter((t) => t.category === tool.category && t.id !== tool.id).slice(0, 3);
  return (
    <div className="space-y-6">
      <motion.header key={tool.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.slow, ease }} style={{ "--h": cat.hue } as React.CSSProperties} className="tile relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <span className="pointer-events-none absolute -right-16 -top-20 size-60 rounded-full opacity-25 blur-3xl" style={{ background: cat.hue }} />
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
          <CatIcon id={tool.category} size="lg" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{tool.name}</h1>
              <ToolBadge t={tool} />
              {tool.app && <Badge tone="muted">Interactive</Badge>}
            </div>
            <p className="mt-1 text-[15px] text-muted">{tool.blurb}</p>
          </div>
          <Button variant="soft" onClick={() => toggleFavorite(tool.id)} aria-pressed={fav} aria-label="Favourite" className="max-sm:absolute max-sm:right-0 max-sm:top-0">
            <Star className={cx("size-4", fav && "fill-amber-400 text-amber-400")} /> <span className="hidden sm:inline">{fav ? "Favourite" : "Add to favourites"}</span>
          </Button>
        </div>
      </motion.header>
      {App ? (
        <Suspense fallback={<AppSkeleton />}>
          <App />
        </Suspense>
      ) : (
        <ToolRunner key={tool.id} tool={tool} />
      )}
      {related.length > 0 && (
        <section className="pt-4">
          <h2 className="mb-3 font-display text-lg font-semibold">More {cat.name.toLowerCase()} tools</h2>
          <div className="grid gap-3 sm:grid-cols-3">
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
