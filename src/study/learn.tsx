"use client";

// Learning cards when they are due, and quizzes.
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, Check, Pause, Pencil, RotateCcw, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Chips } from "@/components/editor";
import { typing } from "@/components/stage";
import { Button, Input, Label, Range, Toggle, cx } from "@/components/ui";
import { dur, ease } from "@/lib/motion";
import { Area, Ask, Box, CardEditor, Dot, Empty, KINDS, Made, Source } from "./bits";
import { check, covered, keyWords, makeQuiz, type Q } from "./make";
import { DAY, MIN, rate, wait, type Memory, type Rate } from "./srs";
import { active, answer, edit, examTime, note, patchCard, prefs, queue, useStudy, type Card, type Subject } from "./store";

const RATES: [Rate, string, string][] = [[1, "Again", "var(--bad)"], [2, "Hard", "var(--warn)"], [3, "Good", "var(--ok)"], [4, "Easy", "#2f6fdb"]];
const gapOf = (m: Memory, now: number) => wait(m.state === "review" ? m.gap * DAY : m.due - now);
type Pick = { s: Subject; c: Card };

export function Learn({ sid, onEnd, onNote }: { sid?: string; onEnd: () => void; onNote: (sid: string, note: string, line: string) => void }) {
  const { list } = useStudy(), p = prefs.use();
  const subs = useMemo(() => list.filter((s) => !sid || s.id === sid), [list, sid]);
  const [open, setOpen] = useState(false), [fix, setFix] = useState(false), [typed, setTyped] = useState(""), [write, setWrite] = useState(false);
  const [done, setDone] = useState<{ sid: string; cid: string; m: Memory; r: Rate }[]>([]);
  const [now, setNow] = useState(() => Date.now()), hold = useRef<string | null>(null);
  const q = subs.map((s) => ({ s, q: queue(s, p.fresh, now) }));
  const take = (k: "learn" | "due" | "fresh" | "later") => q.flatMap(({ s, q }) => q[k].map((c): Pick => ({ s, c })));
  const learn = take("learn"), due = take("due"), fresh = take("fresh"), later = take("later").filter((x) => x.c.m.due - now < 20 * MIN).sort((a, b) => a.c.m.due - b.c.m.due);
  const line = [...learn, ...due, ...fresh, ...later], last = done.at(-1)?.cid;
  const cur = line.find((x) => x.c.id === hold.current) ?? line.find((x) => x.c.id !== last) ?? line[0];
  hold.current = cur?.c.id ?? null;
  const left = line.length;
  const go = useCallback((r: Rate) => {
    if (!cur) return;
    setDone((d) => [...d, { sid: cur.s.id, cid: cur.c.id, m: cur.c.m, r }]);
    answer(cur.s, cur.c, r);
    hold.current = null;
    setOpen(false);
    setTyped("");
    setNow(Date.now());
  }, [cur]);
  const undo = useCallback(() => {
    const d = done.at(-1);
    if (!d) return;
    patchCard(d.sid, d.cid, { m: d.m });
    note({ cards: -1, right: d.r > 1 ? -1 : 0 });
    hold.current = d.cid;
    setDone((x) => x.slice(0, -1));
    setOpen(true);
  }, [done]);
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (fix || e.ctrlKey || e.metaKey || e.altKey) return;
      if (typing(e)) return;
      if ((e.key === " " || e.key === "Enter") && !open && cur) (e.preventDefault(), setOpen(true));
      else if (e.key === " " && open) (e.preventDefault(), go(3));
      else if (open && /^[1-4]$/.test(e.key)) go(+e.key as Rate);
      else if (e.key === "z") undo();
      else if (e.key === "e" && cur) (e.preventDefault(), setFix(true));
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [cur, fix, go, open, undo]);
  const top = (
    <div className="flex items-center gap-2">
      <Button size="sm" onClick={onEnd}><ArrowLeft className="size-4" /> Stop</Button>
      <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface" role="progressbar" aria-label="Cards done" aria-valuenow={done.length} aria-valuemax={done.length + left}>
        <motion.div className="h-full rounded-full bg-brand-500" animate={{ width: `${(done.length / Math.max(1, done.length + left)) * 100}%` }} transition={{ duration: dur.slow, ease }} />
      </div>
      <span className="tabular text-[13px] text-muted" aria-live="polite">{left} left</span>
      <Button size="sm" disabled={!done.length} onClick={undo} aria-label="Undo last answer" title="Undo last answer (Z)"><Undo2 className="size-4" /></Button>
    </div>
  );
  if (!cur) {
    const good = done.filter((d) => d.r > 1).length, next = Math.min(...subs.flatMap((s) => active(s).filter((c) => c.m.state !== "new").map((c) => c.m.due)));
    const more = subs.reduce((n, s) => n + active(s).filter((c) => c.m.state === "new").length, 0);
    return (
      <Box>
        <Empty action={<div className="flex flex-wrap justify-center gap-2"><Button variant="primary" onClick={onEnd}>Done</Button>{more > 0 && <Button variant="soft" onClick={() => { subs.forEach((s) => edit(s.id, (x) => ({ ...x }))); prefs.set((v) => ({ ...v, fresh: v.fresh + 10 })); setNow(Date.now()); }}>Learn 10 more a day ({more} waiting)</Button>}{done.length > 0 && <Button onClick={undo}><Undo2 className="size-4" /> Undo last</Button>}</div>}>
          <span className="mb-2 block font-display text-2xl font-semibold text-fg">{done.length ? "That's all for now" : "Nothing to repeat right now"}</span>
          {done.length > 0 && <>You answered {done.length} card{done.length > 1 ? "s" : ""} and remembered {good}. </>}
          {Number.isFinite(next) && <>The next one comes back in {wait(Math.max(MIN, next - Date.now()))}.</>}
        </Empty>
      </Box>
    );
  }
  const { s, c } = cur, short = c.a.length <= 40 && !c.a.includes("\n"), r = write && open && typed.trim() ? check(typed, c.a) : null;
  return (
    <div className="mx-auto w-full max-w-3xl space-y-4">
      {top}
      <Box className="sm:p-7">
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-muted">
          <Dot c={s.color} /> {s.name} · {KINDS[c.kind]}{c.m.state === "new" && <span className="rounded-md bg-brand-500/15 px-1.5 py-0.5 font-medium text-fg">New</span>}
          <span className="ml-auto flex gap-1">
            <Button size="sm" onClick={() => setFix(!fix)} aria-label="Edit card" title="Edit card (E)"><Pencil className="size-3.5" /></Button>
            <Button size="sm" aria-label="Pause card" title="Don't show this card any more" onClick={() => { patchCard(s.id, c.id, { off: true }); hold.current = null; setOpen(false); toast("Card paused", { action: { label: "Undo", onClick: () => patchCard(s.id, c.id, { off: undefined }) } }); }}><Pause className="size-3.5" /></Button>
          </span>
        </div>
        {fix ? (
          <div className="mt-4"><CardEditor q={c.q} a={c.a} about={c.about} onClose={() => setFix(false)} onSave={(v) => (patchCard(s.id, c.id, { ...v, made: undefined }), setFix(false))} /></div>
        ) : (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={c.id + done.length} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: dur.fast, ease }}>
              <div dir="auto" className="grid min-h-40 place-items-center py-6 text-center">
                <div>
                  {c.about && <div className="mb-2 text-sm text-muted" translate="no">{c.about}</div>}
                  <div data-question className={cx("whitespace-pre-wrap text-balance font-display font-semibold leading-snug [overflow-wrap:anywhere]", c.q.length > 130 ? "text-xl" : "text-2xl sm:text-[1.7rem]")}><Ask q={c.q} /></div>
                </div>
              </div>
              {write && short && !open && <form className="mx-auto mb-4 flex max-w-sm gap-2" onSubmit={(e) => (e.preventDefault(), (document.activeElement as HTMLElement)?.blur(), setOpen(true))}><Input autoFocus dir="auto" aria-label="Your answer" placeholder="Your answer" value={typed} onChange={(e) => setTyped(e.target.value)} /></form>}
              {open ? (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.base, ease }} className="border-t border-line pt-5">
                  {r && <p className="mb-2 text-center text-sm" style={{ color: r === "no" ? "var(--bad)" : r === "near" ? "var(--warn)" : "var(--ok)" }}>You wrote “{typed.trim()}”. {r === "right" ? "That matches." : r === "near" ? "Very close. Check the spelling." : "That's different."}</p>}
                  <div data-answer dir="auto" className={cx("mx-auto w-fit max-w-full whitespace-pre-wrap text-lg leading-relaxed [overflow-wrap:anywhere]", c.a.includes("\n") ? "text-left" : "text-center")} translate="no">{c.a}</div>
                  <div className="mt-5 space-y-1.5"><Made c={c} onOk={() => patchCard(s.id, c.id, { made: undefined })} /><Source key={c.id} s={s} c={c} onNote={(n, l) => onNote(s.id, n, l)} /></div>
                </motion.div>
              ) : null}
            </motion.div>
          </AnimatePresence>
        )}
      </Box>
      {!fix && (open ? (
        <div className="grid grid-cols-4 gap-2">
          {RATES.map(([v, n, col]) => (
            <button key={v} onClick={() => go(v)} className="glass rounded-2xl px-1 py-2.5 text-center transition-transform hover:-translate-y-0.5 active:translate-y-0" style={{ borderBottom: `3px solid ${col}` }}>
              <span className="block font-semibold">{n}</span>
              <span className="block text-xs text-muted">{gapOf(rate(c.m, v, now, examTime(s), 0.5), now)}</span>
            </button>
          ))}
        </div>
      ) : (
        <Button variant="primary" size="lg" className="w-full" onClick={() => setOpen(true)}>Show answer</Button>
      ))}
      <div className="flex flex-wrap items-center justify-between gap-3 text-[13px] text-muted">
        <Toggle label="Type short answers" checked={write} onChange={setWrite} />
        <span className="hidden sm:block">Space shows the answer, 1 to 4 rates it, Z goes back</span>
      </div>
    </div>
  );
}

/* ---------- quiz ---------- */

type Ans = { given: string; ok: boolean | null };
export function Quiz({ s, onNote }: { s: Subject; onNote: (note: string, line: string) => void }) {
  const cards = active(s);
  const [n, setN] = useState(10), [types, setTypes] = useState<Q["type"][]>(["pick", "type", "short"]), [from, setFrom] = useState<"all" | "hard" | "seen">("all");
  const [qs, setQs] = useState<Q[] | null>(null), [at, setAt] = useState(0), [ans, setAns] = useState<Record<number, Ans>>({}), [text, setText] = useState("");
  const pool = from === "all" ? cards : from === "seen" ? cards.filter((c) => c.m.state !== "new") : cards.filter((c) => c.m.slips > 0 || c.m.ease < 2.3);
  const start = (from: Card[] = pool, count = n) => {
    const made = makeQuiz(from, count, types, keyWords(s.notes.flatMap((x) => x.lines), 30).map((k) => k.word));
    if (!made.length) return toast.error("These cards don't suit the kinds of question you chose. Tick another kind.");
    setQs(made);
    setAt(0);
    setAns({});
    setText("");
  };
  const q = qs?.[at], a = ans[at], c = q && s.cards.find((x) => x.id === q.card), end = qs && at >= qs.length;
  const mark = (given: string, ok: boolean | null) => {
    setAns((x) => ({ ...x, [at]: { given, ok } }));
    if (ok !== null && (a?.ok ?? null) === null) note({ quiz: 1 });
  };
  const next = () => (setAt(at + 1), setText(""));
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (!q || typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      const i = +e.key - 1;
      if (!a && q.options?.[i]) mark(q.options[i], q.options[i] === q.a);
      else if (a && a.ok !== null && e.key === "Enter" && (e.target as HTMLElement).tagName !== "BUTTON") (e.preventDefault(), next());
    };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  });
  if (cards.length < 4) return <Box><Empty>A quiz needs at least 4 cards. Add notes or write a few cards first.</Empty></Box>;
  if (!qs)
    return (
      <Box title="Test yourself">
        <div className="max-w-lg space-y-5">
          <Range label="Questions" value={Math.min(n, 40)} min={3} max={40} onChange={setN} />
          <div><Label>Which cards</Label><Chips value={from} onChange={setFrom} options={[["all", `All (${cards.length})`], ["seen", "Learnt so far"], ["hard", "The hard ones"]]} /></div>
          <div className="space-y-2">
            <Label>Kinds of question</Label>
            {([["pick", "Choose the answer"], ["type", "Type a word or number"], ["short", "Write a short answer and mark it yourself"]] as const).map(([k, l]) => <Toggle key={k} label={l} checked={types.includes(k)} onChange={(v) => setTypes(v ? [...types, k] : types.filter((x) => x !== k))} />)}
          </div>
          <Button variant="primary" size="lg" disabled={pool.length < 1 || !types.length} onClick={() => start()}>Start the quiz</Button>
          {pool.length < 1 && <p className="text-sm text-muted">{from === "hard" ? "No hard cards yet. Cards you forget while learning end up here." : "Learn some cards first."}</p>}
          {!!s.quizzes?.length && <p className="text-sm text-muted">Last time: {s.quizzes.at(-1)!.right} of {s.quizzes.at(-1)!.n}. Best: {Math.round(Math.max(...s.quizzes.map((x) => x.right / x.n)) * 100)}%.</p>}
        </div>
      </Box>
    );
  if (end) {
    const right = qs.filter((_, i) => ans[i]?.ok).length, wrong = qs.map((x, i) => ({ x, a: ans[i], c: s.cards.find((c) => c.id === x.card) })).filter((x) => !x.a?.ok);
    return (
      <Box>
        <div className="py-4 text-center">
          <div className="tabular font-display text-5xl font-bold" data-score>{right} / {qs.length}</div>
          <p className="mt-2 text-muted">{right === qs.length ? "Everything right." : right / qs.length >= 0.7 ? "Good. Go over the ones below." : "These need another look. Learn them again, then retry."}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {wrong.length > 0 && <Button variant="primary" onClick={() => { edit(s.id, (v) => ({ ...v, cards: v.cards.map((c) => (wrong.some((w) => w.x.card === c.id) ? { ...c, m: { ...c.m, state: "learn", step: 0, due: Date.now(), slips: c.m.slips + 1 } } : c)) })); toast.success(`${wrong.length} card${wrong.length > 1 ? "s" : ""} will come up first when you learn`); }}>Learn these again</Button>}
            {wrong.length > 0 && <Button variant="soft" onClick={() => start(wrong.flatMap((w) => (w.c ? [w.c] : [])), wrong.length)}>Quiz only these</Button>}
            <Button variant="soft" onClick={() => setQs(null)}><RotateCcw className="size-4" /> New quiz</Button>
          </div>
        </div>
        <div className="space-y-2">
          {wrong.map((w, i) => (
            <div key={i} className="rounded-2xl border border-line bg-surface p-3.5" dir="auto">
              <div className="font-medium"><Ask q={w.x.q} /></div>
              {w.a?.given && <div className="mt-1 text-sm text-[var(--bad)]">You: {w.a.given}</div>}
              <div className="mt-0.5 whitespace-pre-wrap text-sm text-[var(--ok)]">Card: <span translate="no">{w.x.a}</span></div>
              {w.c && <Source s={s} c={w.c} onNote={onNote} />}
            </div>
          ))}
        </div>
      </Box>
    );
  }
  const finish = () => {
    const right = qs.filter((_, i) => ans[i]?.ok).length;
    edit(s.id, (v) => ({ ...v, quizzes: [...(v.quizzes ?? []).slice(-29), { at: Date.now(), right, n: qs.length }] }));
    next();
  };
  const words = a && q!.type === "short" ? covered(a.given, q!.a) : [];
  return (
    <Box>
      <div className="flex items-center gap-3 text-[13px] text-muted">
        <span className="tabular">Question {at + 1} of {qs.length}</span>
        <div className="flex flex-1 gap-1">{qs.map((_, i) => <i key={i} className="h-1.5 flex-1 rounded-full" style={{ background: ans[i]?.ok ? "var(--ok)" : ans[i]?.ok === false ? "var(--bad)" : i === at ? "var(--color-brand-500)" : "var(--line-strong)" }} />)}</div>
        <Button size="sm" onClick={() => setQs(null)}><X className="size-3.5" /> Stop</Button>
      </div>
      <motion.div key={at} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: dur.base, ease }} className="mx-auto max-w-2xl py-6">
        {q!.about && <div className="text-sm text-muted">{q!.about}</div>}
        <h3 dir="auto" className="text-balance font-display text-2xl font-semibold leading-snug [overflow-wrap:anywhere]" data-question><Ask q={q!.q} /></h3>
        {q!.type === "pick" && (
          <div className="mt-5 grid gap-2">
            {q!.options!.map((o, i) => {
              const good = a && o === q!.a, bad = a && a.given === o && !a.ok;
              return (
                <button key={o} dir="auto" disabled={!!a} onClick={() => mark(o, o === q!.a)} className={cx("flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors", good ? "border-[var(--ok)] bg-[var(--ok)]/10" : bad ? "border-[var(--bad)] bg-[var(--bad)]/10" : "border-line bg-surface enabled:hover:bg-[var(--line)]")}>
                  <span className="tabular grid size-6 shrink-0 place-items-center rounded-lg border border-line text-xs">{good ? <Check className="size-3.5" /> : bad ? <X className="size-3.5" /> : i + 1}</span>
                  <span translate="no" className="min-w-0 [overflow-wrap:anywhere]">{o}</span>
                </button>
              );
            })}
          </div>
        )}
        {q!.type === "type" && (
          <form className="mt-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (a) return at + 1 === qs.length ? finish() : next(); if (text.trim()) mark(text.trim(), check(text, q!.a) !== "no"); }}>
            <Input key={at} autoFocus dir="auto" aria-label="Your answer" placeholder="Your answer" readOnly={!!a} value={a?.given ?? text} onChange={(e) => setText(e.target.value)} />
            {!a && <Button type="submit" variant="primary" disabled={!text.trim()}>Check</Button>}
          </form>
        )}
        {q!.type === "short" && !a && (
          <div className="mt-5 space-y-2">
            <Area key={at} autoFocus label="Your answer" placeholder="Write what you remember" min={3} value={text} onChange={setText} />
            <Button variant="primary" onClick={() => mark(text.trim(), null)}>Compare with the card</Button>
          </div>
        )}
        {a && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.base, ease }} className="mt-5 space-y-3">
            {q!.type === "short" && <div dir="auto" className="rounded-2xl border border-line bg-surface p-3.5 text-sm"><b>You wrote:</b> {a.given || "nothing"}</div>}
            {(q!.type !== "pick" || !a.ok) && <div dir="auto" className="whitespace-pre-wrap rounded-2xl border border-line bg-surface p-3.5"><b className="text-sm">The card says:</b>{"\n"}<span translate="no">{q!.a}</span></div>}
            {q!.type === "type" && <p className="text-sm" style={{ color: a.ok ? "var(--ok)" : "var(--bad)" }}>{check(a.given, q!.a) === "right" ? "That matches." : a.ok ? "Close enough. Check the spelling." : "That's different from the card."}</p>}
            {!!words.length && <p className="flex flex-wrap items-center gap-1.5 text-sm"><span className="text-muted">Key words:</span>{words.map((w) => <span key={w.word} className={cx("rounded-md border px-1.5 py-0.5", w.there ? "border-[var(--ok)]/40 text-[var(--ok)]" : "border-line text-muted line-through decoration-1")}>{w.word}</span>)}</p>}
            {a.ok === null ? (
              <div className="flex flex-wrap items-center gap-2"><span className="text-sm">Were you right?</span><Button size="sm" variant="soft" onClick={() => mark(a.given, true)}><Check className="size-3.5" /> Yes</Button><Button size="sm" variant="soft" onClick={() => mark(a.given, false)}><X className="size-3.5" /> Not yet</Button></div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="primary" onClick={() => (at + 1 === qs.length ? finish() : next())}>{at + 1 === qs.length ? "See my score" : "Next question"}</Button>
                {q!.type === "type" && !a.ok && <Button size="sm" onClick={() => mark(a.given, true)}>My answer was right</Button>}
              </div>
            )}
            {c && <Source s={s} c={c} onNote={onNote} />}
          </motion.div>
        )}
      </motion.div>
      <p className="text-center text-xs text-muted">Questions come from your cards. If one looks wrong, trust your notes and edit the card.</p>
    </Box>
  );
}
