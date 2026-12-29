// The guide: /guide lists every tool, and /guide/merge-pdf explains one of them. Also in Hindi and Tamil.
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { GuideIcon, GuideList } from "@/components/guide-list";
import { CATEGORIES } from "@/lib/categories";
import { BY, inWords, LISTED, type L } from "./data";
import { Drawings } from "./drawings";
import { both } from "./home";
import { at, build, marked } from "./page";
import { stepsFor } from "./steps";
import { fill, W } from "./words";

const G: Record<L, { title: string; desc: string; all: string; open: string; does: string; steps: string; feats: string; prev: string; next: string; forTool: string }> = {
  en: { title: "Guide: how to use Kitnuvo", desc: "Simple steps for Kitnuvo and for every tool in it.", all: "All guides", open: "Open {name}", does: "What it does", steps: "Step by step", feats: "Features and options", prev: "Previous", next: "Next", forTool: "How to use {name} | Kitnuvo guide" },
  hi: { title: "गाइड: Kitnuvo कैसे इस्तेमाल करें", desc: "Kitnuvo और उसके हर टूल के आसान कदम।", all: "सभी गाइड", open: "{name} खोलें", does: "यह क्या करता है", steps: "एक-एक कदम", feats: "सुविधाएँ और विकल्प", prev: "पिछली", next: "अगली", forTool: "{name} कैसे इस्तेमाल करें | Kitnuvo गाइड" },
  ta: { title: "வழிகாட்டி: Kitnuvo-வைப் பயன்படுத்தும் முறை", desc: "Kitnuvo-வுக்கும் அதன் ஒவ்வொரு கருவிக்கும் எளிய படிகள்.", all: "எல்லா வழிகாட்டிகளும்", open: "{name}: திற", does: "இது என்ன செய்கிறது", steps: "படிப்படியாக", feats: "வசதிகளும் விருப்பங்களும்", prev: "முந்தையது", next: "அடுத்தது", forTool: "{name}: பயன்படுத்தும் முறை | Kitnuvo வழிகாட்டி" },
};
/** Parts of Kitnuvo that are not in the tool list. */
export const PARTS: Record<string, { name: string; blurb: string; href: string }> = {
  assistant: { name: "Kit Assistant", blurb: "Say what you need in your own words, and it picks the tools and does the work.", href: "/assistant" },
  automations: { name: "Automations", blurb: "Join several tools into one job and run it on many files at once.", href: "/workflows" },
  workspace: { name: "Workspace", blurb: "Keep several tools open side by side and move files between them.", href: "/workspace" },
};
export const ORDER = [...Object.keys(PARTS), ...CATEGORIES.flatMap((c) => LISTED.filter((t) => t.category === c.id).map((t) => t.id))];
const box = "rounded-3xl border border-[var(--line-strong)] bg-[var(--card)] p-5 sm:p-7", h2 = "font-display text-xl font-semibold";
const Steps = ({ list }: { list: string[] }) => (
  <ol className="mt-4 space-y-3">
    {list.map((s, i) => (
      <li key={s} className="flex gap-3.5 leading-relaxed">
        <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-lg bg-[var(--btn)] text-[13px] font-bold text-[var(--on-btn)]">{i + 1}</span>
        <span className="min-w-0 pt-0.5">{marked(s)}</span>
      </li>
    ))}
  </ol>
);

export function guideHome(lang: L) {
  const g = G[lang];
  const metadata: Metadata = { title: { absolute: g.title }, description: g.desc, alternates: { canonical: at(lang, "guide"), languages: both("/guide") } };
  return {
    metadata,
    Page() {
      const s = inWords(lang, (say) => ({ start: stepsFor("_start", lang, say)!.steps, more: stepsFor("_more", lang, say)!.features }));
      return (
        <div className="mx-auto max-w-5xl space-y-8 pb-10" data-guide-home>
          <GuideList
            start={<div lang={lang} translate="no" data-own-lang><Steps list={s.start} /></div>}
            more={<ul lang={lang} translate="no" data-own-lang className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-3.5 sm:grid-cols-2">{s.more.map((f) => <li key={f} className="leading-relaxed text-muted">{marked(f)}</li>)}</ul>}
          />
        </div>
      );
    },
  };
}

function read(id: string, lang: L) {
  const t = BY.get(id);
  if (t) { const b = build(t, lang); return { ...b, does: b.about ?? b.blurb, href: at(lang, id), tool: true }; }
  const p = PARTS[id];
  if (!p) return null;
  return inWords(lang, (say) => {
    const s = stepsFor(id, lang, say)!;
    return { name: say(p.name), blurb: say(p.blurb), does: say(p.blurb), href: p.href, steps: s.steps, settings: s.features.map((f) => { const [, name, about] = /^⟦(.+?)⟧: (.*)$/.exec(f)!; return { name, about }; }), facts: [] as string[], faq: [] as [string, string][], tool: false };
  });
}
const nameOf = (id: string, lang: L) => inWords(lang, (say) => say(BY.get(id)?.name ?? PARTS[id].name));

export function guides(lang: L) {
  type P = { params: Promise<{ id: string }> };
  const g = G[lang], w = W[lang];
  return {
    async meta({ params }: P): Promise<Metadata> {
      const { id } = await params, r = read(id, lang);
      // The tool's own page has the same steps, so search engines are sent there.
      return r ? { title: { absolute: fill(g.forTool, { name: r.name }) }, description: r.does, alternates: { canonical: r.tool ? r.href : at(lang, `guide/${id}`) } } : {};
    },
    async Page({ params }: P) {
      const { id } = await params, r = read(id, lang);
      if (!r) notFound();
      const i = ORDER.indexOf(id), near = [ORDER[i - 1], ORDER[i + 1]], cta = "inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--btn)] px-5 text-sm font-semibold text-[var(--on-btn)] transition hover:opacity-90";
      return (
        <article lang={lang} translate="no" data-own-lang data-guide-page className="mx-auto max-w-3xl space-y-5 pb-10 text-[15px]">
          <Drawings tools={r.tool ? [id] : []} />
          <Link href={at(lang, "guide")} className="inline-flex min-h-9 items-center gap-1.5 text-[13px] font-semibold text-muted hover:text-fg"><ArrowLeft className="size-4" /> {g.all}</Link>
          <header className={box}>
            <div className="flex items-start gap-4">
              <GuideIcon id={id} />
              <div className="min-w-0">
                <h1 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">{r.name}</h1>
                <p className="mt-1.5 leading-relaxed text-muted">{r.does}</p>
              </div>
            </div>
            <Link href={r.href} className={`${cta} mt-5`}>{fill(g.open, { name: r.name })} <ArrowRight className="size-4" /></Link>
          </header>
          <section className={box}><h2 className={h2}>{g.steps}</h2><Steps list={r.steps} /></section>
          {r.settings.length > 0 && (
            <section className={box}>
              <h2 className={h2}>{g.feats}</h2>
              <dl className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-3.5 sm:grid-cols-2">{r.settings.map((s, n) => <div key={n}><dt className="font-semibold">{s.name}</dt>{s.about && <dd className="mt-0.5 break-words leading-relaxed text-muted">{marked(s.about)}</dd>}</div>)}</dl>
            </section>
          )}
          {r.facts.length > 0 && <section className={box}><h2 className={h2}>{w.good}</h2><ul className="mt-4 list-disc space-y-2 pl-5 leading-relaxed marker:text-brand-500">{r.facts.map((f) => <li key={f}>{f}</li>)}</ul></section>}
          {r.faq.length > 0 && <section className={box}><h2 className={h2}>{w.ask}</h2><dl className="mt-4 space-y-4">{r.faq.map(([q, a]) => <div key={q}><dt className="font-semibold">{q}</dt><dd className="mt-1 leading-relaxed text-muted">{a}</dd></div>)}</dl></section>}
          <nav className="grid grid-cols-2 gap-3">
            {near.map((n, k) => (n ? (
              <Link key={n} href={at(lang, `guide/${n}`)} className={`rounded-2xl border border-line bg-[var(--card)] p-4 transition-colors hover:border-brand-400 ${k ? "text-right" : ""}`}>
                <span className="flex items-center gap-1 text-[12.5px] text-muted">{k ? <><span className="flex-1" />{g.next} <ArrowRight className="size-3.5" /></> : <><ArrowLeft className="size-3.5" /> {g.prev}</>}</span>
                <span className="mt-0.5 block font-semibold">{nameOf(n, lang)}</span>
              </Link>
            ) : <span key={k} />))}
          </nav>
        </article>
      );
    },
  };
}
