"use client";

// Who made Kitnuvo. The words and links are in src/lib/site.ts.
import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight } from "lucide-react";
import { tr } from "@/lib/i18n";
import { ABOUT } from "@/lib/site";
import { stagger } from "@/lib/motion";
import { Contact, Profile } from "./contact";
import { cx } from "./ui";

const card = "rounded-3xl border border-[var(--line-strong)] bg-[var(--card)]";
const small = "relative z-10 inline-flex min-h-9 items-center gap-1 rounded-lg text-[13px] font-semibold text-brand-600 underline-offset-4 hover:underline dark:text-brand-300 pointer-coarse:min-h-11";

function Badge() {
  return (
    <div className="relative w-fit shrink-0 rotate-[-3deg] transition-transform duration-300 hover:rotate-0">
      <span aria-hidden className="absolute -top-2.5 left-1/2 z-10 h-5 w-16 -translate-x-1/2 rotate-2 rounded-[3px] border border-line bg-brand-500/25" />
      <div className="rounded-xl border border-[var(--line-strong)] bg-[#fffdf6] p-2.5 pb-3.5 shadow-[0_14px_28px_-18px_rgb(0_0_0/0.55)]">
        {ABOUT.photo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={ABOUT.photo} srcSet={ABOUT.photo.includes("-640.") ? [320, 640, 960].map((n) => `${ABOUT.photo.replace("-640.", `-${n}.`)} ${n}w`).join(", ") : undefined} sizes="(min-width: 640px) 176px, 160px"
            width={640} height={640} alt={ABOUT.name} translate="no" fetchPriority="high" decoding="async" draggable={false}
            className="block size-40 rounded-lg bg-[#14110f] object-cover ring-1 ring-inset ring-white/10 sm:size-44"
          />
        ) : (
          <div aria-hidden translate="no" className="grid size-28 place-items-center rounded-xl bg-[var(--btn)] font-display text-5xl font-bold text-[var(--on-btn)] sm:size-32">{ABOUT.initials}</div>
        )}
      </div>
    </div>
  );
}

export function AboutPage() {
  const a = ABOUT;
  return (
    <div className="mx-auto max-w-4xl space-y-12 pb-10" data-about>
      <motion.header {...stagger(0)} className={cx(card, "flex flex-col gap-7 p-6 sm:flex-row sm:items-center sm:p-9")}>
        <Badge />
        <div className="min-w-0">
          <p className="font-hand text-2xl font-bold text-brand-600 dark:text-brand-300">The person behind Kitnuvo</p>
          <h1 translate="no" className="font-display text-3xl font-bold tracking-tight sm:text-4xl">{a.name}</h1>
          {a.study && <p className="mt-1.5 text-[15px] font-medium"><span>{a.study}</span>{a.years && <span translate="no" className="whitespace-nowrap text-muted"> · {a.years}</span>}</p>}
          <p className="mt-3 max-w-xl text-[16px] leading-relaxed text-muted">{a.bio}</p>
          <div className="mt-5 flex flex-wrap gap-2">
            {a.profiles.map((p) => <Profile key={p.name} {...p} />)}
            <Contact mail />
          </div>
        </div>
      </motion.header>

      {a.projects.length > 0 && (
        <section>
          <h2 className="mb-4 font-display text-2xl font-semibold tracking-tight">Things I've made</h2>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2">
            {a.projects.map((p, i) => (
              <motion.article key={p.name} {...stagger(i + 1)} className={cx(card, "flex flex-col p-5 transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-brand-400 motion-reduce:hover:translate-y-0")}>
                <h3 translate="no" className="font-display text-lg font-semibold">{p.name}</h3>
                <p className="mt-1 flex-1 text-[15px] leading-relaxed text-muted">{p.what}</p>
                <div className="mt-3 flex flex-wrap gap-x-5">
                  {p.open === "/" ? <Link href="/" className={small}>You're here</Link> : p.open && <a href={p.open} target="_blank" rel="noopener noreferrer" aria-label={`${p.name}: ${tr(p.demo ? "Open the demo" : "Open the site")}`} className={small}>{p.demo ? "Open the demo" : "Open the site"} <ArrowUpRight className="size-3.5" /></a>}
                  {p.code && <a href={p.code} target="_blank" rel="noopener noreferrer" aria-label={`${p.name}: ${tr("See the code")}`} className={small}>See the code <ArrowUpRight className="size-3.5" /></a>}
                </div>
              </motion.article>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 sm:grid-cols-2">
        {a.skills.length > 0 && (
          <section>
            <h2 className="mb-4 font-display text-2xl font-semibold tracking-tight">What I work with</h2>
            <ul className="flex flex-wrap gap-2">
              {a.skills.map((s) => <li key={s} className="rounded-lg border border-line bg-[var(--card)] px-3 py-1.5 text-sm font-medium">{s}</li>)}
            </ul>
          </section>
        )}
        <section>
          <h2 className="mb-4 font-display text-2xl font-semibold tracking-tight">Why Kitnuvo exists</h2>
          <p className="text-[15px] leading-relaxed text-muted">Many online tools want you to upload your files or sign up first. Kitnuvo does the work on your own device instead, so your files stay with you. It's free, and there's no sign-up.</p>
        </section>
      </div>
    </div>
  );
}
