"use client";

import { useAbout } from "@/lib/about";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, ArrowUp, Check, Download, Eye, FileArchive, FileIcon, FileText, GripVertical, Layers, Loader2, Maximize2, Mic2, Paperclip, Play, Plus, RotateCcw, Send, SlidersHorizontal, Square, Trash2, Video, Workflow, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { IDEAS, typeOf } from "@/lib/assistant";
import { addToTray, detailsOf, dropFromTray, markSaved, naming, newChat, openKit, removeStep, run, send, setDraft, setStepOptions, stopRun, unsaved, useChat, type Turn } from "@/lib/chat";
import { downloadBlob, formatBytes } from "@/lib/helpers";
import { look } from "@/lib/look";
import { dur, ease } from "@/lib/motion";
import { defaults } from "@/lib/run";
import { openShelf, thumbOf, useShelf } from "@/lib/shelf";
import { workflows } from "@/lib/store";
import { groupFor, setDraftFlow, withoutSecrets } from "@/lib/batch";
import { go as bridgeGo } from "@/lib/bridge";
import { currentInput, currentTool, dragProps, keep, openWith, sendTo } from "@/lib/transfer";
import type { FileItem, Item } from "@/lib/types";
import { TOOL } from "@/tools";
import { Gain } from "./done";
import { KitFace } from "./kit-face";
import { OptionsForm } from "./inputs";
import { OutputView } from "./output-view";
import { ToolIcon, toolHref } from "./tool-card";
import { Button, cx } from "./ui";

const enter = { initial: { opacity: 0, y: 8 }, animate: { opacity: 1, y: 0 }, transition: { duration: dur.slow, ease } };
const toItems = (l: Iterable<File>): Item[] => [...l].map((f) => ({ kind: "file", blob: f, name: f.name || `pasted-${Date.now()}.png` }));

function Thumb({ f, className = "size-10" }: { f: Item; className?: string }) {
  const [url, setUrl] = useState("");
  const kind = typeOf(f);
  useEffect(() => {
    if (f.kind !== "file") return;
    if (f.blob.type === "application/pdf") {
      let on = true;
      void thumbOf(f.blob, f.name).then((t) => on && t && setUrl(t));
      return () => void (on = false);
    }
    if (!f.blob.type.startsWith("image/")) return;
    const u = URL.createObjectURL(f.blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [f]);
  const Icon = kind === "audio" ? Mic2 : kind === "video" ? Video : kind === "zip" ? FileArchive : kind === "other" ? FileIcon : FileText;
  return (
    <span className={cx("checker grid shrink-0 place-items-center overflow-hidden rounded-xl text-muted", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt="" draggable={false} className="size-full object-cover" /> : <Icon className="size-5" />}
    </span>
  );
}

function FileChips({ items, onRemove }: { items: Item[]; onRemove?: (i: number) => void }) {
  const shown = items.slice(0, onRemove ? 40 : 6);
  return (
    <div className="flex flex-wrap gap-1.5">
      {shown.map((f, i) => (
        <span key={i} className="flex max-w-full items-center gap-2 rounded-xl border border-line bg-[var(--card)] p-1 pr-2.5 text-left text-[13px] text-fg">
          <Thumb f={f} className="size-8" />
          <span className="min-w-0">
            <span className="block max-w-44 truncate font-medium leading-tight">{f.kind === "file" ? f.name : (f.name ?? "Text")}</span>
            <span className="tabular block text-[11px] text-muted">{f.kind === "file" ? formatBytes(f.blob.size) : `${f.text.split(/\s+/).filter(Boolean).length} words`}</span>
          </span>
          {onRemove && (
            <button type="button" onClick={() => onRemove(i)} aria-label={`Remove ${f.kind === "file" ? f.name : "text"}`} className="-mr-1 rounded-lg p-1 text-muted hover:bg-surface hover:text-fg"><X className="size-3.5" /></button>
          )}
        </span>
      ))}
      {items.length > shown.length && <span className="self-center px-1 text-[13px] text-muted">and {items.length - shown.length} more</span>}
    </div>
  );
}

function ResultFile({ f, before, onSaved }: { f: FileItem; before?: Item[]; onSaved: () => void }) {
  const [info, setInfo] = useState(formatBytes(f.blob.size));
  const [big, setBig] = useState(false);
  useEffect(() => {
    let on = true;
    void detailsOf(f).then((d) => on && setInfo(d));
    return () => void (on = false);
  }, [f]);
  return (
    <div data-result-card={f.name} className="overflow-hidden rounded-2xl border border-line bg-surface">
      <div {...dragProps(() => [f])} title="Drag this into a tool or onto the shelf" className="flex cursor-grab items-center gap-3 p-2.5 active:cursor-grabbing">
        <Thumb f={f} className="size-12" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium" title={f.name} translate="no">{f.name}</div>
          <div className="tabular text-xs text-muted">{info}</div>
        </div>
        <GripVertical className="size-4 shrink-0 text-muted opacity-50" />
      </div>
      <div className="flex flex-wrap items-center gap-1.5 px-2.5 pb-2.5">
        <Button size="sm" variant="primary" onClick={() => (downloadBlob(f.blob, f.name), onSaved())}><Download className="size-3.5" /> Download</Button>
        <Button size="sm" variant="soft" onClick={() => sendTo([f])}><Send className="size-3.5" /> Send to…</Button>
        <Button size="sm" variant="ghost" className="!px-2" aria-label={`Keep ${f.name} on the shelf`} title="Keep on the file shelf" onClick={() => (void keep([f]), onSaved())}><Layers className="size-4" /></Button>
        <Button size="sm" variant="ghost" className="!px-2" aria-expanded={big} aria-label={`${big ? "Hide" : "Show"} preview of ${f.name}`} title="Preview" onClick={() => setBig(!big)}><Eye className={cx("size-4", big && "text-brand-500")} /></Button>
      </div>
      {big && <div className="border-t border-line p-2.5"><OutputView items={[f]} inputs={before} /></div>}
    </div>
  );
}

function Result({ t }: { t: Turn }) {
  const files = t.result!.filter((r): r is FileItem => r.kind === "file");
  const texts = t.result!.filter((r) => r.kind === "text");
  const [all, setAll] = useState(false);
  const saved = () => markSaved(t.id);
  const zip = async () => {
    const { zipSync } = await import("fflate");
    const e: Record<string, Uint8Array> = {};
    for (const [i, f] of files.entries()) e[f.name in e ? `${i + 1}-${f.name}` : f.name] = new Uint8Array(await f.blob.arrayBuffer());
    downloadBlob(new Blob([zipSync(e) as BlobPart], { type: "application/zip" }), "kitnuvo-results.zip");
    saved();
  };
  const shown = all ? files : files.slice(0, 4);
  return (
    <div className="space-y-2.5">
      {t.gain && <Gain from={t.gain[0]} to={t.gain[1]} />}
      {files.length > 1 && (
        <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
          <span className="tabular mr-auto text-muted">{files.length} files · {formatBytes(files.reduce((n, f) => n + f.blob.size, 0))}</span>
          <Button size="sm" variant="primary" onClick={() => void zip()}><FileArchive className="size-3.5" /> Download all</Button>
          <Button size="sm" variant="soft" onClick={() => (void keep(files), saved())}><Layers className="size-3.5" /> Shelf</Button>
        </div>
      )}
      {files.length > 0 && <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,250px),1fr))] gap-2.5">{shown.map((f, i) => <ResultFile key={i} f={f} before={t.input?.length === 1 && files.length === 1 ? t.input : undefined} onSaved={saved} />)}</div>}
      {files.length > shown.length && <Button size="sm" variant="ghost" onClick={() => setAll(true)}>Show all {files.length} files</Button>}
      {texts.length > 0 && <OutputView items={texts} />}
    </div>
  );
}

function Steps({ t }: { t: Turn }) {
  const [open, setOpen] = useState<number | null>(null);
  const idle = t.status !== "running";
  const steps = t.steps!;
  return (
    <ol className="space-y-1.5" aria-label="Plan">
      {steps.map((s, i) => {
        const tool = TOOL[s.toolId], st = t.states?.[i];
        const opts = tool.options?.length && s.options.__text === undefined;
        return (
          <li key={i} data-step={s.toolId} className={cx("rounded-xl border border-line bg-surface transition-colors duration-200", st?.status === "running" && "border-brand-400")}>
            <div className="flex items-center gap-2.5 p-2">
              <ToolIcon t={tool} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="text-[13.5px] font-medium leading-snug">{s.say}</div>
                <div className="truncate text-[11.5px] text-muted">{st?.status === "running" && st.note ? st.note : tool.name}</div>
              </div>
              {st?.status === "running" && <Loader2 className="size-4 shrink-0 animate-spin text-brand-500" aria-label="Working" />}
              {st?.status === "done" && <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: dur.base, ease }}><Check className="size-4 text-[var(--ok)]" aria-label="Done" /></motion.span>}
              {st?.status === "error" && <AlertCircle className="size-4 shrink-0 text-[var(--bad)]" aria-label="Failed" />}
              {idle && !!opts && <button onClick={() => setOpen(open === i ? null : i)} aria-expanded={open === i} aria-label={`Settings for ${tool.name}`} title="Settings" className={cx("rounded-lg p-1.5 text-muted hover:bg-[var(--line)] hover:text-fg", open === i && "text-brand-500")}><SlidersHorizontal className="size-3.5" /></button>}
              {(t.status === "ready" || t.status === "error" || t.status === "stopped") && steps.length > 1 && <button onClick={() => removeStep(t.id, i)} aria-label={`Leave out ${tool.name}`} title="Leave out" className="rounded-lg p-1.5 text-muted hover:bg-[var(--line)] hover:text-fg"><X className="size-3.5" /></button>}
            </div>
            {st?.status === "running" && <div className="mx-2 mb-2 h-1 overflow-hidden rounded-full bg-[var(--line)]"><motion.div className="h-full rounded-full bg-brand-500" animate={{ width: `${Math.max(6, st.progress * 100)}%` }} transition={{ duration: dur.slow, ease }} /></div>}
            <AnimatePresence initial={false}>
              {open === i && opts && idle && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: dur.base, ease }} className="overflow-hidden">
                  <div className="space-y-3 border-t border-line p-3">
                    <OptionsForm fields={tool.options!} values={{ ...defaults(tool), ...s.options }} onChange={(o) => setStepOptions(t.id, i, o)} />
                    {(t.status === "done" || t.status === "error" || t.status === "stopped") && <Button size="sm" variant="primary" onClick={() => (setOpen(null), void run(t.id))}><RotateCcw className="size-3.5" /> Run again</Button>}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </li>
        );
      })}
    </ol>
  );
}

function KitTurn({ t, last, busy }: { t: Turn; last: boolean; busy: boolean }) {
  // The chat's steps as an automation. Passwords and text typed in the chat stay here.
  const flow = () => {
    const steps = withoutSecrets(t.steps!.filter((s) => s.options.__text === undefined && !s.only));
    return { id: `u-${Date.now()}`, name: steps.map((s) => TOOL[s.toolId].name).join(" → "), steps, group: groupFor(steps) };
  };
  const reusable = !!t.input?.some((i) => i.kind === "file") && !!t.steps?.length && t.steps.every((s) => s.options.__text === undefined && !s.only);
  const saveFlow = () => {
    workflows.set((w) => [flow(), ...w]);
    toast.success("Saved to your automations");
  };
  const more = () => {
    setDraftFlow(flow());
    openKit(false);
    bridgeGo("/workflows?run=draft");
  };
  const studio = t.studio && TOOL[t.studio.toolId];
  const go = (l?: Item[]) => studio && (l?.length ? void openWith(studio, l) : void openWith(studio, []));
  return (
    <motion.div {...enter} className="flex gap-2.5" data-turn={t.status ?? "say"}>
      <KitFace busy={t.status === "running"} className="mt-0.5 size-7" />
      <div className="min-w-0 flex-1 space-y-2.5 text-[14.5px] leading-relaxed">
        {t.text && <p className="pt-0.5">{t.text}</p>}
        {t.steps && t.steps.length > 0 && <Steps t={t} />}
        {t.notes?.map((n) => <p key={n} className="text-[13px] text-muted">{n}</p>)}
        {t.files && <FileChips items={t.files} />}
        {t.status === "ready" && !busy && (
          <div className="space-y-2">
            {t.models && <p className="text-[13px] text-muted">This uses AI on your device: {t.models.join(", ")}. If it isn&apos;t here yet it downloads once, then works offline.</p>}
            <Button variant="primary" onClick={() => void run(t.id)}><Play className="size-4 fill-current" /> {t.models ? "Get it and run" : t.steps!.length > 1 ? `Run these ${t.steps!.length} steps` : "Run it"}</Button>
          </div>
        )}
        {t.status === "running" && <Button size="sm" variant="ghost" onClick={stopRun}><Square className="size-3 fill-current" /> Stop</Button>}
        {t.facts?.map((f) => (
          <p key={f.text} data-fact={f.ok ? "ok" : "no"} className={cx("flex items-start gap-2 text-[13.5px]", f.ok ? "text-muted" : "text-fg")}>
            {f.ok ? <Check className="mt-0.5 size-4 shrink-0 text-[var(--ok)]" /> : <AlertCircle className={cx("mt-0.5 size-4 shrink-0", t.status === "error" ? "text-[var(--bad)]" : "text-[var(--warn)]")} />} {f.text}
          </p>
        ))}
        {(t.status === "error" || t.status === "stopped") && !busy && <Button size="sm" variant="soft" onClick={() => void run(t.id)}><RotateCcw className="size-3.5" /> Try again</Button>}
        {t.result && <Result t={t} />}
        {studio && (t.status === undefined || t.status === "done") && (
          <Button variant="primary" onClick={() => go(t.result ?? t.input)}><ToolIcon t={studio} size="sm" className="-ml-1.5" /> Open {studio.name}</Button>
        )}
        {!!t.tools?.length && (
          <div className="grid gap-1.5 sm:grid-cols-2">
            {t.tools.map((id) => (
              <Link key={id} href={toolHref(id)} className="flex items-center gap-2.5 rounded-xl border border-line bg-surface p-2 transition hover:border-brand-400">
                <ToolIcon t={TOOL[id]} size="sm" />
                <span className="min-w-0"><span className="block truncate text-[13.5px] font-medium">{TOOL[id].name}</span><span className="block truncate text-[11.5px] text-muted">{TOOL[id].blurb}</span></span>
              </Link>
            ))}
          </div>
        )}
        {last && !busy && (!!t.chips?.length || (t.status === "done" && (t.steps!.length > 1 || reusable))) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {t.chips?.map((c) => <button key={c} onClick={() => void send(c)} className="rounded-xl border border-line bg-[var(--card)] px-3 py-1.5 text-left text-[13px] font-medium transition hover:border-brand-400 hover:bg-brand-500/8">{c}</button>)}
            {t.status === "done" && t.steps!.length > 1 && <button onClick={saveFlow} className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[13px] text-muted hover:bg-surface hover:text-fg"><Workflow className="size-3.5" /> Save as automation</button>}
            {t.status === "done" && reusable && <button onClick={more} className="flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-[13px] text-muted hover:bg-surface hover:text-fg"><Layers className="size-3.5" /> Use it on many files</button>}
          </div>
        )}
      </div>
    </motion.div>
  );
}

function Composer({ page }: { page?: boolean }) {
  const { tray, busy, draft, turns } = useChat();
  const shelf = useShelf();
  const file = useRef<HTMLInputElement>(null);
  const area = useRef<HTMLTextAreaElement>(null);
  const [pick, setPick] = useState(false);
  useEffect(() => {
    // Phones would open the keyboard over the page.
    if (matchMedia("(hover: hover)").matches) area.current?.focus({ preventScroll: true });
  }, [turns.length]);
  useEffect(() => {
    const el = area.current!;
    el.style.height = "auto";
    el.style.height = `${Math.min(160, el.scrollHeight)}px`;
  }, [draft]);
  const go = () => void send(draft);
  return (
    <form onSubmit={(e) => (e.preventDefault(), go())} className="relative rounded-3xl border border-[var(--line-strong)] bg-[var(--card)] p-2 shadow-[0_18px_44px_-30px_rgb(0_0_0/0.5)] transition-colors focus-within:border-brand-400">
      <AnimatePresence>
        {pick && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: dur.base, ease }} className="absolute inset-x-0 bottom-full z-10 mb-2 max-h-72 overflow-y-auto scroll-thin rounded-2xl border border-[var(--line-strong)] bg-[var(--raise)] p-2 shadow-xl" role="listbox" aria-label="File shelf">
            {shelf.items.length ? shelf.items.map((i) => (
              <button type="button" role="option" aria-selected={false} key={i.id} onClick={() => (addToTray([{ kind: "file", blob: i.blob, name: i.name }]), setPick(false), area.current?.focus())} className="flex w-full items-center gap-3 rounded-xl p-1.5 text-left hover:bg-surface">
                <Thumb f={{ kind: "file", blob: i.blob, name: i.name }} className="size-9" />
                <span className="min-w-0 flex-1 truncate text-sm font-medium" translate="no">{i.name}</span>
                <span className="tabular text-xs text-muted">{formatBytes(i.size)}</span>
              </button>
            )) : <p className="p-3 text-sm text-muted">Your shelf is empty. Keep a result on it and you can pick it here.</p>}
          </motion.div>
        )}
      </AnimatePresence>
      {tray.length > 0 && <div className="max-h-40 overflow-y-auto scroll-thin px-1 pb-2 pt-1"><FileChips items={tray} onRemove={dropFromTray} /></div>}
      <textarea
        ref={area}
        rows={1}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            go();
          } else if (e.key === "Escape" && pick) (e.stopPropagation(), setPick(false));
        }}
        onPaste={(e) => {
          if (!e.clipboardData.files.length) return;
          e.preventDefault();
          addToTray(toItems(e.clipboardData.files));
        }}
        aria-label="Message the Kit Assistant"
        placeholder={tray.length ? "What should I do with this?" : turns.length ? "What next?" : page ? "Drop a file and say what you want, like “make this under 100 KB and turn it into a PDF”" : "Say what you want done…"}
        className="block max-h-40 w-full resize-none bg-transparent px-2.5 py-2 text-[15px] leading-relaxed outline-none placeholder:text-muted"
      />
      <div className="flex items-center gap-1">
        <input ref={file} type="file" multiple hidden aria-label="Add files" onChange={(e) => (addToTray(toItems(e.target.files ?? [])), (e.target.value = ""))} />
        <Button type="button" size="sm" variant="ghost" onClick={() => file.current?.click()}><Paperclip className="size-4" /> Add files</Button>
        <Button type="button" size="sm" variant="ghost" aria-expanded={pick} onClick={() => setPick(!pick)}><Layers className="size-4" /> Shelf</Button>
        <button type={busy ? "button" : "submit"} onClick={busy ? stopRun : undefined} disabled={!busy && !draft.trim() && !tray.length} aria-label={busy ? "Stop" : "Send"} className="ml-auto grid size-10 place-items-center rounded-2xl bg-[var(--btn)] text-[var(--on-btn)] transition hover:brightness-110 active:scale-95 disabled:opacity-35">
          {busy ? <Square className="size-3.5 fill-current" /> : <ArrowUp className="size-5" strokeWidth={2.4} />}
        </button>
      </div>
    </form>
  );
}

function Welcome({ page }: { page?: boolean }) {
  const tool = page ? null : currentTool();
  const here = tool ? currentInput() : [];
  return (
    <div className={cx("grid content-center", page ? "min-h-[46dvh] gap-6" : "gap-4 py-4")}>
      <div>
        {page ? (
          <h1 className="font-grotesk text-4xl font-extrabold leading-[1.03] tracking-[-0.03em] sm:text-5xl">
            Drop it. <span className="font-serif text-[1.1em] font-normal italic text-brand-500">Say it.</span> Done.
          </h1>
        ) : (
          <h2 className="font-display text-xl font-bold">What do you need done?</h2>
        )}
        <p className={cx("max-w-lg text-muted", page ? "mt-3 text-[16px]" : "mt-1 text-sm")}>Give me a file and say what you want in your own words, several steps at once if you like. Everything happens on this device.</p>
      </div>
      {here.length > 0 && <Button variant="soft" className="justify-self-start" onClick={() => addToTray(here)}><Plus className="size-4" /> Use {naming(here)} from {tool!.name}</Button>}
      <div className="flex flex-wrap gap-2">
        {IDEAS.none.map((c) => <button key={c} onClick={() => void send(c)} className="rounded-xl border border-line bg-[var(--card)] px-3.5 py-2 text-left text-[13.5px] font-medium transition hover:border-brand-400 hover:bg-brand-500/8">{c}</button>)}
      </div>
    </div>
  );
}

/** Files dropped anywhere on the chat go into it, not to Smart Drop. */
function useChatDrop() {
  const box = useRef<HTMLDivElement>(null);
  const [over, setOver] = useState(false);
  useEffect(() => {
    const el = box.current!;
    const give = (e: Event) => {
      setOver(false);
      addToTray((e as CustomEvent<Item[]>).detail);
    };
    el.addEventListener("kit:give", give);
    return () => el.removeEventListener("kit:give", give);
  }, []);
  return {
    over,
    props: {
      ref: box,
      "data-assistant": true,
      "data-dropzone": true,
      onDragOver: (e: React.DragEvent) => (e.preventDefault(), setOver(true)),
      onDragLeave: (e: React.DragEvent) => !e.currentTarget.contains(e.relatedTarget as Node) && setOver(false),
      onDrop: (e: React.DragEvent) => {
        setOver(false);
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        addToTray(toItems(e.dataTransfer.files));
      },
    },
  };
}

export function Assistant({ page }: { page?: boolean }) {
  useAbout();
  const { turns, busy } = useChat();
  const [sure, setSure] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const { over, props } = useChatDrop();
  const last = turns.at(-1);
  // Keep the newest message in view, without pulling people back who scrolled up to read.
  const mark = useMemo(() => `${turns.length}-${last?.status}-${last?.result ? 1 : 0}`, [turns.length, last]);
  useEffect(() => {
    if (turns.length) requestAnimationFrame(() => end.current?.scrollIntoView({ block: "end", behavior: "smooth" }));
  }, [mark, turns.length]);
  const clear = () => (unsaved() && !sure ? setSure(true) : (newChat(), setSure(false)));
  const open = unsaved();
  return (
    <div {...props} className={cx("relative flex flex-col", page ? "mx-auto -mb-12 min-h-[calc(100dvh-6.25rem)] max-w-3xl lg:min-h-[calc(100dvh-3.25rem)]" : "h-full")}>
      <header className={cx("flex items-center gap-2.5", page ? "mb-4" : "border-b border-line px-4 py-3")}>
        <KitFace busy={busy} className="size-8" />
        <span className="flex-1 font-display text-lg font-semibold leading-none">Kit Assistant</span>
        {turns.length > 0 && <Button size="sm" variant="ghost" onClick={clear}><Trash2 className="size-3.5" /> New chat</Button>}
        {!page && (
          <>
            <Link href="/assistant" aria-label="Open the full page" title="Full page" onClick={() => openKit(false)} className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-fg"><Maximize2 className="size-4" /></Link>
            <button onClick={() => openKit(false)} aria-label="Close the assistant" className="rounded-lg p-1.5 text-muted hover:bg-surface hover:text-fg"><X className="size-5" /></button>
          </>
        )}
      </header>
      {sure && open > 0 && (
        <div role="alertdialog" aria-label="Clear this chat?" className={cx("flex flex-wrap items-center gap-2 rounded-2xl border border-[var(--warn)]/40 bg-[var(--warn)]/10 p-3 text-sm", page ? "mb-4" : "m-3 mb-0")}>
          <span className="min-w-40 flex-1">{open === 1 ? "One result hasn't" : `${open} results haven't`} been downloaded or kept. Clear anyway?</span>
          <Button size="sm" variant="soft" onClick={() => setSure(false)}>Keep chat</Button>
          <Button size="sm" variant="primary" onClick={clear}>Clear it</Button>
        </div>
      )}
      <div className={cx("flex-1", page ? "pb-6" : "overflow-y-auto scroll-thin px-4 py-4")} role="log" aria-live="polite">
        {!turns.length && <Welcome page={page} />}
        <div className="space-y-5">
          {turns.map((t, i) =>
            t.who === "you" ? (
              <motion.div key={t.id} {...enter} className="ml-auto flex w-fit max-w-[88%] flex-col items-end gap-1.5" data-turn="you">
                {t.files && <FileChips items={t.files} />}
                {t.text && <p className="whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-brand-500/14 px-3.5 py-2 text-[14.5px] leading-relaxed">{t.text}</p>}
              </motion.div>
            ) : (
              <KitTurn key={t.id} t={t} last={i === turns.length - 1} busy={busy} />
            ),
          )}
        </div>
        <div ref={end} className={page ? "scroll-mb-52" : "h-1"} />
      </div>
      <div className={page ? "sticky bottom-3 z-20" : "p-3 pt-0"}><Composer page={page} /></div>
      {over && <div className="pointer-events-none absolute inset-0 z-30 grid place-items-center rounded-3xl border-2 border-dashed border-brand-500 bg-[color-mix(in_oklab,var(--card)_88%,transparent)]"><span className="font-display text-lg font-semibold">Drop it here</span></div>}
    </div>
  );
}

/** The chat beside any page, and the button that opens it. */
export function KitPanel() {
  const { open, busy } = useChat();
  const l = look.use();
  const shelf = useShelf();
  const path = usePathname();
  const full = path === "/assistant";
  const right = l.side !== "right";
  const show = open && !full;
  useEffect(() => {
    document.documentElement.toggleAttribute("data-kit-open", show);
    if (show) openShelf(false);
  }, [show]);
  // One tray at a time on that side.
  useEffect(() => void (shelf.open && openKit(false)), [shelf.open]);
  return (
    <>
      {!full && path !== "/workspace" && l.kitButton && !show && !shelf.open && (
        <motion.button data-tour="kit" initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: dur.slow, ease }} onClick={() => openKit(true)} aria-label="Open the Kit Assistant" title="Kit Assistant (A)" className={cx("fixed bottom-5 z-30 [[data-studio]_&]:hidden rounded-2xl shadow-[0_12px_30px_-10px_var(--btn)] transition-[filter] hover:brightness-110", right ? "right-5" : "left-5")}>
          <KitFace busy={busy} className="size-12 !rounded-2xl" />
        </motion.button>
      )}
      <AnimatePresence>
        {show && (
          <>
            <motion.div key="shade" className="fixed inset-0 z-[55] bg-black/40 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.base }} onClick={() => openKit(false)} />
            <motion.aside key="kit" aria-label="Kit Assistant" initial={{ opacity: 0, x: right ? 24 : -24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: right ? 24 : -24 }} transition={{ duration: dur.slow, ease }} className={cx("fixed z-[56] overflow-hidden bg-[var(--card)] max-lg:inset-x-0 max-lg:bottom-0 max-lg:h-[88dvh] max-lg:rounded-t-3xl max-lg:border-t lg:inset-y-0 lg:z-40 lg:w-[400px]", right ? "lg:right-0 lg:border-l" : "lg:left-0 lg:border-r", "border-[var(--line-strong)]")}>
              <Assistant />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
