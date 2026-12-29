"use client";

// Subjects, notes and cards. Kept in this browser (IndexedDB) and nowhere else.
import { useSyncExternalStore } from "react";
import { toast } from "@/lib/toast";
import { persisted } from "@/lib/store";
import type { Draft, Kind } from "./make";
import { DAY, dayKey, dayStart, fresh, rate, type Memory, type Rate } from "./srs";

export const uid = () => Math.random().toString(36).slice(2, 10);
export type Note = { id: string; title: string; at: number; lines: string[]; read?: boolean };
/** `src`: the note and the exact line it was made from. `made`: written by Kitnuvo and not yet checked by a person. */
export type Card = { id: string; q: string; a: string; about?: string; kind: Kind; src?: { note: string; line: string }; made?: "rules" | "ai"; at: number; off?: boolean; m: Memory };
export type Subject = { id: string; name: string; color: string; exam?: string; notes: Note[]; cards: Card[]; at: number; sample?: boolean; quizzes?: { at: number; right: number; n: number }[] };
export type DayLog = { cards: number; right: number; min: number; quiz?: number };

export const COLORS = ["#2f7d5b", "#2f6fdb", "#c2571a", "#8a4fd3", "#c23b68", "#0f7f8c", "#96700b", "#5b6472"];
/** What was done each day, for streaks and progress. */
export const log = persisted<Record<string, DayLog>>("tv.study.log", {});
export const prefs = persisted<{ fresh: number; minutes: number; focus: number; rest: number; rests: number[]; goal: number }>("tv.study.prefs", { fresh: 15, minutes: 60, focus: 25, rest: 5, rests: [], goal: 20 });
export const ticks = persisted<Record<string, boolean>>("tv.study.done", {});
export const timer = persisted<{ kind: "focus" | "rest"; end: number; left: number; on: boolean; len: number; done: number }>("tv.study.timer", { kind: "focus", end: 0, left: 0, on: false, len: 25, done: 0 });
export const note = (p: Partial<DayLog>) =>
  log.set((l) => {
    const k = dayKey(), d = l[k] ?? { cards: 0, right: 0, min: 0 };
    return { ...l, [k]: { cards: d.cards + (p.cards ?? 0), right: d.right + (p.right ?? 0), min: d.min + (p.min ?? 0), quiz: (d.quiz ?? 0) + (p.quiz ?? 0) } };
  });
export const counts = (d?: DayLog) => !!d && (d.cards >= 5 || d.min >= 5 || (d.quiz ?? 0) >= 5);
/** Days in a row. Today only counts once something is done, but doesn't break the row before that. */
export function streak(l: Record<string, DayLog>): number {
  const at = (n: number) => { const d = new Date(dayStart()); d.setDate(d.getDate() - n); return counts(l[dayKey(d.getTime())]); };
  let n = at(0) ? 1 : 0;
  for (let i = 1; at(i); i++) n++;
  return n;
}

/* ---------- database ---------- */

let dbp: Promise<IDBDatabase> | null = null;
const db = () =>
  (dbp ??= new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("kitnuvo-study", 1);
    r.onupgradeneeded = () => void r.result.createObjectStore("subjects", { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  }));
async function tx<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  const t = (await db()).transaction("subjects", mode), r = f(t.objectStore("subjects"));
  return new Promise((ok, no) => {
    t.oncomplete = () => ok(r?.result);
    t.onerror = t.onabort = () => no(t.error ?? new Error("Storage failed"));
  });
}

type State = { list: Subject[]; ready: boolean; memory: boolean };
let state: State = { list: [], ready: false, memory: false };
const EMPTY = state, subs = new Set<() => void>();
const set = (p: Partial<State>) => ((state = { ...state, ...p }), subs.forEach((f) => f()));
const chan = typeof BroadcastChannel === "undefined" ? null : new BroadcastChannel("kitnuvo-study");
let loading: Promise<void> | null = null;
export const load = (again = false) =>
  (loading = !again && loading ? loading : (async () => {
    try {
      const l = (await tx("readonly", (s) => s.getAll() as IDBRequest<Subject[]>)) ?? [];
      set({ list: l.sort((a, b) => a.at - b.at), ready: true });
    } catch {
      set({ ready: true, memory: true });
    }
  })());
// Another tab or workspace pane changed something: read it again.
if (chan) chan.onmessage = () => void flush().then(() => load(true));
export const useStudy = () => useSyncExternalStore((f) => (subs.add(f), void load(), () => subs.delete(f)), () => state, () => EMPTY);
export const all = () => state.list;

const dirty = new Map<string, ReturnType<typeof setTimeout>>();
async function write(id: string) {
  dirty.delete(id);
  const s = state.list.find((x) => x.id === id);
  if (!s || state.memory) return;
  try {
    await tx("readwrite", (t) => t.put(s));
    chan?.postMessage(id);
  } catch (e) {
    if ((e as Error).name === "QuotaExceededError") toast.error("This device has no space left, so your latest study changes aren't saved.");
    else set({ memory: true });
  }
}
export async function flush() {
  const ids = [...dirty.keys()];
  ids.forEach((i) => clearTimeout(dirty.get(i)));
  await Promise.all(ids.map(write));
}
if (typeof window !== "undefined") {
  addEventListener("pagehide", () => void flush());
  document.addEventListener("visibilitychange", () => document.hidden && void flush());
}
const save = (id: string) => (clearTimeout(dirty.get(id)), dirty.set(id, setTimeout(() => void write(id), 250)));
export function edit(id: string, f: (s: Subject) => Subject) {
  set({ list: state.list.map((s) => (s.id === id ? f(s) : s)) });
  save(id);
}
export function addSubject(name: string, p: Partial<Subject> = {}): Subject {
  const s: Subject = { id: uid(), name: name.trim() || "My subject", color: COLORS[state.list.length % COLORS.length], notes: [], cards: [], at: Date.now(), ...p };
  set({ list: [...state.list, s] });
  save(s.id);
  return s;
}
export async function dropSubject(id: string): Promise<() => void> {
  const s = state.list.find((x) => x.id === id)!;
  clearTimeout(dirty.get(id));
  dirty.delete(id);
  set({ list: state.list.filter((x) => x.id !== id) });
  if (!state.memory) await tx("readwrite", (t) => t.delete(id)).catch(() => {});
  chan?.postMessage(id);
  return () => (set({ list: [...state.list, s].sort((a, b) => a.at - b.at) }), save(id));
}
export const fromDraft = (d: Draft, noteId?: string, made: Card["made"] = "rules"): Card => ({ id: uid(), q: d.q, a: d.a, about: d.about, kind: d.kind, src: noteId ? { note: noteId, line: d.line } : undefined, made, at: Date.now(), m: fresh() });
export const patchCard = (sid: string, cid: string, p: Partial<Card>) => edit(sid, (s) => ({ ...s, cards: s.cards.map((c) => (c.id === cid ? { ...c, ...p } : c)) }));

/* ---------- what to study ---------- */

export const examTime = (s: Subject) => (s.exam ? new Date(`${s.exam}T09:00`).getTime() : undefined);
export const daysTo = (s: Subject) => (s.exam ? Math.round((new Date(`${s.exam}T04:00`).getTime() - dayStart()) / DAY) : undefined);
export const active = (s: Subject) => s.cards.filter((c) => !c.off);
/** New cards to learn each day: enough to finish two days before the exam. */
export function newPerDay(s: Subject, cap: number): number {
  const left = active(s).filter((c) => c.m.state === "new").length, d = daysTo(s);
  if (d === undefined || d < 0) return Math.min(left, cap);
  return Math.min(left, Math.max(cap, Math.ceil(left / Math.max(1, d - 2))));
}
export const learntToday = (s: Subject) => +(typeof localStorage === "undefined" ? 0 : (JSON.parse(localStorage.getItem("tv.study.new") ?? "{}") as Record<string, number>)[`${dayKey()}|${s.id}`] ?? 0);
function countNew(s: Subject) {
  try {
    const k = `${dayKey()}|${s.id}`, o = JSON.parse(localStorage.getItem("tv.study.new") ?? "{}") as Record<string, number>;
    localStorage.setItem("tv.study.new", JSON.stringify({ ...Object.fromEntries(Object.entries(o).filter(([x]) => x.startsWith(dayKey()))), [k]: (o[k] ?? 0) + 1 }));
  } catch {}
}
/** Cards for now: those being learnt, those to repeat today, then new ones. */
export function queue(s: Subject, cap: number, now = Date.now()): { learn: Card[]; due: Card[]; fresh: Card[]; later: Card[] } {
  const c = active(s), end = dayStart(now) + DAY;
  return {
    learn: c.filter((x) => x.m.state === "learn" && x.m.due <= now).sort((a, b) => a.m.due - b.m.due),
    due: c.filter((x) => x.m.state === "review" && x.m.due < end).sort((a, b) => a.m.due - b.m.due),
    fresh: c.filter((x) => x.m.state === "new").slice(0, Math.max(0, newPerDay(s, cap) - learntToday(s))),
    later: c.filter((x) => x.m.state === "learn" && x.m.due > now).sort((a, b) => a.m.due - b.m.due),
  };
}
export function answer(s: Subject, c: Card, r: Rate) {
  if (c.m.state === "new") countNew(s);
  const m = rate(c.m, r, Date.now(), examTime(s));
  patchCard(s.id, c.id, { m });
  note({ cards: 1, right: r > 1 ? 1 : 0 });
  return m;
}

/* ---------- the plan ---------- */

export type Task = { id: string; sid: string; day: string; what: "read" | "learn" | "repeat" | "quiz" | "final" | "exam"; n: number; min: number; label: string };
/** Shares the days before each exam: read the notes, learn the cards, repeat them, then test yourself. */
export function plan(list: Subject[], minutes: number, rests: number[], cap = 15, today = dayStart()): { day: string; at: number; tasks: Task[]; min: number }[] {
  const soon = list.filter((s) => (daysTo(s) ?? -1) >= 0), last = Math.max(0, ...soon.map((s) => daysTo(s)!)), out: { day: string; at: number; tasks: Task[]; min: number }[] = [];
  const st = soon.map((s) => ({ s, d: daysTo(s)!, notes: s.notes.filter((n) => !n.read), fresh: active(s).filter((c) => c.m.state === "new").length, seen: [] as number[], due: active(s).filter((c) => c.m.state !== "new").map((c) => Math.max(0, Math.floor((c.m.due - today) / DAY))) }));
  for (let i = 0; i <= Math.min(last, 120); i++) {
    const at = new Date(today);
    at.setDate(at.getDate() + i);
    const day = dayKey(at.getTime()), tasks: Task[] = [], rest = rests.includes(at.getDay());
    const add = (sid: string, what: Task["what"], n: number, min: number, label: string) => tasks.push({ id: `${day}|${sid}|${what}|${label}`, sid, day, what, n, min: Math.max(1, Math.round(min)), label });
    for (const x of st) if (i === x.d) add(x.s.id, "exam", 0, 0, `${x.s.name} exam`);
    const open = st.filter((x) => i < x.d);
    // Repeats can't wait, so they go first, also on rest days.
    for (const x of open) {
      const n = x.due.filter((d) => d <= i).length;
      if (n) add(x.s.id, "repeat", n, n * 0.25, `Repeat ${n} card${n > 1 ? "s" : ""}`);
      x.due = x.due.filter((d) => d > i);
      if (i === x.d - 1) add(x.s.id, "final", 0, 20, "Read the summary, then go over the hard cards");
      else if (i === x.d - 2 || (x.d - i) % 7 === 0) active(x.s).length >= 4 && add(x.s.id, "quiz", 10, 10, "Test yourself with a quiz");
    }
    if (!rest || open.some((x) => x.d - i <= 2)) {
      let left = minutes - tasks.reduce((n, t) => n + t.min, 0);
      const need = open.map((x) => ({ x, w: (x.fresh * 1 + x.notes.reduce((n, t) => n + mins(t), 0)) / Math.max(1, x.d - i - 2) })).filter((q) => q.w > 0).sort((a, b) => b.w - a.w), sum = need.reduce((n, q) => n + q.w, 0);
      for (const { x, w } of need) {
        let share = Math.max(w, Math.min(left, (minutes * w) / sum));
        if (left <= 0 && x.d - i > 3) continue;
        while (x.notes.length && share > 0) {
          const t = x.notes[0], m = mins(t);
          if (m > share * 1.6 && x.d - i > 3 && share < minutes * 0.9) break;
          add(x.s.id, "read", 1, m, `Read “${t.title}”`);
          x.notes.shift();
          share -= m;
          left -= m;
        }
        const n = Math.min(x.fresh, Math.max(x.d - i <= 2 ? x.fresh : 0, Math.min(Math.ceil(share), Math.max(cap, Math.ceil(x.fresh / Math.max(1, x.d - i - 2))))));
        if (n > 0) {
          add(x.s.id, "learn", n, n, `Learn ${n} new card${n > 1 ? "s" : ""}`);
          x.fresh -= n;
          left -= n;
          for (const g of [1, 3, 8, 20]) for (let k = 0; k < n; k++) x.due.push(i + g);
        }
      }
    }
    out.push({ day, at: at.getTime(), tasks, min: tasks.reduce((n, t) => n + t.min, 0) });
  }
  return out;
}
export const mins = (n: Note) => Math.max(2, Math.round(n.lines.join(" ").split(/\s+/).length / 130));
