"use client";

// Pieces shared by the PDF editor, reader and presenter.
import { motion } from "motion/react";
import { Check, ChevronLeft, ChevronRight, FileText, ImagePlus, Images, LockKeyhole, X } from "lucide-react";
import { memo, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Chips, FileButton, OpenDrop, Status, useJob } from "@/components/editor";
import { useAsk } from "@/components/pass-ask";
import { Stage } from "@/components/stage";
import { Button, Input, cx } from "@/components/ui";
import { drawTo, loadBitmap, makeCanvas } from "@/lib/helpers";
import { dur, ease } from "@/lib/motion";
import { drawObj, readyFonts, realFont, type Obj } from "@/lib/paint";
import { samplePdf } from "@/lib/sample-files";
import { decorate, extrasOf, openAny, raster, seen, type Pg, type Val } from "./model";

export const PagePic = memo(function PagePic({ p, width, className, lazy = true, vals }: { p: Pg; width: number; className?: string; lazy?: boolean; vals?: Record<string, Val> }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [on, setOn] = useState(!lazy);
  const [w, h] = seen(p);
  useEffect(() => {
    if (on) return;
    const io = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && setOn(true), { rootMargin: "600px" });
    io.observe(ref.current!);
    return () => io.disconnect();
  }, [on]);
  useEffect(() => {
    if (!on) return;
    let live = true;
    const k = Math.min(3, (width * Math.min(2, devicePixelRatio)) / w);
    void Promise.all([raster(p, k), extrasOf(p), readyFonts(p.objs)]).then(([c, more]) => {
      const el = ref.current;
      if (!live || !el) return;
      el.width = c.width;
      el.height = c.height;
      const x = el.getContext("2d")!;
      x.drawImage(c, 0, 0);
      x.scale(c.width / w, c.height / h);
      decorate(x, p, more, vals);
      for (const o of p.objs) drawObj(x, o);
    }).catch(() => {});
    return () => void (live = false);
  }, [on, p, width, w, h, vals]);
  return <canvas ref={ref} className={cx("block bg-white", className)} style={{ width, height: (width * h) / w }} />;
});

export function DropPdf({ title, onOpen, pictures = true, children, sample = samplePdf }: { title: string; onOpen: (r: { pages: Pg[]; name: string }) => void; pictures?: boolean; children?: React.ReactNode; sample?: () => Promise<File> }) {
  const job = useJob(), [ask, box] = useAsk();
  const open = (f: File[]) => job.run(async (c) => (c.progress(0, "Opening"), onOpen(await openAny(f, ask))));
  return (
    <OpenDrop accept={pictures ? "application/pdf,.pdf,image/*" : "application/pdf,.pdf"} multiple={pictures} title={title} hint="Everything happens on this device, so private papers stay private." icon={FileText} onFiles={open}>
      <Button variant="soft" size="lg" onClick={() => job.run(async () => onOpen(await openAny([await sample()])))}>
        <Images className="size-4" /> Try a sample
      </Button>
      <Status s={job.busy} className="basis-full" />
      {children}
      {box}
    </OpenDrop>
  );
}

/* ---------- signature ---------- */

export function SignPad({ onDone, onClose }: { onDone: (c: HTMLCanvasElement) => void; onClose: () => void }) {
  const [mode, setMode] = useState<"draw" | "type" | "photo">("draw");
  const [color, setColor] = useState("#14285f");
  const [name, setName] = useState("");
  const [font, setFont] = useState("Caveat, cursive");
  const [objs, setObjs] = useState<Obj[]>([]);
  const use = async () => {
    const { canvas, ctx } = makeCanvas(1400, 560);
    ctx.scale(2, 2);
    if (mode === "draw") objs.forEach((o) => drawObj(ctx, { ...o, color }));
    else {
      const o: Obj = { id: "", k: "text", x: 10, y: 90, w: 680, h: 10, text: name.trim(), size: 90, font, color, align: "center", bold: font.startsWith("Caveat"), italic: font.includes("Instrument") };
      await readyFonts([o]);
      drawObj(ctx, o);
    }
    onDone(trimCanvas(canvas));
  };
  const photo = async (f: File[]) => {
    // Paper becomes see-through; ink takes the chosen colour.
    const b = await loadBitmap(f[0]), k = Math.min(1, 1400 / Math.max(b.width, b.height));
    const { canvas, ctx } = drawTo(b, b.width * k, b.height * k, true);
    const d = ctx.getImageData(0, 0, canvas.width, canvas.height), n = d.data;
    const lum = new Uint32Array(256);
    for (let i = 0; i < n.length; i += 4) lum[Math.round(n[i] * 0.3 + n[i + 1] * 0.59 + n[i + 2] * 0.11)]++;
    let paper = 255, acc = 0;
    for (; paper > 40 && acc < (canvas.width * canvas.height) / 2; paper--) acc += lum[paper];
    const [r, g, bl] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));
    for (let i = 0; i < n.length; i += 4) {
      const y = n[i] * 0.3 + n[i + 1] * 0.59 + n[i + 2] * 0.11;
      n[i + 3] = Math.max(0, Math.min(255, ((paper * 0.82 - y) / (paper * 0.35)) * 255));
      [n[i], n[i + 1], n[i + 2]] = [r, g, bl];
    }
    ctx.putImageData(d, 0, 0);
    onDone(trimCanvas(canvas));
  };
  const ok = mode === "draw" ? objs.length > 0 : name.trim().length > 0;
  return (
    <div className="fixed inset-0 z-[80] grid place-items-center bg-black/45 p-4" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div role="dialog" aria-label="Add your signature" initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.slow, ease }} className="w-full max-w-xl space-y-4 rounded-3xl border border-line bg-[var(--glass-strong)] p-5 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">Your signature</h2>
          <Button size="sm" onClick={onClose} aria-label="Close">
            <X className="size-4" />
          </Button>
        </div>
        <Chips value={mode} onChange={setMode} options={[["draw", "Draw it"], ["type", "Type it"], ["photo", "From a photo"]]} />
        {mode === "draw" && (
          <div className="rounded-2xl border border-line bg-white">
            <Stage w={700} h={280} rev={0} paint={(c) => { c.strokeStyle = "#c9d2cc"; c.beginPath(); c.moveTo(60, 215); c.lineTo(640, 215); c.stroke(); }} objs={objs.map((o) => ({ ...o, color }))} onObjs={(f) => setObjs(f)} sel={null} onSel={() => {}} tool="draw" style={{ color, sw: 5 }} maxH="280" />
          </div>
        )}
        {mode === "type" && (
          <>
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="Type your name" aria-label="Your name" />
            <div className="grid grid-cols-3 gap-2">
              {["Caveat, cursive", "'Instrument Serif', serif", "'Brush Script MT', 'Segoe Script', cursive"].map((f) => (
                <button key={f} onClick={() => setFont(f)} className={cx("h-20 truncate rounded-xl border-2 bg-white px-2 text-3xl", font === f ? "border-brand-500" : "border-line")} style={{ fontFamily: realFont(f), color, fontStyle: f.includes("Instrument") ? "italic" : undefined }}>
                  {name || "Asha"}
                </button>
              ))}
            </div>
          </>
        )}
        {mode === "photo" && (
          <FileButton variant="soft" size="lg" className="h-28 w-full" accept="image/*" onFiles={photo}>
            <ImagePlus className="size-5" /> Photo of your signature on white paper
          </FileButton>
        )}
        <div className="flex items-center gap-2">
          {["#14285f", "#111111", "#1f5c3d"].map((c) => (
            <button key={c} aria-label={`Ink ${c}`} onClick={() => setColor(c)} className={cx("size-8 rounded-full border-2", color === c ? "border-brand-400 ring-2 ring-brand-300" : "border-line")} style={{ background: c }} />
          ))}
          <span className="flex-1" />
          {mode === "draw" && <Button onClick={() => setObjs([])} disabled={!objs.length}>Clear</Button>}
          {mode !== "photo" && (
            <Button variant="primary" disabled={!ok} onClick={use}>
              <Check className="size-4" /> Use this
            </Button>
          )}
        </div>
      </motion.div>
    </div>
  );
}

export function trimCanvas(c: HTMLCanvasElement, pad = 8): HTMLCanvasElement {
  const d = c.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, c.width, c.height).data;
  let x0 = c.width, y0 = c.height, x1 = 0, y1 = 0;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 12) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  if (x1 <= x0) return c;
  const n = makeCanvas(x1 - x0 + pad * 2, y1 - y0 + pad * 2);
  n.ctx.drawImage(c, pad - x0, pad - y0);
  return n.canvas;
}

export function SignThumb({ c }: { c: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => ref.current!.getContext("2d")!.drawImage(c, 0, 0), [c]);
  return <canvas ref={ref} width={c.width} height={c.height} className="max-h-16 max-w-full" />;
}

export function PageGrid({ vals, pages, picked, onPick, onOpen, onMove }: { vals?: Record<number, Record<string, Val>>; pages: Pg[]; picked: Set<string>; onPick: (id: string, i: number) => void; onOpen: (i: number) => void; onMove: (from: number, to: number) => void }) {
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  return (
    <div className="flex max-h-[74vh] w-full flex-wrap content-start gap-4 self-start overflow-y-auto p-1">
      {pages.map((p, i) => {
        const [w, h] = seen(p), width = w > h ? 150 : Math.min(150, (190 * w) / h);
        return (
          <div
            key={p.id}
            draggable
            onDragStart={(e) => (setDrag(i), (e.dataTransfer.effectAllowed = "move"))}
            onDragEnd={() => (setDrag(null), setOver(null))}
            onDragOver={(e) => (e.preventDefault(), setOver(i))}
            onDrop={(e) => { if (drag !== null) { e.preventDefault(); if (drag !== i) onMove(drag, i); } setDrag(null); setOver(null); }}
            className={cx("group relative cursor-grab transition-opacity", drag === i && "opacity-40")}
          >
            {over === i && drag !== null && drag !== i && <span className={cx("absolute inset-y-0 w-1 rounded-full bg-brand-500", drag > i ? "-left-2.5" : "-right-2.5")} />}
            <button onClick={() => onPick(p.id, i)} onDoubleClick={() => onOpen(i)} aria-pressed={picked.has(p.id)} aria-label={`Page ${i + 1}`} className={cx("block overflow-hidden rounded-lg border-2 shadow-sm transition-colors", picked.has(p.id) ? "border-brand-500" : "border-line group-hover:border-brand-300")}>
              <PagePic p={p} width={width} vals={p.src === null ? undefined : vals?.[p.src]} />
            </button>
            {picked.has(p.id) && <span className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full bg-brand-500 text-white"><Check className="size-4" /></span>}
            <div className="mt-1.5 flex items-center justify-center gap-1 text-xs text-muted">
              <button aria-label={`Move page ${i + 1} earlier`} disabled={!i} onClick={() => onMove(i, i - 1)} className="rounded p-0.5 hover:bg-surface disabled:opacity-30"><ChevronLeft className="size-4" /></button>
              <span className="tabular min-w-5 text-center">{i + 1}</span>
              <button aria-label={`Move page ${i + 1} later`} disabled={i === pages.length - 1} onClick={() => onMove(i, i + 1)} className="rounded p-0.5 hover:bg-surface disabled:opacity-30"><ChevronRight className="size-4" /></button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export { useAsk };
