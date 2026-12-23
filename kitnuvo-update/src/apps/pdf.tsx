"use client";

import { AnimatePresence, motion } from "motion/react";
import { BookOpen, CalendarDays, Check, ChevronLeft, ChevronRight, Copy, Download, EyeOff, FilePlus2, FileText, FileUp, Highlighter, ImagePlus, Images, LayoutGrid, Maximize, Minus, Pencil, Plus, RotateCcw, RotateCw, Save, Search, Signature, Trash2, Type, X } from "lucide-react";
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { toast } from "sonner";
import { Chips, EditorShell, FileButton, ObjPanel, OpenDrop, saveBlob, Status, tweak, useJob, type Tab } from "@/components/editor";
import { Stage, typing, useHistory, type StageTool } from "@/components/stage";
import { Button, Input, Label, Range, Toggle, cx } from "@/components/ui";
import { baseName, canvasBlob, drawTo, formatBytes, loadBitmap, makeCanvas, openPdf, pdfLib } from "@/lib/helpers";
import { dur, ease } from "@/lib/motion";
import { drawObj, fitText, readyFonts, realFont, type Obj } from "@/lib/paint";
import type { RunContext } from "@/lib/types";

const uid = () => Math.random().toString(36).slice(2, 9);

/* ---------- document model ---------- */

type Src = { id: number; name: string; blob: Blob; doc: PDFDocumentProxy };
/** One page: from a file (src, n) or blank. `r` is an extra turn the user added. w/h: size as seen before that turn. */
export type Pg = { id: string; src: number | null; n: number; r: number; w: number; h: number; objs: Obj[]; img?: HTMLCanvasElement };
const srcs = new Map<number, Src>();
let sid = 0;
const seen = (p: Pg) => (p.r % 180 ? [p.h, p.w] : [p.w, p.h]) as [number, number];

async function openAny(files: File[]): Promise<{ pages: Pg[]; name: string }> {
  const pages: Pg[] = [];
  for (const f of files) {
    if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
      let doc: PDFDocumentProxy;
      try {
        doc = await openPdf(f);
      } catch (e) {
        throw new Error(/password/i.test(String((e as Error).message)) ? `${f.name} is locked. Remove its password with Unlock PDF first.` : `${f.name} couldn't be opened as a PDF.`);
      }
      const s: Src = { id: ++sid, name: f.name, blob: f, doc };
      srcs.set(s.id, s);
      for (let i = 1; i <= doc.numPages; i++) {
        const v = (await doc.getPage(i)).getViewport({ scale: 1 });
        pages.push({ id: uid(), src: s.id, n: i, r: 0, w: v.width, h: v.height, objs: [] });
      }
    } else if (f.type.startsWith("image/")) {
      const b = await loadBitmap(f), k = Math.min(595 / b.width, 842 / b.height);
      pages.push({ id: uid(), src: null, n: 0, r: 0, w: b.width * k, h: b.height * k, objs: [], img: drawTo(b, b.width, b.height, true).canvas });
    }
  }
  if (!pages.length) throw new Error("Choose a PDF or some pictures.");
  return { pages, name: baseName(files[0].name) };
}

const rasters = new Map<string, Promise<HTMLCanvasElement>>();
/** The page as a picture, `scale` pixels per point. Recent ones are kept. */
export function raster(p: Pg, scale: number): Promise<HTMLCanvasElement> {
  const key = `${p.src ?? p.id}|${p.n}|${p.r}|${scale.toFixed(2)}`;
  const hit = rasters.get(key);
  if (hit) return hit;
  const job = (async () => {
    const [w, h] = seen(p);
    const { canvas, ctx } = makeCanvas(w * scale, h * scale);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (p.img) {
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((p.r * Math.PI) / 180);
      ctx.drawImage(p.img, (-p.w * scale) / 2, (-p.h * scale) / 2, p.w * scale, p.h * scale);
    } else if (p.src !== null) {
      const page = await srcs.get(p.src)!.doc.getPage(p.n);
      await page.render({ canvas, canvasContext: ctx, viewport: page.getViewport({ scale, rotation: (page.rotate + p.r) % 360 }) } as never).promise;
    }
    return canvas;
  })();
  rasters.set(key, job);
  job.catch(() => rasters.delete(key));
  if (rasters.size > 60) rasters.delete(rasters.keys().next().value!);
  return job;
}

const hides = (o: Obj) => o.k === "cover" || o.k === "blur" || o.k === "pixel";

/** Build the finished PDF. Untouched pages are copied as they are, so text stays sharp and selectable. */
async function exportPdf(pages: Pg[], ctx: RunContext): Promise<Uint8Array> {
  const L = await pdfLib();
  const out = await L.PDFDocument.create();
  await readyFonts(pages.flatMap((p) => p.objs));
  const open = new Map<number, import("pdf-lib").PDFDocument>();
  for (const id of new Set(pages.map((p) => p.src).filter((x): x is number => x !== null))) open.set(id, await L.PDFDocument.load(await srcs.get(id)!.blob.arrayBuffer(), { ignoreEncryption: true }));
  const png = async (c: HTMLCanvasElement) => out.embedPng(await (await canvasBlob(c)).arrayBuffer());
  for (const [i, p] of pages.entries()) {
    ctx.progress(i / pages.length, `Page ${i + 1} of ${pages.length}`);
    if (ctx.signal.aborted) throw new DOMException("", "AbortError");
    const [w, h] = seen(p);
    let page: import("pdf-lib").PDFPage;
    let objs = p.objs;
    if (p.src !== null && !objs.some(hides)) {
      [page] = await out.copyPages(open.get(p.src)!, [p.n - 1]);
      page.setRotation(L.degrees((page.getRotation().angle + p.r + 360) % 360));
      out.addPage(page);
    } else {
      page = out.addPage([w, h]);
      if (p.src !== null || p.img || objs.some(hides)) {
        // Hidden parts are really removed: the page becomes a picture, so nothing is left underneath.
        const S = p.img ? Math.min(3, p.img.width / p.w) : 200 / 72;
        const base = await raster(p, S);
        const { canvas, ctx: c } = makeCanvas(base.width, base.height);
        c.drawImage(base, 0, 0);
        if (objs.some(hides)) {
          c.scale(base.width / w, base.height / h);
          for (const o of objs) drawObj(c, o);
          objs = [];
        }
        page.drawImage(await out.embedJpg(await (await canvasBlob(canvas, "image/jpeg", 0.9)).arrayBuffer()), { x: 0, y: 0, width: w, height: h });
      }
    }
    const R = page.getRotation().angle % 360, box = page.getCropBox();
    for (const o of objs) {
      // Each item becomes a sharp picture just big enough to hold it.
      const a = ((o.r ?? 0) * Math.PI) / 180, m = (o.sw ?? 0) * 3 + (o.size ?? 0) * 0.3 + (o.shadow ? Math.min(o.w, o.h) * 0.4 : 0) + 6;
      const bw = Math.abs(o.w * Math.cos(a)) + Math.abs(o.h * Math.sin(a)) + m * 2, bh = Math.abs(o.w * Math.sin(a)) + Math.abs(o.h * Math.cos(a)) + m * 2;
      const x = o.x + o.w / 2 - bw / 2, y = o.y + o.h / 2 - bh / 2;
      const S = Math.min(4, 5000 / Math.max(bw, bh));
      const { canvas, ctx: c } = makeCanvas(bw * S, bh * S);
      c.scale(S, S);
      c.translate(-x, -y);
      drawObj(c, o);
      // From "as seen" coordinates to the page's own, which may be turned.
      const vx = x, vy = h - y - bh;
      const at = { 0: [vx, vy], 90: [box.width - vy, vx], 180: [box.width - vx, box.height - vy], 270: [vy, box.height - vx] }[R as 0] ?? [vx, vy];
      page.drawImage(await png(canvas), { x: box.x + at[0], y: box.y + at[1], width: bw, height: bh, rotate: L.degrees(R), ...(o.k === "mark" ? { blendMode: L.BlendMode.Multiply } : {}) });
    }
  }
  ctx.progress(0.98, "Finishing");
  return out.save();
}

/* ---------- page pictures ---------- */

const PagePic = memo(function PagePic({ p, width, className, lazy = true }: { p: Pg; width: number; className?: string; lazy?: boolean }) {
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
    void Promise.all([raster(p, k), readyFonts(p.objs)]).then(([c]) => {
      const el = ref.current;
      if (!live || !el) return;
      el.width = c.width;
      el.height = c.height;
      const x = el.getContext("2d")!;
      x.drawImage(c, 0, 0);
      x.scale(c.width / w, c.height / h);
      for (const o of p.objs) drawObj(x, o);
    }).catch(() => {});
    return () => void (live = false);
  }, [on, p, width, w, h]);
  return <canvas ref={ref} className={cx("block bg-white", className)} style={{ width, height: (width * h) / w }} />;
});

/** A small finished-looking document, for trying things without a file. */
async function samplePdf(): Promise<File> {
  const { PDFDocument, StandardFonts, rgb } = await pdfLib();
  const d = await PDFDocument.create();
  const b = await d.embedFont(StandardFonts.HelveticaBold), t = await d.embedFont(StandardFonts.Helvetica);
  const ink = rgb(0.1, 0.18, 0.14), green = rgb(0.18, 0.5, 0.33);
  const P = (title: string, body: string[], n: number) => {
    const p = d.addPage([595, 842]);
    p.drawRectangle({ x: 0, y: 812, width: 595, height: 30, color: green });
    p.drawText(title, { x: 56, y: 730, size: 28, font: b, color: ink });
    body.forEach((l, i) => p.drawText(l, { x: 56, y: 688 - i * 22, size: 12.5, font: t, color: ink }));
    p.drawText(`Page ${n}`, { x: 520, y: 30, size: 10, font: t, color: ink });
    return p;
  };
  const p1 = P("Internship agreement", ["This letter confirms a summer internship between Sunrise Labs and the student", "named below. It runs for eight weeks from 4 May and includes a monthly stipend.", "", "The student will work with the web team, attend the weekly review, and hand in a", "short report at the end. Either side may end the arrangement with one week's notice.", "", "Please read the terms on the next page, then sign and date below."], 1);
  for (const [x, l] of [[56, "Student signature"], [330, "Date"]] as const) (p1.drawLine({ start: { x, y: 330 }, end: { x: x + 200, y: 330 }, thickness: 1, color: ink }), p1.drawText(l, { x, y: 314, size: 10, font: t, color: ink }));
  P("Terms", ["1. Working hours are 10 am to 5 pm, Monday to Friday.", "2. Code written during the internship belongs to Sunrise Labs.", "3. The student may show finished public work in a portfolio.", "4. Travel within the city is paid back every Friday.", "5. Private customer data must never leave the office."], 2);
  P("Contacts", ["Mentor: Priya Nair, priya@example.com", "Office: 12 Lake Road, Chennai", "Phone: 044 5550 0142"], 3);
  return new File([(await d.save()) as BlobPart], "agreement.pdf", { type: "application/pdf" });
}

function DropPdf({ title, onOpen, pictures = true }: { title: string; onOpen: (r: { pages: Pg[]; name: string }) => void; pictures?: boolean }) {
  const job = useJob();
  const open = (f: File[]) => job.run(async (c) => (c.progress(0, "Opening"), onOpen(await openAny(f))));
  return (
    <OpenDrop accept={pictures ? "application/pdf,.pdf,image/*" : "application/pdf,.pdf"} multiple={pictures} title={title} hint="Everything happens on this device, so private papers stay private." icon={FileText} onFiles={open}>
      <Button variant="soft" size="lg" onClick={() => job.run(async () => onOpen(await openAny([await samplePdf()])))}>
        <Images className="size-4" /> Try a sample
      </Button>
      <Status s={job.busy} className="basis-full" />
    </OpenDrop>
  );
}

/* ---------- signature ---------- */

function SignPad({ onDone, onClose }: { onDone: (c: HTMLCanvasElement) => void; onClose: () => void }) {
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

/* ---------- studio ---------- */

const TABS: Tab[] = [
  { id: "pages", name: "Pages", icon: LayoutGrid },
  { id: "sign", name: "Sign", icon: Signature },
  { id: "text", name: "Text", icon: Type },
  { id: "mark", name: "Highlight", icon: Highlighter },
  { id: "draw", name: "Draw", icon: Pencil },
  { id: "image", name: "Picture", icon: ImagePlus },
  { id: "hide", name: "Hide", icon: EyeOff },
  { id: "save", name: "Save", icon: Save },
];
const FIRST: Record<string, StageTool> = { mark: "mark", draw: "draw", hide: "cover" };

function Studio({ start = "pages" }: { start?: string }) {
  const hist = useHistory<Pg[]>([]);
  const [name, setName] = useState("");
  const [tab, setTab] = useState(start);
  const [at, setAt] = useState(0);
  const [tool, setTool] = useState<StageTool>("select");
  const [sel, setSel] = useState<string | null>(null);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [style, setStyle] = useState<Record<string, Partial<Obj>>>({});
  const [pad, setPad] = useState(false);
  const [sign, setSign] = useState<HTMLCanvasElement | null>(null);
  const [img, setImg] = useState<{ key: string; c: HTMLCanvasElement } | null>(null);
  const [saved, setSaved] = useState("");
  const job = useJob();
  const pages = hist.now;
  const p = pages[Math.min(at, pages.length - 1)];
  const key = p ? `${p.src ?? p.id}|${p.n}|${p.r}` : "";

  useEffect(() => {
    if (!p) return;
    let live = true;
    const [w] = seen(p);
    void raster(p, Math.min(3, Math.max(1.5, (1000 * Math.min(2, devicePixelRatio)) / w))).then((c) => live && setImg({ key, c }));
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const go = (t: string) => (setTab(t), setSel(null), setTool(FIRST[t] ?? "select"));
  const [w, h] = p ? seen(p) : [595, 842];
  const base = Math.min(w, h);
  const cur = p?.objs.find((o) => o.id === sel);
  const kind = tool === "select" ? undefined : tool;
  const setObjs = useCallback((id: string, f: (o: Obj[]) => Obj[], tag?: string) => hist.set((ps) => ps.map((x) => (x.id === id ? { ...x, objs: f(x.objs) } : x)), tag), [hist]);
  const defaults = useMemo<Partial<Obj>>(() => {
    const k = kind ?? "text";
    return { color: "#14285f", sw: Math.max(1.5, Math.round(base * 0.004)), ...({ text: { size: 14, font: "Arial, sans-serif", color: "#111827" }, mark: { color: "#ffe94d", sw: 14 }, cover: { color: "#000000" }, check: { color: "#1f7a4a", sw: 3 }, cross: { color: "#d13438", sw: 3 }, rect: { fill: "none", color: "#d13438" }, ellipse: { fill: "none", color: "#d13438" }, arrow: { color: "#d13438", sw: 3 }, blur: { sw: 6 } } as Record<string, Partial<Obj>>)[k], ...style[k] };
  }, [kind, base, style]);

  const put = (o: Partial<Obj> & { k: Obj["k"]; w: number; h: number }) => {
    if (!p) return;
    const n = fitText({ id: uid(), x: (w - o.w) / 2, y: h * 0.42, ...o } as Obj);
    setObjs(p.id, (os) => [...os, n]);
    setTool("select");
    setSel(n.id);
  };
  const putSign = (c: HTMLCanvasElement) => {
    setSign(c);
    setPad(false);
    const k = Math.min((base * 0.34) / c.width, (base * 0.14) / c.height);
    put({ k: "image", img: c, w: c.width * k, h: c.height * k, y: h * 0.56 });
  };
  const add = (files: File[]) =>
    job.run(async (c) => {
      c.progress(0, "Opening");
      const r = await openAny(files);
      hist.set((ps) => [...ps.slice(0, at + 1), ...r.pages, ...ps.slice(at + 1)]);
      toast.success(`Added ${r.pages.length} page${r.pages.length > 1 ? "s" : ""}`);
    });
  const targets = () => (picked.size ? pages.filter((x) => picked.has(x.id)) : p ? [p] : []);
  const turn = (d: number) => {
    const ids = new Set(targets().map((x) => x.id));
    hist.set((ps) =>
      ps.map((x) => {
        if (!ids.has(x.id)) return x;
        const [W, H] = seen(x);
        return { ...x, r: (x.r + d + 360) % 360, objs: x.objs.map((o) => { const cx0 = o.x + o.w / 2, cy0 = o.y + o.h / 2, [nx, ny] = d > 0 ? [H - cy0, cx0] : [cy0, W - cx0]; return { ...o, x: nx - o.w / 2, y: ny - o.h / 2, r: ((o.r ?? 0) + d + 360) % 360 }; }) };
      }),
    );
  };
  const remove = () => {
    const ids = new Set(targets().map((x) => x.id));
    if (ids.size >= pages.length) return void toast.error("A PDF needs at least one page.");
    hist.set((ps) => ps.filter((x) => !ids.has(x.id)));
    setPicked(new Set());
    setAt((a) => Math.max(0, Math.min(a, pages.length - ids.size - 1)));
    toast(`Removed ${ids.size} page${ids.size > 1 ? "s" : ""}`, { action: { label: "Undo", onClick: hist.undo } });
  };
  const dup = () => {
    const ids = new Set(targets().map((x) => x.id));
    hist.set((ps) => ps.flatMap((x) => (ids.has(x.id) ? [x, { ...x, id: uid() }] : [x])));
  };
  const blank = () => hist.set((ps) => [...ps.slice(0, at + 1), { id: uid(), src: null, n: 0, r: 0, w, h, objs: [] }, ...ps.slice(at + 1)]);
  const save = (list: Pg[], suffix: string) =>
    job.run(async (c) => {
      const b = new Blob([(await exportPdf(list, c)) as BlobPart], { type: "application/pdf" });
      saveBlob(b, `${name}-${suffix}.pdf`);
      setSaved(formatBytes(b.size));
      toast.success(`Saved, ${formatBytes(b.size)}`);
    });

  if (!pages.length)
    return <DropPdf title={start === "sign" ? "Open the PDF to sign" : start === "mark" ? "Open a PDF to mark up" : "Open a PDF"} onOpen={(r) => { hist.reset(r.pages); setName(r.name); setAt(0); go(start); if (start === "sign") setPad(true); }} />;

  const pageTools = (
    <div className="grid grid-cols-2 gap-2">
      <Button size="sm" variant="soft" onClick={() => turn(-90)}><RotateCcw className="size-4" /> Turn left</Button>
      <Button size="sm" variant="soft" onClick={() => turn(90)}><RotateCw className="size-4" /> Turn right</Button>
      <Button size="sm" variant="soft" onClick={dup}><Copy className="size-4" /> Duplicate</Button>
      <Button size="sm" variant="soft" onClick={remove}><Trash2 className="size-4" /> Delete</Button>
    </div>
  );
  const panel = () => {
    if (cur && tab !== "pages" && tab !== "save")
      return (
        <>
          <h3 className="font-display font-semibold">{cur.k === "text" ? "Text" : cur.k === "image" ? "Picture" : "Selected item"}</h3>
          <ObjPanel o={cur} base={base} set={(q, tag) => setObjs(p.id, (os) => os.map((o) => (o.id === cur.id ? tweak(o, q) : o)), tag && tag + cur.id)} />
        </>
      );
    switch (tab) {
      case "pages":
        return (
          <>
            <p className="text-sm text-muted">{picked.size ? `${picked.size} selected.` : "Drag pages to change their order. Click to select one or more."}</p>
            {pageTools}
            <FileButton variant="soft" className="w-full" accept="application/pdf,.pdf,image/*" multiple onFiles={add}>
              <FileUp className="size-4" /> Add another file
            </FileButton>
            <Button variant="soft" className="w-full" onClick={blank}>
              <FilePlus2 className="size-4" /> Add a blank page
            </Button>
            {picked.size > 0 && (
              <>
                <Button variant="primary" className="w-full" onClick={() => save(targets(), "pages")}>
                  <Download className="size-4" /> Save only these
                </Button>
                <Button className="w-full" onClick={() => setPicked(new Set())}>Clear selection</Button>
              </>
            )}
          </>
        );
      case "sign":
        return (
          <>
            {sign && (
              <button className="grid h-24 w-full place-items-center rounded-xl border border-line bg-white p-3 hover:border-brand-400" onClick={() => putSign(sign)} aria-label="Place your signature again">
                <SignThumb c={sign} />
              </button>
            )}
            <Button variant={sign ? "soft" : "primary"} className="w-full" onClick={() => setPad(true)}>
              <Signature className="size-4" /> {sign ? "Make a new one" : "Add your signature"}
            </Button>
            <Button variant="soft" className="w-full" onClick={() => put({ k: "text", text: new Date().toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }), size: 14, w: 130, h: 10, font: "Arial, sans-serif", color: "#14285f", y: h * 0.62 })}>
              <CalendarDays className="size-4" /> Today&apos;s date
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button variant="soft" onClick={() => setTool("check")}><Check className="size-4" /> Tick</Button>
              <Button variant="soft" onClick={() => setTool("cross")}><X className="size-4" /> Cross</Button>
            </div>
            <p className="text-sm text-muted">Drag the signature into place and pull a corner to resize it. This is a picture of your signature, not a certificate-based digital signature.</p>
          </>
        );
      case "text":
        return (
          <>
            <Button variant="primary" className="w-full" onClick={() => setTool("text")}>
              <Type className="size-4" /> {tool === "text" ? "Now click on the page" : "Add text"}
            </Button>
            <p className="text-sm text-muted">Good for filling in forms. Double-click text to change it. To replace printed words, cover them with a white block from Hide, then type on top.</p>
            {tool === "text" && <ObjPanel o={{ k: "text", ...defaults }} base={base} set={(q) => setStyle((s) => ({ ...s, text: { ...s.text, ...q } }))} />}
          </>
        );
      case "image":
        return (
          <FileButton variant="primary" className="w-full" accept="image/*" onFiles={async (f) => { const b = await loadBitmap(f[0]), k = Math.min((w * 0.5) / b.width, (h * 0.4) / b.height); put({ k: "image", img: drawTo(b, b.width, b.height).canvas, w: b.width * k, h: b.height * k }); }}>
            <ImagePlus className="size-4" /> Choose a picture
          </FileButton>
        );
      case "save":
        return (
          <>
            <label className="block">
              <Label>File name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <Button variant="primary" size="lg" className="w-full" disabled={!!job.busy} onClick={() => save(pages, "edited")}>
              <Download className="size-4" /> Save PDF
            </Button>
            {saved && <p className="flex items-center gap-1.5 text-sm text-muted"><Check className="size-4 text-[var(--ok)]" /> Last save: {saved}</p>}
            <p className="text-sm text-muted">Text on normal pages stays sharp and selectable. Pages with hidden areas are saved as pictures, so the hidden words are really gone.</p>
          </>
        );
      default: {
        const modes: [StageTool, string][] = tab === "mark" ? [["mark", "Highlighter"], ["select", "Move"]] : tab === "hide" ? [["cover", "Block"], ["blur", "Blur"], ["select", "Move"]] : [["draw", "Pen"], ["arrow", "Arrow"], ["line", "Line"], ["rect", "Box"], ["ellipse", "Circle"], ["check", "Tick"], ["cross", "Cross"], ["select", "Move"]];
        return (
          <>
            <Chips value={tool} onChange={(t) => (setTool(t), setSel(null))} options={modes} />
            {tab === "mark" && <p className="text-sm text-muted">Drag across words. Hold Shift for a straight line.</p>}
            {tab === "hide" && <p className="text-sm text-muted">Drag over anything private. The words underneath are removed from the saved file. Choose white to cover without a black box.</p>}
            {kind && <ObjPanel o={{ k: kind, ...defaults }} base={base} set={(q) => setStyle((s) => ({ ...s, [kind]: { ...s[kind], ...q } }))} />}
          </>
        );
      }
    }
  };

  return (
    <>
      <EditorShell
        tabs={TABS}
        tab={tab}
        onTab={go}
        hist={hist}
        busy={job.busy}
        onCancel={job.cancel}
        panel={panel()}
        bar={
          <>
            {tab !== "pages" && (
              <span className="flex items-center gap-1">
                <Button size="sm" onClick={() => (setAt(Math.max(0, at - 1)), setSel(null))} disabled={at < 1} aria-label="Previous page"><ChevronLeft className="size-4" /></Button>
                <span className="tabular min-w-16 text-center text-sm">{Math.min(at, pages.length - 1) + 1} of {pages.length}</span>
                <Button size="sm" onClick={() => (setAt(Math.min(pages.length - 1, at + 1)), setSel(null))} disabled={at >= pages.length - 1} aria-label="Next page"><ChevronRight className="size-4" /></Button>
              </span>
            )}
            <Button size="sm" variant="primary" onClick={() => save(pages, "edited")} disabled={!!job.busy}>
              <Save className="size-4" /> Save PDF
            </Button>
          </>
        }
      >
        {tab === "pages" ? (
          <PageGrid pages={pages} picked={picked} onPick={(id, i) => { setAt(i); setPicked((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }); }} onOpen={(i) => (setAt(i), go("text"))} onMove={(from, to) => hist.set((ps) => { const n = [...ps]; n.splice(to, 0, ...n.splice(from, 1)); return n; })} />
        ) : (
          p && (
            <div className="w-full">
              <Stage
                className="[&>div]:shadow-lg"
                w={w}
                h={h}
                rev={`${key}${img?.key === key}`}
                paint={(c) => { c.fillStyle = "#fff"; c.fillRect(0, 0, w, h); if (img?.key === key) c.drawImage(img.c, 0, 0, w, h); }}
                maxH="76vh"
                objs={p.objs}
                onObjs={(f, tag) => setObjs(p.id, f, tag)}
                onSeal={hist.seal}
                sel={sel}
                onSel={setSel}
                tool={tool}
                onTool={setTool}
                style={defaults}
              />
              {pages.length > 1 && (
                <div className="mt-3 flex gap-2 overflow-x-auto p-1">
                  {pages.map((x, i) => (
                    <button key={x.id} onClick={() => (setAt(i), setSel(null))} aria-label={`Page ${i + 1}`} className={cx("shrink-0 overflow-hidden rounded-md border-2", i === at ? "border-brand-500" : "border-line")}>
                      <PagePic p={x} width={54} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )
        )}
      </EditorShell>
      {pad && <SignPad onDone={putSign} onClose={() => setPad(false)} />}
    </>
  );
}

function SignThumb({ c }: { c: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => ref.current!.getContext("2d")!.drawImage(c, 0, 0), [c]);
  return <canvas ref={ref} width={c.width} height={c.height} className="max-h-16 max-w-full" />;
}

function PageGrid({ pages, picked, onPick, onOpen, onMove }: { pages: Pg[]; picked: Set<string>; onPick: (id: string, i: number) => void; onOpen: (i: number) => void; onMove: (from: number, to: number) => void }) {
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
            onDrop={(e) => { e.preventDefault(); if (drag !== null && drag !== i) onMove(drag, i); setDrag(null); setOver(null); }}
            className={cx("group relative cursor-grab transition-opacity", drag === i && "opacity-40")}
          >
            {over === i && drag !== null && drag !== i && <span className={cx("absolute inset-y-0 w-1 rounded-full bg-brand-500", drag > i ? "-left-2.5" : "-right-2.5")} />}
            <button onClick={() => onPick(p.id, i)} onDoubleClick={() => onOpen(i)} aria-pressed={picked.has(p.id)} aria-label={`Page ${i + 1}`} className={cx("block overflow-hidden rounded-lg border-2 shadow-sm transition-colors", picked.has(p.id) ? "border-brand-500" : "border-line group-hover:border-brand-300")}>
              <PagePic p={p} width={width} />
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

export const PdfStudio = () => <Studio start="pages" />;
export const PdfAnnotator = () => <Studio start="mark" />;
export const SignPdf = () => <Studio start="sign" />;
export const PdfOrganizer = () => <Studio start="pages" />;

/* ---------- viewer ---------- */

type Hit = { page: number; x: number; y: number; w: number; h: number };

export function PdfViewer() {
  const [doc, setDoc] = useState<{ pages: Pg[]; name: string } | null>(null);
  const [zoom, setZoom] = useState(1);
  const [wide, setWide] = useState(800);
  const [night, setNight] = useState(false);
  const [two, setTwo] = useState(false);
  const [at, setAt] = useState(0);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);
  const [hi, setHi] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const els = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    if (!doc) return;
    const ro = new ResizeObserver(([e]) => setWide(e.contentRect.width));
    ro.observe(box.current!);
    return () => ro.disconnect();
  }, [doc]);
  useEffect(() => {
    if (!doc || q.trim().length < 2) return setHits([]);
    let live = true;
    const t = setTimeout(async () => {
      const out: Hit[] = [], k = q.toLowerCase().trim(), ruler = makeCanvas(1, 1).ctx;
      ruler.font = "20px Helvetica, Arial, sans-serif";
      for (const [i, p] of doc.pages.entries()) {
        if (p.src === null || !live) continue;
        const pg = await srcs.get(p.src)!.doc.getPage(p.n), v = pg.getViewport({ scale: 1 });
        const { items } = await pg.getTextContent();
        for (const it of items as { str: string; width: number; height: number; transform: number[] }[]) {
          if (!it.str) continue;
          const s = it.str.toLowerCase();
          for (let j = s.indexOf(k); j >= 0; j = s.indexOf(k, j + k.length)) {
            const X = (n: number) => it.transform[4] + (it.width * ruler.measureText(it.str.slice(0, n)).width) / (ruler.measureText(it.str).width || 1), hh = it.height || Math.abs(it.transform[3]);
            const [x0, y0] = v.convertToViewportPoint(X(j), it.transform[5] - hh * 0.22), [x1, y1] = v.convertToViewportPoint(X(j + k.length), it.transform[5] + hh * 0.9);
            out.push({ page: i, x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) });
          }
        }
      }
      if (live) (setHits(out), setHi(0));
    }, 220);
    return () => ((live = false), clearTimeout(t));
  }, [q, doc]);
  const jump = useCallback((i: number, y = 0) => {
    const el = els.current[i];
    if (el) box.current!.scrollTo({ top: el.offsetTop - 12 + y, behavior: "smooth" });
  }, []);
  const next = (d: number) => {
    if (!hits.length) return;
    const n = (hi + d + hits.length) % hits.length;
    setHi(n);
  };
  if (!doc) return <DropPdf title="Open a PDF to read" onOpen={setDoc} pictures={false} />;
  const n = doc.pages.length;
  const cols = two && wide > 700 ? 2 : 1;
  const W = Math.max(160, ((wide - 24 - (cols - 1) * 14) / cols > 860 ? 860 : (wide - 24 - (cols - 1) * 14) / cols) * zoom);
  const cur = hits[hi];
  return (
    <div className="glass flex h-[82vh] flex-col overflow-hidden rounded-3xl">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-2.5">
        <span className="max-w-48 truncate px-1 text-sm font-semibold">{doc.name}</span>
        <span className="flex items-center gap-1 text-sm">
          <input aria-label="Page" type="number" min={1} max={n} value={at + 1} onChange={(e) => +e.target.value >= 1 && +e.target.value <= n && jump(+e.target.value - 1)} className="h-8 w-14 rounded-lg border border-line bg-[var(--glass-strong)] text-center" /> of {n}
        </span>
        <span className="flex-1" />
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && next(e.shiftKey ? -1 : 1)} placeholder="Find" aria-label="Find in this PDF" className="!h-8 w-44 pl-8" />
        </div>
        {q.trim().length > 1 && <span className="tabular text-xs text-muted">{hits.length ? `${hi + 1} of ${hits.length}` : "Not found"}</span>}
        <Button size="sm" onClick={() => setZoom(Math.max(0.4, zoom - 0.15))} aria-label="Zoom out"><Minus className="size-4" /></Button>
        <span className="tabular w-11 text-center text-xs">{Math.round(zoom * 100)}%</span>
        <Button size="sm" onClick={() => setZoom(Math.min(3, zoom + 0.15))} aria-label="Zoom in"><Plus className="size-4" /></Button>
        <Button size="sm" variant={two ? "primary" : "soft"} onClick={() => setTwo(!two)} className="max-md:hidden"><BookOpen className="size-4" /> Two pages</Button>
        <Button size="sm" variant={night ? "primary" : "soft"} onClick={() => setNight(!night)}>Night</Button>
        <Button size="sm" variant="soft" onClick={() => setDoc(null)}><FileUp className="size-4" /> Open</Button>
      </div>
      <div
        ref={box}
        tabIndex={0}
        onScroll={(e) => {
          const y = e.currentTarget.scrollTop + e.currentTarget.clientHeight * 0.35;
          const i = els.current.findLastIndex((el) => el && el.offsetTop <= y);
          if (i >= 0 && i !== at) setAt(i);
        }}
        className="relative flex-1 overflow-auto bg-[color-mix(in_oklab,var(--fg)_8%,var(--bg))] p-3 outline-none"
      >
        <div className="mx-auto grid w-fit gap-3.5" style={{ gridTemplateColumns: `repeat(${cols}, auto)` }}>
          {doc.pages.map((p, i) => {
            const k = W / p.w;
            return (
              <div key={p.id} ref={(el) => void (els.current[i] = el)} className="relative shadow-md" style={{ filter: night ? "invert(.9) hue-rotate(180deg)" : undefined }}>
                <PagePic p={p} width={W} />
                {hits.map((t, j) => t.page === i && <HitBox key={j} on={j === hi && t === cur} s={{ left: t.x * k - 2, top: t.y * k - 1, width: t.w * k + 4, height: t.h * k + 2 }} />)}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
function HitBox({ on, s }: { on: boolean; s: React.CSSProperties }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (on) void ref.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [on]);
  return <span ref={ref} className={cx("absolute rounded-sm mix-blend-multiply", on ? "bg-orange-400" : "bg-yellow-300")} style={s} />;
}

/* ---------- presentation ---------- */

export function PdfPresentation() {
  const [doc, setDoc] = useState<{ pages: Pg[]; name: string } | null>(null);
  const [on, setOn] = useState(false);
  const [i, setI] = useState(0);
  const [laser, setLaser] = useState(false);
  const [pt, setPt] = useState<[number, number] | null>(null);
  const [black, setBlack] = useState(false);
  const [secs, setSecs] = useState(0);
  const [auto, setAuto] = useState(0);
  const [size, setSize] = useState([1280, 720]);
  const [bar, setBar] = useState(true);
  const full = useRef<HTMLDivElement>(null);
  const n = doc?.pages.length ?? 0;
  const move = useCallback((d: number) => (setBlack(false), setI((x) => Math.max(0, Math.min(n - 1, x + d)))), [n]);
  const end = useCallback(() => {
    setOn(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  }, []);
  useEffect(() => {
    if (!on) return;
    const fit = () => setSize([innerWidth, innerHeight]);
    const k = (e: KeyboardEvent) => {
      if (typing(e)) return;
      if (["ArrowRight", "ArrowDown", "PageDown", " ", "Enter"].includes(e.key)) (e.preventDefault(), move(1));
      else if (["ArrowLeft", "ArrowUp", "PageUp", "Backspace"].includes(e.key)) (e.preventDefault(), move(-1));
      else if (e.key === "Home") setI(0);
      else if (e.key === "End") setI(n - 1);
      else if (e.key === "b") setBlack((x) => !x);
      else if (e.key === "l") setLaser((x) => !x);
      else if (e.key === "Escape") end();
    };
    const fs = () => !document.fullscreenElement && setOn(false);
    fit();
    addEventListener("resize", fit);
    addEventListener("keydown", k);
    document.addEventListener("fullscreenchange", fs);
    const t = setInterval(() => setSecs((s) => s + 1), 1000);
    return () => (removeEventListener("resize", fit), removeEventListener("keydown", k), document.removeEventListener("fullscreenchange", fs), clearInterval(t));
  }, [on, n, move, end]);
  useEffect(() => {
    if (!on || !auto) return;
    const t = setTimeout(() => move(1), auto * 1000);
    return () => clearTimeout(t);
  }, [on, auto, i, move]);
  useEffect(() => {
    if (!on || !bar) return;
    const t = setTimeout(() => setBar(false), 2600);
    return () => clearTimeout(t);
  }, [on, bar, pt]);
  if (!doc) return <DropPdf title="Open your slides as a PDF" onOpen={(d) => (setDoc(d), setI(0))} />;
  const p = doc.pages[i], [w, h] = seen(p);
  const width = Math.min(size[0], (size[1] * w) / h);
  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="glass rounded-3xl p-4">
          <div className="flex flex-wrap gap-3">
            {doc.pages.map((x, k) => (
              <button key={x.id} onClick={() => setI(k)} aria-label={`Slide ${k + 1}`} className={cx("overflow-hidden rounded-lg border-2", k === i ? "border-brand-500" : "border-line")}>
                <PagePic p={x} width={170} />
              </button>
            ))}
          </div>
        </div>
        <div className="glass space-y-4 self-start rounded-3xl p-5">
          <Button variant="primary" size="lg" className="w-full" onClick={() => { setOn(true); setSecs(0); setBar(true); requestAnimationFrame(() => full.current?.requestFullscreen?.().catch(() => {})); }}>
            <Maximize className="size-4" /> Present {i ? `from slide ${i + 1}` : ""}
          </Button>
          <Range label="Change slides by itself" value={auto} min={0} max={60} suffix={auto ? " s" : " (off)"} onChange={setAuto} />
          <Toggle label="Laser pointer" hint="Or press L while presenting" checked={laser} onChange={setLaser} />
          <p className="text-sm text-muted">Arrow keys or a clicker change slides. B blanks the screen, L is the laser, Esc ends it.</p>
          <Button variant="soft" className="w-full" onClick={() => setDoc(null)}>Open another file</Button>
        </div>
      </div>
      {on && (
        <div ref={full} className={cx("fixed inset-0 z-[90] grid place-items-center overflow-hidden bg-black", laser ? "cursor-none" : !bar && "cursor-none")} onPointerMove={(e) => (setPt([e.clientX, e.clientY]), setBar(true))} onClick={(e) => move(e.clientX < innerWidth * 0.3 ? -1 : 1)}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.div key={p.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.slow, ease }}>
              <PagePic p={p} width={width} lazy={false} />
            </motion.div>
          </AnimatePresence>
          {black && <div className="absolute inset-0 bg-black" />}
          {laser && pt && <span className="pointer-events-none fixed size-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500 shadow-[0_0_18px_8px_rgb(255_40_40/0.6)]" style={{ left: pt[0], top: pt[1] }} />}
          <div className={cx("absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-2xl bg-white/12 px-3 py-2 text-sm text-white transition-opacity", bar ? "opacity-100" : "opacity-0")} onClick={(e) => e.stopPropagation()}>
            <button aria-label="Previous slide" onClick={() => move(-1)}><ChevronLeft className="size-5" /></button>
            <span className="tabular">{i + 1} / {n}</span>
            <button aria-label="Next slide" onClick={() => move(1)}><ChevronRight className="size-5" /></button>
            <span className="tabular opacity-70">{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, "0")}</span>
            <button aria-label="End" onClick={end}><X className="size-5" /></button>
          </div>
        </div>
      )}
    </>
  );
}
