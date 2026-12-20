"use client";

import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, ScanSearch, Workflow, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { detectKind, kindLabel, suggestFor, type Kind } from "@/lib/detect";
import { formatBytes, openPdf } from "@/lib/helpers";
import { dur, ease, stagger } from "@/lib/motion";
import { setPending } from "@/lib/store";
import type { Tool, Workflow as Wf } from "@/lib/types";
import { CatIcon, ToolBadge, toolHref } from "./tool-card";

type Found = { files: File[]; kind: Kind; detail: string; tools: Tool[]; workflows: Wf[] };

export function openSmartDrop(files: File[]) {
  window.dispatchEvent(new CustomEvent("tv:smartdrop", { detail: files }));
}

export function SmartDrop() {
  const router = useRouter();
  const [dragging, setDragging] = useState(false);
  const [found, setFound] = useState<Found | null>(null);
  const depth = useRef(0);

  const analyse = async (files: File[]) => {
    if (!files.length) return;
    const kind = await detectKind(files[0]);
    let detail = `${files.length > 1 ? `${files.length} files · ` : ""}${formatBytes(files.reduce((s, f) => s + f.size, 0))}`;
    try {
      if (kind === "image") {
        const b = await createImageBitmap(files[0]);
        detail += ` · ${b.width}×${b.height}px`;
      } else if (kind === "pdf") {
        const pdf = await openPdf(files[0]);
        detail += ` · ${pdf.numPages} page${pdf.numPages > 1 ? "s" : ""}`;
      } else if (kind === "csv") {
        const t = await files[0].slice(0, 200000).text();
        detail += ` · ${t.split("\n").length - 1}+ rows`;
      }
    } catch {}
    setFound({ files, kind, detail, ...suggestFor(kind, files) });
  };

  useEffect(() => {
    const isFiles = (e: DragEvent) => [...(e.dataTransfer?.types ?? [])].includes("Files");
    const enter = (e: DragEvent) => {
      if (!isFiles(e)) return;
      depth.current++;
      setDragging(true);
    };
    const leave = () => {
      depth.current = Math.max(0, depth.current - 1);
      if (!depth.current) setDragging(false);
    };
    const over = (e: DragEvent) => {
      if (!isFiles(e)) return;
      e.preventDefault();
      // Tool drop zones handle their own drops, so hide the global overlay above them.
      setDragging(!(e.target as HTMLElement)?.closest?.("[data-dropzone]"));
    };
    const drop = (e: DragEvent) => {
      depth.current = 0;
      setDragging(false);
      if (!isFiles(e) || e.defaultPrevented) return;
      e.preventDefault();
      analyse([...(e.dataTransfer?.files ?? [])]);
    };
    const custom = (e: Event) => analyse((e as CustomEvent<File[]>).detail);
    window.addEventListener("dragenter", enter);
    window.addEventListener("dragleave", leave);
    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    window.addEventListener("tv:smartdrop", custom);
    return () => {
      window.removeEventListener("dragenter", enter);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
      window.removeEventListener("tv:smartdrop", custom);
    };
  }, []);

  const pick = async (href: string, t?: Tool) => {
    if (t?.input?.kind === "text") setPending(await Promise.all(found!.files.map(async (f) => ({ kind: "text" as const, text: await f.text(), name: f.name }))));
    else setPending(found!.files.map((f) => ({ kind: "file" as const, blob: f, name: f.name })));
    if (t?.id === "text-to-sql") setPending(found!.files.map((f) => ({ kind: "file" as const, blob: f, name: f.name })));
    setFound(null);
    router.push(href);
  };

  return (
    <>
      <AnimatePresence>
        {dragging && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.fast }} className="pointer-events-none fixed inset-0 z-[90] grid place-items-center bg-brand-900/30 p-6 backdrop-blur-md">
            <motion.div initial={{ scale: 0.95 }} animate={{ scale: 1 }} className="grid h-full w-full place-items-center rounded-[2rem] border-2 border-dashed border-white/60">
              <div className="text-center text-white">
                <ScanSearch className="mx-auto mb-3 size-12" />
                <div className="font-display text-3xl font-bold">Smart Drop</div>
                <div className="mt-1 text-white/80">Drop any file. Kitnuvo figures out what it is and what you can do.</div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <AnimatePresence>
        {found && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.fast }} className="fixed inset-0 z-[85] flex items-end justify-center bg-black/30 p-3 backdrop-blur-sm sm:items-center" onClick={() => setFound(null)}>
            <motion.div initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 16, opacity: 0 }} transition={{ duration: dur.slow, ease }} className="glass-strong max-h-[86vh] w-full max-w-2xl overflow-auto scroll-thin rounded-3xl p-5" onClick={(e) => e.stopPropagation()}>
              <div className="mb-4 flex items-start gap-3">
                <span className="grid size-12 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-cyan-glow text-white">
                  <ScanSearch className="size-6" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold uppercase tracking-wider text-brand-500">Detected</div>
                  <div className="font-display text-xl font-bold">{kindLabel(found.kind)}</div>
                  <div className="truncate text-sm text-muted">
                    {found.files[0].name} · {found.detail}
                  </div>
                </div>
                <button onClick={() => setFound(null)} aria-label="Close" className="rounded-lg p-1 text-muted hover:bg-surface">
                  <X className="size-5" />
                </button>
              </div>
              {found.workflows.length > 0 && (
                <div className="mb-4">
                  <div className="mb-2 text-sm font-semibold">One-click workflows</div>
                  <div className="flex flex-wrap gap-2">
                    {found.workflows.map((w) => (
                      <button key={w.id} onClick={() => pick(`/workflows?run=${w.id}`)} className="flex items-center gap-2 rounded-full border border-brand-500/30 bg-brand-500/10 px-3 py-1.5 text-[13px] font-medium transition hover:bg-brand-500/20">
                        <Workflow className="size-3.5 text-brand-500" />
                        {w.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div className="mb-2 text-sm font-semibold">Best tools for this file</div>
              {found.tools.length === 0 ? (
                <p className="text-sm text-muted">No tool for this file type yet. It&apos;s on the roadmap.</p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {found.tools.map((t, i) => (
                    <motion.button {...stagger(i)} key={t.id} onClick={() => pick(toolHref(t.id), t)} className="group flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-left transition hover:border-brand-400/50 hover:bg-brand-500/8">
                      <CatIcon id={t.category} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5 text-sm font-semibold">
                          {t.name} <ToolBadge t={t} />
                        </span>
                        <span className="line-clamp-1 text-xs text-muted">{t.blurb}</span>
                      </span>
                      <ArrowRight className="size-4 text-muted transition group-hover:translate-x-0.5 group-hover:text-brand-500" />
                    </motion.button>
                  ))}
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
