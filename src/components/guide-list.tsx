"use client";

// The list on /guide: a search box, then every tool by section. The steps themselves are in src/guides.
import Link from "next/link";
import { ChevronDown, PanelsTopLeft, Search, Workflow } from "lucide-react";
import { useState } from "react";
import { CATEGORIES } from "@/lib/categories";
import { finds, tr, useLang } from "@/lib/i18n";
import { guideHref } from "@/lib/paths";
import { TOOL, TOOLS } from "@/tools";
import { KitFace } from "./kit-face";
import { CatIcon, ToolIcon } from "./tool-card";
import { cx } from "./ui";

const box = "rounded-3xl border border-[var(--line-strong)] bg-[var(--card)] p-5 sm:p-7", h2 = "font-display text-xl font-semibold";
const chip = "flex min-h-11 items-center rounded-xl border border-line bg-[var(--raise)] px-3.5 py-2 text-[14px] font-medium leading-snug transition-colors hover:border-brand-400";
const PARTS = [["assistant", "Kit Assistant"], ["automations", "Automations"], ["workspace", "Workspace"]] as const;

function PartIcon({ id }: { id: string }) {
  const Icon = id === "automations" ? Workflow : PanelsTopLeft;
  return id === "assistant" ? <KitFace className="size-11 !rounded-xl" /> : <span className="grid size-11 shrink-0 place-items-center rounded-xl border border-line bg-surface"><Icon className="size-5 text-brand-500" /></span>;
}
export const GuideIcon = ({ id }: { id: string }) => (TOOL[id] ? <ToolIcon t={TOOL[id]} /> : <PartIcon id={id} />);

export function GuideList({ start, more }: { start: React.ReactNode; more: React.ReactNode }) {
  const [q, setQ] = useState("");
  useLang();
  const s = q.trim(), hits = s ? TOOLS.filter((t) => finds(s, t.name, t.blurb, t.keywords.join(" "))) : [], low = s.toLowerCase();
  const first = (n: string) => Number(!`${n} ${tr(n)}`.toLowerCase().includes(low));
  hits.sort((a, b) => first(a.name) - first(b.name));
  const parts = PARTS.filter(([, name]) => !s || finds(s, name));
  const grid = (list: { id: string; name: string }[]) => <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 lg:grid-cols-3">{list.map((t) => <Link key={t.id} href={guideHref(t.id)} prefetch={false} className={chip}>{t.name}</Link>)}</div>;
  return (
    <>
      <header>
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Guide</h1>
        <p className="mt-1.5 text-[16px] text-muted">Pick a tool to see its steps, one by one.</p>
      </header>
      <label className="flex h-12 items-center gap-3 rounded-2xl border border-[var(--line-strong)] bg-[var(--card)] px-4 focus-within:border-brand-400">
        <Search className="size-5 shrink-0 text-muted" />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("Find a tool’s guide")} aria-label="Find a tool’s guide" className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none" />
      </label>
      {s ? (
        <section data-guide-hits aria-live="polite">{hits.length + parts.length ? grid([...parts.map(([id, name]) => ({ id, name })), ...hits.slice(0, 90)]) : <p className="text-muted">No guide matches that. Try a shorter word.</p>}</section>
      ) : (
        <>
          <section className={box}><h2 className={h2}>How to use Kitnuvo</h2>{start}</section>
          <section className={box}><h2 className={h2}>Good things to know</h2>{more}</section>
          <section>
            <h2 className={cx(h2, "mb-3")}>Main parts of Kitnuvo</h2>
            {grid(PARTS.map(([id, name]) => ({ id, name })))}
          </section>
          <section>
            <h2 className={cx(h2, "mb-3")}>A guide for every tool</h2>
            <div className="space-y-2.5">
              {CATEGORIES.map((c) => {
                const list = TOOLS.filter((t) => t.category === c.id);
                return (
                  <details key={c.id} className="group rounded-2xl border border-line bg-[var(--card)]">
                    <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-2.5 [&::-webkit-details-marker]:hidden">
                      <CatIcon id={c.id} size="sm" />
                      <span className="flex-1 font-display text-lg font-semibold">{c.name}</span>
                      <span className="tabular text-[13px] text-muted">{list.length}</span>
                      <ChevronDown className="size-4 text-muted transition-transform duration-200 group-open:rotate-180" />
                    </summary>
                    <div className="px-4 pb-4 pt-1">{grid(list)}</div>
                  </details>
                );
              })}
            </div>
          </section>
        </>
      )}
    </>
  );
}
