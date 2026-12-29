"use client";

import { motion } from "motion/react";
import { CalendarDays, ChartColumn, Clock3, Download, Flame, GraduationCap, Images, Layers, Pause, Play, Plus, RotateCcw, Settings2, Sun, Trash2, Type, Upload } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Chips, FileButton, OpenDrop, Status, saveBlob, useJob } from "@/components/editor";
import { Button, Input, Label, Range, cx } from "@/components/ui";
import { chime, clockText, wake } from "@/apps/clock";
import { dur, ease } from "@/lib/motion";
import { AddNotes, type Page } from "./add";
import { Box, Dot, Empty } from "./bits";
import { DECK_FILES, NOTE_FILES, readDeck, readNotes, toAnki, toBackup, toCsv } from "./files";
import { Learn, Quiz } from "./learn";
import { sampleSubject } from "./sample";
import { dayKey } from "./srs";
import { addSubject, all, COLORS, daysTo, dropSubject, edit, flush, log, note, prefs, queue, streak, timer, uid, useStudy, type Subject } from "./store";
import { Cards, Notes, Plan, Progress, Summary, TaskRow, useToday, type Go } from "./views";

type Tab = "learn" | "quiz" | "cards" | "notes" | "summary" | "more";
type At = { v: "today" | "plan" | "progress" | "add" | "all" } | { v: "subject"; id: string; tab: Tab; note?: string | null; line?: string | null };
const TABS: [Tab, string][] = [["learn", "Learn"], ["quiz", "Quiz"], ["cards", "Cards"], ["notes", "Notes"], ["summary", "Summary"], ["more", "Options"]];

/* ---------- focus timer ---------- */

const left = (t: ReturnType<typeof timer.get>) => (t.on ? Math.max(0, t.end - Date.now()) : t.left || t.len * 6e4);
/** Runs while the Study Room is open. The time comes from the clock, so a sleeping tab stays right. */
function useFocus() {
  const t = timer.use(), p = prefs.use(), [, tick] = useState(0);
  useEffect(() => {
    if (!t.on) return;
    const id = setInterval(() => {
      const now = timer.get();
      if (now.on && Date.now() >= now.end) {
        const focus = now.kind === "focus", seen = Date.now() - now.end < 12e4, len = focus ? p.rest : p.focus;
        timer.set({ kind: focus ? "rest" : "focus", on: false, end: 0, left: 0, len, done: now.done + (focus && seen ? 1 : 0) });
        // Ended long ago, while this page was closed: don't count it.
        if (!seen) return;
        if (focus) note({ min: now.len });
        chime(2);
        const msg = focus ? "Focus time done. Take a break" : "Break over. Ready for the next one?";
        toast.success(msg, { duration: 9000 });
        if (document.hidden && "Notification" in window && Notification.permission === "granted") try { new Notification(msg); } catch {}
      } else tick((n) => n + 1);
    }, 250);
    return () => clearInterval(id);
  }, [t.on, p.rest, p.focus]);
  const toggle = () => {
    wake();
    if (t.on) return timer.set({ ...t, on: false, left: left(t) });
    const l = t.left || (t.kind === "focus" ? p.focus : p.rest) * 6e4;
    timer.set({ ...t, on: true, len: t.left ? t.len : Math.round(l / 6e4), end: Date.now() + l, left: 0 });
  };
  const reset = () => {
    // Minutes already spent still count.
    const spent = t.kind === "focus" ? Math.floor((t.len * 6e4 - left(t)) / 6e4) : 0;
    if (spent > 0) note({ min: spent });
    timer.set({ ...t, kind: "focus", on: false, end: 0, left: 0, len: p.focus });
  };
  return { t, ms: t.on || t.left ? left(t) : (t.kind === "focus" ? p.focus : p.rest) * 6e4, toggle, reset };
}
function Focus({ f }: { f: ReturnType<typeof useFocus> }) {
  const { t, ms } = f, p = prefs.use(), [set, setSet] = useState(false), going = t.on || t.left > 0;
  return (
    <Box title={<span className="flex items-center gap-2"><Clock3 className="size-4.5" /> {t.kind === "focus" ? "Focus time" : "Break"}</span>} action={<Button size="sm" className="px-2" aria-label="Timer settings" aria-expanded={set} onClick={() => setSet(!set)}><Settings2 className="size-4" /></Button>}>
      <div className="flex items-center gap-4">
        <div className="tabular font-display text-5xl font-semibold tracking-tight" role="timer">{clockText(ms + (t.on ? 999 : 0))}</div>
        <div className="ml-auto flex gap-1.5">
          <Button variant={t.on ? "soft" : "primary"} aria-label={t.on ? "Pause timer" : "Start timer"} onClick={f.toggle}>{t.on ? <Pause className="size-4" /> : <Play className="size-4" />} {t.on ? "Pause" : going ? "Go on" : "Start"}</Button>
          {going && <Button aria-label="Stop timer" onClick={f.reset}><RotateCcw className="size-4" /></Button>}
        </div>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full transition-[width] duration-300" style={{ width: `${going ? 100 - (ms / (t.len * 6e4)) * 100 : 0}%`, background: t.kind === "focus" ? "var(--color-brand-500)" : "#2f6fdb" }} /></div>
      {set && <div className="mt-4 space-y-3"><Range label="Focus" value={p.focus} min={5} max={90} step={5} suffix=" min" onChange={(focus) => (prefs.set({ ...p, focus }), !going && t.kind === "focus" && timer.set({ ...t, len: focus }))} /><Range label="Break" value={p.rest} min={1} max={30} suffix=" min" onChange={(rest) => prefs.set({ ...p, rest })} />{"Notification" in globalThis && Notification.permission === "default" && <Button size="sm" variant="soft" onClick={() => void Notification.requestPermission()}>Tell me when I’m on another page</Button>}</div>}
    </Box>
  );
}

/* ---------- today ---------- */

function Today({ list, f, go, start }: { list: Subject[]; f: ReturnType<typeof useFocus>; go: Go; start: () => void }) {
  const l = log.use(), p = prefs.use(), tasks = useToday(list), d = l[dayKey()] ?? { cards: 0, right: 0, min: 0 }, row = streak(l);
  const q = list.map((s) => queue(s, p.fresh)), due = q.reduce((n, x) => n + x.due.length + x.learn.length, 0), fresh = q.reduce((n, x) => n + x.fresh.length, 0), soon = list.filter((s) => (daysTo(s) ?? -1) >= 0).sort((a, b) => daysTo(a)! - daysTo(b)!);
  return (
    <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4">
        <Box>
          <div className="flex flex-wrap items-center gap-4">
            <div className="min-w-0 flex-1">
              <h2 className="font-display text-2xl font-semibold">{due + fresh ? `${due + fresh} card${due + fresh > 1 ? "s" : ""} for today` : "No cards waiting"}</h2>
              <p className="mt-1 text-muted">{due + fresh ? `${due} to repeat and ${fresh} new. About ${Math.max(1, Math.round(due * 0.25 + fresh))} minutes.` : "Add notes, take a quiz, or come back tomorrow."}</p>
            </div>
            <Button variant="primary" size="lg" disabled={!(due + fresh)} onClick={start}><GraduationCap className="size-5" /> Start learning</Button>
          </div>
          <div className="mt-4 h-2 overflow-hidden rounded-full bg-surface"><motion.div initial={false} className="h-full rounded-full bg-brand-500" animate={{ width: `${Math.min(100, (d.cards / Math.max(1, p.goal)) * 100)}%` }} transition={{ duration: dur.slow, ease }} /></div>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted"><span className="tabular">{d.cards} of {p.goal} cards today</span><span className="tabular">{Math.round(d.min)} min of focus</span><span className="inline-flex items-center gap-1"><Flame className="size-3.5" /> {row} day{row === 1 ? "" : "s"} in a row</span></div>
        </Box>
        <Box title="On your plan today">{tasks.length ? <ul>{tasks.map((t) => <TaskRow key={t.id} t={t} s={list.find((s) => s.id === t.sid)} go={go} />)}</ul> : <p className="text-muted">{soon.length ? "Nothing planned today." : "Give a subject an exam date under Plan, and each day gets its own list."}</p>}</Box>
      </div>
      <div className="min-w-0 space-y-4">
        <Focus f={f} />
        {soon.length > 0 && <Box title="Exams"><ul className="space-y-2">{soon.map((s) => <li key={s.id} className="flex items-center gap-2"><Dot c={s.color} /><span className="min-w-0 flex-1 truncate" translate="no">{s.name}</span><b className="tabular font-semibold">{daysTo(s) === 0 ? "Today" : daysTo(s) === 1 ? "Tomorrow" : `${daysTo(s)} days`}</b></li>)}</ul></Box>}
        <Box title="Daily goals"><div className="space-y-3"><Range label="Cards a day" value={p.goal} min={5} max={150} step={5} onChange={(goal) => prefs.set({ ...p, goal })} /><Range label="New cards a day, per subject" value={p.fresh} min={0} max={60} onChange={(fresh) => prefs.set({ ...p, fresh })} /></div></Box>
      </div>
    </div>
  );
}

/* ---------- options ---------- */

function More({ s, onGone, onDeck }: { s: Subject; onGone: () => void; onDeck: (f: File[]) => void }) {
  const job = useJob(), name = s.name.replace(/[\\/:*?"<>|]/g, " ").trim() || "cards";
  const drop = async () => {
    const undo = await dropSubject(s.id);
    onGone();
    toast(`${s.name} deleted`, { duration: 10000, action: { label: "Undo", onClick: undo } });
  };
  return (
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <Box title="Subject">
        <div className="space-y-4">
          <div><Label>Name</Label><Input dir="auto" aria-label="Subject name" value={s.name} onChange={(e) => edit(s.id, (x) => ({ ...x, name: e.target.value }))} /></div>
          <div><Label>Colour</Label><div className="flex flex-wrap gap-2">{COLORS.map((c) => <button key={c} aria-label={`Colour ${c}`} aria-pressed={c === s.color} onClick={() => edit(s.id, (x) => ({ ...x, color: c }))} className={cx("size-8 rounded-xl", c === s.color && "ring-2 ring-fg ring-offset-2 ring-offset-[var(--card)]")} style={{ background: c }} />)}</div></div>
          <div><Label>Exam date</Label><Input type="date" aria-label="Exam date" value={s.exam ?? ""} onChange={(e) => edit(s.id, (x) => ({ ...x, exam: e.target.value || undefined }))} /></div>
          <Button variant="danger" onClick={drop}><Trash2 className="size-4" /> Delete this subject</Button>
        </div>
      </Box>
      <Box title="Take your cards with you">
        <div className="grid gap-2">
          <Button variant="soft" disabled={!s.cards.length} onClick={() => job.run(async () => saveBlob(await toAnki(s), `${name}.apkg`))}><Download className="size-4" /> Anki deck (.apkg)</Button>
          <Button variant="soft" disabled={!s.cards.length} onClick={() => saveBlob(toCsv(s), `${name}.csv`)}><Download className="size-4" /> Table for Excel or Quizlet (.csv)</Button>
          <Button variant="soft" onClick={() => saveBlob(toBackup(s), `${name} backup.json`)}><Download className="size-4" /> Full backup, with notes and progress</Button>
          <FileButton variant="soft" accept={DECK_FILES} multiple onFiles={onDeck}><Upload className="size-4" /> Add cards from a deck or backup</FileButton>
          <Status s={job.busy} />
          <p className="text-[13px] leading-relaxed text-muted">Everything here is kept in this browser only. If you clear its data, it is gone, so save a backup now and then. Pictures and sounds in Anki decks aren’t brought over.</p>
        </div>
      </Box>
    </div>
  );
}

/* ---------- the room ---------- */

export function StudyRoom() {
  const { list, ready, memory } = useStudy(), f = useFocus(), job = useJob();
  const [at, setAt] = useState<At>({ v: "today" }), [pages, setPages] = useState<Page[]>([]), body = useRef<HTMLDivElement>(null), from = useRef<string | undefined>(undefined);
  const cur = at.v === "subject" ? list.find((s) => s.id === at.id) : undefined;
  const to = useCallback((x: At) => {
    setAt(x);
    const y = (body.current?.getBoundingClientRect().top ?? 0) + scrollY - 90;
    if (scrollY > y) scrollTo({ top: Math.max(0, y) });
  }, []);
  useEffect(() => () => void flush(), []);
  const key = at.v === "subject" ? at.id : at.v;
  // On a phone the list runs sideways: bring the open one into view.
  useEffect(() => {
    const n = document.querySelector<HTMLElement>('nav[aria-label="Study Room"]'), b = n?.querySelector<HTMLElement>("[aria-current]");
    if (n && b && n.scrollWidth > n.clientWidth) n.scrollTo({ left: b.offsetLeft - n.offsetLeft - 24, behavior: "smooth" });
  }, [key]);
  const add = (p?: Page[]) => {
    from.current = at.v === "subject" ? at.id : undefined;
    setPages(p ?? [{ title: "", text: "", scan: false }]);
    to({ v: "add" });
  };
  const decks = (files: File[], sid?: string) => job.run(async (c) => {
    c.progress(0, "Reading the deck");
    for (const x of files) {
      const d = await readDeck(x), known = new Map<string, string>(), notes = (d.notes ?? []).map((n) => { const id = uid(); known.set(n.id, id); return { ...n, id }; });
      const target = sid ? all().find((s) => s.id === sid)! : addSubject(d.name, { exam: d.exam });
      const has = new Set(target.cards.map((k) => `${k.q}\n${k.a}`)), cards = d.cards.filter((k) => !has.has(`${k.q}\n${k.a}`)).map((k) => ({ ...k, id: uid(), src: k.src && { ...k.src, note: known.get(k.src.note) ?? k.src.note } }));
      const same = d.cards.length - cards.length;
      edit(target.id, (s) => ({ ...s, notes: [...s.notes, ...notes], cards: [...s.cards, ...cards] }));
      toast.success(`${cards.length} cards added to ${target.name}`, { description: [same && `${same} were already there.`, d.skipped && `${d.skipped} left out: they have no words on one side.`].filter(Boolean).join(" ") || undefined });
      to({ v: "subject", id: target.id, tab: "cards" });
    }
  });
  const open = (files: File[]) => {
    const deck = files.filter((x) => /\.(apkg|colpkg|csv|tsv|json)$/i.test(x.name)), rest = files.filter((x) => !deck.includes(x));
    if (deck.length) return void decks(deck, at.v === "subject" ? at.id : undefined);
    void job.run(async (c) => {
      const out: Page[] = [];
      for (const [i, x] of rest.entries()) {
        const p = await readNotes(x, { ...c, progress: (k, s) => c.progress(k, rest.length > 1 ? `${i + 1} of ${rest.length} · ${s ?? ""}` : s) });
        if (p.text.trim().length < 3) toast.error(`No words were found in ${x.name}.`);
        else out.push(p);
      }
      if (out.length) add(out);
    });
  };
  const seeNote = (sid: string, n: string, line: string) => to({ v: "subject", id: sid, tab: "notes", note: n, line });
  const go: Go = (sid, tab, n) => to({ v: "subject", id: sid, tab, note: n });
  const ACCEPT = `${NOTE_FILES},${DECK_FILES}`;
  if (!ready) return <div className="glass grid min-h-[52vh] place-items-center rounded-3xl text-muted" aria-busy="true">Opening your subjects</div>;
  if (at.v === "add") return <AddNotes pages={pages} sid={from.current} onClose={() => to(from.current ? { v: "subject", id: from.current, tab: "notes" } : { v: "today" })} onDone={(sid, n) => (toast.success(n ? `${n} cards added` : "Notes added"), to({ v: "subject", id: sid, tab: n ? "learn" : "notes" }))} />;
  const warn = memory && <p className="rounded-xl border border-[var(--warn)]/50 bg-[var(--warn)]/8 p-3 text-sm">This browser isn’t letting Kitnuvo save, so your cards last only until you close this page. Save a backup under Options.</p>;
  if (!list.length)
    return (
      <div className="space-y-4">
        {warn}
        <OpenDrop accept={ACCEPT} multiple title="Turn your notes into cards" hint="Drop a PDF, a Word file, a photo of a page or an Anki deck. Kitnuvo makes cards, quizzes and a plan, all on this device." icon={Layers} onFiles={open}>
          <Button variant="soft" size="lg" onClick={() => add()}><Type className="size-4" /> Paste notes</Button>
          <Button variant="soft" size="lg" onClick={() => (sampleSubject(), to({ v: "today" }))}><Images className="size-4" /> Try a sample</Button>
          <Status s={job.busy} onCancel={job.cancel} className="basis-full" />
        </OpenDrop>
      </div>
    );
  const item = (on: boolean, onClick: () => void, icon: React.ReactNode, name: string, side?: React.ReactNode) => (
    <button key={name + String(side)} onClick={onClick} aria-current={on || undefined} className={cx("flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[15px] transition-colors lg:w-full", on ? "bg-brand-500/16 font-semibold" : "hover:bg-surface")}>{icon}<span className="max-w-40 truncate lg:flex-1">{name}</span>{side}</button>
  );
  const p = prefs.get();
  return (
    <div className="space-y-4">
      {warn}
      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
        <div className="min-w-0 lg:sticky lg:top-20">
          <nav aria-label="Study Room" className="glass flex gap-1 overflow-x-auto rounded-3xl p-2 [scrollbar-width:none] lg:block lg:space-y-0.5 lg:p-3">
            {item(at.v === "today" || at.v === "all", () => to({ v: "today" }), <Sun className="size-4.5 shrink-0" />, "Today")}
            {item(at.v === "plan", () => to({ v: "plan" }), <CalendarDays className="size-4.5 shrink-0" />, "Plan")}
            {item(at.v === "progress", () => to({ v: "progress" }), <ChartColumn className="size-4.5 shrink-0" />, "Progress")}
            <div className="hidden px-3 pb-1 pt-4 text-[13px] text-muted lg:block">Subjects</div>
            {list.map((s) => { const q = queue(s, p.fresh), n = q.due.length + q.learn.length + q.fresh.length; return item(at.v === "subject" && at.id === s.id, () => to({ v: "subject", id: s.id, tab: "learn" }), <Dot c={s.color} />, s.name, n ? <span className="tabular rounded-md bg-surface px-1.5 text-[13px] text-muted" aria-label={`${n} cards waiting`}>{n}</span> : null); })}
            {item(false, () => { const s = addSubject("New subject"); to({ v: "subject", id: s.id, tab: "more" }); }, <Plus className="size-4.5 shrink-0" />, "New subject")}
          </nav>
          <div className="mt-3 flex gap-2 lg:grid">
            <FileButton variant="primary" className="flex-1" accept={ACCEPT} multiple onFiles={open}><Upload className="size-4" /> Add a file</FileButton>
            <Button variant="soft" className="flex-1" onClick={() => add()}><Type className="size-4" /> Paste notes</Button>
          </div>
          <Status s={job.busy} onCancel={job.cancel} className="mt-3" />
          {(f.t.on || f.t.left > 0) && at.v !== "today" && <button onClick={f.toggle} aria-label={f.t.on ? "Pause timer" : "Go on with timer"} className="glass mt-3 flex w-full items-center gap-2.5 rounded-2xl px-4 py-2.5">{f.t.on ? <Pause className="size-4" /> : <Play className="size-4" />}<span className="text-sm">{f.t.kind === "focus" ? "Focus" : "Break"}</span><span className="tabular ml-auto font-semibold">{clockText(f.ms + (f.t.on ? 999 : 0))}</span></button>}
        </div>
        <div ref={body} className="min-w-0">
          {at.v === "today" && <Today list={list} f={f} go={go} start={() => to({ v: "all" })} />}
          {at.v === "all" && <Learn onEnd={() => to({ v: "today" })} onNote={seeNote} />}
          {at.v === "plan" && <Plan go={go} />}
          {at.v === "progress" && <Progress />}
          {at.v === "subject" && !cur && <Box><Empty>That subject isn’t here any more.</Empty></Box>}
          {at.v === "subject" && cur && (
            <div className="space-y-4">
              <Chips value={at.tab} onChange={(tab) => to({ v: "subject", id: cur.id, tab })} options={TABS} />
              {at.tab === "learn" && (cur.cards.length ? <Learn key={cur.id} sid={cur.id} onEnd={() => to({ v: "today" })} onNote={seeNote} /> : <Box><Empty action={<Button variant="primary" onClick={() => add()}><Type className="size-4" /> Paste notes</Button>}>No cards in {cur.name} yet. Add a file or paste your notes to make some.</Empty></Box>)}
              {at.tab === "quiz" && <Quiz key={cur.id} s={cur} onNote={(n, l) => seeNote(cur.id, n, l)} />}
              {at.tab === "cards" && <Cards key={cur.id} s={cur} onNote={(n, l) => seeNote(cur.id, n, l)} />}
              {at.tab === "notes" && <Notes key={cur.id} s={cur} at={at.note ?? null} line={at.line ?? null} onAt={(n) => to({ ...at, note: n, line: null })} onAdd={() => add()} />}
              {at.tab === "summary" && <Summary key={cur.id} s={cur} onNote={(n, l) => seeNote(cur.id, n, l)} />}
              {at.tab === "more" && <More key={cur.id} s={cur} onGone={() => to({ v: "today" })} onDeck={(x) => void decks(x, cur.id)} />}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
