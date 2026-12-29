"use client";
// Stopwatch, countdown, focus timer and world clock. They keep counting from real time, so a sleeping tab never drifts.

import { AnimatePresence, motion } from "motion/react";
import { Bell, Check, Copy, Flag, Maximize2, Moon, Pause, Play, Plus, RotateCcw, Search, SkipForward, Sun, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { typing } from "@/components/stage";
import { Button, Input, Label, NumberField, Segmented, Toggle, cx } from "@/components/ui";
import { dur, ease } from "@/lib/motion";
import { Panel, uid, usePersist } from "./kit";

const two = (n: number) => String(Math.floor(n)).padStart(2, "0");
export const clockText = (ms: number, cs = false) => {
  const s = Math.max(0, ms) / 1000, h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return `${h ? `${h}:` : ""}${two(m)}:${two(s % 60)}${cs ? `.${two((s * 100) % 100)}` : ""}`;
};

/** Re-renders while `on`; the time itself always comes from the clock. */
function useTick(on: boolean, every = 0) {
  const [, set] = useState(0);
  useEffect(() => {
    if (!on) return;
    let id = 0;
    if (every) { id = window.setInterval(() => set((n) => n + 1), every); return () => clearInterval(id); }
    const f = () => { set((n) => n + 1); id = requestAnimationFrame(f); };
    id = requestAnimationFrame(f);
    return () => cancelAnimationFrame(id);
  }, [on, every]);
}

let ac: AudioContext | null = null;
export const wake = () => { ac ??= new AudioContext(); void ac.resume(); };
/** Three soft bell notes, made here so no sound file is needed. */
export function chime(times = 1) {
  wake();
  const c = ac!;
  for (let k = 0; k < times; k++) [659.25, 830.6, 987.77].forEach((f, i) => {
    const t = c.currentTime + k * 1.5 + i * 0.22;
    for (const [m, v] of [[1, 0.22], [2.76, 0.05]] as const) {
      const o = c.createOscillator(), g = c.createGain();
      o.frequency.value = f * m;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(v, t + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.3);
      o.connect(g).connect(c.destination);
      o.start(t);
      o.stop(t + 1.4);
    }
  });
}
/** Keep the screen on while a timer runs, where the device allows it. */
function useAwake(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let l: WakeLockSentinel | null = null, dead = false;
    const get = () => document.visibilityState === "visible" && navigator.wakeLock.request("screen").then((x) => (dead ? void x.release() : (l = x))).catch(() => null);
    void get();
    document.addEventListener("visibilitychange", get);
    return () => { dead = true; document.removeEventListener("visibilitychange", get); void l?.release(); };
  }, [on]);
}
function useTitle(t: string | null) {
  useEffect(() => {
    if (!t) return;
    const old = document.title;
    document.title = t;
    return () => { document.title = old; };
  }, [t]);
}
function useKeys(map: Record<string, () => void>) {
  const r = useRef(map);
  r.current = map;
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      const h = r.current[e.key === " " ? "Space" : e.key.toLowerCase()];
      if (!h) return;
      e.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur();
      h();
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  }, []);
}

function Dial({ frac, color, children, className, ticks }: { frac: number; color: string; children: React.ReactNode; className?: string; ticks?: boolean }) {
  const R = 140, C = 2 * Math.PI * R, f = Math.min(1, Math.max(0, frac));
  return (
    <div className={cx("relative mx-auto aspect-square w-full max-w-[400px]", className)}>
      <svg viewBox="0 0 320 320" className="size-full">
        {ticks && Array.from({ length: 60 }, (_, i) => <line key={i} x1="160" x2="160" y1="4" y2={i % 5 ? 9 : 13} stroke="var(--line-strong)" strokeWidth={i % 5 ? 1.2 : 2} transform={`rotate(${i * 6} 160 160)`} />)}
        <circle cx="160" cy="160" r={R} fill="none" stroke="var(--surface)" strokeWidth="13" />
        <circle cx="160" cy="160" r={R} fill="none" stroke={color} strokeWidth="13" strokeLinecap="round" strokeDasharray={C} strokeDashoffset={C * (1 - f)} transform="rotate(-90 160 160)" opacity={f > 0.001 ? 1 : 0} />
      </svg>
      <div className="absolute inset-0 grid place-content-center justify-items-center text-center">{children}</div>
    </div>
  );
}
const Keys = ({ items }: { items: [string, string][] }) => (
  <p className="hidden flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted sm:flex">
    {items.map(([k, v]) => (
      <span key={k}><kbd className="rounded-md border border-line bg-surface px-1.5 py-0.5 font-mono text-[11px]">{k}</kbd> {v}</span>
    ))}
  </p>
);
const full = (el: HTMLElement | null) => void (document.fullscreenElement ? document.exitFullscreen() : el?.requestFullscreen?.().catch(() => null));

/* ======================= stopwatch ======================= */
type Watch = { t0: number | null; acc: number; laps: number[] };
export function Stopwatch() {
  const [w, setW] = usePersist<Watch>("stopwatch", { t0: null, acc: 0, laps: [] });
  const box = useRef<HTMLDivElement>(null);
  const on = w.t0 !== null;
  useTick(on);
  useAwake(on);
  const now = w.acc + (w.t0 ? Date.now() - w.t0 : 0);
  const split = now - (w.laps.at(-1) ?? 0);
  const toggle = () => setW((x) => (x.t0 ? { ...x, acc: x.acc + Date.now() - x.t0, t0: null } : { ...x, t0: Date.now() }));
  const lap = () => setW((x) => (x.t0 ? { ...x, laps: [...x.laps, x.acc + Date.now() - x.t0] } : x));
  const reset = () => setW({ t0: null, acc: 0, laps: [] });
  useKeys({ Space: toggle, l: lap, r: reset });
  useTitle(on ? `${clockText(now)} · Stopwatch` : null);
  const each = w.laps.map((t, i) => t - (w.laps[i - 1] ?? 0)), best = Math.min(...each), worst = Math.max(...each), avg = each.reduce((a, b) => a + b, 0) / (each.length || 1);
  const csv = () => { void navigator.clipboard.writeText(["Lap\tLap time\tTotal", ...each.map((e, i) => `${i + 1}\t${clockText(e, true)}\t${clockText(w.laps[i], true)}`)].join("\n")); toast.success("Laps copied. Paste them into a sheet"); };
  const [a, b] = clockText(now, true).split(".");
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div ref={box} className="glass relative grid content-center gap-6 rounded-3xl p-6 sm:p-8">
        <button aria-label="Full screen" onClick={() => full(box.current)} className="absolute right-4 top-4 grid size-9 place-items-center rounded-lg text-muted hover:bg-surface"><Maximize2 className="size-4" /></button>
        <Dial frac={(split % 60000) / 60000} color="var(--color-brand-500)" ticks>
          <div className="font-display tabular text-[clamp(2.6rem,12vw,4.2rem)] font-semibold leading-none tracking-tight">{a}<span className="text-[0.5em] text-muted">.{b}</span></div>
          <div className="mt-2 h-5 tabular text-sm text-muted">{w.laps.length ? `Lap ${w.laps.length + 1}  ${clockText(split, true)}` : on ? "Running" : now ? "Paused" : "Ready"}</div>
        </Dial>
        <div className="flex justify-center gap-2.5">
          <Button variant="soft" size="lg" onClick={on ? lap : reset} disabled={!now} className="w-28">{on ? <><Flag className="size-4" /> Lap</> : <><RotateCcw className="size-4" /> Reset</>}</Button>
          <Button variant="primary" size="lg" onClick={toggle} className="w-36">{on ? <><Pause className="size-4" /> Pause</> : <><Play className="size-4" /> {now ? "Resume" : "Start"}</>}</Button>
        </div>
        <Keys items={[["Space", "start or pause"], ["L", "lap"], ["R", "reset"]]} />
      </div>
      <Panel title={each.length ? `${each.length} ${each.length > 1 ? "laps" : "lap"}` : "Laps"} action={each.length > 0 && <Button size="sm" variant="soft" onClick={csv}><Copy className="size-3.5" /> Copy</Button>}>
        {!each.length ? (
          <div className="grid min-h-60 place-content-center justify-items-center gap-2 text-center text-muted"><Flag className="size-8 opacity-50" /><p className="max-w-60 text-sm">Press Lap while the clock runs. Your best and slowest laps are marked here.</p></div>
        ) : (
          <>
            <div className="mb-3 grid grid-cols-3 gap-2">{[["Best", best, "var(--ok)"], ["Average", avg, ""], ["Slowest", worst, "var(--bad)"]].map(([l, v, c]) => <div key={l as string} className="rounded-xl bg-surface p-3"><div className="text-xs text-muted">{l}</div><div className="tabular mt-0.5 font-semibold" style={{ color: each.length > 1 ? (c as string) || undefined : undefined }}>{clockText(v as number, true)}</div></div>)}</div>
            <ol className="max-h-[380px] space-y-1 overflow-y-auto pr-1">
              <AnimatePresence initial={false}>
                {each.map((e, i) => ({ e, i })).reverse().map(({ e, i }) => (
                  <motion.li key={i} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.fast, ease }} className="relative overflow-hidden rounded-lg px-3 py-2 tabular text-sm">
                    <span className="absolute inset-y-0 left-0 rounded-lg" style={{ width: `${(e / worst) * 100}%`, background: each.length > 1 && e === best ? "color-mix(in srgb, var(--ok) 20%, transparent)" : each.length > 1 && e === worst ? "color-mix(in srgb, var(--bad) 16%, transparent)" : "var(--surface)" }} />
                    <span className="relative flex justify-between"><span className="text-muted">Lap {i + 1}</span><b className="font-semibold">{clockText(e, true)}</b><span className="text-muted">{clockText(w.laps[i], true)}</span></span>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ol>
          </>
        )}
      </Panel>
    </div>
  );
}

/* ======================= countdown ======================= */
type Count = { id: string; name: string; ms: number; left: number; end: number | null; rung?: boolean };
const HUES = ["#2f9e6b", "#e07a1f", "#3d7fb8", "#c93a63", "#7a52c7", "#a87a08"];
const QUICK: [number, string][] = [[1, "1 min"], [3, "3 min"], [5, "5 min"], [10, "10 min"], [15, "15 min"], [25, "25 min"], [45, "45 min"], [60, "1 hour"], [180, "3 hours"]];
export function Countdown() {
  const [list, setList] = usePersist<Count[]>("countdown", []);
  const [snd, setSnd] = usePersist("countdown.sound", true);
  const [h, setH] = useState(0), [m, setM] = useState(10), [s, setS] = useState(0), [name, setName] = useState("");
  const running = list.some((x) => x.end);
  useTick(running, 100);
  useAwake(running);
  const left = (c: Count) => (c.end ? c.end - Date.now() : c.left);
  const upd = useCallback((id: string, f: (c: Count) => Count) => setList((l) => l.map((c) => (c.id === id ? f(c) : c))), [setList]);
  const add = (ms: number, label = "") => {
    if (ms < 1000) return void toast.error("Set a time first");
    wake();
    if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
    setList((l) => [{ id: uid(), name: label || name.trim() || "Timer", ms, left: ms, end: Date.now() + ms }, ...l]);
    setName("");
  };
  useEffect(() => {
    if (!running) return;
    const f = () => list.forEach((c) => {
      if (!c.end || c.end > Date.now()) return;
      upd(c.id, (x) => ({ ...x, end: null, left: 0, rung: true }));
      if (snd) chime(3);
      toast.success(`${c.name} is done`, { duration: 12000 });
      if ("Notification" in window && Notification.permission === "granted") try { new Notification(`${c.name} is done`); } catch {}
    });
    f();
    const id = setInterval(f, 250);
    return () => clearInterval(id);
  }, [list, running, snd, upd]);
  const first = list.filter((c) => c.end).sort((a, b) => a.end! - b.end!)[0];
  useTitle(first ? `${clockText(left(first) + 999)} · ${first.name}` : null);
  const step = (v: number, set: (n: number) => void, max: number, label: string) => (
    <label className="grid flex-1 justify-items-center gap-1.5">
      <input inputMode="numeric" aria-label={label} value={two(v)} onFocus={(e) => e.target.select()} onChange={(e) => set(Math.min(max, Number(e.target.value.replace(/\D/g, "").slice(-2)) || 0))} onKeyDown={(e) => { if (e.key === "ArrowUp") set(v >= max ? 0 : v + 1); if (e.key === "ArrowDown") set(v ? v - 1 : max); if (e.key === "Enter") add((h * 3600 + m * 60 + s) * 1000); }} className="tabular h-20 w-full rounded-2xl border border-line bg-surface text-center font-display text-4xl font-semibold outline-none focus:border-brand-500" />
      <span className="text-xs text-muted">{label}</span>
    </label>
  );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <div className="glass space-y-5 self-start rounded-3xl p-5">
        <div className="flex gap-2">{step(h, setH, 99, "Hours")}{step(m, setM, 59, "Minutes")}{step(s, setS, 59, "Seconds")}</div>
        <div><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Tea, exam, workout…" /></div>
        <Button variant="primary" size="lg" className="w-full" onClick={() => add((h * 3600 + m * 60 + s) * 1000)}><Play className="size-4" /> Start timer</Button>
        <div><Label>Quick start</Label><div className="grid grid-cols-3 gap-2">{QUICK.map(([k, l]) => <button key={k} onClick={() => add(k * 60000, l)} className="h-10 rounded-xl border border-line bg-surface text-sm font-medium hover:bg-[var(--line)]">{l}</button>)}</div></div>
        <Toggle checked={snd} onChange={(v) => (setSnd(v), v && chime())} label="Ring when done" hint="Keep this tab open. The sound plays even if you're in another tab." />
      </div>
      <div className="grid content-start gap-4 sm:grid-cols-2">
        {!list.length && <div className="col-span-full grid min-h-80 place-content-center justify-items-center gap-2 rounded-3xl border border-dashed border-[var(--line-strong)] p-6 text-center text-muted"><Bell className="size-8 opacity-50" /><p className="text-sm">Start one timer or many. They all run side by side.</p></div>}
        <AnimatePresence mode="popLayout" initial={false}>
          {list.map((c) => {
            const l = left(c), done = l <= 0, hue = done ? "var(--bad)" : HUES[parseInt(c.id, 36) % HUES.length];
            return (
              <motion.div layout key={c.id} initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.94 }} transition={{ duration: dur.base, ease }} className={cx("glass relative rounded-3xl p-5", list.length === 1 && "sm:col-span-2")}>
                <button aria-label={`Remove ${c.name}`} onClick={() => setList((x) => x.filter((y) => y.id !== c.id))} className="absolute right-3 top-3 z-10 grid size-8 place-items-center rounded-lg text-muted hover:bg-surface"><X className="size-4" /></button>
                <Dial frac={l / c.ms} color={hue} className={list.length === 1 ? "max-w-[340px]" : "max-w-[230px]"}>
                  <input aria-label="Timer name" value={c.name} onChange={(e) => upd(c.id, (x) => ({ ...x, name: e.target.value }))} className="mb-1 w-32 bg-transparent text-center text-sm font-medium text-muted outline-none" />
                  <div className={cx("tabular font-display font-semibold leading-none", list.length === 1 ? "text-6xl" : "text-4xl", done && "animate-pulse")}>{done ? "Done" : clockText(l + 999)}</div>
                  <div className="mt-2 text-xs text-muted">{c.end ? `Ends ${new Date(c.end).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}` : done ? clockText(c.ms) : "Paused"}</div>
                </Dial>
                <div className="mt-4 flex justify-center gap-2">
                  {!done && <Button variant="primary" size="sm" onClick={() => upd(c.id, (x) => (x.end ? { ...x, left: x.end - Date.now(), end: null } : { ...x, end: Date.now() + x.left }))}>{c.end ? <><Pause className="size-3.5" /> Pause</> : <><Play className="size-3.5" /> Resume</>}</Button>}
                  <Button variant="soft" size="sm" onClick={() => upd(c.id, (x) => ({ ...x, rung: false, left: x.ms, end: Date.now() + x.ms }))}><RotateCcw className="size-3.5" /> Again</Button>
                  <Button variant="soft" size="sm" onClick={() => upd(c.id, (x) => { const t = Math.max(0, left(x)) + 60000; return { ...x, ms: Math.max(x.ms, t), left: t, end: x.end || done ? Date.now() + t : null }; })}>+1 min</Button>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}

/* ======================= focus timer ======================= */
type Phase = "focus" | "short" | "long";
type Task = { id: string; t: string; done: boolean; n: number };
type Pom = { phase: Phase; end: number | null; left: number; round: number };
const PH: Record<Phase, { n: string; c: string; line: string }> = { focus: { n: "Focus", c: "#d4552f", line: "One thing at a time." }, short: { n: "Short break", c: "#2f9e6b", line: "Look away from the screen. Stretch." }, long: { n: "Long break", c: "#3d7fb8", line: "Well earned. Take a walk or some water." } };
const day = (d = new Date()) => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
export function Pomodoro() {
  const [cfg, setCfg] = usePersist("pomodoro.cfg", { focus: 25, short: 5, long: 15, every: 4, auto: true, sound: true, goal: 8 });
  const [p, setP] = usePersist<Pom>("pomodoro", { phase: "focus", end: null, left: 25 * 60000, round: 1 });
  const [log, setLog] = usePersist<Record<string, number>>("pomodoro.log", {});
  const [tasks, setTasks] = usePersist<Task[]>("pomodoro.tasks", []);
  const [cur, setCur] = usePersist<string | null>("pomodoro.cur", null);
  const [add, setAdd] = useState("");
  useTick(!!p.end, 250);
  useAwake(!!p.end);
  const total = cfg[p.phase] * 60000, left = p.end ? p.end - Date.now() : Math.min(p.left, total);
  const go = useCallback((phase: Phase, round: number, start: boolean) => setP({ phase, round, left: cfg[phase] * 60000, end: start ? Date.now() + cfg[phase] * 60000 : null }), [cfg, setP]);
  const next = useCallback((finished: boolean) => {
    if (p.phase === "focus") {
      if (finished) {
        const mins = cfg.focus;
        setLog((l) => ({ ...l, [day()]: (l[day()] ?? 0) + mins }));
        setTasks((t) => t.map((x) => (x.id === cur ? { ...x, n: x.n + 1 } : x)));
      }
      go(p.round % cfg.every === 0 ? "long" : "short", p.round, cfg.auto);
    } else go("focus", p.round + 1, cfg.auto);
    if (finished) {
      if (cfg.sound) chime(2);
      const msg = p.phase === "focus" ? "Focus done. Time for a break" : "Break over. Back to it";
      toast.success(msg, { duration: 8000 });
      if ("Notification" in window && Notification.permission === "granted") try { new Notification(msg); } catch {}
    }
  }, [cfg, cur, go, p.phase, p.round, setLog, setTasks]);
  useEffect(() => {
    if (!p.end) return;
    const id = setTimeout(() => next(true), Math.max(0, p.end - Date.now()));
    return () => clearTimeout(id);
  }, [p.end, next]);
  const toggle = () => {
    wake();
    if ("Notification" in window && Notification.permission === "default") void Notification.requestPermission();
    setP((x) => (x.end ? { ...x, left: x.end - Date.now(), end: null } : { ...x, end: Date.now() + Math.min(x.left, total) }));
  };
  useKeys({ Space: toggle, s: () => next(false), r: () => go(p.phase, p.round, false) });
  useTitle(p.end ? `${clockText(left + 999)} · ${PH[p.phase].n}` : null);
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return { k: day(d), n: d.toLocaleDateString("en", { weekday: "short" }), v: log[day(d)] ?? 0 }; }), max = Math.max(60, ...week.map((x) => x.v)), today = log[day()] ?? 0, hue = PH[p.phase].c;
  const set = (k: keyof typeof cfg, v: number) => { setCfg({ ...cfg, [k]: v }); if (k === p.phase && !p.end) setP({ ...p, left: v * 60000 }); };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <div className="glass grid gap-5 rounded-3xl p-5 sm:p-7" style={{ background: `radial-gradient(120% 90% at 50% 0%, color-mix(in srgb, ${hue} 13%, var(--card)), var(--card))` }}>
          <Segmented value={p.phase} onChange={(v) => go(v, p.round, false)} options={(Object.keys(PH) as Phase[]).map((k) => ({ value: k, label: PH[k].n }))} />
          <Dial frac={left / total} color={hue}>
            <div className="tabular font-display text-[clamp(3.4rem,15vw,5.2rem)] font-semibold leading-none tracking-tight">{clockText(left + (p.end ? 999 : 0))}</div>
            <div className="mt-3 max-w-52 text-sm text-muted">{p.phase === "focus" ? tasks.find((t) => t.id === cur)?.t ?? PH.focus.line : PH[p.phase].line}</div>
            <div className="mt-3 flex gap-1.5" aria-label={`Round ${p.round}`}>{Array.from({ length: cfg.every }, (_, i) => { const at = (p.round - 1) % cfg.every; return <i key={i} className="size-2.5 rounded-full" style={{ background: i < at || (i === at && p.phase !== "focus") ? hue : "var(--line-strong)", outline: i === at && p.phase === "focus" ? `2px solid ${hue}` : undefined, outlineOffset: 1 }} />; })}</div>
          </Dial>
          <div className="flex justify-center gap-2.5">
            <Button variant="soft" size="lg" aria-label="Start this part again" onClick={() => go(p.phase, p.round, false)}><RotateCcw className="size-4" /></Button>
            <Button variant="primary" size="lg" className="w-40" onClick={toggle}>{p.end ? <><Pause className="size-4" /> Pause</> : <><Play className="size-4" /> {left < total ? "Resume" : "Start"}</>}</Button>
            <Button variant="soft" size="lg" aria-label="Skip" onClick={() => next(false)}><SkipForward className="size-4" /></Button>
          </div>
          <Keys items={[["Space", "start or pause"], ["S", "skip"], ["R", "again"]]} />
        </div>
      </div>
      <div className="space-y-4">
        <Panel title="What are you working on?">
          <form onSubmit={(e) => { e.preventDefault(); if (!add.trim()) return; const id = uid(); setTasks([...tasks, { id, t: add.trim(), done: false, n: 0 }]); if (!cur) setCur(id); setAdd(""); }} className="mb-3 flex gap-2"><Input value={add} onChange={(e) => setAdd(e.target.value)} placeholder="Add a task" aria-label="New task" /><Button variant="soft" type="submit" aria-label="Add task"><Plus className="size-4" /></Button></form>
          {!tasks.length && <p className="text-sm text-muted">Add a task and tap it. Each focus round is counted against it.</p>}
          <ul className="max-h-56 space-y-1 overflow-y-auto">
            {tasks.map((t) => (
              <li key={t.id} className={cx("group flex items-center gap-2.5 rounded-xl px-2.5 py-2", cur === t.id ? "bg-surface ring-1 ring-[var(--line-strong)]" : "hover:bg-surface")}>
                <button aria-label={t.done ? "Mark as not done" : "Mark as done"} onClick={() => { setTasks(tasks.map((x) => (x.id === t.id ? { ...x, done: !x.done } : x))); if (cur === t.id) setCur(null); }} className={cx("grid size-5 shrink-0 place-items-center rounded-md border", t.done ? "border-brand-500 bg-brand-500 text-white" : "border-[var(--line-strong)]")}>{t.done && <Check className="size-3.5" />}</button>
                <button onClick={() => setCur(t.id)} className={cx("min-w-0 flex-1 truncate text-left text-sm", t.done && "text-muted line-through")}>{t.t}</button>
                {t.n > 0 && <span className="tabular rounded-md bg-surface px-1.5 text-xs font-semibold" title="Focus rounds">{t.n}×</span>}
                <button aria-label={`Delete ${t.t}`} onClick={() => { setTasks(tasks.filter((x) => x.id !== t.id)); if (cur === t.id) setCur(null); }} className="text-muted opacity-60 hover:opacity-100"><Trash2 className="size-3.5" /></button>
              </li>
            ))}
          </ul>
        </Panel>
        <Panel title={`Today: ${Math.floor(today / 60) ? `${Math.floor(today / 60)} h ` : ""}${today % 60} min`}>
          <div className="flex h-32 items-end gap-2">
            {week.map((d, i) => (
              <div key={d.k} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5" title={`${d.v} minutes`}>
                {d.v > 0 && <span className="tabular text-[11px] text-muted">{d.v}</span>}
                <motion.i className="block w-full max-w-7 rounded-t-[4px]" style={{ background: i === 6 ? hue : "var(--line-strong)" }} initial={{ height: 0 }} animate={{ height: `${Math.max(3, (d.v / max) * 70)}%` }} transition={{ duration: dur.slow, ease }} />
                <span className="text-[11px] text-muted">{d.n}</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Lengths">
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Focus" suffix="min" min={1} max={180} value={cfg.focus} onChange={(v) => set("focus", Math.max(1, v))} />
            <NumberField label="Short break" suffix="min" min={1} max={60} value={cfg.short} onChange={(v) => set("short", Math.max(1, v))} />
            <NumberField label="Long break" suffix="min" min={1} max={120} value={cfg.long} onChange={(v) => set("long", Math.max(1, v))} />
            <NumberField label="Long break after" suffix="rounds" min={2} max={10} value={cfg.every} onChange={(v) => set("every", Math.min(10, Math.max(2, v)))} />
          </div>
          <div className="mt-4 space-y-3"><Toggle checked={cfg.auto} onChange={(v) => setCfg({ ...cfg, auto: v })} label="Start the next part by itself" /><Toggle checked={cfg.sound} onChange={(v) => { setCfg({ ...cfg, sound: v }); if (v) chime(); }} label="Bell at the end" /></div>
        </Panel>
      </div>
    </div>
  );
}

/* ======================= world clock ======================= */
const NICE: Record<string, string> = { "Asia/Calcutta": "India (Chennai, Delhi, Mumbai)", "Asia/Kolkata": "India (Chennai, Delhi, Mumbai)", "America/New_York": "New York", "America/Los_Angeles": "Los Angeles, San Francisco", "Europe/London": "London", "Asia/Dubai": "Dubai", "Asia/Singapore": "Singapore", "Australia/Sydney": "Sydney", "Asia/Tokyo": "Tokyo", "America/Chicago": "Chicago", "America/Toronto": "Toronto", "Europe/Berlin": "Berlin", "Asia/Katmandu": "Kathmandu", "Asia/Saigon": "Ho Chi Minh City", "Asia/Rangoon": "Yangon", "Europe/Kiev": "Kyiv" };
const cityOf = (z: string) => (NICE[z] ?? z.split("/").pop()!.replace(/_/g, " ")).split(" (")[0].split(",")[0];
const parts = (z: string, d: Date) => Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: z, hour: "2-digit", minute: "2-digit", second: "2-digit", weekday: "short", day: "numeric", month: "short", year: "numeric", hourCycle: "h23" }).formatToParts(d).map((p) => [p.type, p.value]));
const offset = (z: string, d: Date) => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: z, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric", hourCycle: "h23" }).formatToParts(d).map((x) => [x.type, x.value])); return Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(+d / 1000) * 1000) / 60000); };
const gap = (m: number) => { const a = Math.abs(m), h = Math.floor(a / 60), r = a % 60; return m === 0 ? "Same time" : `${h ? `${h} h ` : ""}${r ? `${r} min ` : ""}${m > 0 ? "ahead" : "behind"}`; };

function Face({ h, m, s, dark }: { h: number; m: number; s: number; dark: boolean }) {
  const hand = (a: number, l: number, w: number, c: string) => <line x1="50" y1="50" x2="50" y2={50 - l} stroke={c} strokeWidth={w} strokeLinecap="round" transform={`rotate(${a} 50 50)`} />;
  const ink = dark ? "#f3f7f3" : "#16241b";
  return (
    <svg viewBox="0 0 100 100" className="size-24 shrink-0" aria-hidden>
      <circle cx="50" cy="50" r="47" fill={dark ? "#1f3040" : "#fffaf0"} stroke={dark ? "#3a5168" : "#e8dcc0"} strokeWidth="2" />
      {Array.from({ length: 12 }, (_, i) => <line key={i} x1="50" x2="50" y1="7" y2={i % 3 ? 10 : 13} stroke={ink} strokeOpacity={i % 3 ? 0.4 : 0.9} strokeWidth={i % 3 ? 1.2 : 2.2} transform={`rotate(${i * 30} 50 50)`} />)}
      {hand((h % 12) * 30 + m / 2, 24, 4, ink)}
      {hand(m * 6 + s / 10, 35, 2.8, ink)}
      {hand(s * 6, 38, 1.2, "#e07a1f")}
      <circle cx="50" cy="50" r="3" fill="#e07a1f" />
    </svg>
  );
}
export function WorldClock() {
  const [zones, setZones] = usePersist<string[]>("worldclock", ["Asia/Kolkata", "Europe/London", "America/New_York", "Asia/Singapore", "Asia/Dubai", "Australia/Sydney"]);
  const [h24, setH24] = usePersist("worldclock.24", false);
  const [shift, setShift] = useState(0);
  const [q, setQ] = useState("");
  const [me, setMe] = useState<string | null>(null);
  useEffect(() => { setMe(Intl.DateTimeFormat().resolvedOptions().timeZone); }, []);
  useTick(true, 1000);
  const all = useMemo(() => { const a = (Intl as unknown as { supportedValuesOf?: (k: string) => string[] }).supportedValuesOf?.("timeZone") ?? Object.keys(NICE); return [...new Set([...a, "UTC"])]; }, []);
  if (!me) return <div className="skeleton h-96 rounded-3xl" />;
  const now = new Date(Date.now() + shift * 60000), mine = offset(me, now), hits = q.trim() ? all.filter((z) => `${z} ${NICE[z] ?? ""} ${new Intl.DateTimeFormat("en", { timeZone: z, timeZoneName: "long" }).formatToParts(now).find((p) => p.type === "timeZoneName")?.value}`.toLowerCase().replace(/_/g, " ").includes(q.toLowerCase().trim())).slice(0, 8) : [];
  const fmt = (z: string) => new Intl.DateTimeFormat("en", { timeZone: z, hour: "numeric", minute: "2-digit", hourCycle: h24 ? "h23" : "h12" }).format(now);
  const share = () => { void navigator.clipboard.writeText(zones.map((z) => `${cityOf(z)}: ${fmt(z)}, ${parts(z, now).weekday} ${parts(z, now).day} ${parts(z, now).month}`).join("\n")); toast.success("Times copied"); };
  return (
    <div className="space-y-4">
      <div className="glass grid gap-4 rounded-3xl p-5 md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-3 size-4 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Add a city or country time, such as Paris or Pacific" className="!pl-9" aria-label="Add a city" />
          {hits.length > 0 && <ul className="absolute inset-x-0 top-12 z-20 overflow-hidden rounded-xl border border-line bg-[var(--raise)] shadow-xl">{hits.map((z) => <li key={z}><button onClick={() => { setZones([...new Set([...zones, z])]); setQ(""); }} className="flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm hover:bg-surface"><span>{NICE[z] ?? z.replace(/_/g, " ").replace("/", " · ")}</span><span className="tabular text-muted">{fmt(z)}</span></button></li>)}</ul>}
        </div>
        <div className="flex gap-2"><Segmented value={h24 ? "24" : "12"} onChange={(v) => setH24(v === "24")} options={[{ value: "12", label: "12\u00a0h" }, { value: "24", label: "24\u00a0h" }]} /><Button variant="soft" onClick={share}><Copy className="size-4" /> Copy times</Button></div>
        <div className="md:col-span-2">
          <div className="mb-1.5 flex justify-between text-sm"><span className="font-medium">Plan a call</span><button onClick={() => setShift(0)} className={cx("tabular", shift ? "font-semibold text-brand-600 underline-offset-2 hover:underline dark:text-brand-300" : "text-muted")}>{shift ? `${gap(shift).replace("ahead", "from now").replace("behind", "ago")} · back to now` : "Now"}</button></div>
          <input type="range" min={-720} max={1440} step={15} value={shift} onChange={(e) => setShift(Number(e.target.value))} aria-label="Move time" className="w-full accent-brand-500" />
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <AnimatePresence mode="popLayout" initial={false}>
          {zones.map((z) => {
            const p = parts(z, now), h = +p.hour, night = h < 6 || h >= 18, work = h >= 9 && h < 18 && !["Sat", "Sun"].includes(p.weekday), diff = offset(z, now) - mine, away = h < 7 || h >= 22;
            return (
              <motion.div layout key={z} initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }} transition={{ duration: dur.base, ease }} className="glass relative flex items-center gap-4 overflow-hidden rounded-3xl p-5">
                <Face h={h} m={+p.minute} s={+p.second} dark={night} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 text-sm font-semibold">{night ? <Moon className="size-3.5 shrink-0 text-[#5c7fb0]" /> : <Sun className="size-3.5 shrink-0 text-[#d98a12]" />}<span className="truncate" title={z}>{cityOf(z)}</span></div>
                  <div className="tabular mt-0.5 whitespace-nowrap font-display text-3xl font-semibold leading-tight">{fmt(z).replace(/\s?[AP]M/, "")}<span className="text-base text-muted">{/[AP]M/.exec(fmt(z))?.[0] && ` ${/[AP]M/.exec(fmt(z))![0]}`}</span></div>
                  <div className="text-xs text-muted">{p.weekday} {p.day} {p.month} · {gap(diff)}</div>
                  <div className="mt-2 inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold" style={{ background: `color-mix(in srgb, ${work ? "var(--ok)" : away ? "var(--bad)" : "var(--warn)"} 14%, transparent)`, color: work ? "var(--ok)" : away ? "var(--bad)" : "var(--warn)" }}>{work ? "Work hours" : away ? "Probably asleep" : "Free time"}</div>
                </div>
                <button aria-label={`Remove ${cityOf(z)}`} onClick={() => setZones(zones.filter((x) => x !== z))} className="absolute right-2 top-2 grid size-8 place-items-center rounded-lg text-muted opacity-60 hover:bg-surface hover:opacity-100"><X className="size-3.5" /></button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
