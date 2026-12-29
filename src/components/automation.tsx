"use client";

import { useAbout } from "@/lib/about";
import { AnimatePresence, motion, Reorder, useDragControls } from "motion/react";
import { AlertTriangle, ArrowDown, ArrowUp, Check, ChevronDown, CopyPlus, Download, Eye, FileArchive, FileDown, FolderOpen, FolderOutput, GripVertical, Layers, Loader2, Pause, Play, Plus, RotateCcw, Save, Send, SlidersHorizontal, Trash2, Upload, X } from "lucide-react";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { again, bridge, canSaveToFolder, canUse, cancel, clear, flow, forgetFolder, fromDrop, fromInput, groupFor, isSecret, joins, load, markSaved, nameFor, pause, pickFolder, recipeFile, remove, results, retry, saidSaved, setNaming, start, typeAfter, useBatch, withoutSecrets, zipResults, type Group, type Job, type Source, type Step } from "@/lib/batch";
import { fits, NOUN } from "@/lib/assistant";
import { downloadBlob, formatBytes } from "@/lib/helpers";
import { tr } from "@/lib/i18n";
import { dur, ease } from "@/lib/motion";
import { defaults } from "@/lib/run";
import { takePending, workflows } from "@/lib/store";
import { toast } from "@/lib/toast";
import { asFile, keep, sendTo, setReceiver } from "@/lib/transfer";
import type { Item, Options, Tool, Workflow } from "@/lib/types";
import { TOOL } from "@/tools";
import { InputArea, OptionsForm } from "./inputs";
import { OutputView } from "./output-view";
import { ToolIcon } from "./tool-card";
import { ToolPicker } from "./tool-picker";
import { Button, Input, Label, Segmented, cx } from "./ui";

let uid = 0;
const withIds = (l: Workflow["steps"]): Step[] => l.filter((s) => TOOL[s.toolId]).map((s) => ({ ...s, id: `s${++uid}` }));
const time = (ms: number) => (ms < 60000 ? `${Math.max(1, Math.round(ms / 1000))} s` : `${Math.round(ms / 60000)} min`);

/* ---------- one step ---------- */

/** The settings that differ from the tool's own, in a few words. */
function about(t: Tool, o: Options = {}) {
  const l = (t.options ?? []).filter((f) => o[f.key] !== undefined && o[f.key] !== f.default && !isSecret(t.id, f.key));
  return l.slice(0, 2).map((f) => (f.type === "select" ? tr(f.choices.find((c) => c.value === o[f.key])?.label ?? "") : f.type === "toggle" ? tr(f.label) : `${tr(f.label)}: ${f.type === "size" ? formatBytes(Number(o[f.key]) * 1000) : o[f.key]}${"suffix" in f && f.suffix ? ` ${f.suffix}` : ""}`)).join(" · ");
}

function StepCard({ s, i, of, bad, gets, open, busy, live, onOpen, onOptions, onRemove, onMove, onCopy, onFix, onInsert }: { s: Step; i: number; of: number; bad: boolean; gets: string; open: boolean; busy: boolean; live?: Job; onOpen: () => void; onOptions: (o: Options) => void; onRemove: () => void; onMove: (d: number) => void; onCopy: () => void; onFix?: { name: string; add: () => void }; onInsert: () => void }) {
  const t = TOOL[s.toolId], drag = useDragControls(), said = about(t, s.options);
  const running = live?.status === "running" && live.step === i, past = !!live && live.step > i;
  const secret = t.options?.some((f) => isSecret(t.id, f.key) && !s.options?.[f.key] && f.key !== "owner");
  const btn = "rounded-lg p-1.5 text-muted transition hover:bg-surface hover:text-fg disabled:opacity-30";
  return (
    <Reorder.Item value={s} dragListener={false} dragControls={drag} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: dur.base, ease }} className="relative" data-step={s.toolId}>
      {i > 0 && (
        <div className="group/add relative flex h-7 items-center justify-center">
          <span className={cx("h-full w-px", past || running ? "bg-brand-500" : "bg-[var(--line-strong)]")} />
          {!busy && <button onClick={onInsert} aria-label="Add a step here" title="Add a step here" className="absolute grid size-6 place-items-center rounded-lg border border-line bg-[var(--card)] text-muted transition hover:border-brand-400 hover:text-fg"><Plus className="size-3.5" /></button>}
        </div>
      )}
      <div className={cx("tile rounded-2xl p-3", running && "ring-2 ring-brand-500/50", bad && "ring-2 ring-[var(--warn)]/60")}>
        <div className="flex items-center gap-2.5">
          {!busy && of > 1 && <span onPointerDown={(e) => drag.start(e)} className="-ml-1 cursor-grab touch-none text-muted opacity-60 active:cursor-grabbing"><GripVertical className="size-4" /></span>}
          <ToolIcon t={t} size="sm" />
          <button onClick={onOpen} disabled={!t.options?.length || busy} className="min-w-0 flex-1 text-left">
            <span className="block text-[14px] font-semibold leading-snug">{i + 1}. <span>{t.name}</span></span>
            {said && !open && <span translate="no" className="block truncate text-[12px] text-muted">{said}</span>}
          </button>
          {running ? <Loader2 className="size-4 animate-spin text-brand-500" /> : past ? <Check className="size-4 text-[var(--ok)]" /> : null}
          {!busy && !!t.options?.length && <button onClick={onOpen} aria-expanded={open} aria-label="Step settings" title="Settings" className={cx(btn, open && "bg-surface text-fg")}><SlidersHorizontal className="size-4" /></button>}
        </div>
        {secret && !busy && <p className="mt-2 text-[12px] text-muted">Type the password each time. It is never saved with the automation.</p>}
        {bad && (
          <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-[var(--warn)]/10 px-3 py-2 text-[13px]">
            <AlertTriangle className="size-4 shrink-0 text-[var(--warn)]" />
            <span className="min-w-32 flex-1">This step can&apos;t use what comes before it ({gets}).</span>
            {onFix && <Button size="sm" variant="soft" onClick={onFix.add}><Plus className="size-3.5" /> <span>{onFix.name}</span></Button>}
          </div>
        )}
        <AnimatePresence initial={false}>
          {open && !busy && (
            <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: dur.slow, ease }} className="overflow-hidden">
              <div className="mt-3 border-t border-line pt-3">
                {t.options && <OptionsForm fields={t.options} values={{ ...defaults(t), ...s.options }} onChange={onOptions} />}
                <div className="mt-3 flex flex-wrap items-center gap-1 border-t border-line pt-2">
                  <button className={btn} disabled={i === 0} onClick={() => onMove(-1)} aria-label="Move up" title="Move up"><ArrowUp className="size-4" /></button>
                  <button className={btn} disabled={i === of - 1} onClick={() => onMove(1)} aria-label="Move down" title="Move down"><ArrowDown className="size-4" /></button>
                  <button className={btn} onClick={onCopy} aria-label="Add this step again" title="Add this step again"><CopyPlus className="size-4" /></button>
                  <button className={cx(btn, "ml-auto hover:text-[var(--bad)]")} onClick={onRemove} aria-label="Remove step" title="Remove step"><Trash2 className="size-4" /></button>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {!t.options?.length && !busy && (
          <div className="mt-1 flex items-center justify-end gap-0.5">
            <button className={btn} disabled={i === 0} onClick={() => onMove(-1)} aria-label="Move up" title="Move up"><ArrowUp className="size-3.5" /></button>
            <button className={btn} disabled={i === of - 1} onClick={() => onMove(1)} aria-label="Move down" title="Move down"><ArrowDown className="size-3.5" /></button>
            <button className={btn} onClick={onRemove} aria-label="Remove step" title="Remove step"><Trash2 className="size-3.5" /></button>
          </div>
        )}
      </div>
    </Reorder.Item>
  );
}

/* ---------- one file in the queue ---------- */

const Row = memo(function Row({ j, steps, open, idle, onOpen }: { j: Job; steps: Step[]; open: boolean; idle: boolean; onOpen: (id: number) => void }) {
  const t = steps[j.step] && TOOL[steps[j.step].toolId];
  const p = j.status === "done" ? 1 : steps.length ? (j.step + j.p) / steps.length : 0;
  const smaller = j.outSize && j.size && j.outSize < j.size ? Math.round((1 - j.outSize / j.size) * 100) : 0;
  const icon = "rounded-lg p-1.5 text-muted transition hover:bg-surface hover:text-fg";
  return (
    <li data-job={j.status} className="border-b border-line last:border-0 [contain-intrinsic-size:auto_58px] [content-visibility:auto]">
      <div className="flex items-center gap-3 px-3 py-2.5">
        <span className="grid size-6 shrink-0 place-items-center">
          {j.status === "running" ? <Loader2 className="size-4 animate-spin text-brand-500" /> : j.status === "done" ? <Check className={cx("size-4", j.left.length ? "text-[var(--warn)]" : "text-[var(--ok)]")} /> : j.status === "error" ? <AlertTriangle className="size-4 text-[var(--bad)]" /> : <span className="size-1.5 rounded-full bg-[var(--line-strong)]" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[14px] font-medium" translate="no" title={j.dir ? `${j.dir}/${j.label}` : j.label}>
            {j.out.length === 1 ? j.out[0].name : j.dir && !j.out.length ? <><span className="text-muted">{j.dir}/</span>{j.label}</> : j.label}
            {j.items.length > 1 && !j.out.length && <span className="text-muted"> +{j.items.length - 1}</span>}
          </div>
          <div className="tabular text-[12px] text-muted">
            {j.status === "running" ? <span><span>{t?.name}</span>{j.note ? <span> · {j.note}</span> : null}</span>
              : j.status === "error" ? <span className="text-[var(--bad)]">{j.error}</span>
              : j.status === "done" ? <span>{formatBytes(j.size)} → {formatBytes(j.outSize)}{smaller > 2 ? <span> · {smaller}% smaller</span> : null}{j.out.length > 1 ? <span> · {j.out.length} files</span> : null}{j.saved ? <span> · saved</span> : null}</span>
              : formatBytes(j.size)}
          </div>
          {j.left.length > 0 && <div className="mt-0.5 text-[12px] text-[var(--warn)]"><span>{j.left.length === 1 ? "1 file was left out" : `${j.left.length} files were left out`}</span>: <span translate="no">{j.left.slice(0, 3).map((l) => l.name).join(", ")}</span></div>}
          {j.status === "running" && <div className="mt-1.5 h-1 overflow-hidden rounded bg-surface"><div className="h-full bg-brand-500 transition-[width] duration-200" style={{ width: `${Math.max(3, p * 100)}%` }} /></div>}
        </div>
        {j.status === "done" && <button className={cx(icon, open && "bg-surface text-fg")} onClick={() => onOpen(j.id)} aria-expanded={open} aria-label={`Look at ${j.label}`} title="Look at it"><Eye className="size-4" /></button>}
        {j.status === "done" && j.out.length === 1 && <button className={icon} onClick={() => (downloadBlob(asFile(j.out[0].item).blob, j.out[0].name), markSaved([j.id]))} aria-label={`Download ${j.out[0].name}`} title="Download"><Download className="size-4" /></button>}
        {j.status === "error" && idle && <button className={icon} onClick={() => retry(j.id)} aria-label={`Try ${j.label} again`} title="Try again"><RotateCcw className="size-4" /></button>}
        {(j.status === "waiting" || j.status === "error") && idle && <button className={icon} onClick={() => remove(j.id)} aria-label={`Remove ${j.label}`} title="Remove"><X className="size-4" /></button>}
      </div>
      {open && j.status === "done" && <div className="border-t border-line bg-surface p-3"><OutputView items={j.out.map((o) => ({ ...o.item, name: o.name }))} inputs={j.items} /></div>}
    </li>
  );
});

/* ---------- the whole thing ---------- */

export function Automation({ flow: w, resume, onSaved }: { flow?: Workflow; /** Show the queue that is running, or has just finished. */ resume?: boolean; onSaved: (id: string) => void }) {
  useAbout();
  const b = useBatch();
  const [kept] = useState(() => (resume && b.jobs.length ? b : null));
  const [steps, setSteps] = useState<Step[]>(() => kept?.steps ?? withIds(w?.steps ?? []));
  const [name, setName] = useState(w?.builtin ? "" : (w?.name ?? ""));
  const [group, setGroup] = useState<Group>(kept?.group ?? w?.group ?? groupFor(w?.steps ?? []));
  const [naming, setPattern] = useState(kept?.naming ?? w?.naming ?? "{name}");
  const [items, setItems] = useState<Item[]>(() => kept?.jobs.flatMap((j) => j.items) ?? []);
  const [openStep, setOpenStep] = useState<string | null>(null);
  const [openJob, setOpenJob] = useState<number | null>(null);
  const [pick, setPick] = useState<number | null>(null);
  const [over, setOver] = useState(false);
  const [zipping, setZipping] = useState<number | null>(null);
  const [filter, setFilter] = useState<"all" | "error">("all");
  const fileRef = useRef<HTMLInputElement>(null), dirRef = useRef<HTMLInputElement>(null), began = useRef(0);
  const busy = b.phase === "running" || b.phase === "stopping";
  const locked = busy || b.phase === "paused";
  const first = TOOL[steps[0]?.toolId];
  const files = items.filter((i): i is Source => i.kind === "file");
  const checks = useMemo(() => flow(steps), [steps]);
  const allOk = checks.every((c) => c.ok);
  const folders = new Set(files.map((f) => f.dir ?? "")).size;

  useEffect(() => {
    if (kept) return;
    clear();
    setNaming(w?.naming ?? "{name}");
    const p = takePending();
    if (p) setItems(p);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = (s: Step[]) => {
    if (groupFor(s) !== groupFor(steps)) setGroup(groupFor(s));
    setSteps(s);
  };
  const add = useCallback((l: Item[]) => {
    const now = l.filter((i) => i.kind === "file" && canUse(first, i));
    const text = l.filter((i) => i.kind === "text");
    const skipped = l.length - now.length - text.length;
    if (skipped) toast(skipped === 1 ? "1 file was left out: this automation can't open it" : `${skipped} files were left out: this automation can't open them`);
    if (now.length) setItems((old) => {
      const key = (i: Item) => (i.kind === "file" ? `${(i as Source).dir ?? ""}/${i.name}/${i.blob.size}` : "");
      const have = new Set(old.map(key));
      return [...old.filter((i) => i.kind === "file"), ...now.filter((i) => !have.has(key(i)))];
    });
    else if (text.length) setItems(text);
  }, [first]);
  // Files sent here by other parts of Kitnuvo.
  const nowItems = useRef(items);
  nowItems.current = items;
  useEffect(() => setReceiver((l) => add(l), () => nowItems.current), [add]);

  // The queue follows the files, the grouping and the steps until it is started.
  const sig = JSON.stringify([group, steps.map((s) => [s.toolId, s.options])]);
  const shownFor = useRef(kept ? sig : "");
  const shownItems = useRef(items);
  useEffect(() => {
    if (shownFor.current === sig && shownItems.current === items) return;
    shownFor.current = sig;
    shownItems.current = items;
    if (b.phase === "idle") (load(items, group), setNaming(naming), setOpenJob(null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items, sig]);

  const done = b.jobs.filter((j) => j.status === "done"), bad = b.jobs.filter((j) => j.status === "error"), waiting = b.jobs.filter((j) => j.status === "waiting").length;
  const total = b.jobs.length;
  const run = b.jobs.find((j) => j.status === "running");
  const overall = total ? (done.length + bad.length + (run && b.steps.length ? (run.step + run.p) / b.steps.length : 0)) / total : 0;
  const pace = done.length ? done.reduce((n, j) => n + j.ms, 0) / done.length : 0;
  const go = (only?: number) => {
    began.current = Date.now();
    if (only !== undefined) setOpenJob(only);
    void start(steps, name || w?.name || "", only);
  };
  const ready = steps.length > 0 && allOk && total > 0;

  const zip = async () => {
    setZipping(0);
    try {
      const l = await zipResults(done, name || (w ? tr(w.name) : "") || "kitnuvo-results", setZipping);
      for (const f of l) (downloadBlob(f.blob, f.name, true), saidSaved(f), await new Promise((r) => setTimeout(r, 400)));
      markSaved(done.map((j) => j.id));
      if (l.length > 1) toast.success(`Saved as ${l.length} ZIP files, because one would be too big`);
    } catch (e) {
      toast.error((e as Error).message || "The ZIP couldn't be made.");
    } finally {
      setZipping(null);
    }
  };
  const save = (copy = false) => {
    const id = !copy && w && !w.builtin && workflows.get().some((x) => x.id === w.id) ? w.id : `u-${Date.now()}`;
    const flow: Workflow = { id, name: name.trim() || steps.map((s) => TOOL[s.toolId].name).join(" → "), steps: withoutSecrets(steps), group, naming };
    workflows.set((l) => (l.some((x) => x.id === id) ? l.map((x) => (x.id === id ? flow : x)) : [flow, ...l]));
    toast.success("Automation saved");
    onSaved(id);
  };
  const share = () => downloadBlob(recipeFile([{ name: name.trim() || (w ? w.name : "Automation"), steps, group, naming }]), `${(name.trim() || w?.name || "automation").replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").toLowerCase()}.kitnuvo.json`);

  const at = pick ?? steps.length, gives = at > 0 ? typeAfter(steps.slice(0, at)) : null;
  const only = useCallback((t: Tool) => !!t.run && t.input?.kind !== "none" && !!t.input && (gives === null || gives === "other" || fits(t, gives)), [gives]);
  const sample = b.jobs[0];
  const ext = { image: "jpg", text: "txt", audio: "mp3", video: "mp4", word: "docx", excel: "xlsx", ppt: "pptx", other: "zip", none: "txt" } as Record<string, string>;
  const gone = steps.length ? typeAfter(steps) : "other", kind = steps.findLast((s) => s.options?.format || s.options?.to), to = /image\/(\w+)/.exec(String(kind?.options?.format ?? kind?.options?.to ?? ""))?.[1]?.replace("jpeg", "jpg");
  const example = sample && sample.items[0].kind === "file" ? nameFor(naming, sample, 1, total, `x.${gone === "image" && to ? to : (ext[gone] ?? gone)}`, 0, 1) : "";
  const shown = filter === "error" && bad.length ? bad : b.jobs;
  const accept = first?.input?.kind === "files" ? first.input.accept : undefined;

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      {/* steps */}
      <div className="space-y-4">
        <Input value={name} onChange={(e) => setName(e.target.value)} disabled={locked} placeholder={w ? tr(w.name) : "Name this automation"} aria-label="Name" />
        <Reorder.Group axis="y" values={steps} onReorder={(s) => !locked && change(s)} className={cx(!steps.length && "hidden")}>
          <AnimatePresence initial={false}>
            {steps.map((s, i) => {
              const c = checks[i], fix = !c.ok ? bridge(c.gets, TOOL[s.toolId]) : null;
              return (
                <StepCard key={s.id} s={s} i={i} of={steps.length} bad={!c.ok} gets={tr(NOUN[c.gets][1])} open={openStep === s.id} busy={locked} live={run}
                  onOpen={() => setOpenStep(openStep === s.id ? null : s.id)}
                  onOptions={(o) => setSteps(steps.map((x) => (x.id === s.id ? { ...x, options: o } : x)))}
                  onRemove={() => change(steps.filter((x) => x.id !== s.id))}
                  onMove={(d) => { const l = steps.filter((x) => x.id !== s.id); l.splice(i + d, 0, s); change(l); }}
                  onCopy={() => change(steps.toSpliced(i + 1, 0, { ...s, id: `s${++uid}` }))}
                  onInsert={() => setPick(i)}
                  onFix={fix ? { name: TOOL[fix].name, add: () => change(steps.toSpliced(i, 0, { id: `s${++uid}`, toolId: fix })) } : undefined} />
              );
            })}
          </AnimatePresence>
        </Reorder.Group>
        {!locked && (
          <button onClick={() => setPick(steps.length)} className="flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-[var(--line-strong)] py-3 text-sm font-medium text-muted transition hover:border-brand-400 hover:text-fg">
            <Plus className="size-4" /> {steps.length ? "Add a step" : "Choose the first step"}
          </button>
        )}
        {steps.length > 0 && !locked && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="soft" onClick={() => save()}><Save className="size-3.5" /> Save</Button>
            {w && !w.builtin && <Button size="sm" variant="ghost" onClick={() => save(true)}><CopyPlus className="size-3.5" /> Save a copy</Button>}
            <Button size="sm" variant="ghost" onClick={share} title="A small file you can give to someone else"><FileDown className="size-3.5" /> Save as a file</Button>
          </div>
        )}
      </div>

      {/* files and results */}
      <div className="min-w-0 space-y-4">
        {!steps.length ? (
          <div className="grid place-items-center rounded-3xl border border-dashed border-[var(--line-strong)] px-6 py-16 text-center">
            <p className="font-display text-lg font-semibold">Start with the first step</p>
            <p className="mt-1 max-w-sm text-sm text-muted">Pick a tool, add more after it, then drop in as many files as you like. Each file goes through all the steps.</p>
          </div>
        ) : first.input?.kind === "text" && !files.length ? (
          <div className="glass rounded-3xl p-5">{locked ? <p className="text-sm text-muted">Working on your text…</p> : <InputArea spec={first.input} items={items} setItems={setItems} />}
            {!locked && !items.some((i) => i.kind === "text" && i.text.trim()) && <button onClick={() => fileRef.current?.click()} className="mt-3 text-[13px] font-semibold text-brand-600 underline decoration-dotted underline-offset-4 dark:text-brand-300">Or choose many text files</button>}
          </div>
        ) : !locked ? (
          <div data-dropzone onDragOver={(e) => (e.preventDefault(), e.stopPropagation(), setOver(true))} onDragLeave={() => setOver(false)}
            onDrop={(e) => { if (!e.dataTransfer.items.length) return; setOver(false); if (![...e.dataTransfer.items].some((i) => i.kind === "file")) return; e.preventDefault(); e.stopPropagation(); void fromDrop(e.dataTransfer).then(add); }}
            className={cx("flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed px-5 text-center transition-colors", total ? "py-5" : "py-12", over ? "border-brand-500 bg-brand-500/10" : "border-line")}>
            <span className="font-medium">{total ? "Add more files or a folder" : "Drop files or a whole folder here"}</span>
            <div className="flex flex-wrap justify-center gap-2">
              <Button variant={total ? "soft" : "primary"} onClick={() => fileRef.current?.click()}><Upload className="size-4" /> Choose files</Button>
              <Button variant="soft" onClick={() => dirRef.current?.click()} className="max-sm:hidden"><FolderOpen className="size-4" /> Choose a folder</Button>
            </div>
            {!total && <span className="text-[13px] text-muted">Your own files are never changed. Results are always new files.</span>}
          </div>
        ) : null}
        <input ref={fileRef} type="file" multiple accept={accept} hidden onChange={(e) => (e.target.files && add(fromInput(e.target.files)), (e.target.value = ""))} />
        <input ref={(el) => { dirRef.current = el; el?.setAttribute("webkitdirectory", ""); }} type="file" multiple hidden data-folder onChange={(e) => (e.target.files && add(fromInput(e.target.files)), (e.target.value = ""))} />

        {files.length > 0 && !locked && (
          <div className="glass grid gap-4 rounded-3xl p-5 sm:grid-cols-2">
            <div>
              <Label>How to run it</Label>
              <Segmented value={group} onChange={setGroup} options={[{ value: "each", label: "One by one" }, ...(folders > 1 ? [{ value: "folder" as const, label: "By folder" }] : []), { value: "all", label: "All together" }]} />
              <p className="mt-2 text-[12.5px] text-muted">{group === "each" ? (steps.some((s) => joins(s.toolId)) ? "Every file makes its own result, so nothing is joined." : "Every file makes its own result.") : group === "folder" ? "The files in each folder become one result." : steps.some((s) => joins(s.toolId)) ? "All files become one result, in this order." : "All files go through as one batch."}</p>
            </div>
            <div>
              <Label>Names for the results</Label>
              <Input value={naming} onChange={(e) => (setPattern(e.target.value), setNaming(e.target.value))} aria-label="Names for the results" spellCheck={false} translate="no" />
              <div className="mt-1.5 flex flex-wrap items-center gap-1">
                {([["{name}", "Name"], ["{n}", "Number"], ["{date}", "Date"], ["{folder}", "Folder"]] as const).map(([k, l]) => (
                  <button key={k} onClick={() => { const v = naming.includes(k) ? naming.replace(k, "").replace(/^[-_ ]+|[-_ ]+$/g, "") : `${naming}${naming ? "-" : ""}${k}`; setPattern(v); setNaming(v); }} aria-pressed={naming.includes(k)} className={cx("rounded-lg border px-2 py-0.5 text-[12px] font-medium transition", naming.includes(k) ? "border-brand-500 bg-brand-500/15" : "border-line text-muted hover:text-fg")}>{l}</button>
                ))}
              </div>
              {example && <p className="mt-1.5 truncate text-[12.5px] text-muted">For example: <span translate="no" className="text-fg">{example}</span></p>}
            </div>
          </div>
        )}

        {total > 0 && steps.length > 0 && (
          <div className="glass rounded-3xl p-4">
            <div className="flex flex-wrap items-center gap-2">
              {busy ? (
                <>
                  <Button variant="primary" onClick={pause} disabled={b.phase === "stopping"}><Pause className="size-4 fill-current" /> Pause</Button>
                  <Button variant="soft" onClick={cancel} disabled={b.phase === "stopping"}><X className="size-4" /> {b.phase === "stopping" ? "Stopping…" : "Cancel"}</Button>
                </>
              ) : b.phase === "paused" ? (
                <>
                  <Button variant="primary" onClick={() => go()}><Play className="size-4 fill-current" /> Go on</Button>
                  <Button variant="soft" onClick={cancel}><X className="size-4" /> Cancel</Button>
                </>
              ) : (
                <>
                  {waiting > 0 && <Button variant="primary" disabled={!ready} onClick={() => go()}><Play className="size-4 fill-current" /> {total === 1 ? "Run" : done.length ? `Run the other ${waiting}` : `Run all ${waiting}`}</Button>}
                  {total > 1 && waiting === total && <Button variant="soft" disabled={!ready} onClick={() => go(b.jobs[0].id)}><Eye className="size-4" /> Try one first</Button>}
                  {bad.length > 0 && !waiting && <Button variant="soft" onClick={() => (retry(), go())}><RotateCcw className="size-4" /> {bad.length === 1 ? "Try the failed one again" : `Try the ${bad.length} failed again`}</Button>}
                  {!waiting && <Button variant="ghost" onClick={() => (again(), setOpenJob(null))}><RotateCcw className="size-4" /> Start over</Button>}
                  <Button variant="ghost" className="ml-auto" onClick={() => (setItems([]), clear())}><Trash2 className="size-4" /> Clear</Button>
                </>
              )}
            </div>
            {!allOk && <p className="mt-3 text-[13px] text-[var(--warn)]">Fix the marked step first.</p>}
            {(locked || done.length + bad.length > 0) && (
              <div className="mt-3" role="status">
                <div className="h-2 overflow-hidden rounded-lg bg-surface"><div className="h-full rounded-lg bg-brand-500 transition-[width] duration-200" style={{ width: `${overall * 100}%` }} /></div>
                <div className="tabular mt-1.5 flex flex-wrap gap-x-3 text-[13px] text-muted">
                  <span>{done.length} of {total} done</span>
                  {bad.length > 0 && <button onClick={() => setFilter(filter === "error" ? "all" : "error")} className="font-semibold text-[var(--bad)] underline decoration-dotted underline-offset-4">{filter === "error" ? "Show all files" : `${bad.length} failed`}</button>}
                  {b.phase === "running" && pace > 0 && waiting > 0 && <span>about {time(pace * (waiting + 1))} left</span>}
                  {b.phase === "paused" && <span>{run ? "Pausing after this file…" : "Paused"}</span>}
                </div>
              </div>
            )}
            {canSaveToFolder() && files.length > 0 && !locked && waiting > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-[13px] text-muted">
                <FolderOutput className="size-4" />
                {b.folder ? <><span className="min-w-0 flex-1">Each result is saved to “<span translate="no">{b.folder}</span>” as soon as it is ready.</span><Button size="sm" variant="ghost" onClick={forgetFolder}>Don&apos;t</Button></>
                  : <><span className="min-w-0 flex-1">Many big files? Save each result to a folder as soon as it is ready.</span><Button size="sm" variant="soft" onClick={() => void pickFolder()}>Pick a folder</Button></>}
              </div>
            )}
            {b.saveError && <p className="mt-3 rounded-xl bg-[var(--bad)]/10 p-3 text-[13px] text-[var(--bad)]">{b.saveError}</p>}
          </div>
        )}

        {done.length > 0 && !busy && total > 1 && (
          <div className="flex flex-wrap items-center gap-2 rounded-3xl border border-brand-500/30 bg-brand-500/8 p-4">
            <span className="tabular min-w-40 flex-1 text-sm font-semibold"><span>{results(done).length === 1 ? "1 new file" : `${results(done).length} new files`}</span> · {formatBytes(done.reduce((n, j) => n + j.outSize, 0))}</span>
            <Button variant="primary" disabled={zipping !== null} onClick={() => void zip()}>{zipping !== null ? <Loader2 className="size-4 animate-spin" /> : <FileArchive className="size-4" />} {zipping !== null ? `${Math.round(zipping * 100)}%` : "Download as ZIP"}</Button>
            {canSaveToFolder() && !b.folder && <Button variant="soft" onClick={() => void saveAllToFolder(done)}><FolderOutput className="size-4" /> Save to a folder</Button>}
            {results(done).length <= 60 && <Button variant="soft" onClick={() => sendTo(results(done))}><Send className="size-4" /> Send to…</Button>}
            {results(done).length <= 60 && <Button variant="ghost" onClick={() => void keep(results(done))}><Layers className="size-4" /> Keep</Button>}
          </div>
        )}
        {total === 1 && done.length === 1 && !busy ? (
          <div className="glass rounded-3xl p-5"><OutputView items={done[0].out.map((o) => ({ ...o.item, name: o.name }))} inputs={done[0].items} />
            {done[0].left.length > 0 && <p className="mt-3 text-[13px] text-[var(--warn)]"><span>{done[0].left.length === 1 ? "1 file was left out" : `${done[0].left.length} files were left out`}</span>: <span translate="no">{done[0].left.map((l) => l.name).join(", ")}</span></p>}
          </div>
        ) : total > 0 && files.length > 0 ? (
          <ul className="glass overflow-hidden rounded-3xl" data-queue>
            <Limited>{shown.map((j) => <Row key={j.id} j={j} steps={locked ? b.steps : steps} open={openJob === j.id} idle={!locked} onOpen={toggleJob(setOpenJob)} />)}</Limited>
          </ul>
        ) : total === 1 && b.jobs[0].status !== "waiting" ? (
          <ul className="glass rounded-3xl"><Row j={b.jobs[0]} steps={locked ? b.steps : steps} open={false} idle={!locked} onOpen={() => {}} /></ul>
        ) : null}
      </div>
      <ToolPicker open={pick !== null} onClose={() => setPick(null)} title={steps.length ? "Add a step" : "Choose the first step"} note={gives && gives !== "other" ? tr(`Tools that can use ${NOUN[gives][1]}`) : undefined} only={only}
        onPick={(t) => { const s = { id: `s${++uid}`, toolId: t.id }; change(steps.toSpliced(at, 0, s)); if (t.options?.length) setOpenStep(s.id); setPick(null); }} />
    </div>
  );
}
const makers = new WeakMap<object, (id: number) => void>();
const toggleJob = (set: React.Dispatch<React.SetStateAction<number | null>>) => makers.get(set) ?? (makers.set(set, (id) => set((o) => (o === id ? null : id))), makers.get(set)!);

/** Long lists show 200 rows first. */
function Limited({ children }: { children: React.ReactNode[] }) {
  const [n, setN] = useState(200);
  return (
    <>
      {children.slice(0, n)}
      {children.length > n && <li><button onClick={() => setN(n + 500)} className="flex w-full items-center justify-center gap-1.5 py-3 text-sm font-medium text-muted hover:text-fg"><ChevronDown className="size-4" /> Show more ({children.length - n})</button></li>}
    </>
  );
}

/** After the run: write everything into a folder the visitor picks. */
async function saveAllToFolder(done: Job[]) {
  if (!(await pickFolder())) return;
  const { saveDone } = await import("@/lib/batch");
  const n = await saveDone(done);
  if (n) toast.success(n === 1 ? "Saved 1 file" : `Saved ${n} files`);
}
