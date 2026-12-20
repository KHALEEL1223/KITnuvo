"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Loader2, Play, Workflow as WfIcon, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { acceptsType, outputType } from "@/lib/ask";
import { dur, ease } from "@/lib/motion";
import { defaults, runTool } from "@/lib/run";
import { setPending, takePending, workflows } from "@/lib/store";
import type { Item, Options, Tool } from "@/lib/types";
import { TOOLS } from "@/tools";
import { InputArea, OptionsForm } from "./inputs";
import { OutputView } from "./output-view";
import { CatIcon, toolHref } from "./tool-card";
import { Button, Kbd, cx } from "./ui";

export function ToolRunner({ tool }: { tool: Tool }) {
  const router = useRouter();
  const [items, setItems] = useState<Item[]>([]);
  const [opts, setOpts] = useState<Options>(() => defaults(tool));
  const [busy, setBusy] = useState(false);
  const [prog, setProg] = useState<{ p: number; s?: string }>({ p: 0 });
  const [out, setOut] = useState<Item[] | null>(null);
  const [ran, setRan] = useState<Item[]>([]);
  const [error, setError] = useState("");
  const [chain, setChain] = useState<string[]>([]);
  const abort = useRef<AbortController | null>(null);
  const outRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const p = takePending();
    if (p) {
      setItems(p);
      const c = sessionStorage.getItem("tv.chain");
      if (c) setChain(JSON.parse(c));
    }
    sessionStorage.removeItem("tv.chain");
  }, [tool.id]);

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
      toast.success(`${tool.name}: done`);
      setTimeout(() => outRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
    } catch (e) {
      if ((e as Error).name === "AbortError") toast("Cancelled");
      else setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [busy, tool, items, opts]);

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

  const continueWith = (t: Tool) => {
    setPending(out!.filter((i) => (t.input?.kind === "files" ? i.kind === "file" : true)));
    sessionStorage.setItem("tv.chain", JSON.stringify([...(chain.length ? chain : [tool.id]), t.id]));
    router.push(toolHref(t.id));
  };
  const saveChain = () => {
    const steps = chain.length ? chain : [tool.id];
    const name = steps.map((s) => TOOLS.find((t) => t.id === s)?.name).join(" → ");
    workflows.set((w) => [{ id: `u-${Date.now()}`, name, steps: steps.map((toolId) => ({ toolId })) }, ...w]);
    toast.success("Saved as a workflow", { action: { label: "Open", onClick: () => router.push("/workflows") } });
  };

  const canRun = tool.input?.kind === "none" || items.length > 0;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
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
              Save as workflow
            </Button>
          </div>
        )}
        {tool.input && tool.input.kind !== "none" && (
          <div className="glass rounded-3xl p-5">
            <InputArea spec={tool.input} items={items} setItems={(i) => (setItems(i), setOut(null), setError(""))} />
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
                <div className="h-2 overflow-hidden rounded-full bg-surface">
                  <motion.div className="h-full rounded-full bg-gradient-to-r from-brand-500 via-cyan-glow to-lime-spark" animate={{ width: `${Math.max(4, prog.p * 100)}%` }} transition={{ duration: dur.slow, ease }} />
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
        <div ref={outRef} className="scroll-mt-20">
          {out && (
            <div className="glass space-y-4 rounded-3xl p-5">
              <OutputView items={out} inputs={ran} />
              {next.length > 0 && (
                <div className="border-t border-line pt-4">
                  <div className="mb-2 flex items-center gap-2 text-sm font-semibold">
                    <WfIcon className="size-4 text-brand-500" /> Continue with this result
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {next.slice(0, 8).map((t) => (
                      <button key={t.id} onClick={() => continueWith(t)} className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-3 text-[13px] transition hover:border-brand-400 hover:bg-brand-500/10">
                        <CatIcon id={t.category} size="sm" />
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
      <aside className="space-y-4 lg:sticky lg:top-20 lg:self-start">
        <div className="glass space-y-4 rounded-3xl p-5">
          {tool.options?.length ? <OptionsForm fields={tool.options} values={opts} onChange={setOpts} /> : <p className="text-sm text-muted">No settings needed.</p>}
          <Button variant="primary" size="lg" className="w-full" disabled={!canRun || busy} onClick={run}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4 fill-current" />}
            {busy ? "Working…" : tool.input?.kind === "none" ? "Generate" : "Run"}
            <span className="ml-1 hidden text-[11px] opacity-70 sm:inline">Ctrl ↵</span>
          </Button>
          {!canRun && <p className="text-center text-xs text-muted">{tool.input?.kind === "text" ? "Type or paste text to start." : "Add a file to start."}</p>}
        </div>
        {tool.ai && (
          <div className="rounded-2xl border border-brand-500/25 bg-brand-500/8 p-4 text-[13px] leading-relaxed">
            <b>On-device AI:</b> {tool.ai.model} ({tool.ai.size}). Downloads once on first use, then works offline. Your files never leave this device.
          </div>
        )}
        <Link href="/workflows" className="block rounded-2xl border border-line p-4 text-[13px] text-muted transition hover:bg-surface">
          <b className="text-fg">Tip:</b> chain this with other tools in <span className="text-brand-500">Workflows</span>, or press <Kbd>Ctrl</Kbd> <Kbd>K</Kbd> and just type what you want.
        </Link>
      </aside>
    </div>
  );
}
