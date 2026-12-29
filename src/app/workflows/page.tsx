"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import { ArrowLeft, ArrowRight, FileDown, FileUp, Plus, Trash2 } from "lucide-react";
import { Suspense, useEffect, useRef, useState } from "react";
import { aboutAll } from "@/lib/about";
import { draftFlow, readRecipes, recipeFile, useBatch } from "@/lib/batch";
import { downloadBlob } from "@/lib/helpers";
import { stagger } from "@/lib/motion";
import { workflows } from "@/lib/store";
import { toast } from "@/lib/toast";
import type { Workflow } from "@/lib/types";
import { BUILTIN_WORKFLOWS, TOOL } from "@/tools";
import { Automation } from "@/components/automation";
import { ToolIcon } from "@/components/tool-card";
import { Button } from "@/components/ui";

function Card({ w, onOpen, onDelete, i }: { w: Workflow; onOpen: () => void; onDelete?: () => void; i: number }) {
  const steps = w.steps.filter((s) => TOOL[s.toolId]);
  return (
    <motion.div {...stagger(i)} className="tile lift relative rounded-2xl">
      <button onClick={onOpen} className="flex h-full w-full flex-col p-4 text-left">
        <span className="flex flex-wrap items-center gap-1.5">
          {steps.map((s, j) => (
            <span key={j} className="flex items-center gap-1.5">
              {j > 0 && <ArrowRight className="size-3.5 text-muted" />}
              <ToolIcon t={TOOL[s.toolId]} size="sm" />
            </span>
          ))}
        </span>
        <span className="mt-3 pr-6 font-display text-[16px] font-semibold leading-tight" translate={w.builtin ? undefined : "no"}>{w.name}</span>
        <span className="mt-1 text-[13px] leading-snug text-muted">{w.blurb ?? (steps.length === 1 ? "1 step" : `${steps.length} steps`)}</span>
      </button>
      {onDelete && (
        <button aria-label={`Delete ${w.name}`} title="Delete" onClick={onDelete} className="absolute right-3 top-3 rounded-lg p-1.5 text-muted transition hover:bg-surface hover:text-[var(--bad)]">
          <Trash2 className="size-4" />
        </button>
      )}
    </motion.div>
  );
}

function Page() {
  const router = useRouter();
  const run = useSearchParams().get("run");
  const saved = workflows.use();
  const batch = useBatch();
  const live = batch.phase !== "idle";
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  // One queue at a time: opening another automation while one runs shows the running one.
  useEffect(() => {
    if (run && run !== "now" && live) router.replace("/workflows?run=now");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);
  // Saving gives a new automation its own address. The files already added stay.
  const same = useRef<Record<string, string>>({});
  const input = useRef<HTMLInputElement>(null);
  const flow = run === "draft" ? (draftFlow() ?? undefined) : [...BUILTIN_WORKFLOWS, ...saved].find((w) => w.id === run);
  const known = run === "new" || run === "now" || !!flow;
  const open = (id: string) => router.push(`/workflows?run=${id}`);
  const take = async (f?: File) => {
    if (!f) return;
    try {
      await aboutAll();
      const { list, notes } = readRecipes(await f.text());
      workflows.set((l) => [...list.map((r, i) => ({ ...r, id: `u-${Date.now()}-${i}` })), ...l]);
      toast.success(list.length === 1 ? "1 automation added" : `${list.length} automations added`);
      notes.forEach((n) => toast(n));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  if (run && mounted && known)
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <Button variant="soft" onClick={() => router.push("/workflows")}><ArrowLeft className="size-4" /> <span className="max-sm:hidden">All automations</span></Button>
          <h1 className="min-w-0 truncate font-display text-2xl font-bold tracking-tight" translate={flow && !flow.builtin ? "no" : undefined}>{flow?.name ?? (run === "now" ? batch.title || "Automation" : "New automation")}</h1>
        </div>
        <Automation key={same.current[run] ?? run} resume={run === "now"} flow={flow} onSaved={(id) => { if (run === id) return; same.current[id] = same.current[run] ?? run; router.replace(`/workflows?run=${id}`); }} />
      </div>
    );
  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-end gap-4">
        <div className="min-w-64 flex-1">
          <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Automations</h1>
          <p className="mt-1 max-w-xl text-[15px] text-muted">Put tools in a row once, then run them on a hundred files or a whole folder. It all happens on this device.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="soft" onClick={() => input.current?.click()}><FileUp className="size-4" /> Import</Button>
          {mounted && saved.length > 0 && <Button variant="soft" onClick={() => downloadBlob(recipeFile(saved), "my-automations.kitnuvo.json")}><FileDown className="size-4" /> Export mine</Button>}
          <Button variant="primary" onClick={() => open("new")}><Plus className="size-4" /> New automation</Button>
        </div>
        <input ref={input} type="file" accept=".json,application/json" hidden data-recipes onChange={(e) => (void take(e.target.files?.[0]), (e.target.value = ""))} />
      </header>
      {mounted && (live || batch.jobs.some((j) => j.status === "done" && !j.saved)) && (
        <button onClick={() => open("now")} className="flex w-full items-center gap-3 rounded-2xl border border-brand-500/40 bg-brand-500/10 p-4 text-left text-sm">
          <span className="flex-1 font-semibold">{batch.phase === "paused" ? "An automation is paused" : live ? "An automation is running" : "Your last results are still here"}</span>
          <span className="tabular text-muted">{batch.jobs.filter((j) => j.status === "done").length} of {batch.jobs.length} done</span>
          <ArrowRight className="size-4" />
        </button>
      )}
      {mounted && saved.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-lg font-semibold">Yours</h2>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {saved.map((w, i) => (
              <Card key={w.id} w={w} i={i} onOpen={() => open(w.id)} onDelete={() => {
                const prev = saved;
                workflows.set(saved.filter((x) => x.id !== w.id));
                toast("Automation deleted", { action: { label: "Undo", onClick: () => workflows.set(prev) } });
              }} />
            ))}
          </div>
        </section>
      )}
      <section>
        <h2 className="mb-3 font-display text-lg font-semibold">Ready to use</h2>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {BUILTIN_WORKFLOWS.map((w, i) => <Card key={w.id} w={w} i={i} onOpen={() => open(w.id)} />)}
        </div>
      </section>
    </div>
  );
}

export default function Workflows() {
  return (
    <Suspense>
      <Page />
    </Suspense>
  );
}
