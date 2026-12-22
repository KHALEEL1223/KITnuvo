"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import { AlertCircle, Sparkles } from "lucide-react";
import { Suspense, useMemo, useState } from "react";
import { EXAMPLES, planFromText } from "@/lib/ask";
import { dur, ease } from "@/lib/motion";
import { WorkflowRun } from "@/components/workflow-run";

function AskPage() {
  const router = useRouter();
  const q = useSearchParams().get("q") ?? "";
  const [text, setText] = useState(q);
  const plan = useMemo(() => planFromText(q), [q]);
  const steps = useMemo(() => plan.steps, [plan]);
  return (
    <div className="space-y-6">
      <header>
        <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-500">
          <Sparkles className="size-4" /> Ask in plain English
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            router.push(`/ask?q=${encodeURIComponent(text)}`);
          }}
        >
          <input value={text} onChange={(e) => setText(e.target.value)} className="w-full bg-transparent font-display text-2xl font-bold tracking-tight outline-none sm:text-3xl" placeholder="What do you want to do?" aria-label="Request" />
        </form>
        {q && (
          <motion.p key={q} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: dur.base, ease }} className="mt-2 text-sm text-muted">
            {plan.steps.length ? `Planned ${plan.steps.length} step${plan.steps.length > 1 ? "s" : ""} on your device. Edit, add steps or change settings, then run.` : "I couldn't match that to a tool yet."}
          </motion.p>
        )}
      </header>
      {plan.missing.length > 0 && (
        <div className="flex items-start gap-3 rounded-2xl border border-[var(--warn)]/30 bg-[var(--warn)]/10 p-4 text-sm">
          <AlertCircle className="mt-0.5 size-4 shrink-0 text-[var(--warn)]" />
          <div>
            Not available yet: {plan.missing.map((m) => `“${m}”`).join(", ")}. It may come in a later batch. The rest of the plan still works.
          </div>
        </div>
      )}
      {q ? (
        <WorkflowRun key={q} initial={steps} name={q} />
      ) : (
        <div className="flex flex-wrap gap-2">
          {EXAMPLES.map((e) => (
            <button key={e} onClick={() => router.push(`/ask?q=${encodeURIComponent(e)}`)} className="rounded-none border border-line bg-surface px-3 py-1.5 text-sm hover:border-brand-400/50">
              {e}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export default function Page() {
  return (
    <Suspense>
      <AskPage />
    </Suspense>
  );
}
