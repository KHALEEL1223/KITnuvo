"use client";
// Viewers and inspectors: codes, pictures, folders, keys, this browser, SVG and code pictures.

import { AnimatePresence, motion } from "motion/react";
import { Camera, CameraOff, ChevronLeft, ChevronRight, ExternalLink, FileCode2, FlipHorizontal2, FolderOpen, FolderSearch, Images, Keyboard, Maximize2, Pause, Play, RotateCw, ScanQrCode, SwitchCamera, Trash2, TriangleAlert, ZoomIn, ZoomOut } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { CodeBox } from "@/components/code";
import { Chips, ExportPanel, FileButton, OpenDrop, Status, Swatches, saveBlob, useJob, usePasteFiles } from "@/components/editor";
import { typing } from "@/components/stage";
import { Button, CopyButton, Input, Label, Range, Segmented, Select, Toggle, cx } from "@/components/ui";
import { LANGS, highlight } from "@/lib/highlight";
import { canvasBlob, formatBytes, loadBitmap, makeCanvas } from "@/lib/helpers";
import { MESH, paintBack, type Back } from "@/lib/mock";
import { dur, ease } from "@/lib/motion";
import { box, realFont } from "@/lib/paint";
import { explain, readCodes, scanner, type Code } from "@/lib/scan";
import { Panel, usePersist } from "./kit";

const nice = (n: number) => n.toLocaleString("en-IN");

/* ======================= QR and barcode scanner ======================= */
export function QrScanner() {
  const [on, setOn] = useState(false);
  const [found, setFound] = useState<(Code & { at: number })[]>([]);
  const [shot, setShot] = useState<{ url: string; w: number; h: number; codes: Code[] } | null>(null);
  const [cams, setCams] = useState<MediaDeviceInfo[]>([]);
  const [cam, setCam] = useState<string | undefined>();
  const [err, setErr] = useState("");
  const v = useRef<HTMLVideoElement>(null);
  const job = useJob();
  const add = useCallback((c: Code[]) => setFound((f) => {
    const fresh = c.filter((x) => f[0]?.text !== x.text && !f.some((y) => y.text === x.text && Date.now() - y.at < 6000));
    if (fresh.length) navigator.vibrate?.(60);
    return [...fresh.map((x) => ({ ...x, at: Date.now() })), ...f.filter((y) => !fresh.some((x) => x.text === y.text))];
  }), []);
  useEffect(() => {
    if (!on) return;
    let stream: MediaStream | null = null, dead = false, timer = 0;
    const { canvas, ctx } = makeCanvas(2, 2);
    (async () => {
      try {
        void scanner();
        stream = await navigator.mediaDevices.getUserMedia({ video: cam ? { deviceId: { exact: cam } } : { facingMode: { ideal: "environment" }, width: { ideal: 1280 } } });
        if (dead) return stream.getTracks().forEach((t) => t.stop());
        const el = v.current!;
        el.srcObject = stream;
        await el.play();
        setCams((await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "videoinput"));
        const look = async () => {
          if (dead) return;
          if (el.videoWidth) {
            const k = Math.min(1, 960 / Math.max(el.videoWidth, el.videoHeight));
            canvas.width = el.videoWidth * k;
            canvas.height = el.videoHeight * k;
            ctx.drawImage(el, 0, 0, canvas.width, canvas.height);
            try { const c = await readCodes(ctx.getImageData(0, 0, canvas.width, canvas.height), true); if (c.length && !dead) add(c); } catch {}
          }
          timer = window.setTimeout(look, 140);
        };
        void look();
      } catch (e) {
        if (dead) return;
        const n = (e as Error).name;
        setErr(n === "NotAllowedError" ? "The camera is blocked. Allow it from the icon beside the web address, or open a picture instead." : n === "NotFoundError" ? "No camera was found. Open a picture of the code instead." : "The camera couldn't start. Another app may be using it.");
        setOn(false);
      }
    })();
    return () => { dead = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
  }, [on, cam, add]);
  const open = (f: File[]) => void job.run(async (ctx) => { ctx.progress(0, "Looking for codes");
    setErr("");
    for (const x of f) {
      const b = await loadBitmap(x), k = Math.min(1, 2400 / Math.max(b.width, b.height)), { canvas, ctx } = makeCanvas(Math.round(b.width * k), Math.round(b.height * k));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(b, 0, 0, canvas.width, canvas.height);
      const c = await readCodes(ctx.getImageData(0, 0, canvas.width, canvas.height));
      setShot({ url: canvas.toDataURL("image/jpeg", 0.85), w: canvas.width, h: canvas.height, codes: c });
      if (c.length) add(c); else setErr("No code was found. Try a sharper picture with some empty space around the code.");
    }
  });
  usePasteFiles(open);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
      <div className="space-y-4">
        <div className="relative grid aspect-[4/3] place-items-center overflow-hidden rounded-3xl bg-[#101713] text-white" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files.length) { setOn(false); open([...e.dataTransfer.files]); } }}>
          <video ref={v} muted playsInline className={cx("absolute inset-0 size-full object-cover", !on && "hidden")} />
          {on ? (
            <div className="pointer-events-none absolute left-1/2 top-1/2 aspect-square h-[62%] -translate-x-1/2 -translate-y-1/2">
              {["left-0 top-0 border-l-4 border-t-4 rounded-tl-2xl", "right-0 top-0 border-r-4 border-t-4 rounded-tr-2xl", "left-0 bottom-0 border-l-4 border-b-4 rounded-bl-2xl", "right-0 bottom-0 border-r-4 border-b-4 rounded-br-2xl"].map((c) => <i key={c} className={cx("absolute size-10 border-[#b9e08a]", c)} />)}
              <motion.i className="absolute inset-x-3 h-0.5 rounded-full bg-[#b9e08a] shadow-[0_0_14px_2px_#b9e08a]" animate={{ top: ["6%", "94%", "6%"] }} transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut" }} />
            </div>
          ) : shot ? (
            <svg viewBox={`0 0 ${shot.w} ${shot.h}`} className="absolute inset-0 size-full"><image href={shot.url} width={shot.w} height={shot.h} />{shot.codes.map((c, i) => c.box && <polygon key={i} points={c.box.map((p) => p.join()).join(" ")} fill="#b9e08a33" stroke="#7fd34e" strokeWidth={Math.max(shot.w, shot.h) / 160} strokeLinejoin="round" />)}</svg>
          ) : (
            <div className="grid max-w-72 justify-items-center gap-3 p-6 text-center"><ScanQrCode className="size-14 text-[#b9e08a]" strokeWidth={1.5} /><p className="text-[15px] text-white/80">Point your camera at a code, or open, drop or paste a picture of one.</p></div>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => (setErr(""), setShot(null), setOn(!on))}>{on ? <><CameraOff className="size-4" /> Stop camera</> : <><Camera className="size-4" /> Use camera</>}</Button>
          <FileButton variant="soft" accept="image/*" multiple onFiles={(f) => (setOn(false), open(f))}><Images className="size-4" /> Open a picture</FileButton>
          {on && cams.length > 1 && <Button variant="soft" onClick={() => { const i = cams.findIndex((c) => c.deviceId === cam); setCam(cams[(i + 1) % cams.length].deviceId); }}><SwitchCamera className="size-4" /> Switch</Button>}
        </div>
        {err && <p role="alert" className="flex gap-2 rounded-2xl bg-[var(--warn)]/12 p-3 text-sm text-[var(--warn)]"><TriangleAlert className="mt-0.5 size-4 shrink-0" />{err}</p>}
        <Status s={job.busy} />
      </div>
      <Panel title={found.length ? `Found ${found.length}` : "What it says"} action={found.length > 0 && <div className="flex gap-1.5"><CopyButton text={found.map((f) => f.text).join("\n")} label="Copy all" /><Button size="sm" variant="soft" aria-label="Clear the list" onClick={() => (setFound([]), setShot(null))}><Trash2 className="size-3.5" /></Button></div>}>
        {!found.length && <div className="space-y-3 text-sm text-muted"><p>Reads QR codes, Aztec, Data Matrix, PDF417, EAN, UPC, Code 128, Code 39 and ITF. Nothing you scan leaves this device.</p><p>Links are never opened for you. You see the full address first, with a warning if it looks risky.</p></div>}
        <ul className="max-h-[560px] space-y-3 overflow-y-auto">
          <AnimatePresence initial={false}>
            {found.map((f) => {
              const m = explain(f.text);
              return (
                <motion.li key={f.text} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: dur.base, ease }} className="rounded-2xl border border-line bg-surface p-4">
                  <div className="flex items-center justify-between gap-2"><b className="font-display">{m.kind}</b><span className="rounded-md bg-surface px-2 py-0.5 text-[11px] font-semibold text-muted">{f.format}</span></div>
                  {m.rows.length ? <dl className="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-sm">{m.rows.map(([k, x], i) => <div key={i} className="contents"><dt className="text-muted">{k}</dt><dd className="break-words font-medium">{x || "–"}</dd></div>)}</dl> : <p className="mt-2 whitespace-pre-wrap break-words text-[15px]">{f.text}</p>}
                  {m.warn && <p className="mt-2.5 flex gap-2 rounded-xl bg-[var(--warn)]/12 p-2.5 text-[13px] text-[var(--warn)]"><TriangleAlert className="mt-0.5 size-3.5 shrink-0" />{m.warn}</p>}
                  <div className="mt-3 flex flex-wrap gap-1.5"><CopyButton text={m.kind === "Wi-Fi network" ? m.rows[1][1] : f.text} label={m.kind === "Wi-Fi network" ? "Copy password" : "Copy"} />{m.link && <a href={m.link} target="_blank" rel="noopener noreferrer" className="inline-flex h-8 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-[13px] font-medium hover:bg-[var(--line)]"><ExternalLink className="size-3.5" />{m.linkLabel}</a>}</div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      </Panel>
    </div>
  );
}

/* ======================= image viewer ======================= */
type Pic = { name: string; size: number; url: string; w: number; h: number; date: number };
export function ImageViewer() {
  const [pics, setPics] = useState<Pic[]>([]);
  const [i, setI] = useState(0);
  const [z, setZ] = useState(1), [off, setOff] = useState({ x: 0, y: 0 }), [rot, setRot] = useState(0), [flip, setFlip] = useState(false), [play, setPlay] = useState(false), [secs, setSecs] = useState(3);
  const job = useJob();
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const touch = useRef(new Map<number, [number, number]>()), pinch = useRef<{ d: number; z: number } | null>(null);
  const urls = useRef<string[]>([]);
  useEffect(() => () => urls.current.forEach(URL.revokeObjectURL), []);
  const p = pics[i];
  const reset = () => (setZ(1), setOff({ x: 0, y: 0 }), setRot(0), setFlip(false));
  const go = useCallback((d: number) => { setI((k) => (pics.length ? (k + d + pics.length) % pics.length : 0)); setZ(1); setOff({ x: 0, y: 0 }); setRot(0); setFlip(false); }, [pics.length]);
  const open = (f: File[]) => void job.run(async (ctx) => { ctx.progress(0, "Opening");
    const out: Pic[] = [], list = f.filter((x) => x.type.startsWith("image/") || /\.(hei[cf]|avif|bmp|ico|svg)$/i.test(x.name)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (!list.length) throw new Error("There are no pictures there.");
    for (const x of list) {
      try {
        let src: Blob = x;
        if (/\.hei[cf]$/i.test(x.name)) { const b = await loadBitmap(x), { canvas, ctx } = makeCanvas(b.width, b.height); ctx.drawImage(b, 0, 0); src = await canvasBlob(canvas, "image/jpeg", 0.92); }
        const url = URL.createObjectURL(src), im = new Image();
        im.src = url;
        await im.decode();
        urls.current.push(url);
        out.push({ name: x.name, size: x.size, url, w: im.naturalWidth, h: im.naturalHeight, date: x.lastModified });
      } catch { toast.error(`${x.name} couldn't be opened`); }
    }
    setPics((q) => { if (out.length) setI(q.length); return [...q, ...out]; });
    reset();
  });
  useEffect(() => { if (!play) return; const id = setInterval(() => go(1), secs * 1000); return () => clearInterval(id); }, [play, secs, go]);
  const zoom = useCallback((k: number, cx = 0, cy = 0) => setZ((a) => { const b = Math.min(40, Math.max(0.2, a * k)); setOff((o) => (b <= 1 ? { x: 0, y: 0 } : { x: cx - ((cx - o.x) * b) / a, y: cy - ((cy - o.y) * b) / a })); return b; }), []);
  useEffect(() => {
    const f = (e: KeyboardEvent) => { if (typing(e) || e.metaKey || e.ctrlKey || !pics.length) return; const m: Record<string, () => void> = { ArrowRight: () => go(1), ArrowLeft: () => go(-1), "+": () => zoom(1.25), "=": () => zoom(1.25), "-": () => zoom(0.8), "0": reset, r: () => setRot((x) => x + 90), f: () => void (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen?.()), " ": () => setPlay((x) => !x) }; if (m[e.key]) (e.preventDefault(), m[e.key]()); };
    addEventListener("keydown", f);
    return () => removeEventListener("keydown", f);
  }, [go, zoom, pics.length]);
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>("[data-view]");
    if (!el) return;
    const w = (e: WheelEvent) => { e.preventDefault(); const r = el.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2); };
    el.addEventListener("wheel", w, { passive: false });
    return () => el.removeEventListener("wheel", w);
  }, [zoom, pics.length]);
  if (!p) return <div className="space-y-3"><OpenDrop accept="image/*,.heic,.heif" multiple icon={Images} title="Open pictures to view" hint="JPG, PNG, WebP, GIF, SVG, AVIF, BMP and iPhone HEIC. Open many and flick through them." onFiles={open} /><Status s={job.busy} /></div>;
  const T = "grid size-9 place-items-center rounded-lg text-white/85 hover:bg-white/15";
  return (
    <div className="space-y-3">
      <div ref={box} className="relative flex h-[68vh] flex-col overflow-hidden rounded-3xl bg-[#0f1512] text-white">
        <div className="flex flex-wrap items-center gap-1 border-b border-white/10 px-3 py-2">
          <div className="mr-auto min-w-0 px-1"><div className="truncate text-sm font-medium">{p.name}</div><div className="tabular text-xs text-white/60">{i + 1} of {pics.length} · {p.w} × {p.h} · {formatBytes(p.size)}</div></div>
          <button className={T} aria-label="Zoom out" onClick={() => zoom(0.8)}><ZoomOut className="size-4" /></button>
          <button className="tabular h-9 w-14 rounded-lg text-sm hover:bg-white/15" title="Fit" onClick={reset}>{Math.round(z * 100)}%</button>
          <button className={T} aria-label="Zoom in" onClick={() => zoom(1.25)}><ZoomIn className="size-4" /></button>
          <button className={T} aria-label="Turn" onClick={() => setRot(rot + 90)}><RotateCw className="size-4" /></button>
          <button className={T} aria-label="Flip" onClick={() => setFlip(!flip)}><FlipHorizontal2 className="size-4" /></button>
          {pics.length > 1 && <button className={T} aria-label={play ? "Stop slideshow" : "Play slideshow"} onClick={() => setPlay(!play)}>{play ? <Pause className="size-4" /> : <Play className="size-4" />}</button>}
          <button className={T} aria-label="Full screen" onClick={() => void (document.fullscreenElement ? document.exitFullscreen() : box.current?.requestFullscreen?.())}><Maximize2 className="size-4" /></button>
        </div>
        <div data-view className="relative min-h-0 flex-1 touch-none overflow-hidden" style={{ cursor: z > 1 ? "grab" : "default" }}
          onDoubleClick={(e) => { const r = e.currentTarget.getBoundingClientRect(); z > 1 ? reset() : zoom(3, e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2); }}
          onPointerDown={(e) => { if ((e.target as HTMLElement).closest("button")) return; e.currentTarget.setPointerCapture(e.pointerId); touch.current.set(e.pointerId, [e.clientX, e.clientY]); drag.current = { x: e.clientX, y: e.clientY, ox: off.x, oy: off.y }; if (touch.current.size === 2) { const [a, b] = [...touch.current.values()]; pinch.current = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), z }; } }}
          onPointerMove={(e) => { if (!touch.current.has(e.pointerId)) return; touch.current.set(e.pointerId, [e.clientX, e.clientY]); if (pinch.current && touch.current.size === 2) { const [a, b] = [...touch.current.values()]; return setZ(Math.min(40, Math.max(0.5, (pinch.current.z * Math.hypot(a[0] - b[0], a[1] - b[1])) / pinch.current.d))); } const d = drag.current; if (d && z > 1) setOff({ x: d.ox + e.clientX - d.x, y: d.oy + e.clientY - d.y }); }}
          onPointerUp={(e) => { const d = drag.current; touch.current.delete(e.pointerId); if (d && !pinch.current && z <= 1 && Math.abs(e.clientX - d.x) > 60) go(e.clientX < d.x ? 1 : -1); if (!touch.current.size) (drag.current = null), (pinch.current = null); }}
          onPointerCancel={(e) => { touch.current.delete(e.pointerId); drag.current = null; pinch.current = null; }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={p.url} alt={p.name} draggable={false} className="absolute inset-0 size-full select-none object-contain" style={{ transform: `translate(${off.x}px, ${off.y}px) scale(${z * (rot % 180 ? 0.62 : 1)}) rotate(${rot}deg) scaleX(${flip ? -1 : 1})`, imageRendering: z > 6 ? "pixelated" : undefined, transition: drag.current ? undefined : "transform .15s" }} />
          {pics.length > 1 && <><button aria-label="Previous" onClick={() => go(-1)} className="absolute left-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/45 hover:bg-black/70"><ChevronLeft /></button><button aria-label="Next" onClick={() => go(1)} className="absolute right-3 top-1/2 grid size-11 -translate-y-1/2 place-items-center rounded-full bg-black/45 hover:bg-black/70"><ChevronRight /></button></>}
        </div>
        {pics.length > 1 && <div className="flex gap-1.5 overflow-x-auto border-t border-white/10 p-2">{pics.map((q, k) => (
          // eslint-disable-next-line @next/next/no-img-element
          <button key={q.url} onClick={() => (setI(k), reset())} aria-label={q.name} className={cx("size-14 shrink-0 overflow-hidden rounded-lg", k === i ? "ring-2 ring-[#b9e08a]" : "opacity-60 hover:opacity-100")}><img src={q.url} alt="" className="size-full object-cover" /></button>))}</div>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <FileButton variant="soft" accept="image/*,.heic" multiple onFiles={open}><Images className="size-4" /> Add more</FileButton>
        <Button variant="soft" onClick={() => { setPics(pics.filter((_, k) => k !== i)); setI(Math.max(0, i - 1)); reset(); }}><Trash2 className="size-4" /> Remove from list</Button>
        {play && <div className="w-52"><Range label="Seconds each" min={1} max={15} value={secs} onChange={setSecs} /></div>}
        <span className="ml-auto hidden text-xs text-muted md:block">← → move · + − zoom · R turn · F full screen · Space slideshow</span>
      </div>
      <Status s={job.busy} />
    </div>
  );
}

/* ======================= folder overview ======================= */
type FF = { path: string; size: number; date: number };
const GROUP: [string, string, RegExp][] = [["Pictures", "var(--s1)", /\.(png|jpe?g|webp|gif|svg|bmp|hei[cf]|avif|tiff?|ico|psd|raw|cr2|nef)$/i], ["Video", "var(--s2)", /\.(mp4|mov|mkv|webm|avi|m4v|3gp|wmv)$/i], ["Audio", "var(--s3)", /\.(mp3|wav|m4a|ogg|flac|aac|opus|wma)$/i], ["Documents", "var(--s4)", /\.(pdf|docx?|xlsx?|pptx?|txt|md|csv|odt|rtf|epub|pages|numbers|key)$/i], ["Code", "var(--s5)", /\.([cm]?[jt]sx?|py|java|c|cpp|h|hpp|cs|go|rs|rb|php|html?|css|scss|json|ya?ml|xml|sql|sh|ps1|ipynb|toml|lock|map|wasm)$/i], ["Other", "var(--s6)", /./]];
export function FolderOverview() {
  const [f, setF] = useState<{ name: string; files: FF[]; blobs: Map<string, File> } | null>(null);
  const [dupes, setDupes] = useState<string[][] | null>(null);
  const [q, setQ] = useState("");
  const job = useJob();
  const pick = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const load = (list: [string, File][]) => { if (!list.length) return void toast.error("That folder is empty"); setDupes(null); setF({ name: list[0][0].split("/")[0], files: list.map(([path, x]) => ({ path, size: x.size, date: x.lastModified })), blobs: new Map(list) }); };
  const dropped = async (e: React.DragEvent) => {
    e.preventDefault();
    setOver(false);
    const roots = [...e.dataTransfer.items].map((x) => x.webkitGetAsEntry()).filter((x): x is FileSystemEntry => !!x), out: [string, File][] = [];
    const walk = async (n: FileSystemEntry): Promise<void> => {
      if (n.isFile) { const x = await new Promise<File>((r, j) => (n as FileSystemFileEntry).file(r, j)); out.push([n.fullPath.slice(1), x]); return; }
      const rd = (n as FileSystemDirectoryEntry).createReader();
      for (;;) { const c = await new Promise<FileSystemEntry[]>((r, j) => rd.readEntries(r, j)); if (!c.length) return; for (const k of c) await walk(k); }
    };
    await job.run(async (ctx) => { ctx.progress(0, "Reading the folder"); for (const r of roots) await walk(r); load(out); });
  };
  const find = () => void job.run(async (job) => {
    const by = new Map<number, string[]>();
    f!.files.forEach((x) => x.size && by.set(x.size, [...(by.get(x.size) ?? []), x.path]));
    const same = new Map<string, string[]>(), todo = [...by.values()].filter((x) => x.length > 1).flat();
    for (const [k, p] of todo.entries()) { (job.signal.throwIfAborted(), job.progress(0, `Comparing files, ${k + 1} of ${todo.length}`)); const h = new Uint8Array(await crypto.subtle.digest("SHA-256", await f!.blobs.get(p)!.arrayBuffer())), key = Array.from(h.slice(0, 16)).join(); same.set(key, [...(same.get(key) ?? []), p]); }
    setDupes([...same.values()].filter((x) => x.length > 1));
  });
  const view = useMemo(() => {
    if (!f) return null;
    const total = f.files.reduce((a, x) => a + x.size, 0), g = GROUP.map(([n, c]) => ({ n, c, size: 0, count: 0 })), dir = new Map<string, { size: number; count: number }>();
    for (const x of f.files) { const k = GROUP.findIndex((y) => y[2].test(x.path)); g[k].size += x.size; g[k].count++; const d = x.path.split("/").slice(1, -1)[0] ?? "(top level)"; const e = dir.get(d) ?? { size: 0, count: 0 }; e.size += x.size; e.count++; dir.set(d, e); }
    return { total, g: g.filter((x) => x.count), dirs: [...dir].sort((a, b) => b[1].size - a[1].size), big: [...f.files].sort((a, b) => b.size - a.size), depth: Math.max(...f.files.map((x) => x.path.split("/").length - 1)) };
  }, [f]);
  const input = <input ref={(e) => { pick.current = e; e?.setAttribute("webkitdirectory", ""); }} hidden type="file" multiple onChange={(e) => { load([...(e.target.files ?? [])].map((x) => [x.webkitRelativePath || x.name, x])); e.target.value = ""; }} />;
  if (!f || !view) return (
    <div className="space-y-3">
      <div onDragOver={(e) => (e.preventDefault(), setOver(true))} onDragLeave={() => setOver(false)} onDrop={(e) => void dropped(e)} className={cx("glass grid min-h-[52vh] place-items-center rounded-3xl p-6 text-center", over && "ring-2 ring-brand-400")}>
        <div><button aria-label="Choose a folder" onClick={() => pick.current?.click()} className="mx-auto grid size-24 place-items-center rounded-3xl bg-brand-500/14 text-brand-600 dark:text-brand-300"><FolderSearch className="size-10" strokeWidth={1.7} /></button><h2 className="mt-5 font-display text-2xl font-semibold">See what fills a folder</h2><p className="mx-auto mt-1.5 max-w-md text-[15px] text-muted">Sizes, file types, the biggest files and exact copies. Your browser may say “upload”, but the files stay on this device.</p><Button variant="primary" size="lg" className="mt-5" onClick={() => pick.current?.click()}><FolderOpen className="size-4" /> Choose a folder</Button></div>
        {input}
      </div>
      <Status s={job.busy} />
    </div>
  );
  const hit = view.big.filter((x) => x.path.toLowerCase().includes(q.toLowerCase())), wasted = dupes?.reduce((a, d) => a + (d.length - 1) * (f.blobs.get(d[0])?.size ?? 0), 0) ?? 0;
  const csv = () => saveBlob(new Blob(["\ufeffPath,Bytes,Changed\n" + f.files.map((x) => `"${x.path.replace(/"/g, '""')}",${x.size},${new Date(x.date).toISOString()}`).join("\n")], { type: "text/csv" }), `${f.name}-files.csv`);
  return (
    <div className="space-y-4">
      <Panel title={f.name} action={<div className="flex gap-2"><Button size="sm" variant="soft" onClick={csv}>Save list (CSV)</Button><Button size="sm" variant="soft" onClick={() => pick.current?.click()}>Other folder</Button></div>}>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">{[["Total size", formatBytes(view.total)], ["Files", nice(f.files.length)], ["Folders inside", nice(new Set(f.files.map((x) => x.path.split("/").slice(0, -1).join("/"))).size - 1)], ["Deepest level", view.depth]].map(([l, v]) => <div key={l} className="rounded-2xl bg-surface p-4"><div className="text-xs text-muted">{l}</div><div className="tabular font-display text-2xl font-semibold">{v}</div></div>)}</div>
        <div className="mt-5 flex h-6 gap-0.5 overflow-hidden rounded-lg">{view.g.map((x) => <motion.i key={x.n} title={`${x.n}: ${formatBytes(x.size)}`} initial={{ width: 0 }} animate={{ width: `${Math.max(0.6, (x.size / (view.total || 1)) * 100)}%` }} transition={{ duration: dur.slow, ease }} className="block h-full" style={{ background: x.c }} />)}</div>
        <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1.5 text-sm">{view.g.map((x) => <li key={x.n} className="flex items-center gap-2"><i className="size-2.5 rounded-sm" style={{ background: x.c }} />{x.n}<span className="tabular text-muted">{formatBytes(x.size)}, {nice(x.count)} {x.count === 1 ? "file" : "files"}</span></li>)}</ul>
      </Panel>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Panel title="Folders by size"><ul className="max-h-80 space-y-1 overflow-y-auto">{view.dirs.slice(0, 40).map(([d, e]) => <li key={d} className="relative overflow-hidden rounded-lg px-3 py-2 text-sm"><i className="absolute inset-y-0 left-0 rounded-lg bg-brand-500/18" style={{ width: `${(e.size / (view.dirs[0][1].size || 1)) * 100}%` }} /><span className="relative flex justify-between gap-3"><span className="truncate">{d}</span><span className="tabular shrink-0 text-muted">{formatBytes(e.size)} · {nice(e.count)}</span></span></li>)}</ul></Panel>
        <Panel title="Exact copies" action={<Button size="sm" variant={dupes ? "soft" : "primary"} onClick={find}>{dupes ? "Check again" : "Find copies"}</Button>}>
          {!dupes ? <p className="text-sm text-muted">Compares the contents, not only the names.</p> : !dupes.length ? <p className="text-sm text-[var(--ok)]">No copies. Every file is different.</p> : <><p className="mb-3 text-sm"><b>{formatBytes(wasted)}</b> could be freed by keeping one of each.</p><ul className="max-h-64 space-y-2 overflow-y-auto">{dupes.slice(0, 100).map((d) => <li key={d[0]} className="rounded-xl bg-surface p-3 text-[13px]">{d.map((x) => <div key={x} className="truncate" title={x}>{x}</div>)}</li>)}</ul></>}
        </Panel>
      </div>
      <Panel title="Files, biggest first" action={<Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find a file" aria-label="Find a file" className="!h-9 max-w-56" />}>
        <ul className="max-h-96 divide-y divide-[var(--line)] overflow-y-auto text-sm">{hit.slice(0, 200).map((x) => <li key={x.path} className="flex justify-between gap-4 py-2"><span className="min-w-0 truncate" title={x.path}>{x.path.split("/").slice(1).join("/") || x.path}</span><span className="tabular shrink-0 text-muted">{formatBytes(x.size)}</span></li>)}</ul>
        {hit.length > 200 && <p className="mt-2 text-xs text-muted">Showing 200 of {nice(hit.length)}. Search to narrow it down.</p>}
      </Panel>
      {input}
      <Status s={job.busy} onCancel={job.cancel} />
    </div>
  );
}

/* ======================= keyboard ======================= */
const ROWS = [["Escape:Esc", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12"], ["Backquote:`", ..."1234567890".split("").map((x) => `Digit${x}:${x}`), "Minus:-", "Equal:=", "Backspace:Back*2"], ["Tab:Tab*1.5", ..."QWERTYUIOP".split("").map((x) => `Key${x}:${x}`), "BracketLeft:[", "BracketRight:]", "Backslash:\\*1.5"], ["CapsLock:Caps*1.8", ..."ASDFGHJKL".split("").map((x) => `Key${x}:${x}`), "Semicolon:;", "Quote:'", "Enter:Enter*2.2"], ["ShiftLeft:Shift*2.4", ..."ZXCVBNM".split("").map((x) => `Key${x}:${x}`), "Comma:,", "Period:.", "Slash:/", "ShiftRight:Shift*2.6"], ["ControlLeft:Ctrl*1.4", "MetaLeft:Win*1.2", "AltLeft:Alt*1.2", "Space: *6", "AltRight:Alt*1.2", "ControlRight:Ctrl*1.4", "ArrowLeft:←", "ArrowUp:↑", "ArrowDown:↓", "ArrowRight:→"]].map((r) => r.map((k) => { const m = /^([^:]+)(?::(.+?))?(?:\*([\d.]+))?$/.exec(k)!; return { code: m[1], l: m[2] ?? m[1], w: Number(m[3] ?? 1) }; }));
export function KeyInspector() {
  const [last, setLast] = useState<{ key: string; code: string; keyCode: number; loc: number; mods: string[]; repeat: boolean } | null>(null);
  const [down, setDown] = useState<Set<string>>(new Set()), [seen, setSeen] = useState<Set<string>>(new Set()), [log, setLog] = useState<string[]>([]);
  useEffect(() => {
    const d = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input,textarea")) return;
      if (!((e.ctrlKey || e.metaKey) && /^(KeyR|KeyW|KeyT|KeyL)$/.test(e.code))) e.preventDefault();
      setLast({ key: e.key, code: e.code, keyCode: e.keyCode, loc: e.location, repeat: e.repeat, mods: [e.ctrlKey && "Ctrl", e.altKey && "Alt", e.shiftKey && "Shift", e.metaKey && "Meta"].filter(Boolean) as string[] });
      setDown((s) => new Set(s).add(e.code));
      setSeen((s) => new Set(s).add(e.code));
      if (!e.repeat) setLog((l) => [e.key === " " ? "Space" : e.key, ...l].slice(0, 24));
    }, u = (e: KeyboardEvent) => setDown((s) => { const n = new Set(s); n.delete(e.code); if (e.key === "Meta") n.clear(); return n; }), b = () => setDown(new Set());
    addEventListener("keydown", d, true);
    addEventListener("keyup", u, true);
    addEventListener("blur", b);
    return () => { removeEventListener("keydown", d, true); removeEventListener("keyup", u, true); removeEventListener("blur", b); };
  }, []);
  const combo = last ? [...last.mods.filter((m) => m !== last.key && !(m === "Ctrl" && last.key === "Control")), last.key === " " ? "Space" : last.key.length === 1 ? last.key.toUpperCase() : last.key].join(" + ") : "";
  const code = last ? `if (${[last.mods.includes("Ctrl") && "e.ctrlKey", last.mods.includes("Alt") && "e.altKey", last.mods.includes("Shift") && "e.shiftKey", last.mods.includes("Meta") && "e.metaKey", `e.key === ${JSON.stringify(last.key)}`].filter(Boolean).join(" && ")}) {\n  // your code\n}` : "";
  return (
    <div className="space-y-4">
      <div className="glass grid min-h-44 place-content-center justify-items-center gap-3 rounded-3xl p-6 text-center">
        {last ? <><motion.div key={combo + log.length} initial={{ scale: 0.92 }} animate={{ scale: 1 }} transition={{ duration: dur.fast }} className="font-display text-[clamp(2rem,7vw,3.6rem)] font-semibold leading-none">{combo}</motion.div><p className="text-sm text-muted">{seen.size} {seen.size === 1 ? "key" : "different keys"} tried{down.size > 1 ? ` · ${down.size} held down` : ""}</p></> : <><Keyboard className="size-12 text-brand-500" strokeWidth={1.5} /><p className="max-w-sm text-muted">Press any key. Try them all to find ones that stick or don't work.</p></>}
      </div>
      <div className="glass overflow-x-auto rounded-3xl p-4"><div className="min-w-[720px] space-y-1.5">{ROWS.map((r, i) => <div key={i} className="flex gap-1.5">{r.map((k) => <div key={k.code} style={{ flex: `${k.w} 1 0` }} className={cx("grid h-11 place-items-center rounded-lg border text-[13px] font-medium transition-colors duration-100", down.has(k.code) ? "translate-y-px border-brand-600 bg-brand-500 text-white" : seen.has(k.code) ? "border-brand-400/50 bg-brand-500/18" : "border-line bg-surface text-muted")}>{k.l}</div>)}</div>)}</div></div>
      {last && <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">
        <Panel title="Event details"><dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-6 gap-y-2 text-sm">{[["event.key", JSON.stringify(last.key)], ["event.code", JSON.stringify(last.code)], ["event.keyCode (old)", last.keyCode], ["Side", ["Main", "Left", "Right", "Number pad"][last.loc]], ["Held with", last.mods.join(", ") || "Nothing"], ["Repeating", last.repeat ? "Yes" : "No"]].map(([k, v]) => <div key={k} className="contents"><dt className="text-muted">{k}</dt><dd className="font-mono font-medium">{v}</dd></div>)}</dl></Panel>
        <Panel title="JavaScript" action={<CopyButton text={code} />}><pre className="overflow-x-auto rounded-xl bg-surface p-3 font-mono text-[13px] leading-relaxed" dangerouslySetInnerHTML={{ __html: highlight(code, "js") }} /><div className="mt-3 flex flex-wrap gap-1">{log.map((x, i) => <kbd key={i} className="rounded-md border border-line bg-surface px-1.5 py-0.5 font-mono text-xs" style={{ opacity: 1 - i / 30 }}>{x}</kbd>)}</div></Panel>
      </div>}
    </div>
  );
}

/* ======================= browser info ======================= */
export function BrowserInfo() {
  const [r, setR] = useState<[string, [string, string][]][] | null>(null);
  useEffect(() => {
    const go = async () => {
      const n = navigator as Navigator & { deviceMemory?: number; connection?: { effectiveType?: string; downlink?: number; rtt?: number; saveData?: boolean }; getBattery?: () => Promise<{ level: number; charging: boolean }>; userAgentData?: { brands: { brand: string; version: string }[]; platform: string; getHighEntropyValues: (k: string[]) => Promise<Record<string, string>> } }, u = n.userAgent, yes = (b: unknown) => (b ? "Yes" : "No");
      const hi = await n.userAgentData?.getHighEntropyValues(["platformVersion", "architecture", "model", "bitness"]).catch(() => null);
      const b = /Edg\/([\d.]+)/.exec(u) ?? /OPR\/([\d.]+)/.exec(u) ?? /SamsungBrowser\/([\d.]+)/.exec(u) ?? /Firefox\/([\d.]+)/.exec(u) ?? /Chrome\/([\d.]+)/.exec(u) ?? /Version\/([\d.]+).*Safari/.exec(u), bn = b ? { Edg: "Microsoft Edge", OPR: "Opera", Sam: "Samsung Internet", Fir: "Firefox", Chr: "Chrome", Ver: "Safari" }[b[0].slice(0, 3)] : "Unknown";
      const os = /Windows/.test(u) ? `Windows ${hi?.platformVersion ? (+hi.platformVersion.split(".")[0] >= 13 ? "11" : "10") : "10 or 11"}` : /Android ([\d.]+)/.test(u) ? `Android ${/Android ([\d.]+)/.exec(u)![1]}` : /iPhone|iPad/.test(u) ? `iOS ${/OS ([\d_]+)/.exec(u)?.[1].replace(/_/g, ".") ?? ""}` : /Mac OS X/.test(u) ? "macOS" : /CrOS/.test(u) ? "ChromeOS" : /Linux/.test(u) ? "Linux" : "Unknown";
      let gpu = "Hidden", gl2 = false;
      try { const g = document.createElement("canvas").getContext("webgl2"); gl2 = !!g; const x = g?.getExtension("WEBGL_debug_renderer_info"); if (g) gpu = String(g.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : g.RENDERER)); g?.getExtension("WEBGL_lose_context")?.loseContext(); } catch {}
      const st = await n.storage?.estimate?.().catch(() => null), bat = await n.getBattery?.().catch(() => null), mq = (q: string) => matchMedia(q).matches, c = n.connection;
      setR([
        ["Browser and device", [["Browser", `${bn} ${b?.[1] ?? ""}`], ["System", os + (hi?.architecture ? `, ${hi.architecture} ${hi.bitness}-bit` : "")], ["Processor threads", String(n.hardwareConcurrency ?? "Hidden")], ["Memory", n.deviceMemory ? `${n.deviceMemory} GB${n.deviceMemory >= 8 ? " or more" : ""}` : "Hidden"], ["Graphics", gpu], ["Touch points", String(n.maxTouchPoints)], ["Battery", bat ? `${Math.round(bat.level * 100)}%${bat.charging ? ", charging" : ""}` : "Hidden"]]],
        ["Screen", [["Screen", `${screen.width} × ${screen.height}`], ["Window", `${innerWidth} × ${innerHeight}`], ["Pixel ratio", `${devicePixelRatio}×`], ["Real pixels", `${Math.round(screen.width * devicePixelRatio)} × ${Math.round(screen.height * devicePixelRatio)}`], ["Colour depth", `${screen.colorDepth}-bit`], ["Wide colour", mq("(color-gamut: p3)") ? "P3" : "sRGB"], ["HDR", yes(mq("(dynamic-range: high)"))], ["Direction", innerWidth > innerHeight ? "Landscape" : "Portrait"]]],
        ["You", [["Languages", n.languages.join(", ")], ["Time zone", Intl.DateTimeFormat().resolvedOptions().timeZone], ["Theme", mq("(prefers-color-scheme: dark)") ? "Dark" : "Light"], ["Less motion", yes(mq("(prefers-reduced-motion: reduce)"))], ["Online", yes(n.onLine)], ["Connection", c?.effectiveType ? `${c.effectiveType}, ${c.downlink} Mbps, ${c.rtt} ms` : "Hidden"], ["Data saver", yes(c?.saveData)]]],
        ["What it can do", [["Run AI on the graphics chip", yes("gpu" in n)], ["WebAssembly", yes(typeof WebAssembly === "object")], ["Many threads", yes(crossOriginIsolated)], ["WebGL 2", yes(gl2)], ["Saves straight to folders", yes("showDirectoryPicker" in window)], ["Copy pictures", yes(typeof ClipboardItem !== "undefined")], ["Works offline", yes("serviceWorker" in n)], ["Cookies", yes(n.cookieEnabled)], ["Space for this site", st?.quota ? `${formatBytes(st.usage ?? 0)} used of ${formatBytes(st.quota)}` : "Hidden"]]],
        ["User agent", [["Text", u]]],
      ]);
    };
    void go();
    let id = 0;
    const f = () => { clearTimeout(id); id = window.setTimeout(() => void go(), 200); };
    addEventListener("resize", f);
    return () => { removeEventListener("resize", f); clearTimeout(id); };
  }, []);
  if (!r) return <div className="skeleton h-96 rounded-3xl" />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-muted">Any website can see most of this. Handy when you report a bug.</p><CopyButton label="Copy report" text={r.map(([h, x]) => `${h}\n${x.map(([k, v]) => `  ${k}: ${v}`).join("\n")}`).join("\n\n")} /></div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-2">{r.map(([h, x]) => <Panel key={h} title={h} className={h === "User agent" ? "lg:col-span-2" : ""}><dl className="divide-y divide-[var(--line)] text-sm">{x.map(([k, v]) => <div key={k} className="flex justify-between gap-6 py-2"><dt className="shrink-0 text-muted">{k}</dt><dd className={cx("break-words text-right font-medium", v === "Yes" && "text-[var(--ok)]", v === "No" && "text-muted")}>{v}</dd></div>)}</dl></Panel>)}</div>
    </div>
  );
}

/* ======================= SVG viewer ======================= */
const SVG0 = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
  <rect x="8" y="8" width="104" height="104" rx="28" fill="#2f7a4f"/>
  <path d="M38 84V36l22 26 22-26v48" fill="none" stroke="#f6e27a" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
  <circle cx="92" cy="30" r="8" fill="#e07a1f"/>
</svg>`;
export function SvgViewer() {
  const [src, setSrc] = useState(SVG0);
  const [name, setName] = useState("drawing");
  const [bg, setBg] = useState<"check" | "white" | "black">("check");
  const [z, setZ] = useState(70);
  const info = useMemo(() => {
    if (typeof DOMParser === "undefined") return null;
    const d = new DOMParser().parseFromString(src.trim(), "image/svg+xml"), e = d.querySelector("parsererror"), s = d.documentElement;
    if (e || s.tagName.toLowerCase() !== "svg") return { err: e ? (/error on line (\d+)[^:]*:\s*(.+)/.exec(e.textContent ?? "")?.slice(1, 3).join(": ").replace(/^/, "Line ") ?? "This SVG has a mistake in it.") : "This isn't an SVG. It should start with <svg." };
    if (!s.getAttribute("xmlns")) s.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    const vb = s.getAttribute("viewBox")?.trim().split(/[\s,]+/).map(Number), w = parseFloat(s.getAttribute("width") ?? "") || vb?.[2] || 300, h = parseFloat(s.getAttribute("height") ?? "") || vb?.[3] || 150;
    const all = [...d.querySelectorAll("*")], col = new Map<string, number>();
    for (const m of src.matchAll(/(?:fill|stroke|stop-color|flood-color)\s*[:=]\s*["']?\s*(#[\da-f]{3,8}\b|rgba?\([^)]+\)|[a-z]+)/gi)) { const c = m[1].toLowerCase(); if (!["none", "currentcolor", "url", "inherit", "transparent", "context"].includes(c)) col.set(c, (col.get(c) ?? 0) + 1); }
    if (!vb) s.setAttribute("viewBox", `0 0 ${w} ${h}`);
    s.setAttribute("width", String(w));
    s.setAttribute("height", String(h));
    return { w, h, n: all.length - 1, paths: all.filter((x) => x.tagName === "path").length, cols: [...col].sort((a, b) => b[1] - a[1]).slice(0, 16), script: !!d.querySelector("script") || /\son\w+=/i.test(src), out: new XMLSerializer().serializeToString(d) };
  }, [src]);
  const good = info && !("err" in info) ? (info as Exclude<typeof info, { err: string }>) : null;
  const url = useMemo(() => (good?.out ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(good.out)}` : ""), [good]);
  const open = (f: File[]) => void f[0].text().then((t) => (setSrc(t), setName(f[0].name.replace(/\.svg$/i, ""))));
  usePasteFiles(open);
  const hex = (c: string) => { const { ctx } = makeCanvas(1, 1); ctx.fillStyle = c; const v = ctx.fillStyle; return typeof v === "string" && v.startsWith("#") ? v : "#000000"; };
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_340px]" onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); if (e.dataTransfer.files[0]) open([...e.dataTransfer.files]); }}>
      <div className="min-w-0 space-y-4">
        <div className="glass overflow-hidden rounded-3xl">
          <div className="flex flex-wrap items-center gap-2 border-b border-line p-3"><FileButton size="sm" variant="primary" accept=".svg,image/svg+xml" onFiles={open}><FileCode2 className="size-3.5" /> Open SVG</FileButton><Segmented value={bg} onChange={setBg} options={[{ value: "check", label: "Clear" }, { value: "white", label: "White" }, { value: "black", label: "Black" }]} /><div className="ml-auto w-44"><Range label="Size" min={10} max={100} value={z} onChange={setZ} suffix="%" /></div></div>
          <div className="grid h-[46vh] place-items-center p-4" style={{ background: bg === "check" ? "repeating-conic-gradient(var(--line) 0 25%, transparent 0 50%) 0 0/20px 20px" : bg }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {url ? <img src={url} alt="SVG preview" style={{ width: `${z}%`, height: `${z}%` }} className="object-contain" /> : info && "err" in info ? <p role="alert" className="max-w-sm rounded-2xl bg-[var(--card)] p-4 text-center text-sm text-[var(--bad)]">{info.err}</p> : null}
          </div>
        </div>
        <CodeBox value={src} onChange={setSrc} lang="html" label="SVG code" wrap className="h-72" />
      </div>
      <div className="space-y-4">
        {good && <>
          {good.cols!.length > 0 && <Panel title="Colours"><p className="mb-3 text-sm text-muted">Tap one to change it everywhere.</p><div className="flex flex-wrap gap-2">{good.cols!.map(([c, n]) => <label key={c} title={`${c}, used ${n}×`} className="relative size-10 cursor-pointer overflow-hidden rounded-xl border border-[var(--line-strong)]" style={{ background: c }}><input type="color" aria-label={`Change ${c}`} value={hex(c)} onChange={(e) => { const v = e.target.value; setSrc((s) => s.replace(new RegExp(`((?:fill|stroke|stop-color|flood-color)\\s*[:=]\\s*["']?\\s*)${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w-])`, "gi"), `$1${v}`)); }} className="absolute inset-0 size-full cursor-pointer opacity-0" /></label>)}</div></Panel>}
          <Panel title="Details"><dl className="space-y-2 text-sm">{[["Size", `${Math.round(good.w! * 100) / 100} × ${Math.round(good.h! * 100) / 100}`], ["File", formatBytes(new Blob([src]).size)], ["Shapes", good.n], ["Paths", good.paths], ["Scripts inside", good.script ? "Yes, not run here" : "None"]].map(([k, v]) => <div key={k} className="flex justify-between"><dt className="text-muted">{k}</dt><dd className="tabular font-medium">{v}</dd></div>)}</dl></Panel>
          <Panel title="Save"><ExportPanel name={name} w={Math.max(1, Math.round((good.w! / Math.max(good.w!, good.h!)) * 1024))} h={Math.max(1, Math.round((good.h! / Math.max(good.w!, good.h!)) * 1024))} render={async (k) => { const m = Math.max(good.w!, good.h!), W = (good.w! / m) * 1024 * k, H = (good.h! / m) * 1024 * k, im = new Image(); im.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(good.out!.replace(/(<svg[^>]*?\swidth=")[^"]*/, `$1${W}`).replace(/(<svg[^>]*?\sheight=")[^"]*/, `$1${H}`))}`; await im.decode(); const { canvas, ctx } = makeCanvas(W, H); ctx.drawImage(im, 0, 0, W, H); return canvas; }} /><Button variant="soft" className="mt-3 w-full" onClick={() => saveBlob(new Blob([src], { type: "image/svg+xml" }), `${name}.svg`)}>Save SVG</Button></Panel>
        </>}
      </div>
    </div>
  );
}

/* ======================= code to image ======================= */
type Theme = { n: string; bg: string; fg: string; kw: string; str: string; num: string; com: string; fn: string; type: string };
const THEMES: Theme[] = [
  { n: "Pine", bg: "#15231c", fg: "#dfe9e0", kw: "#f29d6c", str: "#b5d97a", num: "#f0c75e", com: "#73897b", fn: "#7ccfc0", type: "#e3b1d0" }, { n: "Ink", bg: "#14161f", fg: "#e1e4ee", kw: "#c792ea", str: "#a5e075", num: "#f7a26b", com: "#6d7488", fn: "#82aaff", type: "#ffcb6b" }, { n: "Coffee", bg: "#2a211c", fg: "#efe3d3", kw: "#e8875b", str: "#c4bd6a", num: "#e6b450", com: "#8d7a6a", fn: "#8fc1b0", type: "#dba6a6" },
  { n: "Paper", bg: "#ffffff", fg: "#24292f", kw: "#b3315f", str: "#1f6f43", num: "#9a5b00", com: "#7a838c", fn: "#1d5fae", type: "#6f42a8" }, { n: "Cream", bg: "#fdf6e6", fg: "#3b3a32", kw: "#b5442e", str: "#5f7a1c", num: "#a86a00", com: "#94907e", fn: "#1f7a83", type: "#8a4b9c" }, { n: "Black", bg: "#000000", fg: "#f2f2f2", kw: "#ff7ab2", str: "#ffb86b", num: "#d9c97c", com: "#7f8c98", fn: "#78c2b3", type: "#b281eb" },
];
const CODE0 = `// Say hello to everyone in the list\nfunction greet(names) {\n  const hour = new Date().getHours();\n  const hello = hour < 12 ? "Good morning" : "Hello";\n\n  return names.map((n) => \`\${hello}, \${n}!\`);\n}\n\nconsole.log(greet(["Asha", "Ravi"]));`;
export function CodeToImage() {
  const [src, setSrc] = usePersist("codeimg.src", CODE0);
  const [o, setO] = usePersist("codeimg", { lang: "js", theme: "Pine", bar: "mac" as "mac" | "win" | "none", title: "greet.js", nums: true, pad: 64, size: 20, back: "Meadow", radius: 16, shadow: true, wrap: 0, hl: "" });
  const [col, setCol] = useState("#2f7a4f");
  const cv = useRef<HTMLCanvasElement>(null);
  const [dim, setDim] = useState({ w: 800, h: 500 });
  const set = <K extends keyof typeof o>(k: K, v: (typeof o)[K]) => setO({ ...o, [k]: v });
  const draw = useCallback((k: number) => {
    const T = THEMES.find((x) => x.n === o.theme) ?? THEMES[0], mono = `${o.size}px ${getComputedStyle(document.documentElement).getPropertyValue("--font-geist-mono") || "monospace"}, monospace`, LH = o.size * 1.6;
    const code = src.replace(/\t/g, "  ").replace(/\s+$/, ""), div = document.createElement("div");
    div.innerHTML = highlight(code, o.lang);
    type Tok = [string, string];
    let rows: { n: number; t: Tok[] }[] = [{ n: 1, t: [] }];
    const walk = (n: Node, c: string) => { if (n.nodeType === 3) (n.textContent ?? "").split("\n").forEach((s, i) => { if (i) rows.push({ n: rows.length + 1, t: [] }); if (s) rows.at(-1)!.t.push([s, c]); }); else n.childNodes.forEach((x) => walk(x, /hl-(\w+)/.exec((n as HTMLElement).className ?? "")?.[1] ?? c)); };
    walk(div, "fg");
    if (o.wrap) rows = rows.flatMap((r) => { const out: { n: number; t: Tok[] }[] = [{ n: r.n, t: [] }]; let w = 0; for (const [s, c] of r.t) for (const p of s.match(new RegExp(`\\s+|\\S{1,${o.wrap}}`, "g")) ?? []) { if (w + p.length > o.wrap && w) (out.push({ n: 0, t: [["  ", "fg"]] }), (w = 2)); if (w > 2 || p.trim() || out.length === 1) (out.at(-1)!.t.push([p, c]), (w += p.length)); } return out; });
    const probe = makeCanvas(1, 1).ctx;
    probe.font = mono;
    const gut = o.nums ? probe.measureText(String(rows.length)).width + o.size * 1.3 : 0, P = o.size * 1.4, top = o.bar === "none" ? P : o.size * 2.7, wid = Math.max(o.size * 15, ...rows.map((r) => r.t.reduce((a, [s]) => a + probe.measureText(s).width, 0))), W = wid + gut + P * 2, H = top + rows.length * LH + P, pad = o.back === "none" ? 0 : o.pad, FW = W + pad * 2, FH = H + pad * 2;
    const { canvas, ctx: c } = makeCanvas(Math.round(FW * k), Math.round(FH * k));
    c.scale(k, k);
    const back: Back = o.back === "none" ? { k: "none", v: "" } : o.back === "color" ? { k: "color", v: col } : { k: "mesh", v: o.back };
    paintBack(c, back, FW, FH);
    c.save();
    if (o.shadow && pad) { c.shadowColor = "rgb(0 0 0 / .38)"; c.shadowBlur = 40 * k; c.shadowOffsetY = 16 * k; }
    c.fillStyle = T.bg;
    box(c, pad, pad, W, H, o.radius);
    c.fill();
    c.restore();
    c.save();
    box(c, pad, pad, W, H, o.radius);
    c.clip();
    c.translate(pad, pad);
    const mid = o.size * 1.35;
    if (o.bar === "mac") ["#ff5f57", "#febc2e", "#28c840"].forEach((x, i) => { c.fillStyle = x; c.beginPath(); c.arc(P + i * o.size * 1.05, mid, o.size * 0.32, 0, 7); c.fill(); });
    c.textBaseline = "middle";
    if (o.bar !== "none" && o.title) { c.font = `${o.size * 0.72}px ${realFont("Geist, sans-serif")}`; c.fillStyle = T.com; c.textAlign = o.bar === "mac" ? "center" : "left"; c.fillText(o.title, o.bar === "mac" ? W / 2 : P, mid, W - P * 2 - o.size * 5); }
    if (o.bar === "win") { c.strokeStyle = T.com; c.lineWidth = 1.4; const s = o.size * 0.26; [0, 1, 2].forEach((i) => { const x = W - P - i * o.size * 1.7; c.beginPath(); if (i === 0) (c.moveTo(x - s, mid - s), c.lineTo(x + s, mid + s), c.moveTo(x + s, mid - s), c.lineTo(x - s, mid + s)); else if (i === 1) c.rect(x - s, mid - s, s * 2, s * 2); else (c.moveTo(x - s, mid), c.lineTo(x + s, mid)); c.stroke(); }); }
    c.font = mono;
    const marked = new Set(o.hl.split(",").flatMap((r) => { const [a, b] = r.split("-").map(Number); return a ? Array.from({ length: Math.min(500, (b || a) - a + 1) }, (_, i) => a + i) : []; }));
    let ln = 0;
    rows.forEach((r, i) => {
      const y = top + i * LH + LH / 2;
      if (r.n) ln = r.n;
      if (marked.has(ln)) { c.fillStyle = T.fn + "26"; c.fillRect(0, y - LH / 2, W, LH); c.fillStyle = T.fn; c.fillRect(0, y - LH / 2, 3, LH); }
      if (o.nums && r.n) { c.textAlign = "right"; c.fillStyle = T.com; c.globalAlpha = 0.75; c.fillText(String(r.n), P + gut - o.size * 1.2, y); c.globalAlpha = 1; }
      c.textAlign = "left";
      let x = P + gut;
      for (const [s, cl] of r.t) { c.fillStyle = (T as unknown as Record<string, string>)[cl] ?? T.fg; c.fillText(s, x, y); x += c.measureText(s).width; }
    });
    c.restore();
    return canvas;
  }, [src, o, col]);
  useEffect(() => {
    let dead = false;
    void document.fonts.ready.then(() => { if (dead || !cv.current) return; const k = Math.min(2, devicePixelRatio || 1), r = draw(k); cv.current.width = r.width; cv.current.height = r.height; cv.current.getContext("2d")!.drawImage(r, 0, 0); setDim({ w: Math.round(r.width / k), h: Math.round(r.height / k) }); });
    return () => { dead = true; };
  }, [draw]);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-4">
        <div className="glass grid min-h-[40vh] place-items-center overflow-hidden rounded-3xl p-3" style={o.back === "none" ? { background: "repeating-conic-gradient(var(--line) 0 25%, transparent 0 50%) 0 0/20px 20px" } : undefined}><canvas ref={cv} role="img" aria-label="Picture of your code" className="max-h-[64vh] max-w-full rounded-xl object-contain" /></div>
        <CodeBox value={src} onChange={setSrc} lang={o.lang} label="Your code" className="h-64" />
      </div>
      <div className="space-y-4">
        <Panel title="Look"><div className="space-y-4">
          <div><Label>Colours</Label><div className="grid grid-cols-3 gap-2">{THEMES.map((t) => <button key={t.n} aria-pressed={o.theme === t.n} onClick={() => set("theme", t.n)} className={cx("rounded-xl border p-2 text-left font-mono text-[11px] leading-tight", o.theme === t.n ? "border-brand-500 ring-2 ring-brand-500/40" : "border-line")} style={{ background: t.bg, color: t.fg }}><span style={{ color: t.kw }}>if</span> <span style={{ color: t.fn }}>go</span>(<span style={{ color: t.num }}>1</span>)<br /><span style={{ color: t.str }}>&quot;{t.n}&quot;</span></button>)}</div></div>
          <div><Label>Backdrop</Label><div className="flex flex-wrap gap-2">{MESH.map((m) => <button key={m.name} title={m.name} aria-label={m.name} aria-pressed={o.back === m.name} onClick={() => set("back", m.name)} className={cx("size-9 rounded-xl", o.back === m.name && "ring-2 ring-brand-500 ring-offset-2 ring-offset-[var(--card)]")} style={{ background: `linear-gradient(135deg, ${m.c.slice(0, 3).join(",")})` }} />)}</div><Chips className="mt-2" value={o.back} onChange={(v) => set("back", v)} options={[["color", "One colour"], ["none", "None"]]} />{o.back === "color" && <div className="mt-2"><Swatches label="Colour" value={col} onChange={setCol} /></div>}</div>
          <div className="grid grid-cols-2 gap-3"><div><Label>Language</Label><Select value={o.lang} onChange={(v) => set("lang", v)}>{LANGS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</Select></div><div><Label>Window</Label><Select value={o.bar} onChange={(v) => set("bar", v as "mac")}><option value="mac">Mac</option><option value="win">Windows</option><option value="none">None</option></Select></div></div>
          {o.bar !== "none" && <div><Label>Title</Label><Input value={o.title} onChange={(e) => set("title", e.target.value)} /></div>}
          <Range label="Space around" min={0} max={160} value={o.pad} onChange={(v) => set("pad", v)} suffix="px" />
          <Range label="Text size" min={12} max={36} value={o.size} onChange={(v) => set("size", v)} suffix="px" />
          <Range label="Corners" min={0} max={40} value={o.radius} onChange={(v) => set("radius", v)} suffix="px" />
          <div className="grid grid-cols-2 gap-3"><div><Label>Mark lines</Label><Input value={o.hl} onChange={(e) => set("hl", e.target.value)} placeholder="2, 4-6" /></div><div><Label>Wrap long lines</Label><Select value={String(o.wrap)} onChange={(v) => set("wrap", +v)}><option value="0">Never</option><option value="50">At 50</option><option value="70">At 70</option><option value="90">At 90</option></Select></div></div>
          <Toggle checked={o.nums} onChange={(v) => set("nums", v)} label="Line numbers" />
          <Toggle checked={o.shadow} onChange={(v) => set("shadow", v)} label="Shadow" />
        </div></Panel>
        <Panel title="Save"><ExportPanel name={o.title.replace(/\W+/g, "-") || "code"} w={dim.w} h={dim.h} render={(k) => draw(k)} /></Panel>
      </div>
    </div>
  );
}
