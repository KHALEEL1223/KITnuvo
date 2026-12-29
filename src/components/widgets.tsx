"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ArrowUp, Check, Delete, FolderOpen, Layers, Pause, Play, Plus, RotateCcw, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { IDEAS } from "@/lib/assistant";
import { nice, setData, sum, type Widget } from "@/lib/board";
import { addToTray } from "@/lib/chat";
import { CATEGORY } from "@/lib/categories";
import { formatBytes } from "@/lib/helpers";
import { look } from "@/lib/look";
import { dur, ease } from "@/lib/motion";
import { openShelf, useShelf } from "@/lib/shelf";
import { favorites, recents, workflows } from "@/lib/store";
import { dragProps, sendTo } from "@/lib/transfer";
import type { Tool } from "@/lib/types";
import { BUILTIN_WORKFLOWS, TOOL, TOOLKITS } from "@/tools";
import { KitFace } from "./kit-face";
import { openSmartDrop } from "./smart-drop";
import { ToolIcon, hv, toolHref } from "./tool-card";
import { ToolPicker } from "./tool-picker";
import { Button, Select, cx } from "./ui";
import { dateLang } from "@/lib/i18n";

type P = { w: Widget; edit: boolean };
const ghost = "text-muted transition hover:bg-surface hover:text-fg";

/** Re-renders on the minute or second, only while shown. */
function useNow(every: number) {
  const [n, set] = useState<number | null>(null);
  useEffect(() => {
    set(Date.now());
    const t = setInterval(() => set(Date.now()), every);
    return () => clearInterval(t);
  }, [every]);
  return n;
}

function Hello() {
  const { name } = look.use();
  const now = useNow(1000);
  const d = new Date(now ?? 0), h = d.getHours();
  const hi = h < 5 ? "Still up" : h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
  return (
    <div className={cx("flex h-full items-center justify-between gap-4 px-2 transition-opacity duration-200", !now && "opacity-0")}>
      <div className="min-w-0">
        <h1 className="truncate font-grotesk text-3xl font-extrabold tracking-[-0.03em] @xl:text-4xl">{hi}{name && <>, <span className="font-serif text-[1.08em] font-normal italic text-brand-500">{name}</span></>}</h1>
        <p className="mt-1 truncate text-[15px] text-muted">{d.toLocaleDateString(dateLang(), { weekday: "long", day: "numeric", month: "long" })}{!name && <> · <Link href="/settings#home" className="underline decoration-dotted underline-offset-4 hover:text-fg">Add your name</Link></>}</p>
      </div>
      <div className="tabular hidden shrink-0 font-display text-4xl font-semibold @md:block">{d.toLocaleTimeString(dateLang(), { hour: "numeric", minute: "2-digit" })}</div>
    </div>
  );
}

function Ask() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const file = useRef<HTMLInputElement>(null);
  const go = (t: string) => t.trim() && router.push(`/assistant?q=${encodeURIComponent(t.trim())}`);
  return (
    <div className="flex h-full flex-col justify-between gap-2 overflow-hidden">
      <form onSubmit={(e) => (e.preventDefault(), go(q))} className="flex items-center gap-2 rounded-2xl border border-line bg-surface p-1.5 pl-2 transition focus-within:border-brand-400">
        <KitFace className="size-8" />
        <input value={q} onChange={(e) => setQ(e.target.value)} aria-label="Ask the Kit Assistant" placeholder="What do you want done?" className="h-9 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted" />
        <button type="button" onClick={() => file.current?.click()} aria-label="Add files" title="Add files" className={cx("grid size-9 place-items-center rounded-xl", ghost)}><Plus className="size-4" /></button>
        <button aria-label="Ask" className="grid size-9 place-items-center rounded-xl bg-[var(--btn)] text-[var(--on-btn)] transition hover:brightness-110"><ArrowUp className="size-4" strokeWidth={2.6} /></button>
        <input ref={file} type="file" multiple hidden onChange={(e) => {
          addToTray([...(e.target.files ?? [])].map((f) => ({ kind: "file", blob: f, name: f.name })));
          router.push("/assistant");
        }} />
      </form>
      <div className="flex max-h-[78px] flex-wrap gap-1.5 overflow-hidden">
        {IDEAS.none.slice(0, 4).map((x) => <button key={x} onClick={() => go(x)} className="rounded-xl border border-line px-3 py-1.5 text-left text-[13px] font-medium transition hover:border-brand-400 hover:bg-brand-500/8">{x}</button>)}
      </div>
    </div>
  );
}

function Drop() {
  const file = useRef<HTMLInputElement>(null);
  return (
    <button onClick={() => file.current?.click()} className="group grid h-full w-full place-content-center justify-items-center gap-1.5 rounded-2xl border-2 border-dashed border-[color-mix(in_oklab,var(--color-brand-500)_45%,transparent)] bg-brand-500/6 p-3 text-center transition hover:bg-brand-500/12">
      <FolderOpen className="size-6 text-brand-500 transition duration-200 group-hover:-translate-y-0.5" />
      <span className="font-display text-[15px] font-semibold">Drop any file</span>
      <span className="hidden text-[13px] text-muted @[220px]:block">You get the right tools for it</span>
      <input ref={file} type="file" multiple hidden onClick={(e) => e.stopPropagation()} onChange={(e) => e.target.files?.length && openSmartDrop([...e.target.files])} />
    </button>
  );
}

function ToolGrid({ list, onRemove, onAdd }: { list: Tool[]; onRemove?: (id: string) => void; onAdd?: () => void }) {
  return (
    <div className="h-full overflow-y-auto scroll-thin">
      <div className="grid grid-cols-[repeat(auto-fill,minmax(84px,1fr))] gap-1">
        {list.map((t) => (
          <div key={t.id} className="relative" style={hv(CATEGORY[t.category].hue)}>
            <Link href={toolHref(t.id)} title={t.name} draggable={false} className="group flex h-full flex-col items-center gap-1.5 rounded-2xl px-1 py-2.5 text-center transition hover:bg-surface">
              <ToolIcon t={t} className="transition duration-200 group-hover:-translate-y-0.5" />
              <span className="line-clamp-2 text-[12px] font-medium leading-tight">{t.name}</span>
            </Link>
            {onRemove && <button onClick={() => onRemove(t.id)} aria-label={`Unpin ${t.name}`} className="absolute right-0.5 top-0.5 grid size-6 place-items-center rounded-full border border-line bg-[var(--raise)] text-muted hover:text-[var(--bad)]"><X className="size-3" /></button>}
          </div>
        ))}
        {onAdd && (
          <button onClick={onAdd} className={cx("flex min-h-[86px] flex-col items-center justify-start gap-1.5 rounded-2xl px-1 py-2.5", ghost)}>
            <span className="grid size-11 place-items-center rounded-xl border-2 border-dashed border-[var(--line-strong)]"><Plus className="size-4" /></span>
            <span className="text-[12px] font-medium">Pin a tool</span>
          </button>
        )}
      </div>
    </div>
  );
}

const FIRST = ["compress-pdf", "images-to-pdf", "remove-background", "photo-editor", "summarize", "voice-studio", "cgpa-calculator"];
function Pinned({ w, edit }: P) {
  const favs = favorites.use();
  const [pick, setPick] = useState(false);
  const ids = w.data.ids ?? (favs.length ? favs : FIRST);
  return (
    <>
      <ToolGrid list={ids.map((i) => TOOL[i]).filter(Boolean)} onAdd={() => setPick(true)} onRemove={edit ? (id) => setData(w.id, { ids: ids.filter((x) => x !== id) }) : undefined} />
      <ToolPicker open={pick} onClose={() => setPick(false)} title="Pin a tool" note="It goes on your dashboard" onPick={(t) => (setPick(false), setData(w.id, { ids: [...ids.filter((x) => x !== t.id), t.id] }))} />
    </>
  );
}
function Kit({ w, edit }: P) {
  const k = TOOLKITS.find((x) => x.id === w.data.kit) ?? TOOLKITS[0];
  return (
    <div className="flex h-full flex-col gap-2">
      {edit && <Select value={k.id} onChange={(kit) => setData(w.id, { kit })}>{TOOLKITS.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</Select>}
      <div className="min-h-0 flex-1"><ToolGrid list={k.tools.map((i) => TOOL[i]).filter(Boolean)} /></div>
    </div>
  );
}
const Empty = ({ children }: { children: React.ReactNode }) => <p className="grid h-full place-items-center px-3 text-center text-[13px] text-muted">{children}</p>;
function Recent() {
  const list = recents.use().map((i) => TOOL[i]).filter(Boolean);
  if (!list.length) return <Empty>Tools you open show up here.</Empty>;
  return (
    <ul className="h-full space-y-0.5 overflow-y-auto scroll-thin">
      {list.map((t) => (
        <li key={t.id}><Link href={toolHref(t.id)} draggable={false} className="flex items-center gap-2.5 rounded-xl p-1.5 text-sm font-medium transition hover:bg-surface"><ToolIcon t={t} size="sm" /><span className="min-w-0 flex-1 truncate">{t.name}</span></Link></li>
      ))}
    </ul>
  );
}
function Files() {
  const s = useShelf();
  if (s.ready && !s.items.length) return <Empty>Keep a result on the shelf and it waits for you here.</Empty>;
  return (
    <ul className="h-full space-y-0.5 overflow-y-auto scroll-thin">
      {s.items.slice(0, 20).map((i) => (
        <li key={i.id}>
          <button {...dragProps(() => [{ kind: "file", blob: i.blob, name: i.name }], "shelf")} onClick={() => sendTo([{ kind: "file", blob: i.blob, name: i.name }])} title={`Use ${i.name} in a tool`} className="flex w-full items-center gap-2.5 rounded-xl p-1.5 text-left transition hover:bg-surface">
            <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface text-muted">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {i.thumb ? <img src={i.thumb} alt="" draggable={false} className="size-full object-cover" /> : <Layers className="size-4" />}
            </span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium leading-tight" translate="no">{i.name}</span><span className="tabular text-xs text-muted">{formatBytes(i.size)}</span></span>
          </button>
        </li>
      ))}
    </ul>
  );
}
function Flows() {
  const mine = workflows.use();
  return (
    <ul className="h-full space-y-0.5 overflow-y-auto scroll-thin">
      {[...mine, ...BUILTIN_WORKFLOWS].slice(0, 20).map((f) => (
        <li key={f.id}>
          <Link href={`/workflows?run=${f.id}`} draggable={false} className="group flex items-center gap-2 rounded-xl p-1.5 transition hover:bg-surface">
            <span className="flex -space-x-2">{f.steps.slice(0, 3).map((x, i) => TOOL[x.toolId] && <ToolIcon key={i} t={TOOL[x.toolId]} size="sm" />)}</span>
            <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium" translate="no">{f.name}</span>
            <ArrowRight className="size-3.5 text-muted opacity-0 transition group-hover:opacity-100" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export const TINTS: Record<string, string> = { plain: "", yellow: "#e8b931", green: "#4f9a62", blue: "#3f86c4", pink: "#d0668f", orange: "#da7f35" };
/** Typing is kept in step with storage after a short pause, and right away when you leave the box. */
function Note({ w }: P) {
  const [v, setV] = useState(w.data.text ?? "");
  const mine = useRef(v);
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    // Changed somewhere else (another tab, undo): show that.
    if ((w.data.text ?? "") !== mine.current && !t.current) setV((mine.current = w.data.text ?? ""));
  }, [w.data.text]);
  const save = () => {
    clearTimeout(t.current);
    if (t.current) setData(w.id, { text: mine.current });
    t.current = undefined;
  };
  const last = useRef(save);
  last.current = save;
  useEffect(() => {
    const out = () => last.current();
    window.addEventListener("pagehide", out);
    return () => (window.removeEventListener("pagehide", out), out());
  }, []);
  return (
    <textarea
      value={v}
      onChange={(e) => {
        setV((mine.current = e.target.value));
        clearTimeout(t.current);
        t.current = setTimeout(save, 400);
      }}
      onBlur={save}
      maxLength={100000}
      aria-label={w.data.name || "Note"}
      placeholder="Write something down…"
      className="h-full w-full resize-none bg-transparent text-[15px] leading-relaxed outline-none scroll-thin placeholder:text-muted"
    />
  );
}

function Todos({ w }: P) {
  const list = w.data.todos ?? [];
  const [v, setV] = useState("");
  const set = (todos: typeof list) => setData(w.id, { todos });
  const done = list.filter((t) => t.done).length;
  return (
    <div className="flex h-full flex-col gap-2">
      <form onSubmit={(e) => {
        e.preventDefault();
        if (v.trim()) set([...list, { id: Math.random().toString(36).slice(2), text: v.trim().slice(0, 500), done: false }]);
        setV("");
      }} className="flex gap-1.5">
        <input value={v} onChange={(e) => setV(e.target.value)} aria-label="New to-do" placeholder="Add something to do" className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-sm outline-none focus:border-brand-400 placeholder:text-muted" />
        <button aria-label="Add" className="grid size-9 place-items-center rounded-xl bg-[var(--btn)] text-[var(--on-btn)] hover:brightness-110"><Plus className="size-4" /></button>
      </form>
      <ul className="min-h-0 flex-1 overflow-y-auto scroll-thin">
        <AnimatePresence initial={false}>
          {list.map((t) => (
            <motion.li key={t.id} layout="position" initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: dur.base, ease }} className="group flex items-start gap-1 rounded-xl hover:bg-surface">
              <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-2.5 p-1.5 text-sm">
                <input type="checkbox" checked={t.done} onChange={() => set(list.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x)))} className="peer sr-only" />
                <span className={cx("mt-px grid size-[18px] shrink-0 place-items-center rounded-md border-2 transition peer-focus-visible:ring-2 peer-focus-visible:ring-brand-400", t.done ? "border-brand-500 bg-brand-500 text-white" : "border-[var(--line-strong)]")}>{t.done && <Check className="size-3" strokeWidth={3.5} />}</span>
                <span className={cx("min-w-0 flex-1 break-words leading-snug transition-colors", t.done && "text-muted line-through")} translate="no">{t.text}</span>
              </label>
              <button onClick={() => set(list.filter((x) => x.id !== t.id))} aria-label={`Delete ${t.text}`} className="p-1.5 text-muted opacity-0 hover:text-[var(--bad)] focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-60"><X className="size-3.5" /></button>
            </motion.li>
          ))}
        </AnimatePresence>
        {!list.length && <li className="p-3 text-center text-[13px] text-muted">Nothing to do. Enjoy it.</li>}
      </ul>
      {done > 0 && <div className="flex items-center justify-between text-xs text-muted"><span className="tabular">{done} of {list.length} done</span><button onClick={() => set(list.filter((t) => !t.done))} className="hover:text-fg">Clear done</button></div>}
    </div>
  );
}

const two = (n: number) => String(n).padStart(2, "0");
const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${s >= 3600 ? `${Math.floor(s / 3600)}:` : ""}${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
};
function Timer({ w }: P) {
  const { ms = 1_500_000, left = ms, end } = w.data;
  const now = useNow(250) ?? 0;
  const togo = end ? (now ? end - now : left) : left;
  const start = (n: number, whole = n) => {
    // Sound is only allowed after a press, so unlock it now for the bell later.
    void import("@/apps/clock").then((m) => m.wake());
    setData(w.id, { ms: whole, left: n, end: Date.now() + n });
  };
  const C = 2 * Math.PI * 54;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-2.5">
      <div className="relative grid min-h-0 w-full flex-1 place-items-center">
        <svg viewBox="0 0 120 120" className="absolute inset-0 m-auto h-full max-h-44" aria-hidden>
          <circle cx="60" cy="60" r="54" fill="none" stroke="var(--line)" strokeWidth="6" />
          <circle cx="60" cy="60" r="54" fill="none" stroke="var(--color-brand-500)" strokeWidth="6" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(0, Math.min(1, togo / ms)))} transform="rotate(-90 60 60)" style={{ transition: "stroke-dashoffset .25s linear" }} />
        </svg>
        <span role="timer" className="tabular font-display text-2xl font-semibold">{togo <= 0 && !end ? "Done" : clock(togo)}</span>
      </div>
      <div className="flex items-center gap-1.5">
        <Button size="sm" variant="primary" onClick={() => (end ? setData(w.id, { end: null, left: Math.max(0, end - Date.now()) }) : start(left > 0 ? left : ms, ms))}>{end ? <><Pause className="size-3.5" /> Pause</> : <><Play className="size-3.5 fill-current" /> Start</>}</Button>
        <Button size="sm" variant="ghost" className="!px-2" aria-label="Reset the timer" onClick={() => setData(w.id, { end: null, left: ms })}><RotateCcw className="size-3.5" /></Button>
      </div>
      <div className="flex gap-1">
        {[5, 10, 25, 45].map((m) => <button key={m} onClick={() => setData(w.id, { ms: m * 60000, left: m * 60000, end: null })} aria-label={`${m} minutes`} className={cx("tabular rounded-lg px-2 py-1 text-xs font-medium", ms === m * 60000 ? "bg-brand-500/14 text-fg" : ghost)}>{m}m</button>)}
        <input type="number" min={1} max={1440} aria-label="Minutes" placeholder="min" value={[5, 10, 25, 45].includes(ms / 60000) ? "" : Math.round(ms / 60000)} onChange={(e) => +e.target.value >= 1 && setData(w.id, { ms: Math.min(1440, +e.target.value) * 60000, left: Math.min(1440, +e.target.value) * 60000, end: null })} className="w-12 rounded-lg border border-line bg-transparent px-1.5 text-center text-xs outline-none focus:border-brand-400" />
      </div>
    </div>
  );
}

const KEYS = ["C", "(", ")", "÷", "7", "8", "9", "×", "4", "5", "6", "−", "1", "2", "3", "+", "0", ".", "%", "="];
function Calc({ w }: P) {
  const x = w.data.expr ?? "";
  const [done, setDone] = useState("");
  const set = (expr: string) => (setDone(""), setData(w.id, { expr }));
  let live = "";
  try {
    if (/[^\d.,\s]/.test(x)) live = nice(sum(x));
  } catch {}
  const press = (k: string) => {
    if (k === "C") return set("");
    if (k === "=") {
      try {
        const v = sum(x);
        setDone(x);
        setData(w.id, { expr: String(v) });
      } catch (e) {
        setDone((e as Error).message);
      }
      return;
    }
    // A number typed straight after a result starts a new sum.
    set(done && /[\d.(]/.test(k) && x && !/[A-Z]/i.test(done) ? k : x + k);
  };
  return (
    <div className="flex h-full flex-col gap-2">
      <div className="rounded-2xl bg-surface px-3 py-2 text-right">
        <div className="tabular h-4 truncate text-xs text-muted" aria-live="polite">{done || (live && `= ${live}`)}</div>
        <div className="flex items-center gap-1">
          <input value={x} inputMode="decimal" aria-label="Sum" placeholder="0" onChange={(e) => set(e.target.value.replace(/[^\d.,+\-*/×÷−%^() e]/g, "").slice(0, 200))} onKeyDown={(e) => (e.key === "Enter" || e.key === "=" ? (e.preventDefault(), press("=")) : e.key === "Escape" && set(""))} className="tabular min-w-0 flex-1 bg-transparent text-right font-display text-2xl font-semibold outline-none placeholder:text-muted" />
          {x && <button onClick={() => set(x.slice(0, -1))} aria-label="Delete last" className={cx("rounded-lg p-1", ghost)}><Delete className="size-4" /></button>}
        </div>
      </div>
      <div className="grid min-h-0 flex-1 grid-cols-4 gap-1.5">
        {KEYS.map((k) => <button key={k} onClick={() => press(k)} aria-label={{ C: "Clear", "÷": "Divide", "×": "Times", "−": "Minus", "+": "Plus", "=": "Equals", "%": "Percent" }[k] ?? k} className={cx("tabular min-h-0 rounded-xl text-[15px] font-semibold transition active:scale-95", k === "=" ? "bg-[var(--btn)] text-[var(--on-btn)] hover:brightness-110" : /[\d.]/.test(k) ? "bg-surface hover:bg-[var(--line)]" : "text-brand-600 hover:bg-surface dark:text-brand-300")}>{k}</button>)}
      </div>
    </div>
  );
}

const ZONES: [string, string][] = [["", "Here"], ["Asia/Kolkata", "India"], ["Asia/Dubai", "Dubai"], ["Asia/Riyadh", "Riyadh"], ["Europe/London", "London"], ["Europe/Paris", "Paris"], ["America/New_York", "New York"], ["America/Chicago", "Chicago"], ["America/Los_Angeles", "Los Angeles"], ["America/Toronto", "Toronto"], ["Asia/Singapore", "Singapore"], ["Asia/Kuala_Lumpur", "Kuala Lumpur"], ["Asia/Tokyo", "Tokyo"], ["Australia/Sydney", "Sydney"]];
function Clock({ w, edit }: P) {
  const now = useNow(1000);
  const zone = ZONES.find(([z]) => z === w.data.zone) ?? ZONES[0];
  const p = useMemo(() => {
    const f = new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "numeric", second: "numeric", hour12: false, timeZone: zone[0] || undefined }).formatToParts(now ?? 0);
    const g = (t: string) => +(f.find((x) => x.type === t)?.value ?? 0);
    return { h: g("hour") % 24, m: g("minute"), s: g("second") };
  }, [now, zone]);
  if (!now) return null;
  const hand = (deg: number, len: number, wd: number, c = "currentColor") => <line x1="50" y1="50" x2="50" y2={50 - len} stroke={c} strokeWidth={wd} strokeLinecap="round" transform={`rotate(${deg} 50 50)`} />;
  return (
    <div className="flex h-full flex-col items-center justify-center gap-1.5">
      <svg viewBox="0 0 100 100" className="min-h-0 flex-1" role="img" aria-label={`${two(p.h)}:${two(p.m)}`}>
        <circle cx="50" cy="50" r="47" fill="var(--surface)" stroke="var(--line-strong)" />
        {[...Array(12)].map((_, i) => <line key={i} x1="50" x2="50" y1="7" y2={i % 3 ? 10 : 13} stroke="var(--muted)" strokeWidth={i % 3 ? 1 : 2} transform={`rotate(${i * 30} 50 50)`} />)}
        {hand((p.h % 12) * 30 + p.m / 2, 24, 4)}
        {hand(p.m * 6, 35, 3)}
        {hand(p.s * 6, 38, 1.2, "var(--color-brand-500)")}
        <circle cx="50" cy="50" r="2.6" fill="var(--color-brand-500)" />
      </svg>
      {edit ? <Select value={zone[0]} onChange={(z) => setData(w.id, { zone: z })} className="w-full">{ZONES.map(([z, n]) => <option key={z} value={z}>{n}</option>)}</Select> : <span className="tabular text-[13px] font-medium">{two(p.h)}:{two(p.m)} <span className="text-muted">{zone[1]}</span></span>}
    </div>
  );
}

function Month() {
  const now = useNow(60000);
  const [off, setOff] = useState(0);
  if (!now) return null;
  const t = new Date(now), first = new Date(t.getFullYear(), t.getMonth() + off, 1);
  const lead = (first.getDay() + 6) % 7, days = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  return (
    <div className="flex h-full flex-col">
      <div className="mb-1 flex items-center justify-between">
        <button onClick={() => setOff(0)} className="font-display text-[15px] font-semibold">{first.toLocaleDateString(dateLang(), { month: "long", year: "numeric" })}</button>
        <span className="flex">{([["‹", -1, "Previous month"], ["›", 1, "Next month"]] as const).map(([c, d, l]) => <button key={d} aria-label={l} onClick={() => setOff(off + d)} className={cx("grid size-7 place-items-center rounded-lg text-lg leading-none", ghost)}>{c}</button>)}</span>
      </div>
      <div className="tabular grid flex-1 auto-rows-fr grid-cols-7 place-items-center text-center text-[12.5px]">
        {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => <span key={i} className="text-[11px] font-medium text-muted">{d}</span>)}
        {[...Array(lead)].map((_, i) => <span key={`x${i}`} />)}
        {[...Array(days)].map((_, i) => <span key={i} aria-current={!off && i + 1 === t.getDate() ? "date" : undefined} className={cx("grid size-7 place-items-center rounded-full", !off && i + 1 === t.getDate() ? "bg-[var(--btn)] font-bold text-[var(--on-btn)]" : (lead + i) % 7 > 4 && "text-muted")}>{i + 1}</span>)}
      </div>
    </div>
  );
}

function Days({ w, edit }: P) {
  const now = useNow(60000);
  const { date, name } = w.data;
  const inp = "w-full rounded-xl border border-line bg-surface px-2.5 py-1.5 text-sm outline-none focus:border-brand-400";
  if (edit || !date) return (
    <div className="grid h-full content-center gap-1.5">
      <input className={inp} aria-label="What for" placeholder="Exams, a trip…" maxLength={80} value={name ?? ""} onChange={(e) => setData(w.id, { name: e.target.value })} />
      <input className={inp} type="date" aria-label="Date" value={date ?? ""} onChange={(e) => setData(w.id, { date: e.target.value || undefined })} />
    </div>
  );
  const t = new Date(now ?? 0), [y, m, d] = date.split("-").map(Number);
  const n = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(t.getFullYear(), t.getMonth(), t.getDate())) / 864e5);
  return (
    <div className="grid h-full place-content-center text-center">
      <div className="tabular font-grotesk text-5xl font-extrabold leading-none tracking-tight text-hue" style={hv("#c45a00")}>{now ? Math.abs(n) : ""}</div>
      <div className="mt-1.5 text-[13px] text-muted">{n === 0 ? "Today" : `day${Math.abs(n) === 1 ? "" : "s"} ${n > 0 ? "until" : "since"}`}</div>
      <div className="line-clamp-2 text-sm font-semibold">{name || new Date(y, m - 1, d).toLocaleDateString(dateLang(), { day: "numeric", month: "long" })}</div>
    </div>
  );
}

export function WidgetBody(p: P) {
  switch (p.w.type) {
    case "hello": return <Hello />;
    case "ask": return <Ask />;
    case "drop": return <Drop />;
    case "tools": return <Pinned {...p} />;
    case "kit": return <Kit {...p} />;
    case "recent": return <Recent />;
    case "shelf": return <Files />;
    case "flows": return <Flows />;
    case "note": return <Note {...p} />;
    case "todo": return <Todos {...p} />;
    case "timer": return <Timer {...p} />;
    case "calc": return <Calc {...p} />;
    case "clock": return <Clock {...p} />;
    case "month": return <Month />;
    case "days": return <Days {...p} />;
  }
}
export const openAll = (t: Widget["type"]) => (t === "shelf" ? () => openShelf(true) : null);
