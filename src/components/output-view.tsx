"use client";

import { AnimatePresence, motion } from "motion/react";
import { Download, FileArchive, FileIcon, GripVertical, Layers, RotateCw, Send, Share2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { canShare, share } from "@/lib/share";
import { downloadBlob, formatBytes } from "@/lib/helpers";
import { dur, ease, stagger } from "@/lib/motion";
import { dragProps, keep, sendTo } from "@/lib/transfer";
import type { FileItem, Item, TextItem } from "@/lib/types";
import { Button, CopyButton, cx } from "./ui";

/** Pass a result on: drag it, send it, or keep it. The buttons do the same job without dragging. */
function PassOn({ items, what }: { items: Item[]; what: string }) {
  const [can, setCan] = useState(false);
  useEffect(() => setCan(canShare(items)), [items]);
  return (
    <>
      {can && (
        <Button size="sm" variant="soft" onClick={() => void share(items)} aria-label={`Share ${what} with another app`}>
          <Share2 className="size-3.5" /> Share
        </Button>
      )}
      <Button size="sm" variant="soft" onClick={() => sendTo(items)} aria-label={`Send ${what} to another tool`}>
        <Send className="size-3.5" /> Send to…
      </Button>
      <Button size="sm" variant="ghost" className="!px-2" onClick={() => void keep(items)} aria-label={`Keep ${what} on the shelf`} title="Keep on the file shelf">
        <Layers className="size-4" />
      </Button>
    </>
  );
}

function useUrl(blob: Blob) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob]);
  useEffect(() => () => URL.revokeObjectURL(url), [url]);
  return url;
}

function Compare({ before, after }: { before: Blob; after: Blob }) {
  const a = useUrl(before);
  const b = useUrl(after);
  const [x, setX] = useState(50);
  return (
    <div className="checker relative select-none overflow-hidden rounded-2xl" onPointerMove={(e) => e.buttons && setX(((e.clientX - e.currentTarget.getBoundingClientRect().left) / e.currentTarget.clientWidth) * 100)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={b} alt="After" className="block max-h-[480px] w-full object-contain" />
      <div className="absolute inset-0" style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={a} alt="Before" className="block max-h-[480px] w-full object-contain" />
      </div>
      <div className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_0_1px_rgb(0_0_0/0.2)]" style={{ left: `${x}%` }}>
        <div className="absolute left-1/2 top-1/2 grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-lg bg-white text-xs font-bold text-black shadow-lg">⇆</div>
      </div>
      <span className="absolute left-3 top-3 rounded-lg bg-black/55 px-2 py-0.5 text-[11px] text-white">Before</span>
      <span className="absolute right-3 top-3 rounded-lg bg-black/55 px-2 py-0.5 text-[11px] text-white">After</span>
      <input aria-label="Compare slider" type="range" min={0} max={100} value={x} onChange={(e) => setX(+e.target.value)} className="absolute inset-x-4 bottom-3 opacity-70" />
    </div>
  );
}

function FileResult({ f, before, i }: { f: FileItem; before?: Blob; i: number }) {
  const url = useUrl(f.blob);
  const type = f.blob.type;
  const delta = before ? Math.round((1 - f.blob.size / before.size) * 100) : null;
  return (
    <motion.div {...stagger(i)} className="overflow-hidden rounded-2xl border border-line bg-surface">
      {type.startsWith("image/") ? (
        before && before.type.startsWith("image/") ? (
          <Compare before={before} after={f.blob} />
        ) : (
          <div className="checker grid place-items-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt={f.name} className="max-h-[420px] w-auto object-contain" />
          </div>
        )
      ) : type === "application/pdf" ? (
        <iframe title={f.name} src={url} className="h-[460px] w-full bg-white" />
      ) : type.startsWith("audio/") ? (
        <div className="p-4">
          <audio controls src={url} className="w-full" />
        </div>
      ) : type.startsWith("video/") ? (
        <video controls src={url} className="max-h-[420px] w-full" />
      ) : (
        <div className="grid place-items-center py-10 text-muted">
          <FileIcon className="size-10" />
        </div>
      )}
      <div {...dragProps(() => [f])} data-result={f.name} title="Drag this into another tool or onto the shelf" className="flex cursor-grab flex-wrap items-center gap-2 border-t border-line px-3 py-2.5 active:cursor-grabbing">
        <GripVertical className="size-4 shrink-0 text-muted opacity-60" />
        <div className="min-w-32 flex-1">
          <div className="truncate text-sm font-medium" translate="no">{f.name}</div>
          <div className="tabular text-xs text-muted">
            {formatBytes(f.blob.size)}
            {delta !== null && delta !== 0 && <span className={cx("ml-2 font-semibold", delta > 0 ? "text-[var(--ok)]" : "text-[var(--warn)]")}>{delta > 0 ? `−${delta}%` : `+${-delta}%`}</span>}
          </div>
        </div>
        <Button size="sm" variant="primary" onClick={() => downloadBlob(f.blob, f.name)}>
          <Download className="size-3.5" /> Download
        </Button>
        <PassOn items={[f]} what={f.name} />
      </div>
    </motion.div>
  );
}

function Flashcards({ cards }: { cards: { q: string; a: string }[] }) {
  const [i, setI] = useState(0);
  const [flip, setFlip] = useState(false);
  const c = cards[i];
  return (
    <div className="space-y-3">
      <button onClick={() => setFlip((f) => !f)} className="relative block h-52 w-full [perspective:1000px]" aria-label="Flip card">
        <motion.div animate={{ rotateY: flip ? 180 : 0 }} transition={{ duration: 0.35, ease }} className="relative size-full [transform-style:preserve-3d]">
          <div className="absolute inset-0 grid place-items-center rounded-2xl border border-line bg-gradient-to-br from-brand-500/15 to-cyan-glow/10 p-6 text-center text-lg font-medium [backface-visibility:hidden]" translate="no">{c.q}</div>
          <div className="absolute inset-0 grid place-items-center rounded-2xl border border-brand-500/40 bg-brand-500/15 p-6 text-center font-display text-2xl font-bold [backface-visibility:hidden] [transform:rotateY(180deg)]" translate="no">{c.a}</div>
        </motion.div>
      </button>
      <div className="flex items-center justify-between text-sm">
        <Button size="sm" variant="soft" disabled={i === 0} onClick={() => (setI(i - 1), setFlip(false))}>
          ← Prev
        </Button>
        <span className="tabular text-muted">
          {i + 1} / {cards.length} · tap card to flip
        </span>
        <Button size="sm" variant="soft" disabled={i === cards.length - 1} onClick={() => (setI(i + 1), setFlip(false))}>
          Next →
        </Button>
      </div>
    </div>
  );
}

function TextResult({ t, i }: { t: TextItem; i: number }) {
  const v = t.view;
  const [raw, setRaw] = useState(!v || v.type === "stats");
  // Tiles already show the numbers, so only the note under them is printed.
  const lines = v?.type === "stats" ? v.stats.map((s) => `${s.label}: ${s.value}`).join("\n") : "";
  const note = lines && t.text.startsWith(lines) ? t.text.slice(lines.length).trim() : t.text;
  return (
    <motion.div {...stagger(i)} className="space-y-3">
      {v?.type === "stats" && (
        <div className="space-y-2.5">
          {v.stats[0] && (
            <div className="rounded-2xl border border-brand-500/30 bg-brand-500/8 px-5 py-4">
              <div className="text-[13px] text-muted">{v.stats[0].label}</div>
              <div className={cx("tabular mt-0.5 [overflow-wrap:anywhere] font-display font-bold leading-tight", v.stats[0].value.length > 28 ? "text-lg" : "text-3xl")}>{v.stats[0].value}</div>
            </div>
          )}
          {v.stats.length > 1 && (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-2">
              {v.stats.slice(1).map((s, k) => (
                <div key={s.label + k} className={cx("min-w-0 rounded-xl border border-line bg-surface px-3.5 py-2.5", s.value.length > 34 && "col-span-full")}>
                  <div className="text-xs text-muted">{s.label}</div>
                  <div className="tabular font-semibold [overflow-wrap:anywhere]">{s.value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      {v && v.type !== "stats" && !raw && (
        <>
          {v.type === "palette" && (
            <div className="grid h-40 overflow-hidden rounded-2xl" style={{ gridTemplateColumns: `repeat(${v.colors.length}, 1fr)` }}>
              {v.colors.map((c) => (
                <button key={c} style={{ background: c }} className="flex items-end justify-center pb-3 font-mono text-xs font-semibold text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.6)]" onClick={() => navigator.clipboard.writeText(c)}>
                  {c}
                </button>
              ))}
            </div>
          )}
          {v.type === "flashcards" && <Flashcards cards={v.cards} />}
          {v.type === "table" && (
            <div className="max-h-[420px] overflow-auto scroll-thin rounded-2xl border border-line">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-[var(--glass-strong)] ">
                  <tr>
                    {v.head.map((h) => (
                      <th key={h} className="whitespace-nowrap px-3 py-2 text-left font-semibold">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {v.rows.map((r, ri) => (
                    <tr key={ri} className="border-t border-line">
                      {r.map((c, ci) => (
                        <td key={ci} className="tabular max-w-xl px-3 py-1.5 align-top">
                          {String(c)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
      {(raw || !v) && note && (
        <pre className={cx("max-h-[460px] overflow-auto scroll-thin whitespace-pre-wrap break-words rounded-2xl border border-line bg-surface p-4 text-sm leading-relaxed", (t.format === "json" || t.format === "code") && "font-mono text-[13px]")}>{note}</pre>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <span {...dragProps(() => [t])} data-result="text" title="Drag this into another tool or onto the shelf" className="grid h-8 w-6 cursor-grab place-items-center rounded-lg text-muted hover:bg-surface active:cursor-grabbing">
          <GripVertical className="size-4" />
        </span>
        <CopyButton text={t.text} />
        <PassOn items={[t]} what="this text" />
        <Button size="sm" variant="soft" onClick={() => downloadBlob(new Blob([t.text], { type: "text/plain" }), t.name ?? (t.format === "json" ? "result.json" : "result.txt"))}>
          <Download className="size-3.5" /> Save .{t.name?.split(".").pop() ?? (t.format === "json" ? "json" : "txt")}
        </Button>
        {v && v.type !== "stats" && (
          <Button size="sm" variant="ghost" onClick={() => setRaw((r) => !r)}>
            <RotateCw className="size-3.5" /> {raw ? "Visual view" : "Plain text"}
          </Button>
        )}
      </div>
    </motion.div>
  );
}

export function OutputView({ items, inputs }: { items: Item[]; inputs?: Item[] }) {
  const files = items.filter((i): i is FileItem => i.kind === "file");
  const inFiles = (inputs ?? []).filter((i): i is FileItem => i.kind === "file");
  const zipAll = async () => {
    const { zipSync } = await import("fflate");
    const e: Record<string, Uint8Array> = {};
    for (const f of files) e[f.name in e ? `${Math.random().toString(36).slice(2, 5)}-${f.name}` : f.name] = new Uint8Array(await f.blob.arrayBuffer());
    downloadBlob(new Blob([zipSync(e) as BlobPart], { type: "application/zip" }), "kitnuvo-results.zip");
  };
  return (
    <AnimatePresence mode="popLayout">
      <motion.div key="out" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.slow, ease }} className="space-y-3">
        {files.length > 1 && (
          <div {...dragProps(() => files)} data-result="all" title="Drag them all into another tool or onto the shelf" className="flex cursor-grab flex-wrap items-center gap-2 rounded-2xl border border-line bg-surface px-3 py-2.5 text-sm active:cursor-grabbing">
            <GripVertical className="size-4 shrink-0 text-muted opacity-60" />
            <span className="min-w-32 flex-1">
              {files.length} files · {formatBytes(files.reduce((s, f) => s + f.blob.size, 0))}
            </span>
            <Button size="sm" variant="primary" onClick={zipAll}>
              <FileArchive className="size-3.5" /> Download all (.zip)
            </Button>
            <PassOn items={files} what="all files" />
          </div>
        )}
        <div className={cx("grid gap-3", files.length > 1 && files.every((f) => f.blob.type.startsWith("image/")) ? "grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))]" : "grid-cols-[minmax(0,1fr)]")}>
          {items.map((it, i) =>
            it.kind === "text" ? <TextResult key={i} t={it} i={i} /> : <FileResult key={i} f={it} i={i} before={inFiles.length === files.length ? inFiles[files.indexOf(it)]?.blob : inFiles.length === 1 && files.length === 1 ? inFiles[0].blob : undefined} />,
          )}
        </div>
      </motion.div>
    </AnimatePresence>
  );
}
