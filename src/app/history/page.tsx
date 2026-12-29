"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { Check, History as HIcon, Trash2, X } from "lucide-react";
import { toast } from "@/lib/toast";
import { stagger } from "@/lib/motion";
import { history, settings } from "@/lib/store";
import { TOOL } from "@/tools";
import { toolHref, ToolIcon } from "@/components/tool-card";
import { Button, Toggle } from "@/components/ui";

export default function HistoryPage() {
  const h = history.use();
  const s = settings.use();
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end gap-4">
        <div className="flex-1">
          <div className="mb-1 flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-brand-500">
            <HIcon className="size-4" /> History
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight">What you ran</h1>
          <p className="text-sm text-muted">Only names and sizes are kept, on this device. File contents are never stored.</p>
        </div>
        {h.length > 0 && (
          <Button
            variant="danger"
            onClick={() => {
              const prev = h;
              history.set([]);
              toast("History cleared", { action: { label: "Undo", onClick: () => history.set(prev) } });
            }}
          >
            <Trash2 className="size-4" /> Clear
          </Button>
        )}
      </header>
      <div className="glass max-w-md rounded-2xl px-4 py-2">
        <Toggle label="Keep history" hint="Turn off for a fully private session" checked={s.keepHistory} onChange={(v) => settings.set({ ...s, keepHistory: v })} />
      </div>
      {h.length === 0 ? (
        <div className="glass rounded-3xl p-10 text-center text-sm text-muted">Nothing yet. Run any tool and it shows up here.</div>
      ) : (
        <ul className="space-y-2">
          {h.map((e, i) => {
            const t = TOOL[e.toolId];
            return (
              <motion.li key={e.id} {...stagger(i)}>
                <Link href={toolHref(e.toolId)} className="glass flex items-center gap-3 rounded-2xl p-3 transition hover:border-brand-400/40">
                  {t && <ToolIcon t={t} size="sm" />}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold" translate="no">{e.label}</div>
                    <div className="truncate text-xs text-muted">
                      {e.inputs} → {e.outputs}
                    </div>
                  </div>
                  <span className="tabular hidden text-xs text-muted sm:block">{e.ms < 1000 ? `${e.ms} ms` : `${(e.ms / 1000).toFixed(1)} s`}</span>
                  <span className="tabular text-xs text-muted">{new Date(e.at).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
                  {e.ok ? <Check className="size-4 text-[var(--ok)]" /> : <X className="size-4 text-[var(--bad)]" />}
                </Link>
              </motion.li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
