"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { BookOpen, ChevronDown, Download, FolderOpen, History, Home, Keyboard, Layers, LayoutGrid, Menu, Moon, PanelsTopLeft, Search, Settings2, Sun, UserRound, Workflow, X } from "lucide-react";
import { Fragment, Suspense, lazy, useCallback, useEffect, useId, useState, useSyncExternalStore } from "react";
import { toast } from "@/lib/toast";
import { CATEGORIES, CATEGORY } from "@/lib/categories";
import { embedded, here, root } from "@/lib/bridge";
import { rank } from "@/lib/meta";
import { openShelf, useShelf } from "@/lib/shelf";
import type { CategoryId } from "@/lib/types";
import { look, toggleDark, useDark } from "@/lib/look";
import { install, useInstall, watchInstall } from "@/lib/install";
import { aboutHref, guideHref, bare, catAt, catHref, toolAt } from "@/lib/paths";
import { installGlide } from "@/lib/glide";
import { useTitle } from "@/lib/title";
import { dur, ease } from "@/lib/motion";
import { TOOLKITS, TOOLS, toolsIn } from "@/tools";
import { LangPick } from "./lang";
import { KitFace } from "./kit-face";
import { PrivacyMeter } from "./privacy-meter";
import { Transfers } from "./transfers";
import { CatIcon, Duo, HueIcon, hv, toolHref } from "./tool-card";
import { Kbd, cx } from "./ui";

/** The K mark. Its gradient follows the accent colour picked in Settings. public/intro.js draws the same shape. */
export function Logo({ className = "" }: { className?: string }) {
  const id = `kit${useId().replace(/\W/g, "")}`;
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden data-logo>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--color-brand-500)" />
          <stop offset="0.6" stopColor="var(--color-cyan-glow)" />
          <stop offset="1" stopColor="var(--color-lime-spark)" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="36" height="36" rx="11" fill={`url(#${id})`} />
      <path d="M14.5 12v16M25 12.5l-7.5 7.5 7.5 7.5" fill="none" stroke="white" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M30 9.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" fill="white" />
    </svg>
  );
}

export function Wordmark({ className = "" }: { className?: string }) {
  return (
    <span className={cx("font-display font-bold tracking-tight", className)}>
      Kit<span className="font-serif text-[1.12em] font-normal italic text-brand-500 dark:text-brand-300">nuvo</span>
    </span>
  );
}

/** Pages that don't name themselves. */
const TITLES: Record<string, string> = { "/": "Kitnuvo", "/assistant": "Kit Assistant", "/workflows": "Automations", "/workspace": "Workspace", "/history": "History", "/settings": "Settings", "/about": "About", "/guide": "Guide" };


function CatNav({ id, on, onNavigate }: { id: CategoryId; on: boolean; onNavigate?: () => void }) {
  const [open, setOpen] = useState(on);
  useEffect(() => setOpen(on), [on]);
  const c = CATEGORY[id];
  const list = toolsIn(id);
  const top = open ? [...list].sort((a, b) => rank(a.id) - rank(b.id)).slice(0, 4) : [];
  return (
    <div style={hv(c.hue)}>
      <div className={cx("group relative flex items-center rounded-xl transition-colors", on ? "text-white" : "text-muted hover:bg-surface hover:text-fg")}>
        {on && <motion.span layoutId="cat-pill" transition={{ duration: dur.slow, ease }} className="absolute inset-0 rounded-xl" style={{ background: "linear-gradient(100deg, color-mix(in oklab, var(--h) 88%, black), color-mix(in oklab, var(--h) 70%, black))" }} />}
        <Link href={catHref(id)} onClick={onNavigate} className="relative flex min-w-0 flex-1 items-center gap-3 px-2 py-1.5 text-[14px] font-medium">
          <CatIcon id={id} size="sm" />
          <span className="flex-1 truncate">{c.name}</span>
          <span className="tabular text-[11px]">{list.length}</span>
        </Link>
        <button onClick={() => setOpen((o) => !o)} aria-label={`${open ? "Hide" : "Show"} top ${c.name} tools`} aria-expanded={open} className="relative mr-1 rounded-lg p-1 hover:bg-black/10">
          <ChevronDown className={cx("size-3.5 transition-transform duration-200", !open && "-rotate-90")} />
        </button>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: dur.base, ease }} className="overflow-hidden">
            <div className="my-1 ml-[21px] space-y-0.5 border-l-2 pl-3" style={{ borderColor: "color-mix(in oklab, var(--h) 60%, transparent)" }}>
              {top.map((t) => (
                <Link key={t.id} href={toolHref(t.id)} onClick={onNavigate} className="block truncate rounded-lg px-2 py-1 text-[13px] text-muted transition hover:bg-surface hover:text-fg">
                  {t.name}
                </Link>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/** Reads the address on its own, so the menu around it can be part of the ready-made page. */
function Query({ onChange }: { onChange: (q: string) => void }) {
  const q = useSearchParams().toString();
  useEffect(() => onChange(q), [q, onChange]);
  return null;
}

function Sidebar({ onNavigate, openPalette }: { onNavigate?: () => void; openPalette: () => void }) {
  const pathname = bare(usePathname());
  const router = useRouter();
  const [query, setQuery] = useState("");
  const sp = new URLSearchParams(query);
  const dark = useDark();
  const shelf = useShelf();
  const l = look.use();
  const app = useInstall();
  const active = (href: string) => {
    const [p, q] = href.split("?");
    if (/^\/((hi|ta)\/)?guide$/.test(p)) return pathname === "/guide" || pathname.startsWith("/guide/");
    if (p !== pathname) return false;
    if (!q) return !sp.get("c") && !sp.get("kit");
    const [k, v] = q.split("=");
    return sp.get(k) === v;
  };
  const link = (href: string, label: React.ReactNode, icon: React.ReactNode, extra?: React.ReactNode) => (
    <Link href={href} onClick={onNavigate} className={cx("group relative flex items-center gap-3 rounded-xl px-2.5 py-1.5 text-[14px] font-medium transition-colors", active(href) ? "text-fg" : "text-muted hover:bg-surface hover:text-fg")}>
      {active(href) && <motion.span layoutId="nav-pill" transition={{ duration: dur.slow, ease }} className="absolute inset-0 -z-10 rounded-xl border border-line bg-[var(--raise)] shadow-sm" />}
      {icon}
      <span className="flex-1 truncate">{label}</span>
      {extra}
    </Link>
  );
  return (
    <div className="flex h-full flex-col">
      <Suspense><Query onChange={setQuery} /></Suspense>
      <Link href="/" onClick={onNavigate} className="mb-4 flex items-center gap-2.5 px-2">
        <Logo className="size-9" />
        <span>
          <Wordmark className="block text-xl leading-none" />
          <span className="text-[11px] text-muted">
            {TOOLS.length} tools live · 100% offline
          </span>
        </span>
      </Link>
      <button data-tour="search" onClick={openPalette} className="mb-4 flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm text-muted transition hover:border-brand-400/50">
        <Search className="size-4" />
        <span className="min-w-0 flex-1 truncate text-left">Search or ask…</span>
        <Kbd>Ctrl K</Kbd>
      </button>
      <nav className="-mx-1 flex-1 space-y-0.5 overflow-y-auto scroll-thin px-1 pb-4">
        {link("/", "Home", <Home className="size-4" />)}
        {link("/assistant", "Kit Assistant", <KitFace className="size-4 !rounded-md" />)}
        {link("/workspace", "Workspace", <PanelsTopLeft className="size-4" />)}
        {link("/workflows", "Automations", <Workflow className="size-4" />)}
        {link("/history", "History", <History className="size-4" />)}
        {link("/tools", "All tools", <LayoutGrid className="size-4" />, <span className="tabular text-[11px] text-muted">{TOOLS.length}</span>)}
        {link("/settings", "Settings", <Settings2 className="size-4" />)}
        {link(guideHref(), "Guide", <BookOpen className="size-4" />)}
        <button onClick={() => (onNavigate?.(), openShelf(true))} className="flex w-full items-center gap-3 rounded-xl px-2.5 py-1.5 text-left text-[14px] font-medium text-muted transition-colors hover:bg-surface hover:text-fg">
          <Layers className="size-4" />
          <span className="flex-1">File shelf</span>
          {shelf.items.length > 0 && <span className="tabular text-[11px]">{shelf.items.length}</span>}
        </button>
        {l.sideKits && <div className="px-2.5 pb-1.5 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted">Toolkits</div>}
        {l.sideKits && TOOLKITS.map((k) => <Fragment key={k.id}>{link(`/tools?kit=${k.id}`, k.name, <HueIcon hue={k.hue} size="sm"><Duo name={k.glyph} /></HueIcon>)}</Fragment>)}
        {l.sideCats && <div className="px-2.5 pb-1.5 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted">Tools</div>}
        {l.sideCats && CATEGORIES.map((c) => (
          <CatNav key={c.id} id={c.id} on={catAt(pathname, `?${query}`) === c.id} onNavigate={onNavigate} />
        ))}
      </nav>
      <div className="space-y-2 border-t border-line pt-3">
        <PrivacyMeter />
        <LangPick className="w-full" />
        <div className="flex gap-2">
          <button onClick={toggleDark} className="flex h-9 flex-1 items-center justify-center gap-2 rounded-xl border border-line text-xs font-medium transition hover:bg-surface" aria-label="Toggle dark mode">
            <AnimatePresence mode="wait" initial={false}>
              <motion.span key={dark ? "d" : "l"} initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: dur.base }}>
                {dark ? <Sun className="size-4" /> : <Moon className="size-4" />}
              </motion.span>
            </AnimatePresence>
            {dark ? "Light" : "Dark"}
          </button>
          <button
            onClick={() => (app === "in" ? router.push("/open") : void install())}
            className="flex h-9 flex-1 items-center justify-center gap-2 rounded-xl border border-line text-xs font-medium transition hover:bg-surface"
          >
            {app === "in" ? <FolderOpen className="size-4" /> : <Download className="size-4" />} {app === "in" ? "Open file" : "Install"}
          </button>
        </div>
        <Link href={aboutHref()} onClick={onNavigate} aria-current={active("/about") ? "page" : undefined} className={cx("mx-auto flex w-fit items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition-colors hover:text-fg pointer-coarse:py-2.5", active("/about") ? "text-fg" : "text-muted")}>
          <UserRound className="size-3.5" /> About
        </Link>
      </div>
    </div>
  );
}

function Help({ open, onClose }: { open: boolean; onClose: () => void }) {
  const rows: [string, string][] = [
    ["Ctrl K  or  /", "Search tools, or type a sentence to plan the steps"],
    ["Ctrl ↵", "Run the current tool"],
    ["Esc", "Cancel a running tool / close"],
    ["D", "Dark / light mode"],
    ["A", "Open or close the Kit Assistant"],
    ["F", "Open or close the file shelf"],
    ["G then H / P / W / T / S", "Go to Home / Workspace / Automations / All tools / Settings"],
    ["Ctrl V", "Paste an image or text into a tool"],
    ["Space", "Shuffle colours (Palette Generator)"],
    ["?", "This help"],
  ];
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] grid place-items-center bg-black/30 p-4 " initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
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

const Extras = lazy(() => import("./extras"));
const Palette = lazy(() => import("./palette").then((m) => ({ default: m.Palette })));
const openKit = () => void import("@/lib/chat").then((m) => m.openKit());
/** True once the page is up and the browser has a free moment. */
function useLater() {
  const [on, set] = useState(false);
  useEffect(() => {
    const go = () => set(true), idle = window.requestIdleCallback?.(go, { timeout: 2500 }) ?? window.setTimeout(go, 600);
    return () => (window.cancelIdleCallback ?? clearTimeout)(idle);
  }, []);
  return on;
}

function Bars() {
  const router = useRouter();
  const pathname = bare(usePathname());
  const [palette, setPalette] = useState(false);
  const later = useLater();
  const [help, setHelp] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [gPrefix, setG] = useState(false);
  const openPalette = useCallback(() => setPalette(true), []);

  useEffect(() => setDrawer(false), [pathname]);
  useEffect(() => {
    here().kitGo = (href, swap) => (swap ? router.replace(href, { scroll: false }) : router.push(href));
  }, [router]);
  useEffect(() => (embedded ? undefined : installGlide((href) => router.push(href))), [router]);
  useTitle(TITLES[pathname]);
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
        const to = { h: "/", a: "/assistant", p: "/workspace", w: "/workflows", t: "/tools", s: "/settings" }[e.key];
        if (to) router.push(to);
        return;
      }
      if (e.key === "/") {
        e.preventDefault();
        setPalette(true);
      } else if (e.key === "d") toggleDark();
      else if (e.key === "f") openShelf();
      else if (e.key === "a" && pathname !== "/assistant") openKit();
      else if (e.key === "?") setHelp((h) => !h);
      else if (e.key === "g") {
        setG(true);
        setTimeout(() => setG(false), 1200);
      } else if (e.key === "Escape") setHelp(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [palette, router, gPrefix, pathname]);

  return (
    <>
      <aside className="kit-side fixed inset-y-0 z-40 hidden bg-[var(--side)] px-3 py-4 lg:block">
        <Sidebar openPalette={openPalette} />
      </aside>
      <header className="kit-top glass sticky top-0 z-40 flex items-center gap-2 border-x-0 border-t-0 px-3 py-2.5 lg:hidden">
        <button onClick={() => setDrawer(true)} className="rounded-xl p-2 hover:bg-surface" aria-label="Open menu">
          <Menu className="size-5" />
        </button>
        <Link href="/" className="flex items-center gap-2">
          <Logo className="size-7" />
          <Wordmark className="text-lg" />
        </Link>
        <div className="ml-auto flex items-center gap-1.5">
          <PrivacyMeter compact />
          <button data-tour="shelf" onClick={() => openShelf(true)} className="rounded-xl p-2 hover:bg-surface" aria-label="File shelf">
            <Layers className="size-5" />
          </button>
          <button data-tour="search" onClick={openPalette} className="rounded-xl p-2 hover:bg-surface" aria-label="Search">
            <Search className="size-5" />
          </button>
        </div>
      </header>
      <AnimatePresence>
        {drawer && (
          <>
            <motion.div className="fixed inset-0 z-50 bg-black/40  lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setDrawer(false)} />
            <motion.aside initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ duration: dur.slow, ease }} className="glass-strong fixed inset-y-0 left-0 z-50 w-[82vw] max-w-xs p-4 lg:hidden">
              <button onClick={() => setDrawer(false)} className="absolute right-3 top-3 rounded-lg p-1.5 hover:bg-surface" aria-label="Close menu">
                <X className="size-5" />
              </button>
              <Sidebar onNavigate={() => setDrawer(false)} openPalette={() => (setDrawer(false), openPalette())} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
      {(palette || later) && <Suspense><Palette open={palette} onClose={() => setPalette(false)} /></Suspense>}
      <Help open={help} onClose={() => setHelp(false)} />
    </>
  );
}

/** A tool inside a workspace pane: no menu, and links and shortcuts go to the page around it. */
function PaneLinks() {
  useEffect(() => {
    const top = root();
    const click = (e: MouseEvent) => {
      const a = (e.target as Element).closest?.<HTMLAnchorElement>("a[href]");
      if (!a || a.target === "_blank" || a.hasAttribute("download") || a.origin !== location.origin || a.pathname === location.pathname && a.hash) return;
      e.preventDefault();
      e.stopPropagation();
      const tool = toolAt(a.pathname, a.search);
      if (tool) top.kitWs?.open(tool);
      else top.kitGo?.(a.pathname + a.search + a.hash);
    };
    const key = (e: KeyboardEvent) => {
      const typing = (e.target as Element).closest?.("input, textarea, select, [contenteditable=true]");
      const search = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k";
      if (e.defaultPrevented || !(search || (!typing && !e.ctrlKey && !e.metaKey && !e.altKey && "/?adfghpwts".includes(e.key)))) return;
      e.preventDefault();
      if (search || e.key === "/") top.focus();
      top.document.body.dispatchEvent(new KeyboardEvent("keydown", { key: e.key, ctrlKey: e.ctrlKey, metaKey: e.metaKey, bubbles: true, cancelable: true }));
    };
    document.addEventListener("click", click, true);
    window.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("click", click, true);
      window.removeEventListener("keydown", key);
    };
  }, []);
  return null;
}

const never = () => () => {};
/**
 * The ready-made page can't know whether it will be shown in a workspace pane, so it starts as a normal page
 * and a pane drops the menu at once (globals.css hides it until then). The page itself stays put either way.
 */
export function Shell({ children }: { children: React.ReactNode }) {
  const later = useLater();
  useEffect(watchInstall, []);
  const pane = useSyncExternalStore(never, () => embedded, () => false);
  const pathname = bare(usePathname());
  return (
    <>
      {pane ? <PaneLinks /> : <Bars />}
      <main className={cx("kit-main", pane ? "kit-pane min-h-dvh p-3" : cx("px-3 sm:px-6", pathname === "/workspace" ? "kit-wide h-[calc(100dvh-57px)] py-3 lg:h-dvh lg:py-4" : "min-h-dvh pb-16 pt-4 lg:pt-8"))}>
        <div className={pane ? undefined : "kit-page"}>{children}</div>
      </main>
      {!pane && later && <Suspense><Extras /></Suspense>}
      <Transfers />
    </>
  );
}
