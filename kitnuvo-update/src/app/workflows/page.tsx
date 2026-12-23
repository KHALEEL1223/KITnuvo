"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import { ArrowRight, Plus, Trash2, Workflow as WfIcon } from "lucide-react";
import { Suspense, useMemo } from "react";
import { toast } from "sonner";
import { stagger } from "@/lib/motion";
import { workflows } from "@/lib/store";
import type { Workflow } from "@/lib/types";
import { BUILTIN_WORKFLOWS, TOOL } from "@/tools";
import { ToolIcon } from "@/components/tool-card";
import { Badge, Button, cx } from "@/components/ui";
import { WorkflowRun } from "@/components/workflow-run";

function WfCard({ w, active, onOpen, onDelete, i }: { w: Workflow; active: boolean; onOpen: () => void; onDelete?: () => void; i: number }) {
  return (
    <motion.div {...stagger(i)} className={cx("glass group relative rounded-2xl p-4 transition hover:border-brand-400/40", active && "ring-2 ring-brand-500/50")}>
      <button onClick={onOpen} className="block w-full text-left">
        <div className="mb-2 flex items-center gap-2 pr-6 text-sm font-semibold">
          {w.name} {w.builtin && <Badge tone="muted">Preset</Badge>}
        </div>
        <div className="flex flex-wrap items-center gap-1">
          {w.steps.map((s, j) => (
            <span key={j} className="flex items-center gap-1">
              {j > 0 && <ArrowRight className="size-3 text-muted" />}
              {TOOL[s.toolId] && <ToolIcon t={TOOL[s.toolId]} size="sm" />}
            </span>
          ))}
        </div>
      </button>
      {onDelete && (
        <button aria-label="Delete workflow" onClick={onDelete} className="absolute right-3 top-3 rounded-lg p-1 text-muted opacity-0 transition hover:text-[var(--bad)] group-hover:opacity-100">
          <Trash2 className="size-3.5" />
        </button>
      )}
    </motion.div>
  );
}

function Page() {
  const router = useRouter();
  const runId = useSearchParams().get("run");
  const saved = workflows.use();
  const all = [...BUILTIN_WORKFLOWS, ...saved];
  const current = all.find((w) => w.id === runId);
  const steps = useMemo(() => current?.steps ?? [], [current]);
  const isNew = runId === "new";
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end gap-4">
        <div className="flex-1">
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-500">
            <WfIcon className="size-4" /> Workflows
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight">Chain tools together</h1>
          <p className="text-sm text-muted">The output of each step flows into the next. Build your own or start from a preset.</p>
        </div>
        <Button variant="primary" onClick={() => router.push("/workflows?run=new")}>
          <Plus className="size-4" /> New workflow
        </Button>
      </header>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {all.map((w, i) => (
          <WfCard
            key={w.id}
            w={w}
            i={i}
            active={w.id === runId}
            onOpen={() => router.push(`/workflows?run=${w.id}`)}
            onDelete={
              w.builtin
                ? undefined
                : () => {
                    const prev = saved;
                    workflows.set(saved.filter((x) => x.id !== w.id));
                    toast("Workflow deleted", { action: { label: "Undo", onClick: () => workflows.set(prev) } });
                  }
            }
          />
        ))}
      </div>
      {(current || isNew) && (
        <section className="pt-2">
          <h2 className="mb-3 font-display text-xl font-bold">{isNew ? "New workflow" : current!.name}</h2>
          <WorkflowRun key={runId!} initial={steps} name={isNew ? "" : current!.name} editable onSaved={() => isNew && router.push("/workflows")} />
        </section>
      )}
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
