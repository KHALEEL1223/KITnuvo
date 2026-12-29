"use client";

import { finds, started, tr, useLang, type Lang } from "@/lib/i18n";
import { useAbout } from "@/lib/about";
import { catAt, catHref } from "@/lib/paths";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Search, ShieldCheck, X } from "lucide-react";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { CATEGORIES, CATEGORY } from "@/lib/categories";
import { BANNER, FEATURED, rank, worksWith } from "@/lib/meta";
import { dur, ease, stagger } from "@/lib/motion";
import { recents } from "@/lib/store";
import { useTitle } from "@/lib/title";
import type { CategoryId, Tool } from "@/lib/types";
import { TOOL, TOOLKITS, TOOLS, toolsIn } from "@/tools";
import { Scene, texture } from "@/components/scenes";
import { CatIcon, Duo, HueIcon, ToolCard, ToolIcon, ToolRow, hv, toolHref } from "@/components/tool-card";
import { cx } from "@/components/ui";

type Sort = "recommended" | "popular" | "recent" | "az";
const SORTS: [Sort, string][] = [["recommended", "Recommended"], ["popular", "Popular"], ["recent", "Recently used"], ["az", "A to Z"]];
const PAGE = 60;

function Heading({ children, count }: { children: React.ReactNode; count?: number }) {
  return (
    <h2 className="flex items-baseline gap-2.5 font-display text-[22px] font-bold tracking-tight">
      {children}
      {count !== undefined && <span className="tabular rounded-lg bg-surface px-2 py-0.5 font-sans text-xs font-semibold text-muted">{count}</span>}
    </h2>
  );
}

function Banner({ own, hue, title, blurb, n, scene, icon, tex }: { own?: boolean; hue: string; title: string; blurb: string; n: number; scene: string; icon: React.ReactNode; tex: number }) {
  return (
    <motion.header
      data-own-lang={own ? "" : undefined}
      key={title}
      initial={own ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: dur.slow, ease }}
      style={{ ...hv(hue), background: `${texture(tex)}, linear-gradient(115deg, color-mix(in oklab, ${hue} 62%, #0b140f), color-mix(in oklab, ${hue} 88%, black) 48%, color-mix(in oklab, ${hue} 82%, #f3d9a0))` }}
      className="relative overflow-hidden rounded-4xl text-white"
    >
      <div className="grid min-h-[230px] items-center gap-6 p-6 sm:p-9 md:grid-cols-[minmax(0,1fr)_auto] lg:pr-16">
        <div>
          <div className="mb-4 flex items-center gap-3">
            <HueIcon hue={hue} size="lg" look="sticker" seed={title}>{icon}</HueIcon>
            <span className="tabular rounded-lg bg-black/25 px-2.5 py-1 text-[13px] font-semibold">{n} tools</span>
          </div>
          <h1 className="font-grotesk text-5xl font-extrabold leading-none tracking-[-0.035em] sm:text-6xl" translate={own ? "no" : undefined}>{title}</h1>
          <p className="mt-3 max-w-md text-[15.5px] leading-relaxed text-white/90" translate={own ? "no" : undefined}>{blurb}</p>
          <p className="mt-4 flex items-center gap-1.5 text-[13px] font-medium text-white/80">
            <ShieldCheck className="size-4" /> Files stay on this device
          </p>
        </div>
        <Scene name={scene} className="hidden md:block lg:scale-125" />
      </div>
    </motion.header>
  );
}

function Featured({ list }: { list: [Tool, string][] }) {
  return (
    <section className="space-y-4">
      <Heading>Start here</Heading>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2 xl:grid-cols-[1.35fr_1fr_1fr]">
        {list.map(([t, scene], i) => (
          <motion.div key={t.id} {...stagger(i)} style={hv(CATEGORY[t.category].hue)} className={cx(i === 0 && "md:max-xl:col-span-2")}>
            <Link href={toolHref(t.id)} className="lift group flex h-full flex-col overflow-hidden rounded-3xl border border-[var(--line-strong)] bg-[var(--card)]">
              <div className="grid h-52 place-items-center overflow-hidden" style={{ background: `${texture(i + 1)}, linear-gradient(140deg, color-mix(in oklab, var(--h) 78%, black), var(--h))` }}>
                <Scene name={scene} className="transition duration-300 group-hover:scale-105" />
              </div>
              <div className="flex flex-1 items-center gap-3 p-4">
                <ToolIcon t={t} />
                <span className="min-w-0 flex-1">
                  <span className="block font-display text-lg font-bold leading-tight">{t.name}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-muted">{t.blurb}</span>
                </span>
                <ArrowRight className="size-5 shrink-0 text-hue transition group-hover:translate-x-1" />
              </div>
            </Link>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

function Chip({ on, onClick, children, n }: { on: boolean; onClick: () => void; children: React.ReactNode; n?: number }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={cx("flex h-8 items-center gap-1.5 whitespace-nowrap rounded-xl border px-3 text-[13px] font-medium transition active:scale-[0.97]", on ? "border-transparent bg-[color-mix(in_oklab,var(--h)_85%,black)] text-white" : "border-line bg-[var(--card)] text-muted hover:border-[var(--line-strong)] hover:text-fg")}>
      {children}
      {n !== undefined && <span className="tabular text-[11px]">{n}</span>}
    </button>
  );
}

function Any() {
  const sp = useSearchParams();
  return <List c={(sp.get("c") as CategoryId | null) ?? (sp.get("kit") ? null : catAt(location.pathname))} kitId={sp.get("kit")} />;
}
function List({ c, kitId, say, children }: { c: CategoryId | null; kitId: string | null; say?: { lang: Lang; title: string; blurb: string }; children?: React.ReactNode }) {
  const kit = TOOLKITS.find((k) => k.id === kitId), lang = useLang(), own = say && (say.lang === lang || !started()) ? say : undefined;
  const cat = c ? CATEGORY[c] : undefined;
  const rec = recents.use();
  const known = useAbout();
  const [q, setQ] = useState("");
  const [sort, setSort] = useState<Sort>("recommended");
  const [works, setWorks] = useState("");
  const [shown, setShown] = useState(PAGE);
  const more = useRef<HTMLDivElement>(null);

  const key = `${c}|${kit?.id}`;
  useEffect(() => {
    setQ("");
    setWorks("");
    setSort("recommended");
  }, [key]);
  useEffect(() => setShown(PAGE), [key, q, works, sort]);

  const base = useMemo(() => (kit ? kit.tools.map((id) => TOOL[id]).filter(Boolean) : cat ? toolsIn(cat.id) : TOOLS), [kit, cat]);
  const kinds = useMemo(() => {
    const m = new Map<string, number>();
    base.forEach((t) => m.set(worksWith(t), (m.get(worksWith(t)) ?? 0) + 1));
    return [...m].sort((a, b) => b[1] - a[1]);
  }, [base]);
  const list = useMemo(() => {
    const s = q.toLowerCase().trim();
    let l = base.filter((t) => (!works || worksWith(t) === works) && finds(s, t.name, t.blurb, t.keywords.join(" ")));
    if (sort === "popular") l = [...l].sort((a, b) => rank(a.id) - rank(b.id));
    if (sort === "az") l = [...l].sort((a, b) => tr(a.name).localeCompare(tr(b.name)));
    if (sort === "recent") l = [...l].sort((a, b) => (rec.indexOf(a.id) + 1 || 999) - (rec.indexOf(b.id) + 1 || 999));
    if (sort === "recommended") {
      const f = cat ? FEATURED[cat.id].map((x) => x[0]) : [];
      const w = (t: Tool) => (f.includes(t.id) ? f.indexOf(t.id) - 20 : t.badge === "star" ? -10 : rank(t.id) < 9999 ? 0 : 1);
      l = [...l].sort((a, b) => w(a) - w(b));
    }
    return l;
  }, [base, q, works, sort, rec, cat, known]);

  useEffect(() => {
    const el = more.current;
    if (!el) return;
    const io = new IntersectionObserver((e) => e[0].isIntersecting && setShown((n) => n + PAGE), { rootMargin: "600px" });
    io.observe(el);
    return () => io.disconnect();
  }, [list, shown]);

  const hue = kit?.hue ?? cat?.hue ?? "#15784a";
  const title = kit?.name ?? (cat ? `${cat.name === "Images" || cat.name === "Files" ? cat.name.slice(0, -1) : cat.name === "Utilities" ? "Utility" : cat.name} tools` : "All tools");
  useTitle(own ? undefined : title);
  const featured = cat ? FEATURED[cat.id].map(([id, s]) => [TOOL[id], s] as [Tool, string]).filter(([t]) => t) : [];
  const popular = cat ? [...base].filter((t) => !featured.some(([f]) => f.id === t.id) && rank(t.id) < 9999).sort((a, b) => rank(a.id) - rank(b.id)).slice(0, 8) : [];
  return (
    <div className="space-y-10" style={hv(hue)}>
      <Banner hue={hue} own={!!own} title={own?.title ?? title} blurb={own?.blurb ?? kit?.blurb ?? cat?.blurb ?? "Everything in Kitnuvo, in one place."} n={base.length} scene={cat ? BANNER[cat.id] : kit ? { ai: "handwriting", student: "timetable", india: "photo", money: "chart", dev: "regex", photo: "photo", voice: "voice", pdf: "pdf" }[kit.id]! : "window"} icon={kit || cat ? <Duo name={(kit ?? cat)!.glyph} /> : <Duo name="squares-four" />} tex={cat ? CATEGORIES.indexOf(cat) : kit ? TOOLKITS.indexOf(kit) + 2 : 1} />
      {!kit && !cat && (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fill,minmax(150px,1fr))]">
          {CATEGORIES.map((x) => (
            <Link key={x.id} href={catHref(x.id)} style={hv(x.hue)} className="tile lift flex items-center gap-2.5 rounded-2xl p-2 text-sm font-semibold">
              <CatIcon id={x.id} size="sm" /> <span className="min-w-0 flex-1 break-words">{x.name}</span> <span className="tabular pr-1 text-xs font-normal text-muted">{toolsIn(x.id).length}</span>
            </Link>
          ))}
        </div>
      )}
      {featured.length > 0 && <Featured list={featured} />}
      {popular.length > 2 && (
        <section className="space-y-4">
          <Heading>Popular</Heading>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {popular.slice(0, popular.length >= 8 ? 8 : 4).map((t, i) => (
              <ToolRow key={t.id} t={t} i={i} />
            ))}
          </div>
        </section>
      )}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Heading count={list.length}>{cat ? `All ${cat.name} tools` : kit ? "In this toolkit" : "The full list"}</Heading>
          <label className="relative w-full sm:w-80">
            <span className="sr-only">Search {title}</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${base.length} tools here`} className="h-11 w-full rounded-2xl border border-[var(--line-strong)] bg-[var(--card)] pl-9 pr-9 text-sm outline-none transition placeholder:text-muted focus:border-[var(--h)] focus:shadow-[0_0_0_4px_color-mix(in_oklab,var(--h)_22%,transparent)]" />
            {q && (
              <button onClick={() => setQ("")} aria-label="Clear search" className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-muted hover:text-fg">
                <X className="size-4" />
              </button>
            )}
          </label>
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-20 text-[13px] text-muted">Sort by</span>
            {SORTS.map(([k, l]) => (
              <Chip key={k} on={sort === k} onClick={() => setSort(k)}>{l}</Chip>
            ))}
          </div>
          {kinds.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 w-20 text-[13px] text-muted">Works with</span>
              <Chip on={!works} onClick={() => setWorks("")} n={base.length}>Everything</Chip>
              {kinds.slice(0, 14).map(([k, n]) => (
                <Chip key={k} on={works === k} onClick={() => setWorks(works === k ? "" : k)} n={n}>{k}</Chip>
              ))}
            </div>
          )}
        </div>
        <AnimatePresence mode="popLayout">
          {list.length ? (
            <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
              {list.slice(0, shown).map((t, i) => (
                <ToolCard key={t.id} t={t} i={i % PAGE} />
              ))}
            </div>
          ) : (
            <div className="glass rounded-3xl p-10 text-center text-sm text-muted">
              Nothing here matches “{q || works}”. <button className="font-semibold text-hue underline" onClick={() => (setQ(""), setWorks(""))}>Clear filters</button> or press Ctrl K to search everything.
            </div>
          )}
        </AnimatePresence>
        {shown < list.length && <div ref={more} className="skeleton h-24" />}
      </section>
      {kit && (
        <p className="text-sm text-muted">
          <HueIcon hue={hue} size="sm" className="mr-2 inline-grid align-middle"><Duo name={kit.glyph} /></HueIcon>
          Tip: any of these can be chained in <Link href="/workflows" className="font-semibold text-hue">Automations</Link>.
        </p>
      )}
      {children}
    </div>
  );
}

/** `cat` is set on a section's own page. The page for everything reads the address, for toolkits and old links. */
export function ToolsPage({ cat, say, children }: { cat?: CategoryId; say?: { lang: Lang; title: string; blurb: string }; children?: React.ReactNode }) {
  if (cat) return <List c={cat} kitId={null} say={say}>{children}</List>;
  return (
    <Suspense fallback={<div data-plain><List c={null} kitId={null} /></div>}>
      <Any />
    </Suspense>
  );
}
