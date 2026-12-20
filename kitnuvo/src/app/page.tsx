"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowRight, ArrowUpRight, Cpu, Database, MessageSquareText, ScanSearch, ShieldCheck, Sparkles, UserSquare2, WifiOff, Workflow, Zap } from "lucide-react";
import { useRef, useState } from "react";
import { EXAMPLES } from "@/lib/ask";
import { CATEGORIES, CATEGORY } from "@/lib/categories";
import { dur, ease, stagger } from "@/lib/motion";
import { favorites, recents } from "@/lib/store";
import { BUILTIN_WORKFLOWS, TOOL, TOOLKITS, TOOLS, toolsIn } from "@/tools";
import { openSmartDrop } from "@/components/smart-drop";
import { CatIcon, HueIcon, ToolCard, toolHref } from "@/components/tool-card";
import { Kbd, SectionTitle, cx } from "@/components/ui";

const hv = (h: string) => ({ "--h": h }) as React.CSSProperties;

function AskBar() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [ph] = useState(() => EXAMPLES[Math.floor(Math.random() * EXAMPLES.length)]);
  const go = (text: string) => text.trim() && router.push(`/ask?q=${encodeURIComponent(text.trim())}`);
  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          go(q);
        }}
        className="group relative flex items-center gap-2 rounded-2xl border border-line bg-[var(--card)] p-2 pl-4 shadow-[0_20px_50px_-24px_rgb(79_138_91/0.5)] transition focus-within:border-brand-400 focus-within:shadow-[0_0_0_5px_rgb(79_138_91/0.14),0_20px_50px_-24px_rgb(79_138_91/0.7)]"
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
            <button key={e} onClick={() => go(e)} style={hv(h)} className="rounded-full border border-[color-mix(in_oklab,var(--h)_30%,transparent)] bg-[color-mix(in_oklab,var(--h)_8%,transparent)] px-3 py-1 text-xs font-medium text-hue transition hover:bg-[color-mix(in_oklab,var(--h)_16%,transparent)]">
              {e}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Coloured squircle icons that float around the Smart Drop card. */
const FLOATERS: { id: keyof typeof CATEGORY; cls: string; d: number }[] = [
  { id: "pdf", cls: "-left-5 top-8", d: 0 },
  { id: "images", cls: "-right-4 top-4", d: 0.6 },
  { id: "ai", cls: "-right-6 bottom-16", d: 1.2 },
  { id: "audio", cls: "-left-6 bottom-6", d: 1.8 },
];

function Hero() {
  const fileRef = useRef<HTMLInputElement>(null);
  return (
    <section className="relative">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.slow, ease }} className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center">
        <div>
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-line bg-[var(--card)] py-1 pl-1.5 pr-3 text-xs font-medium shadow-sm">
            <span className="rounded-full bg-[var(--ok)]/15 px-2 py-0.5 font-future text-[10px] text-[var(--ok)]">LIVE</span>
            {TOOLS.length} tools · all on your device
          </div>
          <h1 className="font-grotesk text-[2.6rem] font-extrabold leading-[1.02] tracking-[-0.03em] sm:text-6xl">
            Every tool you need.
            <br />
            <span className="relative inline-block font-serif text-[1.12em] font-normal italic tracking-normal">
              <span className="text-gradient pr-2">Zero uploads.</span>
              <svg viewBox="0 0 300 14" className="absolute -bottom-1 left-0 h-3 w-[92%]" aria-hidden preserveAspectRatio="none">
                <path d="M2 10 C 70 2, 150 2, 298 8" fill="none" stroke="#c9d77a" strokeWidth="5" strokeLinecap="round" />
              </svg>
            </span>
          </h1>
          <div className="relative mt-5 max-w-lg">
            <p className="text-[15.5px] leading-relaxed text-muted">
              AI, PDF, image, student, developer and money tools that run <b className="font-semibold text-fg">entirely in your browser</b>. Type what you want, drop any file, or chain tools into workflows.
            </p>
            <span className="pointer-events-none absolute -right-28 -top-10 hidden rotate-[8deg] font-hand text-2xl font-bold text-brand-500 xl:block">
              no sign-up,
              <br />
              no servers!
              <svg viewBox="0 0 60 40" className="ml-2 mt-0.5 h-8 w-12 text-brand-500" aria-hidden>
                <path d="M55 3 C 40 8, 25 20, 8 33 M8 33 l3 -10 M8 33 l10 -2" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </svg>
            </span>
          </div>
          <div className="mt-7">
            <AskBar />
          </div>
        </div>
        <div className="relative mx-2 sm:mx-6">
          {FLOATERS.map((f) => (
            <motion.div key={f.id} className={cx("absolute z-10 hidden sm:block", f.cls)} animate={{ y: [0, -8, 0], rotate: [-4, 4, -4] }} transition={{ duration: 5, repeat: Infinity, ease: "easeInOut", delay: f.d }}>
              <CatIcon id={f.id} size="lg" />
            </motion.div>
          ))}
          <input ref={fileRef} type="file" multiple hidden onChange={(e) => e.target.files && openSmartDrop([...e.target.files])} />
          <button
            onClick={() => fileRef.current?.click()}
            className="group relative flex aspect-[5/4] w-full flex-col items-center justify-center gap-3 overflow-hidden rounded-[2.2rem] border border-line bg-[var(--card)] p-6 text-center shadow-[0_30px_60px_-30px_rgb(79_138_91/0.45)] transition hover:-translate-y-1"
          >
            <span className="pointer-events-none absolute inset-3 rounded-[1.7rem] border-2 border-dashed border-brand-400/35 transition group-hover:border-brand-400/80" />
            <span className="pointer-events-none absolute -right-16 -top-16 size-56 rounded-full bg-brand-500/20 blur-3xl" />
            <span className="pointer-events-none absolute -bottom-20 -left-10 size-56 rounded-full bg-cyan-glow/20 blur-3xl" />
            <motion.span animate={{ y: [0, -6, 0] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}>
              <HueIcon hue="#4f8a5b" size="xl">
                <ScanSearch className="size-9" />
              </HueIcon>
            </motion.span>
            <span className="relative font-display text-2xl font-bold">Smart Drop</span>
            <span className="relative max-w-xs text-sm text-muted">Drop any file anywhere. Kitnuvo works out what it is and suggests the right tools.</span>
            <span className="relative flex flex-wrap justify-center gap-1">
              {["PDF", "JPG", "PNG", "CSV", "MP3", "ZIP", "SQL"].map((x, i) => (
                <span key={x} className="rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold" style={{ background: `color-mix(in oklab, ${["#ef4444", "#3b82f6", "#2d6a6a", "#84cc16", "#2f7a4a", "#14b8a6", "#a855f7"][i]} 15%, transparent)`, color: ["#ef4444", "#3b82f6", "#2d6a6a", "#65a30d", "#2f7a4a", "#0d9488", "#a855f7"][i] }}>
                  {x}
                </span>
              ))}
            </span>
          </button>
        </div>
      </motion.div>
      <div className="mt-10 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { icon: ShieldCheck, n: "0 B", s: "uploaded, ever", h: "#2f7a4a" },
          { icon: WifiOff, n: "100%", s: "works offline", h: "#4a7c74" },
          { icon: Cpu, n: "20+", s: "on-device AI models", h: "#3f7a4e" },
          { icon: Zap, n: `${TOOLS.length}+`, s: "tools, growing weekly", h: "#c27a3a" },
        ].map(({ icon: I, n, s, h }, i) => (
          <motion.div key={s} {...stagger(i)} style={hv(h)} className="tile flex items-center gap-3 rounded-2xl p-4">
            <HueIcon hue={h} size="md">
              <I className="size-5" />
            </HueIcon>
            <span>
              <span className="block font-future text-xl leading-none text-hue">{n}</span>
              <span className="mt-1 block text-xs text-muted">{s}</span>
            </span>
          </motion.div>
        ))}
      </div>
    </section>
  );
}

function Marquee() {
  const row = (ids: string[], reverse?: boolean) => (
    <div className="overflow-hidden [mask-image:linear-gradient(90deg,transparent,black_8%,black_92%,transparent)]">
      <div className="marquee gap-2 py-1" style={reverse ? { animationDirection: "reverse" } : undefined}>
        {[...ids, ...ids].map((id, i) => {
          const t = TOOL[id];
          if (!t) return null;
          return (
            <Link key={i} href={toolHref(id)} style={hv(CATEGORY[t.category].hue)} className="mr-2 flex shrink-0 items-center gap-2 rounded-full border border-[color-mix(in_oklab,var(--h)_25%,var(--line))] bg-[var(--card)] py-1 pl-1 pr-3 text-[13px] font-medium transition hover:bg-[color-mix(in_oklab,var(--h)_10%,var(--card))]">
              <CatIcon id={t.category} size="sm" className="!rounded-full" />
              {t.name}
            </Link>
          );
        })}
      </div>
    </div>
  );
  const half = Math.ceil(TOOLS.length / 2);
  return (
    <section className="-mx-3 space-y-2 sm:-mx-6">
      {row(TOOLS.slice(0, half).map((t) => t.id))}
      {row(TOOLS.slice(half).map((t) => t.id), true)}
    </section>
  );
}

function Bento() {
  const box = "tile group relative flex flex-col overflow-hidden rounded-3xl p-5 transition hover:-translate-y-1";
  const Go = () => <ArrowUpRight className="absolute right-4 top-4 size-5 text-muted transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-hue" />;
  return (
    <section>
      <SectionTitle big eyebrow="Star features" hue="#3f7a4e">
        Things other tool sites <span className="font-serif text-[1.15em] font-normal italic">can&apos;t</span> do
      </SectionTitle>
      <div className="grid auto-rows-[minmax(190px,auto)] grid-cols-[minmax(0,1fr)] gap-3 md:grid-cols-2 lg:grid-cols-4">
        <motion.div {...stagger(0)} className="md:col-span-2 lg:row-span-2">
          <Link href={toolHref("handwriting-ocr")} style={hv("#3f7a4e")} className={cx(box, "h-full")}>
            <Go />
            <HueIcon hue="#3f7a4e" size="md">
              <Sparkles className="size-5" />
            </HueIcon>
            <h3 className="mt-4 font-display text-2xl font-bold">Handwritten notes → text</h3>
            <p className="mt-1 max-w-sm text-sm text-muted">Snap your class notes. An on-device AI model reads your handwriting line by line, then you can summarise it, make flashcards or a PDF.</p>
            <div className="mt-auto grid gap-3 pt-6 sm:grid-cols-[1fr_auto_1fr] sm:items-center">
              <div className="rotate-[-1.5deg] rounded-2xl border border-line bg-[#fffdf3] p-4 font-hand text-[22px] leading-snug text-[#1e3a8a] shadow-md dark:bg-[#fdf8e6]">
                Photosynthesis needs
                <br />
                light, water &amp; CO₂ ✓
              </div>
              <ArrowRight className="mx-auto size-6 rotate-90 text-hue sm:rotate-0" />
              <div className="rounded-2xl border border-line bg-surface p-4 font-mono text-[13px] leading-relaxed">
                Photosynthesis needs
                <br />
                light, water &amp; CO₂ ✓<span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-brand-500 align-middle" />
              </div>
            </div>
          </Link>
        </motion.div>
        <motion.div {...stagger(1)} className="md:col-span-2">
          <Link href={toolHref("text-to-sql")} style={hv("#2d6a6a")} className={cx(box, "h-full")}>
            <Go />
            <div className="flex items-center gap-3">
              <HueIcon hue="#2d6a6a" size="md">
                <Database className="size-5" />
              </HueIcon>
              <h3 className="font-display text-xl font-bold">Text-to-SQL</h3>
            </div>
            <p className="mt-3 text-sm font-medium">“top 5 students by CGPA in CSE”</p>
            <pre className="mt-2 overflow-hidden rounded-xl bg-[#0f1a13] p-3 font-mono text-[11.5px] leading-relaxed text-[#cfe3d2]">
              <span className="text-[#e7b98a]">SELECT</span> name, cgpa <span className="text-[#e7b98a]">FROM</span> students{"\n"}
              <span className="text-[#e7b98a]">WHERE</span> dept = <span className="text-[#c9d77a]">&apos;CSE&apos;</span> <span className="text-[#e7b98a]">ORDER BY</span> cgpa <span className="text-[#e7b98a]">DESC LIMIT</span> 5;
            </pre>
          </Link>
        </motion.div>
        <motion.div {...stagger(2)}>
          <Link href="/ask" style={hv("#a8506a")} className={cx(box, "h-full")}>
            <Go />
            <HueIcon hue="#a8506a" size="md">
              <MessageSquareText className="size-5" />
            </HueIcon>
            <h3 className="mt-4 font-display text-lg font-bold">Ask in plain English</h3>
            <p className="mt-1 text-sm text-muted">“compress this PDF to 100 KB” becomes a ready-to-run chain of tools.</p>
          </Link>
        </motion.div>
        <motion.div {...stagger(3)}>
          <Link href={toolHref("exam-photo-resizer")} style={hv("#c27a3a")} className={cx(box, "h-full")}>
            <Go />
            <HueIcon hue="#c27a3a" size="md">
              <UserSquare2 className="size-5" />
            </HueIcon>
            <h3 className="mt-4 font-display text-lg font-bold">Exam photo sizes</h3>
            <div className="mt-2 flex flex-wrap gap-1">
              {["NEET", "JEE", "UPSC", "SSC", "Passport"].map((x) => (
                <span key={x} className="rounded-md bg-[color-mix(in_oklab,var(--h)_14%,transparent)] px-1.5 py-0.5 font-future text-[10px] text-hue">
                  {x}
                </span>
              ))}
            </div>
          </Link>
        </motion.div>
      </div>
    </section>
  );
}

function Toolkits() {
  return (
    <section>
      <SectionTitle big eyebrow="Toolkits" hue="#4a7c74">
        Everything for one job, <span className="font-serif text-[1.15em] font-normal italic">together</span>
      </SectionTitle>
      <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
        {TOOLKITS.map((k, i) => (
          <motion.div key={k.id} {...stagger(i)}>
            <Link href={`/tools?kit=${k.id}`} style={hv(k.hue)} className="tile group block h-full rounded-3xl p-5 transition hover:-translate-y-1">
              <div className="flex items-center gap-3">
                <HueIcon hue={k.hue} size="md">
                  <span className="text-xl">{k.emoji}</span>
                </HueIcon>
                <div className="flex-1">
                  <div className="font-display text-lg font-bold">{k.name}</div>
                  <div className="text-xs text-muted">{k.blurb}</div>
                </div>
                <span className="font-future text-2xl text-hue opacity-60">{k.tools.length}</span>
              </div>
              <div className="mt-4 flex flex-wrap gap-1.5">
                {k.tools.slice(0, 5).map((id) => (
                  <span key={id} className="rounded-full bg-[color-mix(in_oklab,var(--h)_10%,transparent)] px-2.5 py-0.5 text-[11.5px] font-medium text-hue">
                    {TOOL[id]?.name}
                  </span>
                ))}
              </div>
            </Link>
          </motion.div>
        ))}
        <motion.div {...stagger(5)}>
          <Link href="/workflows" className="group relative flex h-full flex-col justify-between overflow-hidden rounded-3xl bg-[linear-gradient(135deg,#12241a,#23462f_55%,#3f7a4e)] p-5 text-white shadow-xl shadow-brand-700/30 transition hover:-translate-y-1">
            <span className="pointer-events-none absolute -right-10 -top-10 size-40 rounded-full bg-cyan-glow/30 blur-2xl" />
            <div className="relative flex items-center gap-3">
              <Workflow className="size-6" />
              <span className="font-display text-lg font-bold">Workflows</span>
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
      <SectionTitle big eyebrow={`${CATEGORIES.length} categories`} hue="#a8506a" action={<Link href="/tools" className="text-sm font-semibold text-brand-500 hover:underline">All {TOOLS.length} tools →</Link>}>
        Browse the <span className="font-serif text-[1.15em] font-normal italic">kit</span>
      </SectionTitle>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {CATEGORIES.map((c, i) => {
          const n = toolsIn(c.id).length;
          return (
            <motion.div key={c.id} {...stagger(i)}>
              <Link href={`/tools?c=${c.id}`} style={hv(c.hue)} className="tile group flex h-full flex-col gap-3 rounded-2xl p-4 transition hover:-translate-y-1">
                <div className="flex items-start justify-between">
                  <CatIcon id={c.id} className="transition group-hover:rotate-[-6deg] group-hover:scale-105" />
                  <span className="font-future text-lg text-hue">{n}</span>
                </div>
                <div>
                  <div className="font-display text-[16px] font-semibold">{c.name}</div>
                  <div className="line-clamp-1 text-xs text-muted">{c.blurb}</div>
                </div>
                <div className="mt-auto h-1.5 overflow-hidden rounded-full bg-[color-mix(in_oklab,var(--h)_12%,transparent)]">
                  <motion.div className="h-full rounded-full" style={{ background: c.hue }} initial={{ width: 0 }} whileInView={{ width: `${Math.max(5, (n / c.planned) * 100)}%` }} viewport={{ once: true }} transition={{ duration: 0.6, ease }} />
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>
    </section>
  );
}

function PrivacyBand() {
  return (
    <section className="relative overflow-hidden rounded-[2.2rem] bg-[#0c1610] p-6 text-white sm:p-10">
      <span className="pointer-events-none absolute -left-20 -top-20 size-72 rounded-full bg-brand-500/30 blur-3xl" />
      <span className="pointer-events-none absolute -bottom-24 right-0 size-72 rounded-full bg-brand-500/30 blur-3xl" />
      <div className="relative grid gap-8 lg:grid-cols-[1fr_1.3fr] lg:items-center">
        <div>
          <div className="eyebrow mb-2 text-[#b8d4bc]">Privacy, by design</div>
          <h2 className="font-display text-3xl font-bold leading-tight sm:text-4xl">
            Your files stay <span className="font-serif text-[1.15em] font-normal italic text-[#b8d4bc]">yours.</span>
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
            <div key={b} className="rounded-2xl border border-white/10 bg-white/[0.06] p-4 backdrop-blur">
              <div className="font-future text-2xl text-[#b8d4bc]">{a}</div>
              <div className="text-xs text-white/70">{b}</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const favs = favorites.use();
  const rec = recents.use();
  return (
    <div className="space-y-16">
      <Hero />
      <Marquee />
      {(favs.length > 0 || rec.length > 0) && (
        <section>
          <SectionTitle eyebrow={favs.length ? "Pinned" : "Pick up where you left off"} hue="#b08a2e">
            {favs.length ? "Your favourites" : "Recently used"}
          </SectionTitle>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(favs.length ? favs : rec)
              .map((id) => TOOL[id])
              .filter(Boolean)
              .slice(0, 8)
              .map((t, i) => (
                <ToolCard key={t.id} t={t} i={i} compact />
              ))}
          </div>
        </section>
      )}
      <Bento />
      <Toolkits />
      <Categories />
      <PrivacyBand />
      <footer className="flex flex-col items-center gap-2 pb-4 text-center">
        <span className="font-display text-xl font-bold">
          Kit<span className="font-serif text-[1.12em] font-normal italic text-brand-500">nuvo</span>
        </span>
        <p className="font-hand text-xl text-muted">made with care by Khaleel</p>
        <p className="text-xs text-muted">
          Press <Kbd>?</Kbd> for shortcuts · <Kbd>Ctrl K</Kbd> to search · everything runs on your device
        </p>
      </footer>
    </div>
  );
}
