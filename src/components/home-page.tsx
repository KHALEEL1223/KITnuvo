"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Sparkles, Workflow } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { EXAMPLES } from "@/lib/examples";
import { CATEGORIES, CATEGORY } from "@/lib/categories";
import { look } from "@/lib/look";
import { dur, ease, stagger } from "@/lib/motion";
import { favorites, recents } from "@/lib/store";
import { BUILTIN_WORKFLOWS, TOOL, TOOLKITS, TOOLS, toolsIn } from "@/tools";
import { Scene, texture } from "@/components/scenes";
import { openSmartDrop } from "@/components/smart-drop";
import { CatIcon, Duo, HueIcon, ToolIcon, ToolRow, hv, toolHref } from "@/components/tool-card";
import { tr } from "@/lib/i18n";
import { aboutHref, catHref } from "@/lib/paths";
import { Contact } from "@/components/contact";
import { HomeSwitch } from "@/components/home-switch";
import { Kbd, SectionTitle, cx } from "@/components/ui";

import { ScrollHint } from "@/components/scroll-hint";
const Dashboard = dynamic(() => import("@/components/dashboard").then((m) => m.Dashboard), { ssr: false, loading: () => <div className="min-h-dvh" /> });

function AskBar() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [ph, setPh] = useState(EXAMPLES[0]);
  useEffect(() => setPh(EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)]), []);
  const go = (text: string) => text.trim() && router.push(`/assistant?q=${encodeURIComponent(text.trim())}`);
  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(q);
        }}
        className="group relative flex items-center gap-2 rounded-2xl border border-line bg-[var(--card)] p-2 pl-4 shadow-[0_20px_50px_-24px_color-mix(in_oklab,var(--color-brand-500)_50%,transparent)] transition focus-within:border-brand-400 focus-within:shadow-[0_0_0_5px_color-mix(in_oklab,var(--color-brand-500)_14%,transparent),0_20px_50px_-24px_color-mix(in_oklab,var(--color-brand-500)_70%,transparent)]"
      >
        <Sparkles className="size-5 shrink-0 text-brand-500" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Ask: “${ph}”`} className="h-11 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted" aria-label="Ask Kitnuvo" />
        <button className="flex h-11 items-center gap-2 rounded-xl bg-fg px-4 font-display text-sm font-semibold text-bg transition hover:opacity-90 active:scale-[0.97]">
          Plan it <ArrowRight className="size-4" />
        </button>
      </form>
      <div className="mt-3 flex flex-wrap gap-1.5">
        {EXAMPLES.slice(0, 3).map((e, i) => {
          const h = ["#4f8a5b", "#6b8f71", "#8a7a3d"][i];
          return (
            <button key={e} onClick={() => go(e)} style={hv(h)} className="rounded-lg border border-[color-mix(in_oklab,var(--h)_30%,transparent)] bg-[color-mix(in_oklab,var(--h)_8%,transparent)] px-3 py-1 text-xs font-medium text-hue transition hover:bg-[color-mix(in_oklab,var(--h)_16%,transparent)]">
              {e}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Things people drop, and what Kitnuvo offers back. Cycles in the Smart Drop card. */
const DROPS: { file: string; kind: string; hue: string; tools: string[] }[] = [
  { file: "class-notes.jpg", kind: "JPG", hue: "#00807b", tools: ["handwriting-ocr", "compress-image", "images-to-pdf"] },
  { file: "marks-2026.csv", kind: "CSV", hue: "#5d7a12", tools: ["spreadsheet-studio", "text-to-sql", "csv-to-excel"] },
  { file: "application.pdf", kind: "PDF", hue: "#c22a33", tools: ["compress-pdf", "sign-pdf", "pdf-to-word"] },
  { file: "lecture.mp3", kind: "MP3", hue: "#8a3c93", tools: ["speech-to-text", "audio-trimmer", "remove-silence"] },
];

const FLOATERS: { id: string; cls: string; d: number }[] = [
  { id: "merge-pdf", cls: "-left-6 top-10", d: 0 },
  { id: "photo-editor", cls: "-right-5 top-3", d: 0.6 },
  { id: "ai-assistant", cls: "-right-7 bottom-24", d: 1.2 },
  { id: "voice-studio", cls: "-left-8 bottom-16", d: 1.8 },
  { id: "qr-generator", cls: "left-[38%] -bottom-7", d: 0.9 },
];

function DropCard() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setN((x) => (x + 1) % DROPS.length), 3400);
    return () => clearInterval(t);
  }, []);
  const d = DROPS[n];
  return (
    <div className="relative mx-auto w-full max-w-[560px] sm:px-6">
      {FLOATERS.map((f, i) => {
        const t = TOOL[f.id];
        return t ? (
          <span key={f.id} className={cx("pop absolute z-10 hidden sm:block", f.cls)} style={{ "--d": 5 + i * 2 } as React.CSSProperties}>
            <motion.span className="block" animate={{ y: [0, -9, 0], rotate: [-5, 5, -5] }} transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut", delay: f.d }}>
              <Link href={toolHref(f.id)} aria-label={t.name} title={t.name} className="block rounded-2xl transition hover:scale-110">
                <ToolIcon t={t} size="lg" />
              </Link>
            </motion.span>
          </span>
        ) : null;
      })}
      <input ref={fileRef} type="file" multiple hidden onChange={(e) => e.target.files && openSmartDrop([...e.target.files])} />
      <button data-tour="drop" onClick={() => fileRef.current?.click()} style={hv(d.hue)} className="group relative block w-full overflow-hidden rounded-4xl border border-[var(--line-strong)] bg-[var(--card)] p-3 text-left shadow-[0_40px_80px_-40px_rgb(20_50_32/0.6)] transition hover:-translate-y-1">
        <span className="relative grid h-44 place-items-center overflow-hidden rounded-3xl border-2 border-dashed border-[color-mix(in_oklab,var(--h)_45%,transparent)] bg-[color-mix(in_oklab,var(--h)_11%,transparent)] transition-colors duration-500 sm:h-52">
          <AnimatePresence mode="wait">
            <motion.span key={d.file} initial={{ y: -90, rotate: -10, opacity: 0 }} animate={{ y: 0, rotate: -3, opacity: 1 }} exit={{ scale: 0.7, opacity: 0 }} transition={{ type: "spring", stiffness: 260, damping: 20 }} className="flex flex-col items-center gap-2.5">
              <span className="relative grid h-24 w-[76px] place-items-end overflow-hidden rounded-xl text-white shadow-xl" style={{ background: "linear-gradient(160deg, color-mix(in oklab, var(--h), white 18%), var(--h))" }}>
                <span className="absolute right-0 top-0 size-5 rounded-bl-lg bg-black/25" />
                <span className="w-full bg-black/20 py-1.5 text-center font-grotesk text-lg font-extrabold leading-none">{d.kind}</span>
              </span>
              <span className="rounded-lg bg-[var(--raise)] px-2.5 py-1 font-mono text-xs font-medium shadow-sm">{d.file}</span>
            </motion.span>
          </AnimatePresence>
        </span>
        <span className="block p-3 pb-2">
          <span className="flex items-baseline justify-between">
            <span className="font-display text-xl font-bold">Smart Drop</span>
            <span className="text-[13px] font-semibold text-hue">Choose a file</span>
          </span>
          <span className="mt-0.5 block text-[13.5px] text-muted">Drop any file and get the right tools for it.</span>
          <span className="mt-3 grid gap-1.5">
            <AnimatePresence mode="popLayout">
              {d.tools.map((id, i) => TOOL[id]).filter(Boolean).map((t, i) => (
                <motion.span key={d.file + t.id} initial={{ opacity: 0, x: 18 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ delay: 0.35 + i * 0.09, duration: dur.slow, ease }} className="flex items-center gap-2.5 rounded-xl bg-surface p-1.5 pr-3 text-[13.5px] font-medium">
                  <ToolIcon t={t} size="sm" /> {t.name}
                </motion.span>
              ))}
            </AnimatePresence>
          </span>
        </span>
      </button>
    </div>
  );
}

/** The handwritten margin note: “no sign-up, no servers!” with an arrow to the button. */
function HandNote() {
  return (
    <span className="pop relative block shrink-0 pb-9 pl-4" style={{ "--d": 14 } as React.CSSProperties}>
      <span className="block rotate-[8deg] whitespace-nowrap font-hand text-[27px] font-bold leading-[1.12] text-brand-500">
        no sign-up,
        <br />
        no servers!
      </span>
      <svg viewBox="0 0 60 40" className="absolute bottom-0 left-0 h-10 w-[60px] text-brand-500" aria-hidden>
        <motion.path d="M56 4C40 8 25 18 8 33M8 33l3-11M8 33l11-2" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" initial={{ pathLength: 0, opacity: 0 }} animate={{ pathLength: 1, opacity: 1 }} transition={{ delay: 1.1, duration: 0.7, ease, opacity: { delay: 1.1, duration: 0.05 } }} />
      </svg>
    </span>
  );
}

const greet = () => {
  const h = new Date().getHours();
  return h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
};

function Hero() {
  const { hide, name } = look.use();
  return (
    <section className={cx("grid grid-cols-[minmax(0,1fr)] gap-12 pt-2 lg:min-h-[calc(100dvh-7rem)] lg:items-center lg:pt-0", !hide.includes("drop") && "lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]")}>
      <div>
        {name && <p className="mb-2 font-hand text-3xl font-bold text-hue">{greet()}, {name}!</p>}
        <h1 className="font-grotesk text-[3.1rem] font-extrabold leading-[0.98] tracking-[-0.04em] sm:text-7xl lg:text-6xl xl:text-7xl 2xl:text-[5.4rem]">
          Every tool
          <br />
          you need.
          <br />
          <span className="relative inline-block font-serif text-[1.1em] font-normal italic tracking-[-0.01em]">
            <span className="text-gradient box-decoration-clone py-[0.18em] pr-[0.28em] pl-[0.06em] -ml-[0.06em]">Zero uploads.</span>
            <svg viewBox="0 0 300 14" className="absolute -bottom-1 left-0 h-3 w-[92%]" aria-hidden preserveAspectRatio="none">
              <path d="M2 10 C 70 2, 150 2, 298 8" fill="none" stroke="var(--color-lime-spark)" strokeWidth="5" strokeLinecap="round" />
            </svg>
          </span>
        </h1>
        <div className="mt-7 flex flex-wrap items-center gap-x-8 gap-y-5 sm:flex-nowrap">
          <p className="max-w-md text-[17px] leading-relaxed text-muted">
            Edit photos, sign PDFs, make voice-overs, crunch data. It all runs <b className="font-semibold text-fg">inside your browser</b>, even offline.
          </p>
          {!hide.includes("note") && <HandNote />}
        </div>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link href="/tools" className="group flex h-13 items-center gap-2.5 rounded-2xl bg-[var(--btn)] px-6 font-display text-[16px] font-semibold text-[var(--on-btn)] shadow-[0_18px_34px_-16px_var(--btn)] transition hover:-translate-y-0.5 hover:brightness-110">
            Browse {TOOLS.length} tools <ArrowRight className="size-4 transition group-hover:translate-x-1" />
          </Link>
          {!hide.includes("ask") && <a href="#ask" className="flex h-13 items-center gap-2 rounded-2xl border border-[var(--line-strong)] bg-[var(--card)] px-5 font-display text-[16px] font-semibold transition hover:-translate-y-0.5 hover:border-brand-400">
            <Sparkles className="size-4 text-brand-500" /> Just ask
          </a>}
        </div>
        <div className="mt-10 flex flex-wrap gap-2">
          {CATEGORIES.map((c, i) => (
            <Link key={c.id} href={catHref(c.id)} title={c.name} aria-label={`${c.name} tools`} className="pop rounded-xl transition hover:-translate-y-1 hover:scale-110" style={{ "--d": i } as React.CSSProperties}>
              <CatIcon id={c.id} />
            </Link>
          ))}
        </div>
      </div>
      {!hide.includes("drop") && <DropCard />}
    </section>
  );
}

function AskSection() {
  return (
    <section id="ask" className="relative scroll-mt-10 overflow-hidden rounded-4xl border border-[var(--line-strong)] bg-[var(--card)] p-6 sm:p-10">
      <div className="grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] lg:items-center">
        <div>
          <h2 className="font-grotesk text-4xl font-extrabold leading-[1.02] tracking-[-0.03em]">
            Say it in <span className="font-serif text-[1.12em] font-normal italic text-brand-500">plain English</span>
          </h2>
          <p className="mt-3 max-w-sm text-[15px] text-muted">Describe the job. Kitnuvo picks the tools and lines them up for you.</p>
        </div>
        <AskBar />
      </div>
    </section>
  );
}

function Stats() {
  return (
    <section className="grid grid-cols-2 overflow-hidden rounded-3xl border border-[var(--line-strong)] bg-[var(--card)] lg:grid-cols-4">
      {[
        { icon: "shield-check", n: "0 bytes", s: "of your files uploaded", h: "#0f6650" },
        { icon: "wifi-slash", n: "Offline", s: "after the first visit", h: "#c45a00" },
        { icon: "cpu", n: "20+ AI", s: "models on your device", h: "#8a3c93" },
        { icon: "lightning", n: `${TOOLS.length}`, s: "tools, free forever", h: "#00807b" },
      ].map(({ icon, n, s, h }, i) => (
        <div key={s} style={hv(h)} className={cx("flex items-center gap-3.5 border-line p-5 max-sm:gap-2.5 max-sm:p-4", i % 2 === 1 && "border-l", i > 1 && "border-t lg:border-t-0", i === 2 && "lg:border-l")}>
          <HueIcon hue={h}>
            <Duo name={icon} />
          </HueIcon>
          <span>
            <span className="block font-grotesk text-xl font-extrabold leading-none tracking-tight">{n}</span>
            <span className="mt-1 block text-[13px] text-muted">{s}</span>
          </span>
        </div>
      ))}
    </section>
  );
}

const STARS: [string, string, string, string][] = [
  ["handwriting-ocr", "handwriting", "Snap your class notes. On-device AI reads your handwriting, then you can summarise it or make flashcards.", "lg:col-span-7"],
  ["voice-studio", "voice", "Natural American, British and Hindi voices. Type a script, pick a speaker, save the audio.", "lg:col-span-5"],
  ["text-to-sql", "sql", "Load a CSV or MySQL dump and ask questions in English.", "lg:col-span-4"],
  ["photo-editor", "photo", "Crop, retouch, draw and add text with full undo.", "lg:col-span-4"],
  ["pdf-studio", "pdf", "Change the words in a PDF, fill in forms, sign it and hide private parts.", "lg:col-span-4"],
];

function Bento() {
  return (
    <section>
      <SectionTitle big hue="#15784a">
        Things other tool sites <span className="font-serif text-[1.15em] font-normal italic">can&apos;t</span> do
      </SectionTitle>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-12">
        {STARS.filter(([id]) => TOOL[id]).map(([id, scene, line, span], i) => {
          const t = TOOL[id];
          const wide = i < 2;
          return (
            <motion.div key={id} {...stagger(i)} className={span} style={hv(CATEGORY[t.category].hue)}>
              <Link href={toolHref(id)} className={cx("lift group relative flex h-full overflow-hidden rounded-4xl border border-transparent text-white", wide ? "min-h-[290px] flex-col justify-between sm:flex-row sm:items-center" : "flex-col")} style={{ background: `${texture(i + 1)}, linear-gradient(135deg, color-mix(in oklab, var(--h) 58%, #0c1510), color-mix(in oklab, var(--h) 88%, black))` }}>
                <div className={cx("p-6", wide ? "sm:max-w-[46%] sm:p-8" : "order-2")}>
                  <h3 className={cx("font-grotesk font-extrabold leading-[1.05] tracking-[-0.025em]", wide ? "text-3xl" : "text-2xl")}>{t.name}</h3>
                  <p className="mt-2 text-[14.5px] leading-relaxed text-white/90">{line}</p>
                  <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold">
                    Open <ArrowRight className="size-4 transition group-hover:translate-x-1" />
                  </span>
                </div>
                <div className={cx("grid place-items-center overflow-hidden", wide ? "flex-1 px-4 pb-8 sm:pb-0 sm:pr-8" : "h-56")}>
                  <Scene name={scene} className="transition duration-300 group-hover:scale-105" />
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}

function Toolkits() {
  return (
    <section>
      <SectionTitle big hue="#2b6c9c">
        Everything for one job, <span className="font-serif text-[1.15em] font-normal italic">together</span>
      </SectionTitle>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 lg:grid-cols-3">
        {TOOLKITS.map((k, i) => (
          <motion.div key={k.id} {...stagger(i)}>
            <Link href={`/tools?kit=${k.id}`} style={hv(k.hue)} className="tile group block h-full rounded-3xl p-5 lift">
              <div className="flex items-center gap-3">
                <HueIcon hue={k.hue}>
                  <Duo name={k.glyph} />
                </HueIcon>
                <div className="flex-1">
                  <div className="font-display text-lg font-bold">{k.name}</div>
                  <div className="text-xs text-muted">{k.blurb}</div>
                </div>
                
              </div>
              <div className="mt-4 flex gap-2">
                {k.tools.slice(0, 6).filter((id) => TOOL[id]).map((id) => (
                  <span key={id} title={TOOL[id].name} className="transition duration-300 group-hover:-translate-y-0.5">
                    <ToolIcon t={TOOL[id]} />
                  </span>
                ))}
              </div>
              <p className="mt-3 text-[13px] leading-relaxed text-muted">{k.tools.slice(0, 4).map((id) => tr(TOOL[id]?.name ?? "")).filter(Boolean).join(", ")} and more</p>
            </Link>
          </motion.div>
        ))}
        <motion.div {...stagger(5)}>
          <Link href="/workflows" className="group relative flex h-full flex-col justify-between overflow-hidden rounded-3xl bg-[linear-gradient(135deg,color-mix(in_oklab,var(--color-brand-900)_70%,black),var(--color-brand-800)_55%,var(--color-brand-600))] p-5 text-white shadow-xl shadow-brand-700/30 lift">
            <div className="relative flex items-center gap-3">
              <Workflow className="size-6" />
              <span className="font-display text-lg font-bold">Automations</span>
            </div>
            <p className="relative mt-2 font-hand text-2xl leading-tight text-white/90">{BUILTIN_WORKFLOWS[0].name}, in one click.</p>
            <span className="relative mt-3 inline-flex items-center gap-1 text-sm font-semibold">
              Open builder <ArrowRight className="size-4 transition group-hover:translate-x-1" />
            </span>
          </Link>
        </motion.div>
      </div>
    </section>
  );
}

function Categories() {
  return (
    <section>
      <SectionTitle big hue="#c22a55" action={<Link href="/tools" className="text-sm font-semibold text-brand-500 hover:underline">All {TOOLS.length} tools →</Link>}>
        Browse the <span className="font-serif text-[1.15em] font-normal italic">kit</span>
      </SectionTitle>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-6">
        {CATEGORIES.map((c, i) => (
          <motion.div key={c.id} {...stagger(i)}>
            <Link href={catHref(c.id)} style={hv(c.hue)} className="tile lift group relative flex h-full flex-col overflow-hidden rounded-3xl p-4">
              <Duo name={c.glyph} className="ico-ghost pointer-events-none absolute -bottom-6 -right-6 size-32 transition duration-300 group-hover:-rotate-6 group-hover:scale-110" />
              <CatIcon id={c.id} size="lg" />
              <span className="mt-5 font-display text-lg font-bold leading-none">{c.name}</span>
              <span className="relative mt-1.5 text-[13px] leading-snug text-muted">{c.blurb}</span>
              <span className="tabular relative mt-3 text-[13px] font-semibold text-hue">{toolsIn(c.id).length} tools</span>
            </Link>
          </motion.div>
        ))}
        <Link href="/tools" className="lift group flex flex-col justify-between gap-6 rounded-3xl bg-[linear-gradient(135deg,var(--color-brand-900),var(--color-brand-600))] p-5 text-white xl:col-span-3 2xl:col-span-1">
          <span className="font-hand text-2xl leading-tight text-[var(--color-brand-100)]">Not sure where to look?</span>
          <span className="flex items-center gap-2 font-display text-lg font-bold">
            See all {TOOLS.length} tools <ArrowRight className="size-5 transition group-hover:translate-x-1" />
          </span>
        </Link>
      </div>
    </section>
  );
}

function PrivacyBand() {
  return (
    <section className="relative overflow-hidden rounded-4xl bg-[color-mix(in_oklab,var(--color-brand-900)_55%,black)] p-6 text-white sm:p-10">
      <div className="relative grid grid-cols-[minmax(0,1fr)] gap-8 lg:grid-cols-[1fr_1.3fr] lg:items-center">
        <div>
                    <h2 className="font-display text-3xl font-bold leading-tight sm:text-4xl">
            Your files stay <span className="font-serif text-[1.15em] font-normal italic text-[var(--color-brand-200)]">yours.</span>
          </h2>
          <p className="mt-3 max-w-md text-sm leading-relaxed text-white/70">Every tool runs on your device. A live privacy meter counts every byte the page sends, and it stays at zero.</p>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {[
            ["0 B", "uploaded"],
            ["No", "account needed"],
            ["No", "cloud AI or keys"],
            ["Yes", "works offline"],
          ].map(([a, b]) => (
            <div key={b} className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 ">
              <div className="font-future text-2xl text-[var(--color-brand-200)]">{a}</div>
              <div className="text-xs text-white/70">{b}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export function HomePage() {
  const favs = favorites.use();
  const rec = recents.use();
  const { hide, home } = look.use();
  const router = useRouter();
  const show = (id: string) => !hide.includes(id);
  // “Open Kitnuvo on” in Settings: only for the first page of a visit.
  useEffect(() => {
    const { start } = look.get();
    try {
      if (sessionStorage.getItem("tv.started")) return;
      sessionStorage.setItem("tv.started", "1");
    } catch {
      return;
    }
    if (start !== "/") router.replace(start);
  }, [router]);
  if (home === "board") return <><Dashboard /><ScrollHint /></>;
  return (
    <div className="space-y-20" data-site>
      <div className="relative">
        <div className="mb-6 flex flex-wrap items-center gap-2 xl:absolute xl:right-0 xl:top-0 xl:z-10 xl:mb-0"><Contact small className="max-xl:order-2" /><HomeSwitch /></div>
        <Hero />
      </div>
      {show("recent") && (favs.length > 0 || rec.length > 0) && (
        <section>
          <SectionTitle big hue="#a86a00">
            {favs.length ? "Your favourites" : "Recently used"}
          </SectionTitle>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(favs.length ? favs : rec)
              .map((id) => TOOL[id])
              .filter(Boolean)
              .slice(0, 8)
              .map((t, i) => (
                <ToolRow key={t.id} t={t} i={i} />
              ))}
          </div>
        </section>
      )}
      {show("ask") && <AskSection />}
      {show("stars") && <Bento />}
      {show("kits") && <Toolkits />}
      {show("cats") && <Categories />}
      {show("stats") && <Stats />}
      {show("privacy") && <PrivacyBand />}
      <footer className="flex flex-col items-center gap-2 pb-4 text-center">
        <span className="font-display text-xl font-bold">
          Kit<span className="font-serif text-[1.12em] font-normal italic text-brand-500">nuvo</span>
        </span>
        <Link href={aboutHref()} className="font-hand text-xl text-muted underline-offset-4 transition-colors hover:text-fg hover:underline">made with care by Khaleel</Link>
        <Contact up className="my-2" />
        <p className="text-xs text-muted">
          Press <Kbd>?</Kbd> for shortcuts · <Kbd>Ctrl K</Kbd> to search · everything runs on your device
        </p>
      </footer>
      <ScrollHint />
    </div>
  );
}
