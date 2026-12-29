"use client";

// Cards, notes, summary, plan and progress.
import { BookOpen, CalendarPlus, Check, Copy, Download, Pause, Pencil, Play, Plus, Search, Trash2 } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Chips, saveBlob } from "@/components/editor";
import { Button, Input, Label, Range, Select, cx } from "@/components/ui";
import { Area, Ask, Box, CardEditor, Dot, Empty, KINDS, Made, Source } from "./bits";
import { headText, isHead, keyWords, mainLines, makeCards, toLines, type Draft } from "./make";
import { DAY, dayKey, dayStart, fresh, wait } from "./srs";
import { active, daysTo, edit, fromDraft, learntToday, log, mins, patchCard, plan, prefs, queue, streak, ticks, uid, useStudy, type Card, type DayLog, type Subject, type Task } from "./store";
import { dateLang } from "@/lib/i18n";

/* ---------- cards ---------- */

export function Cards({ s, onNote }: { s: Subject; onNote: (note: string, line: string) => void }) {
  const [q, setQ] = useState(""), [show, setShow] = useState<"all" | "check" | "hard" | "off">("all"), [open, setOpen] = useState<string | null>(null), [n, setN] = useState(60);
  const unchecked = s.cards.filter((c) => c.made).length, f = q.trim().toLowerCase();
  const list = s.cards.filter((c) => (show === "all" || (show === "check" ? c.made : show === "off" ? c.off : c.m.slips > 0 || c.m.ease < 2.3)) && (!f || `${c.q} ${c.a} ${c.about ?? ""}`.toLowerCase().includes(f)));
  const drop = (c: Card) => {
    const at = s.cards.indexOf(c);
    edit(s.id, (x) => ({ ...x, cards: x.cards.filter((y) => y.id !== c.id) }));
    toast("Card deleted", { action: { label: "Undo", onClick: () => edit(s.id, (x) => ({ ...x, cards: [...x.cards.slice(0, at), c, ...x.cards.slice(at)] })) } });
  };
  const state = (c: Card) => (c.off ? "Paused" : c.m.state === "new" ? "New" : c.m.due <= Date.now() ? "Due now" : `Back in ${wait(c.m.due - Date.now())}`);
  return (
    <Box title={`${s.cards.length} card${s.cards.length === 1 ? "" : "s"}`} action={<Button size="sm" variant="primary" onClick={() => setOpen("new")}><Plus className="size-3.5" /> Write a card</Button>}>
      {open === "new" && <div className="mb-4 rounded-2xl border border-line bg-surface p-4"><CardEditor q="" a="" save="Add card" onClose={() => setOpen(null)} onSave={(v) => (edit(s.id, (x) => ({ ...x, cards: [{ id: uid(), ...v, kind: "own", at: Date.now(), m: fresh() }, ...x.cards] })), setOpen(null))} /></div>}
      {!s.cards.length ? open !== "new" && <Empty>No cards yet. Add notes and Kitnuvo makes some, or write your own.</Empty> : (
        <>
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <label className="relative min-w-48 flex-1"><Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" /><Input aria-label="Search cards" placeholder="Search cards" className="pl-9" value={q} onChange={(e) => setQ(e.target.value)} style={{ paddingLeft: 36 }} /></label>
            <Chips value={show} onChange={setShow} options={[["all", "All"], ["check", `To check (${unchecked})`], ["hard", "Hard"], ["off", "Paused"]]} />
          </div>
          {show === "check" && unchecked > 0 && <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-line bg-surface p-3 text-sm"><span>Read each one against your notes. Change or delete any that aren’t right.</span><Button size="sm" variant="soft" onClick={() => edit(s.id, (x) => ({ ...x, cards: x.cards.map((c) => (c.made ? { ...c, made: undefined } : c)) }))}><Check className="size-3.5" /> All of these are right</Button></div>}
          <ul className="space-y-2">
            {list.slice(0, n).map((c) => (
              <li key={c.id} className={cx("rounded-2xl border border-line bg-surface p-3.5", c.off && "opacity-65")}>
                {open === c.id ? <CardEditor q={c.q} a={c.a} about={c.about} onClose={() => setOpen(null)} onSave={(v) => (patchCard(s.id, c.id, { ...v, made: undefined }), setOpen(null))}><Source s={s} c={c} open onNote={onNote} /></CardEditor> : (
                  <>
                    <div className="flex items-start gap-2">
                      <div className="min-w-0 flex-1" dir="auto">
                        <div className="font-medium [overflow-wrap:anywhere]"><Ask q={c.q} /></div>
                        <div className="mt-0.5 whitespace-pre-wrap text-[15px] text-muted [overflow-wrap:anywhere]" translate="no">{c.a}</div>
                      </div>
                      <div className="flex shrink-0">
                        <Button size="sm" className="px-2" aria-label="Edit card" onClick={() => setOpen(c.id)}><Pencil className="size-3.5" /></Button>
                        <Button size="sm" className="px-2" aria-label={c.off ? "Use card again" : "Pause card"} onClick={() => patchCard(s.id, c.id, { off: c.off ? undefined : true })}>{c.off ? <Play className="size-3.5" /> : <Pause className="size-3.5" />}</Button>
                        <Button size="sm" className="px-2" aria-label="Delete card" onClick={() => drop(c)}><Trash2 className="size-3.5" /></Button>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted"><span>{KINDS[c.kind]}{c.about ? ` · ${c.about}` : ""}</span><span>{state(c)}</span><Made c={c} onOk={() => patchCard(s.id, c.id, { made: undefined })} /></div>
                    <Source s={s} c={c} onNote={onNote} />
                  </>
                )}
              </li>
            ))}
          </ul>
          {!list.length && <Empty>No cards here.</Empty>}
          {list.length > n && <Button variant="soft" className="mt-3 w-full" onClick={() => setN(n + 120)}>Show more ({list.length - n} left)</Button>}
        </>
      )}
    </Box>
  );
}

/* ---------- notes ---------- */

export function Notes({ s, at, onAt, line, onAdd }: { s: Subject; at: string | null; onAt: (id: string | null) => void; line: string | null; onAdd: () => void }) {
  const n = s.notes.find((x) => x.id === at) ?? (s.notes.length === 1 ? s.notes[0] : undefined), [text, setText] = useState<string | null>(null), [mk, setMk] = useState<{ line: string; d: Draft } | null>(null), hit = useRef<HTMLParagraphElement>(null);
  const used = useMemo(() => new Map(s.cards.filter((c) => c.src?.note === n?.id).map((c) => [c.src!.line, c])), [s.cards, n?.id]);
  useEffect(() => { hit.current?.scrollIntoView({ block: "center" }); }, [n?.id, line]);
  useEffect(() => { setText(null); setMk(null); }, [n?.id]);
  if (!s.notes.length) return <Box><Empty action={<Button variant="primary" onClick={onAdd}><Plus className="size-4" /> Add notes</Button>}>No notes yet. Drop in a PDF, a Word file, a photo of a page, or paste text.</Empty></Box>;
  if (!n)
    return (
      <Box title="Notes" action={<Button size="sm" variant="primary" onClick={onAdd}><Plus className="size-3.5" /> Add notes</Button>}>
        <ul className="space-y-2">
          {s.notes.map((x) => (
            <li key={x.id}><button onClick={() => onAt(x.id)} className="flex w-full items-center gap-3 rounded-2xl border border-line bg-surface p-3.5 text-left transition-colors hover:bg-[var(--line)]">
              <BookOpen className="size-5 shrink-0 text-muted" />
              <span className="min-w-0 flex-1"><b className="block truncate font-semibold" translate="no">{x.title}</b><span className="text-[13px] text-muted">About {mins(x)} min to read · {s.cards.filter((c) => c.src?.note === x.id).length} cards{x.read ? " · read" : ""}</span></span>
              {x.read && <Check className="size-4 text-[var(--ok)]" />}
            </button></li>
          ))}
        </ul>
      </Box>
    );
  const upd = (p: Partial<typeof n>) => edit(s.id, (x) => ({ ...x, notes: x.notes.map((y) => (y.id === n.id ? { ...y, ...p } : y)) }));
  const del = () => {
    edit(s.id, (x) => ({ ...x, notes: x.notes.filter((y) => y.id !== n.id) }));
    onAt(null);
    toast("Notes deleted. Their cards stay.", { action: { label: "Undo", onClick: () => edit(s.id, (x) => ({ ...x, notes: [...x.notes, n].sort((a, b) => a.at - b.at) })) } });
  };
  return (
    <Box
      title={<input aria-label="Title" dir="auto" className="w-full min-w-0 rounded-lg bg-transparent px-1 outline-none focus:bg-surface" value={n.title} onChange={(e) => upd({ title: e.target.value })} />}
      action={
        <div className="flex flex-wrap gap-1.5">
          {s.notes.length > 1 && <Button size="sm" onClick={() => onAt(null)}>All notes</Button>}
          <Button size="sm" variant="soft" onClick={() => upd({ read: !n.read })}><Check className="size-3.5" /> {n.read ? "Mark unread" : "Mark as read"}</Button>
          <Button size="sm" variant="soft" onClick={() => setText(text === null ? n.lines.join("\n") : null)}><Pencil className="size-3.5" /> {text === null ? "Edit" : "Cancel"}</Button>
          <Button size="sm" aria-label="Delete notes" onClick={del}><Trash2 className="size-3.5" /></Button>
          <Button size="sm" variant="primary" onClick={onAdd}><Plus className="size-3.5" /> Add notes</Button>
        </div>
      }
    >
      {text !== null ? (
        <div className="space-y-3"><Area label="Notes" min={12} value={text} onChange={setText} /><Button variant="primary" onClick={() => (upd({ lines: toLines(text) }), setText(null))}>Save notes</Button></div>
      ) : (
        <>
          <p className="mb-3 text-[13px] text-muted">Lines with a card are underlined. Press any line to make a card from it.</p>
          <div className="max-w-3xl space-y-1 text-[15.5px] leading-relaxed" dir="auto">
            {n.lines.map((l, i) => {
              const c = used.get(l), on = l === line, head = isHead(l);
              return (
                <div key={i}>
                  <p ref={on ? hit : undefined} role={head ? "heading" : "button"} aria-level={head ? 3 : undefined} tabIndex={head ? undefined : 0} data-note-line onClick={head ? undefined : () => setMk({ line: l, d: makeCards([l])[0] ?? { q: "", a: l, kind: "own", line: l, score: 1 } })} onKeyDown={(e) => !head && e.key === "Enter" && (e.target as HTMLElement).click()} className={cx("rounded-lg px-1.5 py-0.5 [overflow-wrap:anywhere]", head ? "mt-4 font-display text-lg font-semibold" : "cursor-pointer hover:bg-surface", c && "underline decoration-brand-500/50 decoration-2 underline-offset-4", on && "bg-brand-500/20")} translate="no">{head ? headText(l) : l}</p>
                  {mk?.line === l && <div className="my-2 rounded-2xl border border-line bg-surface p-4"><CardEditor key={l} q={mk.d.q} a={mk.d.a} save="Add card" onClose={() => setMk(null)} onSave={(v) => { edit(s.id, (x) => ({ ...x, cards: [...x.cards, { ...fromDraft({ ...mk.d, ...v }, n.id), made: undefined }] })); setMk(null); toast.success("Card added"); }} /></div>}
                </div>
              );
            })}
          </div>
        </>
      )}
    </Box>
  );
}

/* ---------- summary ---------- */

export function Summary({ s, onNote }: { s: Subject; onNote: (note: string, line: string) => void }) {
  const [part, setPart] = useState(35), [only, setOnly] = useState("all"), notes = s.notes.filter((n) => only === "all" || n.id === only);
  const { groups, keys, kept, total } = useMemo(() => {
    let kept = 0, total = 0;
    const groups = notes.map((n) => {
      const body = n.lines.filter((l) => !isHead(l)), pick = new Set(mainLines(n.lines, Math.max(2, Math.round((body.length * part) / 100)))), out: { head: boolean; l: string }[] = [];
      total += body.length;
      n.lines.forEach((l) => { if (isHead(l)) { if (out.at(-1)?.head) out.pop(); out.push({ head: true, l }); } else if (pick.has(l)) (out.push({ head: false, l }), kept++); });
      if (out.at(-1)?.head) out.pop();
      return { n, out };
    });
    return { groups, keys: keyWords(notes.flatMap((n) => n.lines), 14), kept, total };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s.notes, part, only]);
  if (!s.notes.length) return <Box><Empty>Add notes first. The summary picks out their main lines.</Empty></Box>;
  const md = () => groups.map(({ n, out }) => `# ${n.title}\n\n${out.map((x) => (x.head ? `\n## ${headText(x.l)}\n` : `- ${x.l.replace(/^[-*•]\s*/, "")}`)).join("\n")}`).join("\n\n");
  return (
    <Box title="Summary" action={<div className="flex gap-1.5"><Button size="sm" variant="soft" onClick={() => navigator.clipboard.writeText(md()).then(() => toast.success("Copied"), () => toast.error("Couldn't copy"))}><Copy className="size-3.5" /> Copy</Button><Button size="sm" variant="soft" onClick={() => saveBlob(new Blob([md()], { type: "text/markdown" }), `${s.name} summary.md`)}><Download className="size-3.5" /> Save</Button></div>}>
      <div className="mb-4 flex flex-wrap items-end gap-4">
        <div className="w-full max-w-xs"><Range label="How much to keep" value={part} min={10} max={70} step={5} suffix="%" onChange={setPart} /></div>
        {s.notes.length > 1 && <Select value={only} onChange={setOnly} className="max-w-60"><option value="all">All notes</option>{s.notes.map((n) => <option key={n.id} value={n.id} translate="no">{n.title}</option>)}</Select>}
      </div>
      <p className="mb-4 text-[13px] text-muted">{kept} of {total} lines, in your notes’ own words. It is chosen by rules, so something important may be left out.</p>
      {!!keys.length && <div className="mb-4 flex flex-wrap gap-1.5" aria-label="Key words">{keys.map((k) => <span key={k.word} className="rounded-lg border border-line bg-surface px-2 py-1 text-[13px]" translate="no">{k.word}</span>)}</div>}
      <div className="max-w-3xl space-y-5" dir="auto">
        {groups.map(({ n, out }) => (
          <div key={n.id}>
            <h3 className="font-display text-lg font-semibold" translate="no">{n.title}</h3>
            {out.map((x, i) => (x.head ? <h4 key={i} translate="no" className="mt-3 font-semibold">{headText(x.l)}</h4> : <button key={i} title="Show in the notes" onClick={() => onNote(n.id, x.l)} className="mt-1.5 flex w-full gap-2.5 rounded-lg px-1 py-0.5 text-left leading-relaxed hover:bg-surface"><Dot c={s.color} className="mt-2.5 size-1.5" /><span translate="no" className="min-w-0 [overflow-wrap:anywhere]">{x.l.replace(/^[-*•]\s*/, "")}</span></button>))}
          </div>
        ))}
      </div>
    </Box>
  );
}

/* ---------- plan ---------- */

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export type Go = (sid: string, view: "learn" | "quiz" | "notes" | "summary", note?: string) => void;
/** Today's list stays as it was in the morning, so finished work stays ticked. */
export function useToday(list: Subject[]) {
  const p = prefs.use(), sig = JSON.stringify([dayKey(), p.minutes, p.rests, p.fresh, list.map((s) => [s.id, s.exam, s.notes.length, s.cards.length])]);
  return useMemo(() => {
    let was: { sig: string; tasks: Task[] } | null = null;
    try { was = JSON.parse(localStorage.getItem("tv.study.today") ?? "null"); } catch {}
    if (was?.sig === sig) return was.tasks;
    const tasks = plan(list, p.minutes, p.rests, p.fresh)[0]?.tasks ?? [];
    try { if (list.length) localStorage.setItem("tv.study.today", JSON.stringify({ sig, tasks })); } catch {}
    return tasks;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig]);
}
function isDone(t: Task, s: Subject | undefined, done: Record<string, boolean>) {
  if (done[t.id] !== undefined) return done[t.id];
  if (!s || t.day !== dayKey()) return false;
  if (t.what === "learn") return learntToday(s) >= t.n;
  if (t.what === "repeat") return !queue(s, 0).due.length;
  if (t.what === "read") return !s.notes.some((n) => !n.read && t.label.includes(`“${n.title}”`));
  if (t.what === "quiz") return !!s.quizzes?.some((q) => dayKey(q.at) === t.day);
  return false;
}
export function TaskRow({ t, s, go }: { t: Task; s?: Subject; go?: Go }) {
  const done = ticks.use(), on = isDone(t, s, done), exam = t.what === "exam";
  const open = () => go?.(t.sid, t.what === "read" ? "notes" : t.what === "quiz" ? "quiz" : t.what === "final" ? "summary" : "learn", s?.notes.find((n) => t.label.includes(`“${n.title}”`))?.id);
  return (
    <li className={cx("flex items-center gap-3 rounded-xl px-2 py-2", exam && "border border-[var(--warn)]/50 bg-[var(--warn)]/8")}>
      {!exam && <button role="checkbox" aria-checked={on} aria-label={t.label} onClick={() => ticks.set((d) => ({ ...Object.fromEntries(Object.entries(d).slice(-300)), [t.id]: !on }))} className={cx("grid size-6 shrink-0 place-items-center rounded-lg border-2 transition-colors", on ? "border-brand-500 bg-brand-500 text-white" : "border-[var(--line-strong)] hover:border-brand-500")}>{on && <Check className="size-3.5" strokeWidth={3} />}</button>}
      <span className={cx("min-w-0 flex-1", on && "text-muted line-through decoration-1")}><span className={exam ? "font-semibold" : undefined}>{t.label}</span>{!exam && s && <span className="flex items-center gap-1.5 text-[13px] text-muted"><Dot c={s.color} className="size-2" /> {s.name} · {t.min} min</span>}</span>
      {go && !exam && !on && <Button size="sm" variant="soft" onClick={open}>{t.what === "read" ? "Read" : "Start"}</Button>}
    </li>
  );
}
function ics(days: ReturnType<typeof plan>, list: Subject[]) {
  const e = (s: string) => s.replace(/[\\;,]/g, "\\$&").replace(/\n/g, "\\n"), d = (at: number, add = 0) => { const x = new Date(at); x.setDate(x.getDate() + add); return `${x.getFullYear()}${String(x.getMonth() + 1).padStart(2, "0")}${String(x.getDate()).padStart(2, "0")}`; }, stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, "");
  const ev = days.filter((x) => x.tasks.length).flatMap((x) => {
    const exams = x.tasks.filter((t) => t.what === "exam"), work = x.tasks.filter((t) => t.what !== "exam"), name = (t: Task) => list.find((s) => s.id === t.sid)?.name ?? "";
    const one = (id: string, sum: string, desc = "") => ["BEGIN:VEVENT", `UID:${id}-${x.day}@study`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${d(x.at)}`, `DTEND;VALUE=DATE:${d(x.at, 1)}`, `SUMMARY:${e(sum)}`, ...(desc ? [`DESCRIPTION:${e(desc)}`] : []), "END:VEVENT"];
    return [...exams.flatMap((t) => one(t.sid, t.label)), ...(work.length ? one("study", `Study: ${work.reduce((n, t) => n + t.min, 0)} min`, work.map((t) => `${name(t)}: ${t.label} (${t.min} min)`).join("\n")) : [])];
  });
  // Lines longer than 75 bytes must be folded.
  const fold = (l: string) => { const out: string[] = []; let cur = "", n = 0; for (const ch of l) { const b = new TextEncoder().encode(ch).length; if (n + b > 73) (out.push(cur), (cur = " "), (n = 1)); cur += ch; n += b; } return [...out, cur].join("\r\n"); };
  return new Blob([["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Kitnuvo//Study Room//EN", ...ev, "END:VCALENDAR"].map(fold).join("\r\n") + "\r\n"], { type: "text/calendar" });
}
export function Plan({ go }: { go: Go }) {
  const { list } = useStudy(), p = prefs.use(), today = useToday(list);
  const days = useMemo(() => plan(list, p.minutes, p.rests, p.fresh), [list, p.minutes, p.rests, p.fresh]), shown = days.map((d, i) => (i ? d : { ...d, tasks: today, min: today.reduce((n, t) => n + t.min, 0) }));
  const worst = Math.max(0, ...days.map((d) => d.min)), dated = list.filter((s) => (daysTo(s) ?? -1) >= 0);
  return (
    <div className="space-y-4">
      <Box title="Exam dates">
        {!list.length ? <Empty>Add a subject first.</Empty> : (
          <div className="grid gap-5 lg:grid-cols-2">
            <ul className="space-y-2">
              {list.map((s) => { const d = daysTo(s); return (
                <li key={s.id} className="flex flex-wrap items-center gap-2"><Dot c={s.color} /><span className="min-w-24 flex-1 truncate font-medium" translate="no">{s.name}</span><Input type="date" aria-label={`Exam date for ${s.name}`} className="w-40" value={s.exam ?? ""} onChange={(e) => edit(s.id, (x) => ({ ...x, exam: e.target.value || undefined }))} style={{ width: 160 }} /><span className="tabular w-20 text-[13px] text-muted">{d === undefined ? "No date" : d < 0 ? "Over" : d === 0 ? "Today" : `${d} day${d > 1 ? "s" : ""}`}</span></li>
              ); })}
            </ul>
            <div className="space-y-4">
              <Range label="Study time a day" value={p.minutes} min={15} max={360} step={15} suffix=" min" onChange={(minutes) => prefs.set({ ...p, minutes })} />
              <div><Label>Days off</Label><div className="flex flex-wrap gap-1.5">{DAYS.map((d, i) => <button key={d} aria-pressed={p.rests.includes(i)} onClick={() => prefs.set({ ...p, rests: p.rests.includes(i) ? p.rests.filter((x) => x !== i) : p.rests.length < 6 ? [...p.rests, i] : p.rests })} className={cx("rounded-lg border px-2.5 py-1.5 text-[13px] font-medium", p.rests.includes(i) ? "border-brand-500 bg-brand-500 text-white" : "border-line bg-surface hover:bg-[var(--line)]")}>{d}</button>)}</div></div>
            </div>
          </div>
        )}
      </Box>
      {dated.length > 0 ? (
        <Box title="Your plan" action={<Button size="sm" variant="soft" onClick={() => saveBlob(ics(shown, list), "study-plan.ics")}><CalendarPlus className="size-3.5" /> Add to my calendar</Button>}>
          {worst > p.minutes * 1.35 && <p className="mb-3 rounded-xl border border-[var(--warn)]/50 bg-[var(--warn)]/8 p-3 text-sm">There is a lot to do before the exam. The busiest day needs about {worst} minutes. Start early, study longer each day, or pause cards you already know.</p>}
          <p className="mb-3 text-[13px] text-muted">The plan reads your notes first, brings new cards in early and leaves the last two days for going over everything. It changes as you study.</p>
          <ol className="space-y-3">
            {shown.filter((d, i) => i === 0 || d.tasks.length).map((d) => (
              <li key={d.day} className="grid gap-x-4 gap-y-1 rounded-2xl border border-line bg-surface p-3 sm:grid-cols-[8.5rem_1fr]">
                <div className="px-2 pt-1.5"><b className="font-semibold">{d.day === dayKey() ? "Today" : new Date(d.at).toLocaleDateString(dateLang("en"), { weekday: "short", day: "numeric", month: "short" })}</b><div className="tabular text-[13px] text-muted">{d.min ? `${d.min} min` : ""}</div></div>
                <ul>{d.tasks.length ? d.tasks.map((t) => <TaskRow key={t.id} t={t} s={list.find((s) => s.id === t.sid)} go={d.day === dayKey() ? go : undefined} />) : <li className="px-2 py-2 text-muted">Nothing planned</li>}</ul>
              </li>
            ))}
          </ol>
        </Box>
      ) : list.length > 0 && <Box><Empty>Add an exam date above and the days before it are planned for you.</Empty></Box>}
    </div>
  );
}

/* ---------- progress ---------- */

export function Bars({ v, tip, color = "var(--color-brand-500)", h = 96 }: { v: { k: string; n: number; label: string }[]; tip: (x: { n: number; label: string }) => string; color?: string; h?: number }) {
  const max = Math.max(1, ...v.map((x) => x.n));
  return <div className="flex items-end gap-1" style={{ height: h + 20 }}>{v.map((x) => <div key={x.k} className="group flex min-w-0 flex-1 flex-col items-center gap-1" title={tip(x)}><span className="tabular text-[11px] leading-none text-muted opacity-0 group-hover:opacity-100">{x.n}</span><div className="w-full max-w-7 rounded-t" style={{ height: Math.max(x.n ? 4 : 2, (x.n / max) * (h - 16)), background: x.n ? color : "var(--line-strong)" }} /><span className="text-[11px] leading-none text-muted">{x.label}</span></div>)}</div>;
}
const back = (n: number) => { const d = new Date(dayStart()); d.setDate(d.getDate() - n); return d.getTime(); };
export function Progress() {
  const { list } = useStudy(), l = log.use(), days = Array.from({ length: 14 }, (_, i) => back(13 - i)), all = Object.values(l), at = (t: number): DayLog => l[dayKey(t)] ?? { cards: 0, right: 0, min: 0 };
  const cards = all.reduce((n, d) => n + d.cards, 0), right = all.reduce((n, d) => n + d.right, 0), min = all.reduce((n, d) => n + d.min, 0), wd = (t: number) => new Date(t).toLocaleDateString(dateLang("en"), { weekday: "narrow" }), full = (t: number) => new Date(t).toLocaleDateString(dateLang("en"), { day: "numeric", month: "short" });
  const ahead = Array.from({ length: 14 }, (_, i) => { const a = dayStart() + i * DAY, n = list.reduce((k, s) => k + active(s).filter((c) => c.m.state !== "new" && (i ? c.m.due >= a : true) && c.m.due < a + DAY).length, 0); return { k: String(i), n, label: wd(a), t: a }; });
  const first = new Date(back(83)).getDay();
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[["Days in a row", streak(l)], ["Cards answered", cards.toLocaleString("en-IN")], ["Remembered", cards ? `${Math.round((right / cards) * 100)}%` : "–"], ["Focus time", min >= 60 ? `${Math.floor(min / 60)} h ${Math.round(min % 60)} min` : `${Math.round(min)} min`]].map(([k, v]) => <div key={k} className="glass rounded-2xl p-4"><div className="text-[13px] text-muted">{k}</div><div className="tabular mt-0.5 font-display text-2xl font-bold">{v}</div></div>)}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Box title="Cards each day"><Bars v={days.map((t) => ({ k: dayKey(t), n: at(t).cards, label: wd(t) }))} tip={(x) => `${x.n} cards`} /></Box>
        <Box title="Coming back in the next two weeks"><Bars color="#2f6fdb" v={ahead} tip={(x) => `${x.n} cards to repeat`} /></Box>
      </div>
      <Box title="Last 12 weeks">
        <div className="grid w-fit grid-flow-col grid-rows-7 gap-1" role="img" aria-label={`Studied on ${all.filter((d) => d.cards || d.min).length} days`}>
          {Array.from({ length: first }, (_, i) => <i key={`e${i}`} className="size-4" />)}
          {Array.from({ length: 84 }, (_, i) => { const t = back(83 - i), d = at(t), v = d.cards + d.min; return <i key={t} title={`${full(t)}: ${d.cards} cards, ${Math.round(d.min)} min`} className="size-4 rounded" style={{ background: v ? `color-mix(in oklab, var(--color-brand-500) ${Math.min(100, 28 + v * 1.4)}%, var(--card))` : "var(--line)" }} />; })}
        </div>
        <p className="mt-3 text-[13px] text-muted">A day counts for your row after 5 cards, 5 quiz questions or 5 minutes of focus. Days change at 4 in the morning.</p>
      </Box>
      <Box title="How well you know each subject">
        {!list.length ? <Empty>No subjects yet.</Empty> : (
          <ul className="space-y-4">
            {list.map((s) => {
              const c = active(s), known = c.filter((x) => x.m.state === "review" && x.m.gap >= 21).length, nearly = c.filter((x) => x.m.state === "review" && x.m.gap < 21).length, learning = c.filter((x) => x.m.state === "learn").length, rest = c.length - known - nearly - learning, seg: [string, number, string][] = [["Known well", known, "var(--ok)"], ["Settling", nearly, "#5b9bd5"], ["Learning", learning, "var(--warn)"], ["New", rest, "var(--line-strong)"]];
              return <li key={s.id}><div className="mb-1.5 flex items-center gap-2 font-medium"><Dot c={s.color} /> {s.name}<span className="ml-auto text-[13px] font-normal text-muted">{c.length} cards</span></div><div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-surface">{seg.map(([n, v, col]) => v > 0 && <i key={n} title={`${n}: ${v}`} style={{ width: `${(v / Math.max(1, c.length)) * 100}%`, background: col }} />)}</div><div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">{seg.map(([n, v, col]) => <span key={n} className="inline-flex items-center gap-1.5"><Dot c={col} className="size-2" />{n} {v}</span>)}</div></li>;
            })}
          </ul>
        )}
      </Box>
    </div>
  );
}
