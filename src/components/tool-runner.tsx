"use client";

import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Lightbulb, Loader2, Play, Workflow as WfIcon, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { acceptsType, outputType } from "@/lib/ask";
import { embedded, go } from "@/lib/bridge";
import { dur, ease } from "@/lib/motion";
import { defaults, runTool } from "@/lib/run";
import { setPending, takeChain, takePending, workflows } from "@/lib/store";
import { shelfPrefs } from "@/lib/shelf";
import { keep, openWith, prepare, setReceiver } from "@/lib/transfer";
import { sampleItems, sampleKind } from "@/lib/sample-files";
import { files } from "@/lib/helpers";
import type { Item, Options, Tool } from "@/lib/types";
import { TOOLS } from "@/tools";
import { Gain, gainOf } from "./done";
import { InputArea, OptionsForm } from "./inputs";
import { OutputView } from "./output-view";
import { toolHref, ToolIcon } from "./tool-card";
import { Button, Kbd, cx } from "./ui";

/** Quick tools show their result straight away, with no button to press. */
const isLive = (t: Tool) => t.live ?? (!t.ai && (t.input?.kind === "none" ? t.output === "text" || t.category === "design" : t.input?.kind === "text" && t.output === "text"));

export function ToolRunner({ tool }: { tool: Tool }) {
  const [items, setItems] = useState<Item[]>([]);
  const [opts, setOpts] = useState<Options>(() => defaults(tool));
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState<{ p: number; s?: string }>({ p: 0 });
  const [out, setOut] = useState<Item[] | null>(null);
  const [ran, setRan] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const [chain, setChain] = useState<string[]>([]);
  const abort = useRef<AbortController | null>(null);
  const live = isLive(tool);
  const outRef = useRef<HTMLDivElement>(null);
  const sample = tool.input?.kind === "text" && !tool.ai ? tool.input.sample : undefined;
  const typed = items.some((i) => i.kind === "file" || i.text.trim());
  const [demo, setDemo] = useState<Item[] | null>(null);

  // Before anything is typed, show what the tool does with its own example.
  useEffect(() => {
    if (!sample || typed) return;
    const a = new AbortController();
    const t = setTimeout(() => void runTool(tool, [{ kind: "text", text: sample }], opts, { signal: a.signal, progress: () => {} }, undefined, true).then((r) => !a.signal.aborted && setDemo(r), () => {}), 150);
    return () => (clearTimeout(t), a.abort());
  }, [tool, sample, typed, opts]);

  useEffect(() => {
    const p = takePending();
    if (p) {
      setItems(p);
      setChain(takeChain());
    }
  }, [tool.id]);

  // Results dragged in, sent from another tool, or picked from the shelf.
  const now = useRef(items);
  now.current = items;
  useEffect(
    () =>
      setReceiver(
        (incoming) => {
          const many = tool.input?.kind === "files" && tool.input.multiple;
          setItems(many ? [...now.current, ...incoming] : incoming.slice(0, 1));
          if (!live) setOut(null);
          setError("");
        },
        () => now.current,
      ),
    [tool, live],
  );

  // Paste files / text anywhere on the page.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea")) return;
      const fs = [...(e.clipboardData?.files ?? [])];
      if (fs.length && tool.input?.kind === "files") {
        setItems((cur) => [...(tool.input?.kind === "files" && tool.input.multiple ? cur : []), ...fs.map((f) => ({ kind: "file" as const, blob: f, name: f.name || `pasted-${Date.now()}.png` }))]);
        toast.success(`Pasted ${fs.length} file${fs.length > 1 ? "s" : ""}`);
      } else if (tool.input?.kind === "text") {
        const t = e.clipboardData?.getData("text");
        if (t) setItems([{ kind: "text", text: t }]);
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [tool]);

  const run = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    setOut(null);
    setProg({ p: 0, s: "Starting…" });
    abort.current = new AbortController();
    try {
      const res = await runTool(tool, items, opts, { signal: abort.current.signal, progress: (p, s) => setProg({ p, s }) });
      setRan(items);
      setOut(res);
      if (shelfPrefs.get().remember && !(tool.input?.kind === "none")) void keep(res.filter((i) => i.kind === "file" || i.text.length > 0), true);
      toast.success(`${tool.name}: done`);
      setTimeout(() => outRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
    } catch (e) {
      if ((e as Error).name === "AbortError") toast("Cancelled");
      else setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [busy, tool, items, opts]);

  // Live refresh: waits for a short pause, drops results that are already out of date, and keeps problems quiet until Run is pressed.
  useEffect(() => {
    if (!live) return;
    const none = tool.input?.kind === "none";
    const chars = items.reduce((a, i) => a + (i.kind === "text" ? i.text.length : 0), 0);
    if (!none && (!items.length || chars > 200_000 || (tool.input?.kind === "text" && !chars && items.every((i) => i.kind === "text")))) return void (!none && setOut(null));
    if (items.filter((i) => i.kind === "file").length > 3) return;
    const a = new AbortController();
    const t = setTimeout(async () => {
      try {
        const res = await runTool(tool, items, opts, { signal: a.signal, progress: () => {} }, undefined, true);
        if (a.signal.aborted) return;
        setRan(items);
        setOut(res);
        setError("");
      } catch (e) {
        if (!a.signal.aborted && !none) setError((e as Error).message);
      }
    }, 220);
    return () => (clearTimeout(t), a.abort());
  }, [live, tool, items, opts]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        run();
      }
      if (e.key === "Escape" && busy) abort.current?.abort();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run, busy]);

  const next = out ? TOOLS.filter((t) => t.id !== tool.id && t.run && acceptsType(t, outputType(tool)) && t.input?.kind !== "none").slice(0, 40) : [];
  const preferred = ["summarize", "text-to-pdf", "flashcards", "compress-image", "images-to-pdf", "compress-pdf", "remove-background", "image-to-text", "pdf-to-text", "word-counter", "zip-files", "upscale-image", "speech-to-text"];
  next.sort((a, b) => (preferred.indexOf(a.id) + 1 || 99) - (preferred.indexOf(b.id) + 1 || 99));

  const continueWith = async (t: Tool) => {
    const files = out!.filter((i) => i.kind === "file");
    const send = t.input?.kind === "files" && files.length ? files : out!;
    if (embedded) return openWith(t, send);
    setPending(await prepare(t, send), [...(chain.length ? chain : [tool.id]), t.id]);
    go(toolHref(t.id));
  };
  const saveChain = () => {
    const steps = chain.length ? chain : [tool.id];
    const name = steps.map((s) => TOOLS.find((t) => t.id === s)?.name).join(" → ");
    workflows.set((w) => [{ id: `u-${Date.now()}`, name, steps: steps.map((toolId) => ({ toolId })) }, ...w]);
    toast.success("Saved as an automation", { action: { label: "Open", onClick: () => go("/workflows") } });
  };

  const tryable = !!sampleKind(tool);
  const [making, setMaking] = useState(false);
  const trySample = async () => {
    setMaking(true);
    try {
      const s = await sampleItems(tool);
      if (!now.current.length) setItems(s);
    } catch {
      toast.error("Couldn't make a sample here");
    } finally {
      setMaking(false);
    }
  };
  // Tools that make things smaller say by how much.
  const gain = out && !live && /compress|optimi|reduce|shrink|resiz|minif|under-/.test(tool.id) ? gainOf(files(ran), files(out)) : null;
  const canRun = tool.input?.kind === "none" || items.length > 0;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-4">
        {chain.length > 1 && (
          <div className="glass flex flex-wrap items-center gap-2 rounded-2xl px-4 py-2.5 text-sm">
            <WfIcon className="size-4 text-brand-500" />
            {chain.map((id, i) => (
              <span key={i} className="flex items-center gap-2">
                {i > 0 && <ArrowRight className="size-3.5 text-muted" />}
                <span className={cx(i === chain.length - 1 && "font-semibold")}>{TOOLS.find((t) => t.id === id)?.name}</span>
              </span>
            ))}
            <Button size="sm" variant="ghost" className="ml-auto" onClick={saveChain}>
              Save as automation
            </Button>
          </div>
        )}
        {tool.input && tool.input.kind !== "none" && (
          <div className="glass rounded-3xl p-5">
            <InputArea spec={sample ? { ...tool.input, placeholder: `${tool.input.kind === "text" && tool.input.placeholder ? tool.input.placeholder : "Type or paste here…"}\n\nFor example:\n${sample.slice(0, 600)}` } as typeof tool.input : tool.input} items={items} setItems={(i) => (setItems(i), live || setOut(null), setError(""))} />
            {tryable && !items.length && (
              <p className="mt-3 text-center text-[13px] text-muted">
                No file handy?{" "}
                <button data-sample disabled={making} onClick={() => void trySample()} className="font-semibold text-brand-600 underline decoration-dotted underline-offset-4 hover:text-fg disabled:opacity-60 dark:text-brand-300">{making ? "Making one…" : "Try with a sample"}</button>
              </p>
            )}
          </div>
        )}
        <AnimatePresence>
          {busy && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: dur.base, ease }} className="overflow-hidden">
              <div className="glass rounded-3xl p-5">
                <div className="mb-2 flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-2">
                    <Loader2 className="size-4 animate-spin text-brand-500" />
                    {prog.s ?? "Working…"}
                  </span>
                  <span className="flex items-center gap-2">
                    <span className="tabular text-muted">{Math.round(prog.p * 100)}%</span>
                    <Button size="sm" variant="ghost" onClick={() => abort.current?.abort()}>
                      <X className="size-3.5" /> Cancel <Kbd>Esc</Kbd>
                    </Button>
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-lg bg-surface">
                  <motion.div className="h-full rounded-lg bg-gradient-to-r from-brand-500 via-cyan-glow to-lime-spark" animate={{ width: `${Math.max(4, prog.p * 100)}%` }} transition={{ duration: dur.slow, ease }} />
                </div>
                <div className="mt-4 space-y-2">
                  <div className="skeleton h-4 w-3/4" />
                  <div className="skeleton h-4 w-1/2" />
                  <div className="skeleton h-24 w-full" />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
        {error && (
          <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="rounded-2xl border border-[var(--bad)]/30 bg-[var(--bad)]/10 p-4 text-sm text-[var(--bad)]">
            {error}
          </motion.div>
        )}
        {demo && !typed && !busy && !out && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: dur.slow }} className="glass space-y-4 rounded-3xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <Lightbulb className="size-4 text-[#d98a12]" /> Example result
              </span>
              <Button size="sm" variant="soft" onClick={() => setItems([{ kind: "text", text: sample! }])}>
                Edit this example
              </Button>
            </div>
            <OutputView items={demo} inputs={[]} />
          </motion.div>
        )}
        {tool.input?.kind === "none" && !out && !busy && !error && (
          <div className="grid min-h-72 place-content-center justify-items-center gap-3 rounded-3xl border border-dashed border-[var(--line-strong)] p-6 text-center">
            <ToolIcon t={tool} size="lg" />
            <p className="max-w-xs text-sm text-muted">Choose your settings, then press {live ? "Refresh" : "Generate"}. The result appears here.</p>
          </div>
        )}
        <div ref={outRef} className="scroll-mt-20">
          {out && (
            <div className="glass space-y-4 rounded-3xl p-5">
              {gain && <Gain from={gain[0]} to={gain[1]} />}
              <OutputView items={out} inputs={ran} />
              {next.length > 0 && (
                <div className="border-t border-line pt-4">
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
                    <WfIcon className="size-4 text-brand-500" /> Continue with this result
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {next.slice(0, 8).map((t) => (
                      <button key={t.id} onClick={() => void continueWith(t)} className="flex items-center gap-2 rounded-lg border border-line bg-surface py-1 pl-1 pr-3 text-[13px] transition hover:border-brand-400 hover:bg-brand-500/10">
                        <ToolIcon t={t} size="sm" />
                        {t.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
      <aside className={cx("space-y-4 lg:sticky lg:top-20 lg:self-start", tool.input?.kind === "none" && "max-lg:order-first")}>
        <div className="glass space-y-4 rounded-3xl p-5">
          {tool.options?.length ? <OptionsForm fields={tool.options} values={opts} onChange={setOpts} /> : <p className="text-sm text-muted">No settings needed.</p>}
          <Button variant="primary" size="lg" className="w-full" disabled={!canRun || busy} onClick={run}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4 fill-current" />}
            {busy ? "Working…" : tool.input?.kind === "none" ? (live ? "Refresh" : "Generate") : "Run"}
            <span className="ml-1 hidden text-[11px] opacity-70 sm:inline">Ctrl ↵</span>
          </Button>
          {!canRun && <p className="text-center text-xs text-muted">{tool.input?.kind === "text" ? "Type or paste text to start." : "Add a file to start."}</p>}
        </div>
        {tool.ai && (
          <div className="rounded-2xl border border-brand-500/25 bg-brand-500/8 p-4 text-[13px] leading-relaxed">
            <b>On-device AI:</b> {tool.ai.model} ({tool.ai.size}). Downloads once on first use, then works offline. Your files never leave this device.
          </div>
        )}
        <Link href="/workflows" className="hidden rounded-2xl border border-line p-4 text-[13px] text-muted transition hover:bg-surface lg:block">
          <b className="text-fg">Tip:</b> chain this with other tools in <span className="text-brand-500">Automations</span>, or press <Kbd>Ctrl</Kbd> <Kbd>K</Kbd> and just type what you want.
        </Link>
      </aside>
    </div>
  );
}
