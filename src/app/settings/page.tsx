"use client";

import { AnimatePresence, motion } from "motion/react";
import { Check, Download, Laptop, Moon, Palette, PanelLeft, Play, RotateCcw, Shapes, Sun, Trash2, Type, Upload, House, HardDrive, Sparkles, Volume2, Smartphone, Languages } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { startTour } from "@/components/tour";
import { board, readBoard } from "@/lib/board";
import { device, install, useInstall, type Device } from "@/lib/install";
import { LangCards } from "@/components/lang";
import { ACCENTS, BACKDROPS, BODY_FONTS, CORNERS, DEFAULTS, HEAD_FONTS, HOME_PARTS, ICON_SHAPES, ICON_STYLES, LOOKS, THEMES, customTheme, isDark, look, setLook, themeOf, type Look, type Opt, type Theme } from "@/lib/look";
import { formatBytes } from "@/lib/helpers";
import { dur, ease } from "@/lib/motion";
import { LIMITS, openShelf, removeFromShelf, shelfPrefs, shelfSize, useShelf } from "@/lib/shelf";
import { favorites, history, recents, settings } from "@/lib/store";
import { chime } from "@/components/providers";
import { Logo } from "@/components/shell";
import { CatIcon, HueIcon, ToolIcon } from "@/components/tool-card";
import { Button, Input, Range, Segmented, Select, Toggle, cx } from "@/components/ui";
import { TOOL } from "@/tools";

declare global {
  interface Window {
    kitIntro?: (speed: number) => void;
  }
}

/* ---------- small building blocks ---------- */
function Section({ id, title, blurb, children }: { id: string; title: string; blurb: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-24 rounded-3xl border border-[var(--line-strong)] bg-[var(--card)] p-5 sm:p-7 lg:scroll-mt-8">
      <h2 className="font-display text-xl font-bold tracking-tight">{title}</h2>
      <p className="mb-5 mt-0.5 text-sm text-muted">{blurb}</p>
      <div className="space-y-7">{children}</div>
    </section>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-2.5 flex flex-wrap items-baseline gap-x-3 text-sm font-semibold">
        {label}
        {hint && <span className="text-[13px] font-normal text-muted">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/** A picture you can pick. The tick marks the current choice. */
function Pick({ on, onClick, label, children, className }: { on: boolean; onClick: () => void; label: string; children: React.ReactNode; className?: string }) {
  return (
    <button onClick={onClick} aria-pressed={on} className={cx("group relative rounded-2xl border-2 p-1.5 text-left transition duration-200 hover:-translate-y-0.5 active:scale-[0.98]", on ? "border-brand-500" : "border-line hover:border-[var(--line-strong)]", className)}>
      {children}
      <span className="flex items-center gap-1.5 px-1 pb-0.5 pt-2 text-[13px] font-medium">
        <span className="flex-1 truncate">{label}</span>
        <AnimatePresence>
          {on && (
            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ duration: dur.base, ease }} className="grid size-4.5 place-items-center rounded-full bg-[var(--btn)] text-[var(--on-btn)]">
              <Check className="size-3" strokeWidth={3} />
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </button>
  );
}

/** A tiny Kitnuvo drawn in the theme's own colours. */
function Mini({ t, accent }: { t: Theme; accent: string }) {
  const a = accent || t.accent;
  const line = `color-mix(in srgb, ${t.fg} 14%, transparent)`;
  const bar = (w: string, c: string, h = 4) => <span className="block rounded-full" style={{ width: w, height: h, background: c }} />;
  return (
    <span className="flex h-24 overflow-hidden rounded-xl" style={{ background: t.bg, boxShadow: `inset 0 0 0 1px ${line}` }} aria-hidden>
      <span className="flex w-[30%] flex-col gap-1.5 p-2" style={{ background: t.side, borderRight: `1px solid ${line}` }}>
        <span className="mb-0.5 size-3 rounded-[4px]" style={{ background: a }} />
        {bar("80%", `color-mix(in srgb, ${t.fg} 55%, transparent)`, 3)}
        {bar("60%", `color-mix(in srgb, ${t.fg} 28%, transparent)`, 3)}
        {bar("70%", `color-mix(in srgb, ${t.fg} 28%, transparent)`, 3)}
        {bar("50%", `color-mix(in srgb, ${t.fg} 28%, transparent)`, 3)}
      </span>
      <span className="flex flex-1 flex-col gap-1.5 p-2.5">
        {bar("74%", t.fg, 7)}
        {bar("46%", a, 7)}
        <span className="mt-auto grid grid-cols-3 gap-1">
          {["#c9431c", "#00807b", "#6a45a8"].map((c) => (
            <span key={c} className="grid h-7 place-items-center rounded-[5px]" style={{ background: t.card, boxShadow: `inset 0 0 0 1px ${line}` }}>
              <span className="size-3 rounded-[4px]" style={{ background: c }} />
            </span>
          ))}
        </span>
      </span>
    </span>
  );
}

const SAMPLE = ["photo-editor", "merge-pdf", "ai-assistant", "jpg-to-png"];

const TABS = [
  { id: "looks", name: "Looks", icon: Sparkles },
  { id: "theme", name: "Theme", icon: Palette },
  { id: "icons", name: "Icons", icon: Shapes },
  { id: "language", name: "Language", icon: Languages },
  { id: "text", name: "Text", icon: Type },
  { id: "layout", name: "Layout", icon: PanelLeft },
  { id: "home", name: "Home page", icon: House },
  { id: "motion", name: "Motion", icon: Play },
  { id: "extras", name: "Extras", icon: Volume2 },
  { id: "app", name: "App", icon: Smartphone },
  { id: "data", name: "Your data", icon: HardDrive },
];

/** Which section is on screen, for the menu. */
function useSpy() {
  const [on, setOn] = useState("looks");
  useEffect(() => {
    const f = () => {
      const end = innerHeight + scrollY >= document.documentElement.scrollHeight - 4;
      const cur = TABS.filter((t) => (document.getElementById(t.id)?.getBoundingClientRect().top ?? 1e9) < 180).at(-1);
      setOn(end ? "data" : (cur?.id ?? "looks"));
    };
    f();
    addEventListener("scroll", f, { passive: true });
    return () => removeEventListener("scroll", f);
  }, []);
  return on;
}

/* ---------- sections ---------- */
function ThemeSection({ l }: { l: Look }) {
  const dark = isDark(l);
  const active = l.mode === "auto" ? null : dark ? l.dark : l.light;
  const pick = (t: Theme) => setLook(t.dark ? { mode: l.mode === "auto" ? "auto" : "dark", dark: t.id } : { mode: l.mode === "auto" ? "auto" : "light", light: t.id });
  const setCustom = (bg: string) => {
    const custom = { bg, dark: customTheme({ bg, dark: false }).dark };
    setLook(custom.dark ? { custom, mode: "dark", dark: "custom", light: l.light === "custom" ? "sage" : l.light } : { custom, mode: "light", light: "custom", dark: l.dark === "custom" ? "forest" : l.dark });
  };
  const mine = customTheme(l.custom);
  const isOn = (t: Theme) => (l.mode === "auto" ? l.light === t.id || l.dark === t.id : active === t.id);
  const now = themeOf(l, dark ? l.dark : l.light);
  return (
    <Section id="theme" title="Theme" blurb={l.mode === "auto" ? "Following your device. Pick one light and one dark theme, and Kitnuvo switches between them." : "The colours of the whole site."}>
      <Field label="When to use dark">
        <Segmented className="max-w-md" value={l.mode} onChange={(mode) => setLook({ mode })} options={[{ value: "auto", label: <span className="inline-flex items-center gap-1.5"><Laptop className="size-3.5" /> Device</span> }, { value: "light", label: <span className="inline-flex items-center gap-1.5"><Sun className="size-3.5" /> Light</span> }, { value: "dark", label: <span className="inline-flex items-center gap-1.5"><Moon className="size-3.5" /> Dark</span> }]} />
      </Field>
      {([["Light themes", false], ["Dark themes", true]] as const).map(([label, d]) => (
        <Field key={label} label={label}>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
            {THEMES.filter((t) => t.dark === d).map((t) => (
              <Pick key={t.id} label={t.name} on={isOn(t)} onClick={() => pick(t)}>
                <Mini t={t} accent={l.accent} />
              </Pick>
            ))}
            {mine.dark === d && (
              <label className={cx("group relative cursor-pointer rounded-2xl border-2 border-dashed p-1.5 transition hover:-translate-y-0.5", isOn(mine) ? "border-brand-500" : "border-[var(--line-strong)]")}>
                <Mini t={mine} accent={l.accent} />
                <input type="color" aria-label="Your own background colour" value={l.custom.bg} onChange={(e) => setCustom(e.target.value)} onClick={() => setCustom(l.custom.bg)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
                <span className="flex items-center gap-1.5 px-1 pb-0.5 pt-2 text-[13px] font-medium">
                  <Palette className="size-3.5" /> Make your own
                </span>
              </label>
            )}
          </div>
        </Field>
      ))}
      <Field label="Accent colour" hint="Buttons, links and the logo">
        <div className="flex flex-wrap items-center gap-2.5">
          <button onClick={() => setLook({ accent: "" })} aria-pressed={!l.accent} className={cx("h-9 rounded-full border-2 px-3.5 text-[13px] font-medium transition", !l.accent ? "border-brand-500" : "border-line hover:border-[var(--line-strong)]")}>
            From theme
          </button>
          {ACCENTS.map((c) => (
            <button key={c} onClick={() => setLook({ accent: c })} aria-label={`Accent ${c}`} aria-pressed={l.accent === c} style={{ background: c }} className={cx("grid size-9 place-items-center rounded-full text-white transition hover:scale-110", l.accent === c && "ring-2 ring-[var(--fg)] ring-offset-2 ring-offset-[var(--card)]")}>
              {l.accent === c && <Check className="size-4" strokeWidth={3} />}
            </button>
          ))}
          <label className="relative grid size-9 cursor-pointer place-items-center overflow-hidden rounded-full transition hover:scale-110" style={{ background: "conic-gradient(#e5484d, #f5a524, #46a758, #0091ff, #8e4ec6, #e5484d)" }} title="Any colour">
            <input type="color" aria-label="Any accent colour" value={l.accent || now.accent} onChange={(e) => setLook({ accent: e.target.value })} className="absolute inset-0 size-full cursor-pointer opacity-0" />
          </label>
        </div>
      </Field>
      <Field label="Page background">
        <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
          {BACKDROPS.map((b) => (
            <Pick key={b.id} label={b.name} on={l.backdrop === b.id} onClick={() => setLook({ backdrop: b.id })}>
              <span data-backdrop={b.id} className="relative block h-16 overflow-hidden rounded-xl bg-[var(--bg)]" style={{ boxShadow: "inset 0 0 0 1px var(--line)" }}>
                <span className="backdrop !absolute !z-0" style={{ maskImage: "none", opacity: 1, ...(b.id === "grid" ? { backgroundSize: "16px 16px" } : b.id === "glow" ? { background: "radial-gradient(70% 80% at 90% 0, color-mix(in oklab, var(--color-brand-500) 45%, transparent), transparent), radial-gradient(60% 70% at 10% 110%, color-mix(in oklab, var(--color-lime-spark) 35%, transparent), transparent)" } : b.id === "waves" ? { background: "repeating-radial-gradient(circle at 100% 0, transparent 0 11px, color-mix(in oklab, var(--color-brand-500) 30%, transparent) 12px 13px)" } : b.id === "lines" ? { background: "repeating-linear-gradient(transparent 0 11px, color-mix(in oklab, var(--color-brand-500) 30%, transparent) 11px 12px)" } : b.id === "dots" ? { background: "radial-gradient(var(--line-strong) 1.3px, transparent 1.4px) 0 0 / 11px 11px" } : {}) }} />
              </span>
            </Pick>
          ))}
        </div>
      </Field>
    </Section>
  );
}

function OptionRow<T extends string>({ label, hint, value, options, onChange }: { label: string; hint?: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <span>
        <span className="block text-sm font-semibold">{label}</span>
        {hint && <span className="block text-[13px] text-muted">{hint}</span>}
      </span>
      <Segmented value={value} onChange={onChange} options={options} className="w-full sm:w-auto sm:min-w-64" />
    </div>
  );
}

function FontPicks({ list, value, onChange, sample }: { list: (Opt & { css: string })[]; value: string; onChange: (id: string) => void; sample: string }) {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
      {list.map((f) => (
        <Pick key={f.id} label={f.name} on={value === f.id} onClick={() => onChange(f.id)}>
          <span className="grid h-16 place-items-center overflow-hidden rounded-xl bg-surface px-2 text-center text-xl font-bold leading-tight" style={{ fontFamily: f.css || (sample === "Aa Bb" ? "var(--font-geist)" : "var(--font-bricolage)") }}>
            {sample}
          </span>
        </Pick>
      ))}
    </div>
  );
}

/** Installing Kitnuvo, and whether it's ready to work without internet. */
function AppSection() {
  const app = useInstall();
  const [safe, setSafe] = useState<boolean | null>(null);
  const [off, setOff] = useState<number | null>(null);
  useEffect(() => {
    void navigator.storage?.persisted?.().then(setSafe, () => {});
    let t: ReturnType<typeof setTimeout>;
    const look = async () => {
      if (!("caches" in window)) return;
      const list = (await fetch("/_next/static/offline.json").then((r) => r.json())) as string[];
      const key = (await caches.keys()).find((k) => /^tv-v/.test(k));
      const have = key ? new Set((await (await caches.open(key)).keys()).map((r) => new URL(r.url).pathname)) : new Set<string>();
      const n = Math.round((list.filter((u) => have.has(u.split("?")[0])).length / list.length) * 100);
      setOff(n);
      if (n < 100) t = setTimeout(() => void look().catch(() => {}), 3000);
    };
    void look().catch(() => {});
    return () => clearTimeout(t);
  }, []);
  const [d, setD] = useState<Device>("desktop");
  useEffect(() => setD(device()), []);
  const row = (title: string, note: string, action?: React.ReactNode) => <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 first:border-0 first:pt-0"><span className="min-w-0 flex-1 basis-60"><span className="block text-sm font-semibold">{title}</span><span className="block text-[13px] text-muted">{note}</span></span>{action}</div>;
  return (
    <Section id="app" title="App" blurb="Put Kitnuvo on your home screen or desktop, and open files from your other apps.">
      <div className="space-y-4">
        {row("Install Kitnuvo", app === "in" ? "Installed. You're using the app now." : "Its own icon and window. Nothing to pay and no account.", app !== "in" && <Button size="sm" variant="primary" onClick={() => void install()}><Download className="size-3.5" /> Install</Button>)}
        {row("Works without internet", off === null ? "Checking…" : off === 100 ? "Ready. Tools that use an AI model need that model downloaded once." : `Saving the site for offline use, ${off}% done`)}
        {row("Open files from other apps", d === "iphone" ? "iPhones don't let web apps appear in the Share list. Open Kitnuvo and choose the photo or file here, or copy it and paste." : d === "android" ? "Once installed, press Share in Photos, Files or WhatsApp and choose Kitnuvo." : "Once installed, right-click a file, choose Open with, then Kitnuvo.", <Button size="sm" variant="soft" onClick={() => (location.href = "/open")}>Open a file</Button>)}
        {safe !== null && row("Protect my saved work", safe ? "On. This browser won't clear your boards, notes and projects to make room." : "Ask this browser not to clear your boards, notes and projects when the device runs low on space.", !safe && <Button size="sm" variant="soft" onClick={async () => { const ok = await navigator.storage.persist(); setSafe(ok); if (!ok) toast("This browser said no for now. It usually says yes after you install Kitnuvo."); }}>Turn on</Button>)}
      </div>
    </Section>
  );
}

function DataSection() {
  const [models, setModels] = useState<number | null>(null);
  const [names, setNames] = useState<string[]>([]);
  const h = history.use();
  const f = favorites.use();
  const r = recents.use();
  const keep = settings.use();
  const shelf = useShelf();
  const prefs = shelfPrefs.use();
  const file = useRef<HTMLInputElement>(null);
  const measure = async () => {
    if (!("caches" in window)) return setModels(0);
    const keys = (await caches.keys()).filter((k) => !k.startsWith("tv-"));
    let n = 0;
    for (const k of keys) {
      const c = await caches.open(k);
      for (const req of await c.keys()) n += +((await c.match(req))?.headers.get("content-length") ?? 0);
    }
    setNames(keys);
    setModels(n);
  };
  useEffect(() => {
    measure().catch(() => setModels(0));
  }, []);
  const clear = <T,>(store: { get: () => T; set: (v: T) => void }, empty: T, what: string) => {
    const old = store.get();
    store.set(empty);
    toast(`${what} cleared`, { action: { label: "Undo", onClick: () => store.set(old) } });
  };
  const row = (title: string, note: string, action: React.ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 first:border-0 first:pt-0">
      <span>
        <span className="block text-sm font-semibold">{title}</span>
        <span className="block text-[13px] text-muted">{note}</span>
      </span>
      {action}
    </div>
  );
  return (
    <Section id="data" title="Your data" blurb="All of it lives in this browser. Nothing here is ever sent anywhere.">
      <div className="space-y-4">
        <Toggle label="Keep a history of what I run" hint="Names and sizes only, never the contents" checked={keep.keepHistory} onChange={(v) => settings.set({ keepHistory: v })} />
        <Toggle label="Remember recent files" hint="Puts files you open and results you make on your file shelf. They stay on this device. Security tools are never remembered." checked={prefs.remember} onChange={(remember) => shelfPrefs.set((p) => ({ ...p, remember }))} />
        {row("File shelf", shelf.memory ? "Storage is blocked in this browser, so files are kept only until you close the page" : shelf.items.length ? `${shelf.items.length} file${shelf.items.length > 1 ? "s" : ""}, ${formatBytes(shelfSize(shelf.items))} of ${formatBytes(prefs.limit * 1024 * 1024)}` : "Empty", (
          <span className="flex flex-wrap items-center gap-2">
            <Select value={String(prefs.limit)} onChange={(v) => shelfPrefs.set((p) => ({ ...p, limit: +v }))} className="w-44">
              {LIMITS.map((n) => <option key={n} value={n}>{formatBytes(n * 1e6)} limit</option>)}
            </Select>
            <Button size="sm" variant="soft" onClick={() => openShelf(true)}>Open</Button>
            <Button size="sm" variant="soft" disabled={!shelf.items.length} onClick={() => void removeFromShelf(shelf.items)}><Trash2 className="size-3.5" /> Clear</Button>
          </span>
        ))}
        {row("History", h.length ? `${h.length} runs` : "Empty", <Button size="sm" variant="soft" disabled={!h.length} onClick={() => clear(history, [], "History")}><Trash2 className="size-3.5" /> Clear</Button>)}
        {row("Favourites and recent tools", `${f.length} favourites, ${r.length} recent`, <span className="flex gap-2"><Button size="sm" variant="soft" disabled={!f.length} onClick={() => clear(favorites, [], "Favourites")}>Clear favourites</Button><Button size="sm" variant="soft" disabled={!r.length} onClick={() => clear(recents, [], "Recent tools")}>Clear recent</Button></span>)}
        {row("Downloaded AI models", models === null ? "Measuring…" : models ? `${formatBytes(models)} kept so AI works offline` : "None yet. They download the first time you use an AI tool.", <Button size="sm" variant="soft" disabled={!models && !names.length} onClick={async () => { await Promise.all(names.map((k) => caches.delete(k))); toast.success(`Freed ${formatBytes(models ?? 0)}`); measure(); }}><Trash2 className="size-3.5" /> Free up space</Button>)}
        {row("Move my settings", "Save them to a file and load it on another device", (
          <span className="flex gap-2">
            <Button size="sm" variant="soft" onClick={() => {
              const a = document.createElement("a");
              a.href = URL.createObjectURL(new Blob([JSON.stringify({ kitnuvo: 1, look: look.get(), favorites: favorites.get(), board: board.get() }, null, 2)], { type: "application/json" }));
              a.download = "kitnuvo-settings.json";
              a.click();
              setTimeout(() => URL.revokeObjectURL(a.href), 1000);
            }}><Download className="size-3.5" /> Save</Button>
            <Button size="sm" variant="soft" onClick={() => file.current?.click()}><Upload className="size-3.5" /> Load</Button>
            <input ref={file} type="file" accept=".json,application/json" hidden aria-label="Settings file" onChange={async (e) => {
              const x = e.target.files?.[0];
              e.target.value = "";
              if (!x) return;
              try {
                const j = JSON.parse(await x.text());
                if (!j.kitnuvo || typeof j.look !== "object") throw 0;
                // Only take known settings of the right type.
                const next = Object.fromEntries(Object.entries(DEFAULTS).map(([k, d]) => [k, typeof j.look[k] === typeof d && Array.isArray(j.look[k]) === Array.isArray(d) ? j.look[k] : d])) as Look;
                if (!/^#[0-9a-f]{6}$/i.test(next.custom?.bg ?? "")) next.custom = DEFAULTS.custom;
                if (next.accent && !/^#[0-9a-f]{6}$/i.test(next.accent)) next.accent = "";
                if (!["/", "/tools", "/assistant", "/workspace", "/workflows"].includes(next.start)) next.start = "/";
                if (next.home !== "board") next.home = "site";
                if (Array.isArray(j.board)) board.set(readBoard(j.board));
                next.zoom = Math.min(125, Math.max(85, next.zoom || 100));
                setLook(next);
                if (Array.isArray(j.favorites)) favorites.set(j.favorites.filter((id: unknown) => typeof id === "string" && TOOL[id]));
                toast.success("Settings loaded");
              } catch {
                toast.error("That isn't a Kitnuvo settings file");
              }
            }} />
          </span>
        ))}
      </div>
    </Section>
  );
}

export default function SettingsPage() {
  const l = look.use();
  const spy = useSpy();
  const reset = () => {
    const old = look.get();
    setLook(DEFAULTS);
    toast("Back to the Notebook look", { action: { label: "Undo", onClick: () => setLook(old) } });
  };
  const hidePart = (id: string, show: boolean) => setLook({ hide: show ? l.hide.filter((x) => x !== id) : [...l.hide, id] });
  return (
    <div>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-grotesk text-5xl font-extrabold leading-none tracking-[-0.035em]">Settings</h1>
          <p className="mt-2.5 text-[15px] text-muted">Make Kitnuvo yours. Changes show straight away and stay on this device.</p>
        </div>
        <Button variant="soft" onClick={reset}>
          <RotateCcw className="size-4" /> Reset the look
        </Button>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[190px_minmax(0,1fr)] lg:items-start">
        <nav aria-label="Settings sections" className="sticky top-[57px] z-20 -mx-3 flex gap-1 overflow-x-auto border-b border-line bg-[var(--bg)] px-3 py-2 [scrollbar-width:none] lg:top-8 lg:mx-0 lg:flex-col lg:border-0 lg:bg-transparent lg:p-0">
          {TABS.map((t) => (
            <a key={t.id} href={`#${t.id}`} aria-current={spy === t.id} className={cx("relative flex items-center gap-2.5 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium transition-colors", spy === t.id ? "text-fg" : "text-muted hover:text-fg")}>
              {spy === t.id && <motion.span layoutId="set-tab" transition={{ duration: dur.slow, ease }} className="absolute inset-0 -z-10 rounded-xl bg-brand-500/18" />}
              <t.icon className="size-4" /> {t.name}
            </a>
          ))}
        </nav>
        <div className="space-y-5">
          <Section id="looks" title="Ready-made looks" blurb="One tap changes theme, icons, fonts and corners together. Tweak it below.">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {LOOKS.map((p) => {
                const full: Look = { ...DEFAULTS, ...p.set };
                const t = themeOf(full, full.mode === "dark" ? full.dark : full.light);
                const on = (["mode", "light", "dark", "icons", "iconShape", "corners", "backdrop", "head", "accent"] as const).every((k) => l[k] === full[k]);
                return (
                  <button key={p.name} onClick={() => setLook({ ...DEFAULTS, ...p.set, name: l.name, hide: l.hide, start: l.start, side: l.side, sound: l.sound, intro: l.intro, introWhen: l.introWhen, zoom: l.zoom, custom: l.custom, home: l.home, kitButton: l.kitButton })} aria-pressed={on} className={cx("overflow-hidden rounded-2xl border-2 text-left transition hover:-translate-y-0.5 active:scale-[0.98]", on ? "border-brand-500" : "border-line")} style={{ background: t.bg, color: t.fg }}>
                    <span className="flex gap-1.5 p-3.5 pb-2 sm:gap-2">
                      {SAMPLE.map((id, i) => (
                        <span key={id} className={cx(i === 3 && "max-sm:hidden")} style={{ "--fg": t.fg, "--card": t.card, "--line-strong": `color-mix(in srgb, ${t.fg} 20%, transparent)`, "--hue-ink": t.dark ? "52%" : "74%" } as React.CSSProperties}>
                          <ToolIcon t={TOOL[id]} look={full.icons} shape={full.iconShape} />
                        </span>
                      ))}
                    </span>
                    <span className="block px-3.5 pb-3.5">
                      <span className="block text-lg font-bold leading-tight" style={{ fontFamily: HEAD_FONTS.find((x) => x.id === full.head)?.css || "var(--font-fredoka)" }}>{p.name}</span>
                      <span className="block text-[13px]" style={{ color: t.muted }}>{p.blurb}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </Section>

          <ThemeSection l={l} />

          <Section id="icons" title="Icons" blurb="How all the tool logos are drawn.">
            <Field label="Style">
              <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
                {ICON_STYLES.map((s) => (
                  <Pick key={s.id} label={s.name} on={l.icons === s.id} onClick={() => setLook({ icons: s.id })}>
                    <span className="flex justify-center gap-2 rounded-xl bg-[var(--bg)] px-2 py-4">
                      {SAMPLE.slice(0, 3).map((id) => <ToolIcon key={id} t={TOOL[id]} look={s.id} />)}
                    </span>
                  </Pick>
                ))}
              </div>
            </Field>
            <Field label="Shape">
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-5">
                {ICON_SHAPES.map((s) => (
                  <Pick key={s.id} label={s.name} on={l.iconShape === s.id} onClick={() => setLook({ iconShape: s.id })}>
                    <span className="grid place-items-center rounded-xl bg-[var(--bg)] py-4">
                      <CatIcon id="images" shape={s.id} />
                    </span>
                  </Pick>
                ))}
              </div>
            </Field>
            <OptionRow label="Colours" hint="One colour per section, or all in your accent" value={l.iconColour} onChange={(iconColour) => setLook({ iconColour })} options={[{ value: "section", label: "By section" }, { value: "accent", label: "My accent" }]} />
          </Section>

          <Section id="language" title="Language" blurb="Menus, tool names, search and messages. English always works in search too.">
            <LangCards />
          </Section>

          <Section id="text" title="Text" blurb="Fonts ship with Kitnuvo, so they work offline too.">
            <Field label="Headings"><FontPicks list={HEAD_FONTS} value={l.head} onChange={(head) => setLook({ head })} sample="Every tool" /></Field>
            <Field label="Reading text"><FontPicks list={BODY_FONTS} value={l.body} onChange={(body) => setLook({ body })} sample="Aa Bb" /></Field>
            <div className="max-w-md"><Range label="Size of everything" value={l.zoom} min={85} max={125} step={5} suffix="%" onChange={(zoom) => setLook({ zoom })} /></div>
          </Section>

          <Section id="layout" title="Layout" blurb="Corners, spacing and the side menu.">
            <Field label="Corners">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {CORNERS.map((c, i) => (
                  <Pick key={c.id} label={c.name} on={l.corners === c.id} onClick={() => setLook({ corners: c.id })}>
                    <span className="block h-16 overflow-hidden rounded-xl bg-[var(--bg)] pl-6 pt-5">
                      <span className="block h-20 w-full border-l-[3px] border-t-[3px] border-brand-500 bg-brand-500/15" style={{ borderTopLeftRadius: [0, 8, 18, 34][i] }} />
                    </span>
                  </Pick>
                ))}
              </div>
            </Field>
            <OptionRow label="Spacing" value={l.density} onChange={(density) => setLook({ density })} options={[{ value: "compact", label: "Compact" }, { value: "normal", label: "Normal" }, { value: "roomy", label: "Roomy" }]} />
            <OptionRow label="Page width" hint="Full uses every bit of a wide screen" value={l.width} onChange={(width) => setLook({ width })} options={[{ value: "normal", label: "Normal" }, { value: "full", label: "Full" }]} />
            <OptionRow label="Side menu" value={l.side} onChange={(side) => setLook({ side })} options={[{ value: "left", label: "Left" }, { value: "right", label: "Right" }]} />
            <div className="grid gap-x-10 gap-y-1 sm:grid-cols-2">
              <Toggle label="Toolkits in the menu" checked={l.sideKits} onChange={(sideKits) => setLook({ sideKits })} />
              <Toggle label="Kit Assistant button" checked={l.kitButton} onChange={(kitButton) => setLook({ kitButton })} />
              <Toggle label="Tool sections in the menu" checked={l.sideCats} onChange={(sideCats) => setLook({ sideCats })} />
            </div>
          </Section>

          <Section id="home" title="Home page" blurb="Say what greets you, and hide what you don't need.">
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block">
                <span className="mb-2 block text-sm font-semibold">Your name</span>
                <Input value={l.name} maxLength={24} placeholder="For a greeting on the home page" onChange={(e) => setLook({ name: e.target.value })} />
              </label>
              <div>
                <span className="mb-2 block text-sm font-semibold">Open Kitnuvo on</span>
                <Segmented value={l.start} onChange={(start) => setLook({ start })} options={[{ value: "/", label: "Home" }, { value: "/tools", label: "All tools" }, { value: "/assistant", label: "Assistant" }, { value: "/workspace", label: "Workspace" }, { value: "/workflows", label: "Workflows" }]} />
              </div>
            </div>
            <OptionRow label="Home page" value={l.home} onChange={(home) => setLook({ home })} options={[{ value: "site", label: "Kitnuvo" }, { value: "board", label: "My dashboard" }]} />
            <Field label="Show on the Kitnuvo home page">
              <div className="grid gap-x-10 gap-y-1 sm:grid-cols-2">
                {HOME_PARTS.map((p) => <Toggle key={p.id} label={p.name} checked={!l.hide.includes(p.id)} onChange={(v) => hidePart(p.id, v)} />)}
              </div>
            </Field>
          </Section>

          <Section id="motion" title="Motion" blurb="The opening and everything that moves.">
            <div className="flex flex-wrap items-center gap-5 rounded-2xl bg-[#0a0d0b] p-5 text-white">
              <Logo className="size-14" />
              <span className="min-w-40 flex-1">
                <span className="block font-display text-lg font-semibold">Opening animation</span>
                <span className="block text-sm text-white/70">The logo draws itself, then glides into the menu.</span>
              </span>
              <Button variant="primary" onClick={() => window.kitIntro?.(l.intro === "quick" ? 1.7 : 1)}>
                <Play className="size-4" /> Play it now
              </Button>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span><span className="block text-sm font-medium">First-visit tour</span><span className="block text-[13px] text-muted">Five short tips on the home page.</span></span>
              <Button variant="soft" onClick={startTour}>Show it again</Button>
            </div>
            <OptionRow label="Length" value={l.intro} onChange={(intro) => setLook({ intro })} options={[{ value: "full", label: "Full" }, { value: "quick", label: "Quick" }, { value: "off", label: "Off" }]} />
            {l.intro !== "off" && <OptionRow label="Play it" value={l.introWhen} onChange={(introWhen) => setLook({ introWhen })} options={[{ value: "session", label: "Once per visit" }, { value: "always", label: "Every page load" }]} />}
            <OptionRow label="Movement on the site" hint="Calm turns off floating, sliding and looping" value={l.motion} onChange={(motion) => setLook({ motion })} options={[{ value: "full", label: "Full" }, { value: "calm", label: "Calm" }]} />
            <OptionRow label="Mouse cursor" hint="Kitnuvo’s arrow takes your theme’s colour" value={l.cursor} onChange={(cursor) => setLook({ cursor })} options={[{ value: "kit", label: "Kitnuvo" }, { value: "system", label: "My computer’s" }]} />
          </Section>

          <Section id="extras" title="Extras" blurb="Small helpers.">
            <Toggle label="Play a sound when a long job finishes" hint="For anything that takes more than a second or two" checked={l.sound} onChange={(sound) => { setLook({ sound }); if (sound) chime(); }} />
          </Section>

          <AppSection />
          <DataSection />
          <p className="flex items-center gap-2 px-1 text-[13px] text-muted">
            <HueIcon hue="#15784a" size="sm" seed="tip"><span className="ico-word text-[11px]">⌘</span></HueIcon>
            Tip: press D anywhere to switch between light and dark, or Ctrl K and type a theme&apos;s name.
          </p>
        </div>
      </div>
    </div>
  );
}
