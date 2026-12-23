"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowDown, Check, Loader2, Play, Plus, Save, SlidersHorizontal, Trash2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { acceptsType, outputType, type DataType } from "@/lib/ask";
import { dur, ease } from "@/lib/motion";
import { runChain, type StepState } from "@/lib/run";
import { takePending, workflows } from "@/lib/store";
import type { Item, Options } from "@/lib/types";
import { TOOL, TOOLS } from "@/tools";
import { InputArea, OptionsForm } from "./inputs";
import { OutputView } from "./output-view";
import { ToolIcon } from "./tool-card";
import { Button, Input, Select, cx } from "./ui";

export type Step = { toolId: string; options?: Options; why?: string };

export function WorkflowRun({ initial, name: initialName, editable = true, onSaved }: { initial: Step[]; name?: string; editable?: boolean; onSaved?: () => void }) {
  const [steps, setSteps] = useState<Step[]>(initial);
  const [name, setName] = useState(initialName ?? "");
  const [items, setItems] = useState<Item[]>([]);
  const [state, setState] = useState<Record<number, StepState>>({});
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Item[] | null>(null);
  const [error, setError] = useState("");
  const [openOpts, setOpenOpts] = useState<number | null>(null);
  const abort = useRef<AbortController | null>(null);

  useEffect(() => {
    setSteps(initial);
    setResult(null);
    setState({});
  }, [initial]);
  useEffect(() => {
    const p = takePending();
    if (p) setItems(p);
  }, []);

  const first = TOOL[steps[0]?.toolId];
  const typeAfter = (i: number): DataType => (i < 0 ? "none" : outputType(TOOL[steps[i].toolId]));
  const compatible = (i: number) => TOOLS.filter((t) => t.run && (i === 0 ? true : acceptsType(t, typeAfter(i - 1))) && t.input?.kind !== "none");

  const run = async () => {
    setBusy(true);
    setError("");
    setResult(null);
    setState({});
    abort.current = new AbortController();
    try {
      const out = await runChain(steps, items, { signal: abort.current.signal, onStep: (i, s) => setState((st) => ({ ...st, [i]: s })) });
      setResult(out);
      toast.success("Workflow finished");
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const save = () => {
    const n = name.trim() || steps.map((s) => TOOL[s.toolId].name).join(" → ");
    workflows.set((w) => [{ id: `u-${Date.now()}`, name: n, steps: steps.map(({ toolId, options }) => ({ toolId, options })) }, ...w]);
    toast.success("Workflow saved");
    onSaved?.();
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <div className="space-y-2">
        {editable && <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name this workflow (optional)" />}
        <AnimatePresence initial={false}>
          {steps.map((s, i) => {
            const t = TOOL[s.toolId];
            const st = state[i];
            return (
              <motion.div key={`${s.toolId}-${i}`} layout initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: dur.base, ease }}>
                {i > 0 && (
                  <div className="flex justify-center py-1 text-muted">
                    <ArrowDown className={cx("size-4", state[i - 1]?.status === "done" && "text-brand-500")} />
                  </div>
                )}
                <div className={cx("glass rounded-2xl p-3 transition-shadow", st?.status === "running" && "ring-2 ring-brand-500/50", st?.status === "error" && "ring-2 ring-[var(--bad)]/50")}>
                  <div className="flex items-center gap-3">
                    <span className="tabular grid size-6 shrink-0 place-items-center rounded-lg bg-surface text-[11px] font-bold text-muted">{i + 1}</span>
                    <ToolIcon t={t} size="sm" />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{t.name}</div>
                      {s.why && <div className="truncate text-[11px] text-muted">{s.why}</div>}
                    </div>
                    {st?.status === "running" && <Loader2 className="size-4 animate-spin text-brand-500" />}
                    {st?.status === "done" && <Check className="size-4 text-[var(--ok)]" />}
                    {editable && !busy && (
                      <>
                        {t.options?.length ? (
                          <button aria-label="Step settings" title="Settings" onClick={() => setOpenOpts(openOpts === i ? null : i)} className={cx("rounded-lg p-1 text-muted hover:text-fg", openOpts === i && "text-brand-500")}>
                            <SlidersHorizontal className="size-3.5" />
                          </button>
                        ) : null}
                        <button aria-label="Remove step" onClick={() => setSteps(steps.filter((_, j) => j !== i))} className="rounded-lg p-1 text-muted hover:text-[var(--bad)]">
                          <Trash2 className="size-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                  {st?.status === "running" && (
                    <div className="mt-2">
                      <div className="h-1.5 overflow-hidden rounded-lg bg-surface">
                        <motion.div className="h-full bg-gradient-to-r from-brand-500 to-cyan-glow" animate={{ width: `${Math.max(5, st.progress * 100)}%` }} />
                      </div>
                      <div className="mt-1 truncate text-[11px] text-muted">{st.note}</div>
                    </div>
                  )}
                  {st?.status === "error" && <div className="mt-2 text-xs text-[var(--bad)]">{st.note}</div>}
                  <AnimatePresence>
                    {openOpts === i && t.options && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="mt-3 border-t border-line pt-3">
                          <OptionsForm fields={t.options} values={{ ...Object.fromEntries(t.options.map((o) => [o.key, o.default])), ...s.options }} onChange={(o) => setSteps(steps.map((x, j) => (j === i ? { ...x, options: o } : x)))} />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
        {editable && !busy && (
          <div className="flex items-center gap-2 pt-1">
            <Select
              value=""
              onChange={(id) => id && setSteps([...steps, { toolId: id }])}
              className="flex-1"
            >
              <option value="">{steps.length ? "+ Add a next step…" : "+ Choose the first tool…"}</option>
              {compatible(steps.length).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </Select>
            {steps.length > 0 && (
              <Button variant="soft" onClick={save} aria-label="Save workflow">
                <Save className="size-4" />
              </Button>
            )}
          </div>
        )}
      </div>
      <div className="space-y-4">
        {first?.input && first.input.kind !== "none" && (
          <div className="glass rounded-3xl p-5">
            <div className="mb-3 text-sm font-semibold">Input for step 1 · {first.name}</div>
            <InputArea spec={first.input} items={items} setItems={setItems} />
          </div>
        )}
        <div className="flex gap-2">
          <Button variant="primary" size="lg" className="flex-1" disabled={!steps.length || busy || (first?.input?.kind !== "none" && !items.length)} onClick={run}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-4 fill-current" />}
            {busy ? "Running…" : `Run ${steps.length} step${steps.length === 1 ? "" : "s"}`}
          </Button>
          {busy && (
            <Button size="lg" variant="soft" onClick={() => abort.current?.abort()}>
              <X className="size-4" /> Cancel
            </Button>
          )}
        </div>
        {error && <div className="rounded-2xl border border-[var(--bad)]/30 bg-[var(--bad)]/10 p-4 text-sm text-[var(--bad)]">{error}</div>}
        {result && (
          <div className="glass rounded-3xl p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold">
              <Check className="size-4 text-[var(--ok)]" /> Final result
            </div>
            <OutputView items={result} />
          </div>
        )}
        {!steps.length && (
          <div className="glass grid place-items-center rounded-3xl p-10 text-center text-sm text-muted">
            <Plus className="mb-2 size-6" />
            Pick a first tool on the left. Each next step only lists tools that can take the previous result.
          </div>
        )}
      </div>
    </div>
  );
}
