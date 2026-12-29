"use client";

import { AnimatePresence, motion } from "motion/react";
import { BookOpen, ChevronLeft, ChevronRight, FileUp, Maximize, Minus, Plus, Search, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { typing } from "@/components/stage";
import { Button, Input, Range, Toggle, cx } from "@/components/ui";
import { makeCanvas } from "@/lib/helpers";
import { dur, ease } from "@/lib/motion";
import { seen, srcs, type Pg } from "@/pdf/model";
import { DropPdf, PagePic } from "@/pdf/parts";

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
        <span className="max-w-48 truncate px-1 text-sm font-semibold" translate="no">{doc.name}</span>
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
