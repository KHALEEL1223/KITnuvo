"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { BookOpen, ChevronRight, PanelsTopLeft, Star } from "lucide-react";
import { Suspense, useEffect, useMemo, useState, lazy } from "react";
import { CATEGORY } from "@/lib/categories";
import { dur, ease } from "@/lib/motion";
import { embedded, here } from "@/lib/bridge";
import { started, useLang, type Lang } from "@/lib/i18n";
import { catHref, guideHref, toolAt } from "@/lib/paths";
import { useTitle } from "@/lib/title";
import { gliding } from "@/lib/glide";
import { favorites, setPending, takePending, toggleFavorite, touchRecent } from "@/lib/store";
import { currentInput, installPane, receive, setCurrentTool, takeMail } from "@/lib/transfer";
import { openInWorkspace } from "@/lib/workspace";
import type { Tool } from "@/lib/types";
import { useAbout } from "@/lib/about";
import { TOOL, TOOLS, isTold, tell, warm, type About } from "@/tools";
import { ToolBadge, ToolCard, ToolIcon } from "@/components/tool-card";
import { ToolRunner } from "@/components/tool-runner";
import { Button, cx } from "@/components/ui";

export function AppSkeleton() {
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

/** Words for the top of the page, ready in the page's own language, so they show before anything else has loaded. */
export type Say = { lang: Lang; name: string; blurb: string; cat: string; home: string };
// A studio's code starts to load with the page, not after it.
if (typeof window !== "undefined") { const id = toolAt(location.pathname, location.search); if (id) void TOOL[id].app?.().catch(() => {}); }
export function ToolPage({ id, about, pane, say, related: near, children }: { id: string; about?: About; pane?: string | null; say?: Say; related?: string[]; children?: React.ReactNode }) {
  const tool = TOOL[id], lang = useLang(), own = say && (say.lang === lang || !started()) ? say : undefined;
  if (about) tell(id, about);
  useAbout(!about && !!tool);
  const tab = embedded ? Number(pane) : 0;
  useState(() => {
    const mail = tab ? takeMail(tab) : null;
    if (mail) setPending(mail);
  });
  useTitle(own ? undefined : tool?.name);
  const favs = favorites.use();
  const App = useMemo(() => (tool?.app ? lazy(tool.app) : null), [tool]);
  const [ready, setReady] = useState(false); // the big apps need the browser, so they start after the page does
  useEffect(() => setReady(true), []);
  const related = useMemo(() => (near ? near.map((x) => TOOL[x]).filter(Boolean) : tool ? relatedTo(tool) : []), [tool, near]);
  useEffect(() => {
    if (tool) {
      warm(tool.id);
      touchRecent(tool.id);
    }
  }, [tool]);
  useEffect(() => {
    if (!tool) return;
    setCurrentTool(tool);
    document.documentElement.toggleAttribute("data-private", tool.category === "security");
    // Studios don't collect waiting files themselves, except these two.
    if (tool.app && tool.id !== "passport-photo" && tool.id !== "text-to-sql") {
      const p = takePending();
      if (p) void receive(p);
    }
    return () => {
      setCurrentTool(null);
      document.documentElement.removeAttribute("data-private");
    };
  }, [tool]);
  useEffect(() => {
    if (!tab) return;
    const off = installPane();
    const late = takeMail(tab);
    if (late) here().kitReceive?.(late);
    return off;
  }, [tab]);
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
      {!embedded && <motion.header data-tool-head data-own-lang={own ? "" : undefined} key={tool.id} initial={own || gliding ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.slow, ease }} style={{ "--h": cat.hue } as React.CSSProperties} className="tile relative overflow-hidden rounded-3xl p-5 sm:p-6">
        <nav className="mb-3 flex items-center gap-1 text-xs text-muted">
          <Link href="/" className="hover:text-fg">
            {own ? <span translate="no">{own.home}</span> : "Home"}
          </Link>
          <ChevronRight className="size-3" />
          <Link href={catHref(cat.id)} className="font-semibold text-hue hover:underline">
            {own ? <span translate="no">{own.cat}</span> : cat.name}
          </Link>
        </nav>
        <div className="relative flex flex-wrap items-start gap-4">
          <span data-tool-logo={tool.id} className="contents"><ToolIcon t={tool} size="lg" /></span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl" translate={own ? "no" : undefined}>{own?.name ?? tool.name}</h1>
              <ToolBadge t={tool} />
            </div>
            <p className="mt-1 text-[15px] text-muted" translate={own ? "no" : undefined}>{own?.blurb ?? tool.blurb}</p>
          </div>
          <Link href={guideHref(tool.id)} prefetch={false} aria-label="Read the guide for this tool" title="Guide" className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-medium transition hover:border-brand-400/50 max-sm:absolute max-sm:-top-9 max-sm:right-[104px] max-sm:px-4 max-[359px]:hidden">
            <BookOpen className="size-4" /> <span className="hidden sm:inline">Guide</span>
          </Link>
          <Button variant="soft" onClick={() => openInWorkspace(tool.id, currentInput())} aria-label="Open in workspace" title="Use it next to other tools" className="max-sm:absolute max-sm:-top-9 max-sm:right-12">
            <PanelsTopLeft className="size-4" /> <span className="hidden sm:inline">Workspace</span>
          </Button>
          <Button variant="soft" onClick={() => toggleFavorite(tool.id)} aria-pressed={fav} aria-label="Favourite" className="max-sm:absolute max-sm:-right-2 max-sm:-top-9">
            <Star className={cx("size-4", fav && "fill-amber-400 text-amber-400")} /> <span className="hidden sm:inline">{fav ? "Favourite" : "Add to favourites"}</span>
          </Button>
        </div>
      </motion.header>}
      {App ? (
        <Suspense fallback={<AppSkeleton />}>
          {ready ? <App /> : <AppSkeleton />}
        </Suspense>
      ) : !isTold(tool.id) ? (
        <AppSkeleton />
      ) : (
        <ToolRunner key={`run-${tool.id}`} tool={tool} />
      )}
      {!embedded && related.length > 0 && (
        <section data-tool-more className="pt-4">
          <h2 className="mb-3 font-display text-lg font-semibold">You might also need</h2>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {related.map((t, i) => (
              <ToolCard key={t.id} t={t} i={i} />
            ))}
          </div>
        </section>
      )}
      {!embedded && children}
    </div>
  );
}
