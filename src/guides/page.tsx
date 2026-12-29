// The ready-made page behind every tool and section address: title, description, guide, questions and the facts search engines read.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ToolPage } from "@/components/tool-page";
import { ToolsPage } from "@/components/tools-page";
import { POPULAR, worksWith } from "@/lib/meta";
import { SITE } from "@/lib/site";
import type { OptionField, Tool } from "@/lib/types";
import { ABOUT, BY, CAT, inCat, inWords, LISTED, near, type L, type T } from "./data";
import { Drawings } from "./drawings";
import examples from "./examples.json";
import { NOTES } from "./notes";
import { stepsFor } from "./steps";
import { fill, W } from "./words";

const LANGS: L[] = ["en", "hi", "ta"];
export const at = (lang: L, slug: string) => `${lang === "en" ? "" : `/${lang}`}/${slug}`;
const every = (slug: string) => ({ ...Object.fromEntries(LANGS.map((l) => [l, at(l, slug)])), "x-default": at("en", slug) });
const catOf = (slug: string) => { const id = /^(.+)-tools$/.exec(slug)?.[1]; return id && !BY.has(slug) ? CAT.get(id) : undefined; };
const stop = (s: string) => (/[.!?।]$/.test(s) ? s : `${s}.`);

/** Facts for search engines. "<" is written differently so nothing in a text can end the script. */
export function Data({ of }: { of: object }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(of).replace(/</g, "\\u003c") }} />;
}

/** A step with its button names in bold. */
export const marked = (s: string) => s.split(/[⟦⟧]/).map((x, i) => (i % 2 ? <strong key={i} className="font-semibold text-fg">{x}</strong> : x));

type Setting = { name: string; about: string };
export type Guide = { name: string; blurb: string; cat: string; steps: string[]; settings: Setting[]; about?: string; example?: [string, string]; facts: string[]; faq: [string, string][]; near: [string, string][] };

export function build(t: T, lang: L): Guide {
  const w = W[lang];
  return inWords(lang, (say) => {
    const name = say(t.name), k = t.input?.kind, opts = (t.options ?? []) as OptionField[], main = opts.filter((o) => !o.when);
    const file = k === "files", note = NOTES[t.id]?.[lang], kind = say(worksWith(t as Tool));
    const live = t.live ?? (!t.ai && (k === "none" ? t.output === "text" || t.category === "design" : k === "text" && t.output === "text"));
    const own = stepsFor(t.id, lang, say);
    const steps = own ? own.steps : t.app || !k
      ? [w.app1, w.out_app]
      : [
          file ? fill(t.input?.kind === "files" && t.input.multiple ? w.filesN : w.files1, { kind: lang === "en" && kind === "Any file" ? "files" : lang === "en" ? `${kind} ${t.input?.kind === "files" && t.input.multiple ? "files" : "file"}` : kind }) : k === "text" ? w.text1 : w.none1,
          ...(main.length ? [fill(w.opts, { list: main.slice(0, 5).map((o) => say(o.label).replace(/[.:]$/, "")).join(", ") })] : []),
          live ? w.live : fill(w.run, { run: say(k === "none" ? "Generate" : "Run") }),
          w[`out_${t.output ?? "files"}`],
        ];
    const settings = own?.features.length ? own.features.map((f): Setting => { const [, name, about] = /^⟦(.+?)⟧: (.*)$/.exec(f)!; return { name, about }; }) : opts.map((o): Setting => ({
      name: say(o.label),
      about: o.type === "select" ? o.choices.slice(0, 14).map((c) => say(c.label)).join(" · ") + (o.choices.length > 14 ? " …" : "")
        : o.type === "range" ? fill(w.from, { a: o.min, b: o.max }) + (o.suffix ? ` ${say(o.suffix)}` : "")
        : o.type === "toggle" ? (o.hint ? say(o.hint) : "") : "",
    }));
    const types = t.input?.kind === "files" ? [...new Set(t.input.accept.split(",").map((a) => a.trim().toLowerCase()).map((a) => (a.startsWith(".") ? a.slice(1) : /^image\/\*/.test(a) ? "jpg, png, webp" : /^audio\/\*/.test(a) ? "mp3, wav, m4a" : /^video\/\*/.test(a) ? "mp4, mov, webm" : /^(image|audio|video)\/([a-z0-9]+)$/.exec(a)?.[2] ?? "")).flatMap((x) => x.split(", ")).filter(Boolean).map((x) => (x === "jpeg" ? "jpg" : x).toUpperCase()))].slice(0, 14) : [];
    const ex = (examples as Record<string, string>)[t.id], sample = t.input?.kind === "text" ? t.input.sample : undefined;
    return {
      name, blurb: say(t.blurb), cat: say(CAT.get(t.category)!.name), steps, settings, about: note?.about,
      example: ex && sample ? [sample, ex] : undefined,
      facts: [...(types.length ? [fill(w.f_types, { types: types.join(", ") })] : []), ...(t.output && k ? [fill(w.f_out, { out: w[`o_${t.output}`] })] : []), ...(t.ai ? [fill(w.f_ai, { size: say(t.ai.size) })] : []), ...(file ? [w.f_limit] : []), ...(t.ai || t.id === "api-tester" ? [] : [w.f_off])],
      faq: [...(note?.faq ?? []), [fill(w.q1, { name }), w.a1], [file ? w.q2f : w.q2t, t.id === "api-tester" ? w.a3 : fill(file ? w.a2f : w.a2t, { name })]],
      near: near(t.id).map((id) => [id, say(BY.get(id)!.name)]),
    };
  });
}

const box = "rounded-3xl border border-line bg-[var(--card)] p-5 sm:p-7", h2 = "font-display text-xl font-semibold";
function Faq({ list, title }: { list: [string, string][]; title: string }) {
  return (
    <section className={box}>
      <h2 className={h2}>{title}</h2>
      <dl className="mt-4 space-y-4">
        {list.map(([q, a]) => (
          <div key={q}><dt className="font-semibold">{q}</dt><dd className="mt-1 max-w-3xl leading-relaxed text-muted">{a}</dd></div>
        ))}
      </dl>
    </section>
  );
}
const faqData = (list: [string, string][]) => ({ "@type": "FAQPage", mainEntity: list.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) });
const trail = (lang: L, list: [string, string][]) => ({ "@type": "BreadcrumbList", itemListElement: list.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, item: SITE + path })), inLanguage: lang });

function ToolGuide({ t, lang, g }: { t: T; lang: L; g: Guide }) {
  const w = W[lang];
  return (
    <article lang={lang} translate="no" data-own-lang data-guide className="space-y-5 pt-6 text-[15px]">
      <section className={box}>
        <h2 className={h2}>{fill(w.how, { name: g.name })}</h2>
        {g.about && <p className="mt-3 max-w-3xl leading-relaxed text-muted">{g.about}</p>}
        <ol className="mt-4 max-w-3xl list-decimal space-y-2 pl-5 leading-relaxed marker:font-semibold marker:text-brand-500">{g.steps.map((s) => <li key={s}>{marked(s)}</li>)}</ol>
      </section>
      {g.example && (
        <section className={box}>
          <h2 className={h2}>{w.ex}</h2>
          <div className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
            {([[w.you, g.example[0]], [w.get, g.example[1]]] as const).map(([k, v]) => <figure key={k}><figcaption className="mb-1.5 text-[13px] text-muted">{k}</figcaption><pre className="max-h-72 overflow-auto whitespace-pre-wrap break-words rounded-2xl bg-surface p-4 font-mono text-[13px] leading-relaxed">{v}</pre></figure>)}
          </div>
        </section>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-2 lg:[&>:only-child]:col-span-2">
        {g.settings.length > 0 && (
          <section className={box}>
            <h2 className={h2}>{w.set}</h2>
            <dl className="mt-4 space-y-3">{g.settings.map((s, i) => <div key={i}><dt className="font-semibold">{s.name}</dt>{s.about && <dd className="mt-0.5 leading-relaxed text-muted">{marked(s.about)}</dd>}</div>)}</dl>
          </section>
        )}
        {g.facts.length > 0 && <section className={box}>
          <h2 className={h2}>{w.good}</h2>
          <ul className="mt-4 list-disc space-y-2 pl-5 leading-relaxed marker:text-brand-500">{g.facts.map((f) => <li key={f}>{f}</li>)}</ul>
        </section>}
      </div>
      <Faq list={g.faq} title={w.ask} />
      <Data of={{ "@context": "https://schema.org", "@graph": [
        { "@type": "WebApplication", name: g.name, description: stop(g.blurb), url: SITE + at(lang, t.id), inLanguage: lang, applicationCategory: { business: "BusinessApplication", student: "EducationalApplication", developer: "DeveloperApplication", images: "MultimediaApplication", video: "MultimediaApplication", audio: "MultimediaApplication", voice: "MultimediaApplication", design: "DesignApplication", security: "SecurityApplication" }[t.category as string] ?? "UtilitiesApplication", operatingSystem: "Any", browserRequirements: "Requires JavaScript", isAccessibleForFree: true, offers: { "@type": "Offer", price: "0", priceCurrency: "INR" }, isPartOf: { "@type": "WebSite", name: "Kitnuvo", url: SITE } },
        trail(lang, [["Kitnuvo", "/"], [g.cat, at(lang, `${t.category}-tools`)], [g.name, at(lang, t.id)]]),
        faqData(g.faq),
      ] }} />
    </article>
  );
}

function section(slug: string, lang: L) {
  const c = catOf(slug)!, w = W[lang], list = inCat(c.id);
  return inWords(lang, (say) => {
    const cat = say(c.name), top = [...list].sort((a, b) => ((POPULAR.indexOf(a.id) + 1 || 999) - (POPULAR.indexOf(b.id) + 1 || 999)));
    const en = lang === "en" && !/^(AI|PDF)$/.test(cat) ? cat.toLowerCase() : cat;
    return { c, cat, n: list.length, title: fill(w.cTitle, { cat: en, n: list.length }), h: fill(w.cH, { cat: en }), blurb: say(c.blurb), desc: fill(w.cDesc, { blurb: say(c.blurb), n: list.length, some: top.slice(0, 3).map((t) => say(t.name)).join(", ") }), all: fill(w.cList, { cat: en }), list: list.map((t) => [t.id, say(t.name), say(t.blurb)] as const) };
  });
}

export function pages(lang: L) {
  type P = { params: Promise<{ slug: string }> };
  const w = W[lang];
  return {
    // The most used pages are made ahead of time. The others are made the first time someone opens them, then kept.
    params: () => [...[...CAT.keys()].map((c) => `${c}-tools`), ...POPULAR.filter((id) => BY.has(id)).slice(0, lang === "en" ? 60 : 12)].map((slug) => ({ slug })),
    async meta({ params }: P): Promise<Metadata> {
      const { slug } = await params, t = BY.get(slug), look = (title: string, description: string): Metadata => ({
        title: { absolute: title }, description,
        alternates: { canonical: at(lang, slug), languages: every(slug) },
        openGraph: { type: "website", siteName: "Kitnuvo", title, description, url: at(lang, slug), locale: { en: "en_IN", hi: "hi_IN", ta: "ta_IN" }[lang], images: [{ url: `/share?p=${slug}`, width: 1200, height: 630 }] },
        twitter: { card: "summary_large_image", title, description, images: [`/share?p=${slug}`] },
      });
      if (!t) { if (!catOf(slug)) return {}; const s = section(slug, lang); return look(s.title, s.desc); }
      return inWords(lang, (say) => {
        const name = say(t.name), file = t.input?.kind === "files", long = fill(file ? w.titleF : w.title, { name });
        return look(long.length > 62 ? `${name} | Kitnuvo` : long, `${stop(say(t.blurb))} ${t.id === "api-tester" ? "" : file ? w.descF : w.desc}`.trim());
      });
    },
    async Page({ params }: P) {
      const { slug } = await params, t = BY.get(slug);
      if (!t) {
        if (!catOf(slug)) notFound();
        const s = section(slug, lang);
        return (
          <><Drawings tools={[...s.list].map((x) => x[0]).sort((a, b) => (POPULAR.indexOf(a) + 1 || 999) - (POPULAR.indexOf(b) + 1 || 999)).slice(0, 24)} /><ToolsPage cat={s.c.id} say={{ lang, title: s.h, blurb: s.blurb }}>
            <section lang={lang} translate="no" data-own-lang data-guide className={box}>
              <h2 className={h2}>{s.all}</h2>
              <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-x-8 gap-y-3 text-[14px] md:grid-cols-2">{s.list.map(([id, name, blurb]) => <li key={id}><a href={at(lang, id)} className="font-semibold hover:underline">{name}</a> <span className="text-muted">{blurb}</span></li>)}</ul>
            </section>
            <Data of={{ "@context": "https://schema.org", "@graph": [{ "@type": "CollectionPage", name: s.h, description: s.desc, url: SITE + at(lang, slug), inLanguage: lang }, trail(lang, [["Kitnuvo", "/"], [s.cat, at(lang, slug)]])] }} />
          </ToolsPage></>
        );
      }
      const g = build(t, lang);
      return (
        <><Drawings tools={[t.id, ...g.near.map((x) => x[0])]} /><ToolPage id={t.id} about={ABOUT[t.id]} related={g.near.map((x) => x[0])} say={{ lang, name: g.name, blurb: g.blurb, cat: g.cat, home: w.home }}>
          <ToolGuide t={t} lang={lang} g={g} />
        </ToolPage></>
      );
    },
  };
}
export const slugs = () => [...[...CAT.keys()].map((c) => `${c}-tools`), ...LISTED.map((t) => t.id)];
export const alternates = every;
