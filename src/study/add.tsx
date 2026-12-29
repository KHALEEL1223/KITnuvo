"use client";

// Adding notes: read a file or pasted text, check the words, then choose which cards to keep.
import { ArrowLeft, Check, FileText, Loader2, Pencil, Sparkles } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "@/lib/toast";
import { Status, useJob } from "@/components/editor";
import { Button, Input, Label, Range, Select, cx } from "@/components/ui";
import { AI_SIZE, aiCards } from "./ai";
import { Area, Ask, Box, CardEditor, Empty, KINDS } from "./bits";
import { choose, makeCards, toLines, type Draft } from "./make";
import { addSubject, edit, fromDraft, uid, useStudy, type Note } from "./store";

export type Page = { title: string; text: string; scan: boolean };
type Item = Draft & { id: string; note: number; made?: "ai"; edited?: boolean; off?: boolean };

export function AddNotes({ pages: first, sid, onClose, onDone }: { pages: Page[]; sid?: string; onClose: () => void; onDone: (sid: string, cards: number) => void }) {
  const { list } = useStudy(), [pages, setPages] = useState(first), [to, setTo] = useState(sid ?? list[0]?.id ?? "new"), [name, setName] = useState(first[0]?.title && !list.length ? first[0].title : ""), [step, setStep] = useState<"text" | "cards">("text"), [at, setAt] = useState(0);
  const [items, setItems] = useState<Item[]>([]), [max, setMax] = useState(30), [fix, setFix] = useState<string | null>(null), job = useJob();
  const p = pages[at], scan = pages.some((x) => x.scan), words = pages.reduce((n, x) => n + (x.text.match(/\S+/g)?.length ?? 0), 0);
  const lines = useMemo(() => (step === "cards" ? pages.map((x) => toLines(x.text)) : []), [pages, step]), found = useMemo(() => lines.map(makeCards), [lines]), total = found.reduce((n, f) => n + f.length, 0);
  const pick = (n: number) => found.flatMap((f, i) => choose(f, Math.max(3, Math.round((n * f.length) / Math.max(1, total)))).map((d): Item => ({ ...d, id: uid(), note: i })));
  const next = () => {
    if (!words) return toast.error("There are no words to work with yet.");
    const ls = pages.map((x) => toLines(x.text)), f = ls.map(makeCards), n = f.reduce((k, x) => k + x.length, 0), m = Math.min(max, n || 1);
    setItems(f.flatMap((x, i) => choose(x, Math.max(3, Math.round((m * x.length) / Math.max(1, n)))).map((d): Item => ({ ...d, id: uid(), note: i }))));
    setStep("cards");
    scrollTo({ top: 0 });
  };
  const ai = () => job.run(async (c) => {
    let made = 0, dropped = 0;
    for (const [i, l] of lines.entries()) {
      const r = await aiCards(l, c);
      dropped += r.dropped;
      made += r.cards.length;
      setItems((x) => [...x, ...r.cards.map((d): Item => ({ ...d, id: uid(), note: i, made: "ai" }))]);
    }
    toast[made ? "success" : "error"](made ? `${made} more cards. Check them against your notes.` : "The AI didn't write any cards that match your notes.", dropped ? { description: `${dropped} left out because their answers weren't in your notes.` } : undefined);
  });
  const on = items.filter((x) => !x.off);
  const save = () => {
    const s = to === "new" ? addSubject(name || pages[0].title) : list.find((x) => x.id === to)!, notes: Note[] = pages.map((x, i) => ({ id: uid(), title: x.title.trim() || "Notes", at: Date.now() + i, lines: lines[i] }));
    edit(s.id, (x) => ({ ...x, notes: [...x.notes, ...notes], cards: [...x.cards, ...on.map((d) => ({ ...fromDraft(d, notes[d.note].id, d.made ?? "rules"), ...(d.edited ? { made: undefined } : {}) }))] }));
    onDone(s.id, on.length);
  };
  const where = (
    <div className="flex flex-wrap items-end gap-3">
      <div className="min-w-44"><Label>Subject</Label><Select value={to} onChange={setTo}>{list.map((s) => <option key={s.id} value={s.id} translate="no">{s.name}</option>)}<option value="new">New subject</option></Select></div>
      {to === "new" && <div className="min-w-44 flex-1"><Label>Its name</Label><Input dir="auto" aria-label="Subject name" placeholder="Like Biology" value={name} onChange={(e) => setName(e.target.value)} /></div>}
    </div>
  );
  if (step === "text")
    return (
      <Box title="Check the words" action={<Button size="sm" onClick={onClose}>Cancel</Button>}>
        <div className="space-y-4">
          {scan && <p className="rounded-xl border border-[var(--warn)]/50 bg-[var(--warn)]/8 p-3 text-sm">These words were read from a picture. Fix any mistakes first, because the cards copy them.</p>}
          {pages.length > 1 && <div className="flex flex-wrap gap-1.5">{pages.map((x, i) => <button key={i} aria-pressed={i === at} onClick={() => setAt(i)} className={cx("inline-flex max-w-56 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[13px] font-medium", i === at ? "border-brand-500 bg-brand-500 text-white" : "border-line bg-surface")}><FileText className="size-3.5 shrink-0" /><span className="truncate">{x.title || "Notes"}</span></button>)}</div>}
          <div><Label>Title</Label><Input dir="auto" aria-label="Title" value={p.title} onChange={(e) => setPages(pages.map((x, i) => (i === at ? { ...x, title: e.target.value } : x)))} /></div>
          <Area key={at} label="Notes" min={10} autoFocus={!p.text} placeholder="Paste or type your notes. Short sentences like “X is …” and lists make the best cards." value={p.text} onChange={(text) => setPages(pages.map((x, i) => (i === at ? { ...x, text } : x)))} />
          <Button variant="primary" size="lg" onClick={next} disabled={!words}>Make cards from {words.toLocaleString("en-IN")} words</Button>
        </div>
      </Box>
    );
  return (
    <Box title={`${on.length} card${on.length === 1 ? "" : "s"} to add`} action={<Button size="sm" onClick={() => setStep("text")}><ArrowLeft className="size-3.5" /> Back to the words</Button>}>
      <div className="space-y-4">
        <p className="text-sm text-muted">Made from your notes by rules, so some may read oddly. Untick what you don’t want and change what isn’t right. The line each one came from is under it.</p>
        {total > 5 && <div className="max-w-sm"><Range label="Cards" value={Math.min(max, total)} min={5} max={Math.min(300, total)} onChange={(v) => (setMax(v), setItems([...pick(v), ...items.filter((x) => x.made)]))} /></div>}
        {where}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="primary" size="lg" onClick={save}><Check className="size-4" /> {on.length ? `Add ${on.length} card${on.length === 1 ? "" : "s"}` : "Keep the notes only"}</Button>
          <Button variant="soft" size="lg" disabled={!!job.busy} onClick={ai}>{job.busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} More from the on-device AI</Button>
          <span className="text-[13px] text-muted">Optional. Downloads {AI_SIZE} once, then runs on this device.</span>
        </div>
        <Status s={job.busy} onCancel={job.cancel} />
        {!items.length && <Empty>No clear facts were found to ask about. Try notes with full sentences, or write your own cards later.</Empty>}
        <ul className="space-y-2">
          {items.map((d) => (
            <li key={d.id} className={cx("rounded-2xl border border-line bg-surface p-3.5", d.off && "opacity-55")}>
              {fix === d.id ? <CardEditor q={d.q} a={d.a} about={d.about} onClose={() => setFix(null)} onSave={(v) => (setItems(items.map((x) => (x.id === d.id ? { ...x, ...v, edited: true } : x))), setFix(null))}><p className="text-sm text-muted" dir="auto" translate="no">{d.line}</p></CardEditor> : (
                <div className="flex items-start gap-3">
                  <button role="checkbox" aria-checked={!d.off} aria-label={`Keep: ${d.q}`} onClick={() => setItems(items.map((x) => (x.id === d.id ? { ...x, off: !x.off } : x)))} className={cx("mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg border-2", d.off ? "border-[var(--line-strong)]" : "border-brand-500 bg-brand-500 text-white")}>{!d.off && <Check className="size-3.5" strokeWidth={3} />}</button>
                  <div className="min-w-0 flex-1 [overflow-wrap:anywhere]" dir="auto">
                    <div className="font-medium"><Ask q={d.q} /></div>
                    <div className="mt-0.5 whitespace-pre-wrap text-[15px]" translate="no">{d.a}</div>
                    <div className="mt-1.5 border-l-2 border-line pl-2.5 text-[13px] text-muted" translate="no">{d.line}</div>
                    <div className="mt-1 text-xs text-muted">{d.made === "ai" ? "Written by AI" : KINDS[d.kind]}{d.about ? ` · ${d.about}` : ""}</div>
                  </div>
                  <Button size="sm" className="px-2" aria-label="Edit card" onClick={() => setFix(d.id)}><Pencil className="size-3.5" /></Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>
    </Box>
  );
}
