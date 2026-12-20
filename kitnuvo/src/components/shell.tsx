"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Download, History, Home, Keyboard, LayoutGrid, Menu, Moon, Search, Sun, Workflow, X } from "lucide-react";
import { Suspense, useCallback, useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { CATEGORIES } from "@/lib/categories";
import { dur, ease } from "@/lib/motion";
import { TOOLKITS, TOOLS, toolsIn } from "@/tools";
import { Palette } from "./palette";
import { PrivacyMeter } from "./privacy-meter";
import { useTheme } from "./providers";
import { SmartDrop } from "./smart-drop";
import { CatIcon } from "./tool-card";
import { Kbd, cx } from "./ui";

export function Logo({ className = "" }: { className?: string }) {
  const gid = `tvg${useId().replace(/:/g, "")}`;
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4f8a5b" />
          <stop offset="0.6" stopColor="#8fb996" />
          <stop offset="1" stopColor="#c9d77a" />
        </linearGradient>
      </defs>
      <path d="M38.00 20.00L37.97 26.78L37.89 28.94L37.75 30.48L37.56 31.72L37.31 32.75L36.99 33.64L36.62 34.41L36.18 35.08L35.67 35.67L35.08 36.18L34.41 36.62L33.64 36.99L32.75 37.31L31.72 37.56L30.48 37.75L28.94 37.89L26.78 37.97L20.00 38.00L13.22 37.97L11.06 37.89L9.52 37.75L8.28 37.56L7.25 37.31L6.36 36.99L5.59 36.62L4.92 36.18L4.33 35.67L3.82 35.08L3.38 34.41L3.01 33.64L2.69 32.75L2.44 31.72L2.25 30.48L2.11 28.94L2.03 26.78L2.00 20.00L2.03 13.22L2.11 11.06L2.25 9.52L2.44 8.28L2.69 7.25L3.01 6.36L3.38 5.59L3.82 4.92L4.33 4.33L4.92 3.82L5.59 3.38L6.36 3.01L7.25 2.69L8.28 2.44L9.52 2.25L11.06 2.11L13.22 2.03L20.00 2.00L26.78 2.03L28.94 2.11L30.48 2.25L31.72 2.44L32.75 2.69L33.64 3.01L34.41 3.38L35.08 3.82L35.67 4.33L36.18 4.92L36.62 5.59L36.99 6.36L37.31 7.25L37.56 8.28L37.75 9.52L37.89 11.06L37.97 13.22Z" fill={`url(#${gid})`} />
      <path d="M14.5 12v16M25 12.5l-7.5 7.5 7.5 7.5" fill="none" stroke="white" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M30 9.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" fill="white" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={cx("font-display font-bold tracking-tight", className)}>
      Kit<span className="font-serif text-[1.12em] font-normal italic text-brand-500">nuvo</span>
    </span>
  );
}

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

function Sidebar({ onNavigate, openPalette }: { onNavigate?: () => void; openPalette: () => void }) {
  const pathname = usePathname();
  const sp = useSearchParams();
  const { dark, toggle } = useTheme();
  const [install, setInstall] = useState<BIP | null>(null);
  useEffect(() => {
    const h = (e: Event) => (e.preventDefault(), setInstall(e as BIP));
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  const active = (href: string) => {
    const [p, q] = href.split("?");
    if (p !== pathname) return false;
    if (!q) return !sp.get("c") && !sp.get("kit");
    const [k, v] = q.split("=");
    return sp.get(k) === v;
  };
  const link = (href: string, label: React.ReactNode, icon: React.ReactNode, extra?: React.ReactNode) => (
    <Link href={href} onClick={onNavigate} className={cx("group relative flex items-center gap-3 rounded-xl px-2.5 py-1.5 text-[14px] font-medium transition-colors", active(href) ? "text-fg" : "text-muted hover:text-fg")}>
      {active(href) && <motion.span layoutId="nav-pill" transition={{ duration: dur.slow, ease }} className="absolute inset-0 -z-10 rounded-xl bg-brand-500/12 ring-1 ring-brand-500/20" />}
      {icon}
      <span className="flex-1 truncate">{label}</span>
      {extra}
    </Link>
  );
  return (
    <div className="flex h-full flex-col">
      <Link href="/" onClick={onNavigate} className="mb-4 flex items-center gap-2.5 px-2">
        <Logo className="size-9" />
        <span>
          <Wordmark className="block text-xl leading-none" />
          <span className="text-[11px] text-muted">
            {TOOLS.length} tools live · 100% offline
          </span>
        </span>
      </Link>
      <button onClick={openPalette} className="mb-4 flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm text-muted transition hover:border-brand-400/50">
        <Search className="size-4" />
        <span className="flex-1 text-left">Search or ask…</span>
        <Kbd>Ctrl K</Kbd>
      </button>
      <nav className="-mx-1 flex-1 space-y-0.5 overflow-y-auto scroll-thin px-1 pb-4">
        {link("/", "Home", <Home className="size-4" />)}
        {link("/workflows", "Workflows", <Workflow className="size-4" />)}
        {link("/history", "History", <History className="size-4" />)}
        {link("/tools", "All tools", <LayoutGrid className="size-4" />, <span className="tabular text-[11px] text-muted">{TOOLS.length}</span>)}
        <div className="px-2.5 pb-1.5 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted">Toolkits</div>
        {TOOLKITS.map((k) => link(`/tools?kit=${k.id}`, k.name, <span className="grid size-7 place-items-center rounded-lg bg-surface text-sm">{k.emoji}</span>))}
        <div className="px-2.5 pb-1.5 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted">Tools</div>
        {CATEGORIES.map((c) => link(`/tools?c=${c.id}`, c.name, <CatIcon id={c.id} size="sm" />, <span className="tabular text-[11px] text-muted">{toolsIn(c.id).length}</span>))}
      </nav>
      <div className="space-y-2 border-t border-line pt-3">
        <PrivacyMeter />
        <div className="flex gap-2">
          <button onClick={toggle} className="flex h-9 flex-1 items-center justify-center gap-2 rounded-xl border border-line text-xs font-medium transition hover:bg-surface" aria-label="Toggle dark mode">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={dark ? "d" : "l"} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: dur.base }}>
                {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
              </motion.span>
            </AnimatePresence>
            {dark ? "Light" : "Dark"}
          </button>
          <button
            onClick={async () => {
              if (install) {
                await install.prompt();
                setInstall(null);
              } else toast("To install: use your browser menu → “Install app” or “Add to Home screen”. Works offline after.");
            }}
            className="flex h-9 flex-1 items-center justify-center gap-2 rounded-xl border border-line text-xs font-medium transition hover:bg-surface"
          >
            <Download className="size-4" /> Install
          </button>
        </div>
      </div>
    </div>
  );
}

function Help({ open, onClose }: { open: boolean; onClose: () => void }) {
  const rows: [string, string][] = [
    ["Ctrl K  or  /", "Search tools, or type a sentence to plan a workflow"],
    ["Ctrl ↵", "Run the current tool"],
    ["Esc", "Cancel a running tool / close"],
    ["D", "Dark / light mode"],
    ["G then H / W / T", "Go to Home / Workflows / All tools"],
    ["Ctrl V", "Paste an image or text into a tool"],
    ["Space", "Shuffle colours (Palette Generator)"],
    ["?", "This help"],
  ];
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] grid place-items-center bg-black/30 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div initial={{ scale: 0.97, y: 8 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.97, y: 8 }} transition={{ duration: dur.base, ease }} className="glass-strong w-full max-w-md rounded-3xl p-6" onClick={(e) => e.stopPropagation()}>
            <div className="mb-4 flex items-center gap-2 font-display text-lg font-bold">
              <Keyboard className="size-5 text-brand-500" /> Keyboard shortcuts
            </div>
            <ul className="space-y-2 text-sm">
              {rows.map(([k, v]) => (
                <li key={k} className="flex items-center justify-between gap-4">
                  <span className="text-muted">{v}</span>
                  <Kbd className="shrink-0">{k}</Kbd>
                </li>
              ))}
            </ul>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function MegaMenu({ onClose }: { onClose: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: -6, scale: 0.99 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.99 }}
      transition={{ duration: dur.base, ease }}
      className="absolute left-0 right-0 top-[calc(100%+10px)] border border-line bg-[var(--card)] shadow-[0_30px_70px_-25px_rgb(20_40_28/0.45)] grid grid-cols-[minmax(0,1fr)_260px] gap-4 rounded-3xl p-4"
    >
      <div>
        <div className="eyebrow mb-2 px-1 text-muted">Categories</div>
        <div className="grid grid-cols-4 gap-1.5">
          {CATEGORIES.map((c) => (
            <Link
              key={c.id}
              href={`/tools?c=${c.id}`}
              onClick={onClose}
              style={{ "--h": c.hue } as React.CSSProperties}
              className="group flex items-center gap-2.5 rounded-xl p-2 transition hover:bg-[color-mix(in_oklab,var(--h)_10%,transparent)]"
            >
              <CatIcon id={c.id} size="sm" className="transition group-hover:scale-110" />
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-semibold">{c.name}</span>
                <span className="font-future block text-[10px] text-muted">{toolsIn(c.id).length} tools</span>
              </span>
            </Link>
          ))}
        </div>
      </div>
      <div className="rounded-2xl bg-surface p-2">
        <div className="eyebrow mb-2 px-1 pt-1 text-muted">Toolkits</div>
        {TOOLKITS.map((k) => (
          <Link key={k.id} href={`/tools?kit=${k.id}`} onClick={onClose} style={{ "--h": k.hue } as React.CSSProperties} className="flex items-center gap-2.5 rounded-xl p-2 text-[13px] font-semibold transition hover:bg-[color-mix(in_oklab,var(--h)_12%,transparent)]">
            <span className="grid size-7 place-items-center rounded-lg text-sm" style={{ background: `color-mix(in oklab, ${k.hue} 18%, transparent)` }}>
              {k.emoji}
            </span>
            {k.name}
          </Link>
        ))}
        <Link href="/tools" onClick={onClose} className="mt-1 flex items-center justify-between rounded-xl bg-brand-500 px-3 py-2 text-[13px] font-semibold text-white transition hover:brightness-110">
          All {TOOLS.length} tools <span aria-hidden>→</span>
        </Link>
      </div>
    </motion.div>
  );
}

function TopNav({ openPalette }: { openPalette: () => void }) {
  const pathname = usePathname();
  const { dark, toggle } = useTheme();
  const [mega, setMega] = useState(false);
  useEffect(() => setMega(false), [pathname]);
  useEffect(() => {
    if (!mega) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && setMega(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [mega]);
  const item = (href: string, label: string, icon: React.ReactNode) => {
    const on = pathname === href;
    return (
      <Link href={href} className={cx("relative flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13.5px] font-semibold transition-colors", on ? "text-fg" : "text-muted hover:text-fg")}>
        {on && <motion.span layoutId="top-pill" transition={{ duration: dur.slow, ease }} className="absolute inset-0 -z-10 rounded-xl bg-surface ring-1 ring-line" />}
        {icon}
        {label}
      </Link>
    );
  };
  return (
    <div className="sticky top-3 z-40 mx-auto hidden max-w-6xl px-6 lg:block" onMouseLeave={() => setMega(false)}>
      <div className="relative">
        <header className="glass flex h-16 items-center gap-2 rounded-2xl px-3">
          <Link href="/" className="mr-2 flex items-center gap-2.5 pl-1">
            <Logo className="size-9 drop-shadow-[0_6px_14px_rgb(79_138_91/0.35)]" />
            <Wordmark className="text-[22px]" />
          </Link>
          <nav className="flex items-center gap-0.5">
            {item("/", "Home", <Home className="size-4" />)}
            <button
              onClick={() => setMega((m) => !m)}
              onMouseEnter={() => setMega(true)}
              aria-expanded={mega}
              className={cx("flex items-center gap-1.5 rounded-xl px-3 py-2 text-[13.5px] font-semibold transition-colors", mega || pathname === "/tools" ? "text-fg" : "text-muted hover:text-fg")}
            >
              <LayoutGrid className="size-4" /> Tools
              <ChevronDown className={cx("size-3.5 transition", mega && "rotate-180")} />
            </button>
            {item("/workflows", "Workflows", <Workflow className="size-4" />)}
            {item("/history", "History", <History className="size-4" />)}
          </nav>
          <button onClick={openPalette} className="ml-auto flex h-10 w-64 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm text-muted transition hover:border-brand-400/50 xl:w-80">
            <Search className="size-4" />
            <span className="flex-1 text-left">Search or ask anything…</span>
            <Kbd>Ctrl K</Kbd>
          </button>
          <PrivacyMeter compact />
          <button onClick={toggle} className="grid size-10 place-items-center rounded-xl border border-line transition hover:bg-surface" aria-label="Toggle dark mode">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={dark ? "d" : "l"} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: dur.base }}>
                {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
              </motion.span>
            </AnimatePresence>
          </button>
        </header>
        <AnimatePresence>{mega && <MegaMenu onClose={() => setMega(false)} />}</AnimatePresence>
      </div>
    </div>
  );
}

function ShellInner({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const { toggle } = useTheme();
  const [palette, setPalette] = useState(false);
  const [help, setHelp] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [gPrefix, setG] = useState(false);
  const openPalette = useCallback(() => setPalette(true), []);

  useEffect(() => setDrawer(false), [pathname]);
  useEffect(() => {
    const t = setTimeout(() => document.documentElement.classList.remove("theme-anim"), 400);
    return () => clearTimeout(t);
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPalette((p) => !p);
        return;
      }
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || el.closest("input, textarea, select, [contenteditable=true]") || palette) return;
      if (gPrefix) {
        setG(false);
        const to = { h: "/", w: "/workflows", t: "/tools" }[e.key];
        if (to) router.push(to);
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        setPalette(true);
      } else if (e.key === "d") toggle();
      else if (e.key === "?") setHelp((h) => !h);
      else if (e.key === "g") {
        setG(true);
        setTimeout(() => setG(false), 1200);
      } else if (e.key === "Escape") setHelp(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [palette, toggle, router, gPrefix]);

  return (
    <>
      <TopNav openPalette={openPalette} />
      <header className="glass sticky top-0 z-40 flex items-center gap-2 border-x-0 border-t-0 px-3 py-2.5 lg:hidden">
        <button onClick={() => setDrawer(true)} className="rounded-xl p-2 hover:bg-surface" aria-label="Open menu">
          <Menu className="size-5" />
        </button>
        <Link href="/" className="flex items-center gap-2">
          <Logo className="size-7" />
          <Wordmark className="text-lg" />
        </Link>
        <div className="ml-auto flex items-center gap-1.5">
          <PrivacyMeter compact />
          <button onClick={openPalette} className="rounded-xl p-2 hover:bg-surface" aria-label="Search">
            <Search className="size-5" />
          </button>
        </div>
      </header>
      <AnimatePresence>
        {drawer && (
          <>
            <motion.div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
            <motion.aside initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ duration: dur.slow, ease }} className="glass-strong fixed inset-y-0 left-0 z-50 w-[82vw] max-w-xs p-4 lg:hidden">
              <button onClick={() => setDrawer(false)} className="absolute right-3 top-3 rounded-lg p-1.5 hover:bg-surface" aria-label="Close menu">
                <X className="size-5" />
              </button>
              <Sidebar onNavigate={() => setDrawer(false)} openPalette={() => (setDrawer(false), openPalette())} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
      <main className="min-h-dvh px-3 pb-16 pt-4 sm:px-6 lg:pt-8">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
      <Palette open={palette} onClose={() => setPalette(false)} />
      <Help open={help} onClose={() => setHelp(false)} />
      <SmartDrop />
    </>
  );
}

export function Shell({ children }: { children: React.ReactNode }) {
  return (
    <Suspense>
      <ShellInner>{children}</ShellInner>
    </Suspense>
  );
}
