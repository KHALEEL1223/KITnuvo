"use client";

import { Columns2, Crop, EyeOff, Eraser, Frame, FlipHorizontal2, FlipVertical2, ImagePlus, Images, MoveUpRight, Pencil, RotateCcw, RotateCw, Save, Scissors, Shapes, SlidersHorizontal, SmilePlus, Sparkles, Type } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Chips, EditorShell, ExportPanel, FileButton, ObjPanel, OpenDrop, Swatches, samplePhoto, tweak, useJob, usePasteFiles, type Tab } from "@/components/editor";
import { Stage, useHistory, type StageTool } from "@/components/stage";
import { Button, Label, Range, cx } from "@/components/ui";
import { runAI, rgbaToBlob } from "@/lib/ai";
import { ADJ0, adjust, isPlain, LOOKS, SLIDERS, type Adj } from "@/lib/adjust";
import { eraseArea } from "@/lib/erase";
import { baseName, canvasBlob, drawTo, loadBitmap, makeCanvas } from "@/lib/helpers";
import { box, drawObj, readyFonts, type Obj } from "@/lib/paint";

type Rect = { x: number; y: number; w: number; h: number };
type Fr = { k: "none" | "border" | "round" | "polaroid" | "film"; color: string; size: number };
type Doc = { img: HTMLCanvasElement; q: number; fx: boolean; fy: boolean; tilt: number; crop: Rect; adj: Adj; look: string; amt: number; objs: Obj[]; frame: Fr; bg?: string };

const FULL: Rect = { x: 0, y: 0, w: 1, h: 1 };
const fresh = (img: HTMLCanvasElement): Doc => ({ img, q: 0, fx: false, fy: false, tilt: 0, crop: FULL, adj: ADJ0, look: "Original", amt: 100, objs: [], frame: { k: "none", color: "#ffffff", size: 5 } });

const oriented = (d: Doc) => (d.q % 2 ? [d.img.height, d.img.width] : [d.img.width, d.img.height]);
export const docSize = (d: Doc) => {
  const [W, H] = oriented(d);
  return [Math.max(1, Math.round(W * d.crop.w)), Math.max(1, Math.round(H * d.crop.h))] as const;
};
const mixAdj = (d: Doc): Adj => {
  const l = LOOKS.find((x) => x.name === d.look)?.a ?? {};
  return Object.fromEntries(Object.entries(d.adj).map(([k, v]) => [k, v + ((l[k as keyof Adj] ?? 0) * d.amt) / 100])) as Adj;
};

/** The picture after crop, turn and flip, before colour changes. */
function geometry(d: Doc, w: number, h: number, crop = d.crop): HTMLCanvasElement {
  const [W, H] = oriented(d);
  const { canvas, ctx: c } = makeCanvas(w, h);
  if (d.bg) (c.fillStyle = d.bg), c.fillRect(0, 0, w, h);
  c.scale(canvas.width / (W * crop.w), canvas.height / (H * crop.h));
  c.translate(-W * crop.x + W / 2, -H * crop.y + H / 2);
  const t = (d.tilt * Math.PI) / 180;
  const z = Math.abs(Math.cos(t)) + Math.abs(Math.sin(t)) * Math.max(W / H, H / W);
  c.rotate(t);
  c.scale(z * (d.fx ? -1 : 1), z * (d.fy ? -1 : 1));
  c.rotate((d.q * Math.PI) / 2);
  c.drawImage(d.img, -d.img.width / 2, -d.img.height / 2);
  return canvas;
}

function paintDoc(c: CanvasRenderingContext2D, d: Doc, w: number, h: number, scale: number) {
  const pic = (pw: number, ph: number) => {
    const g = geometry(d, pw * scale, ph * scale);
    const a = mixAdj(d);
    return isPlain(a) ? g : adjust(g, a);
  };
  const f = d.frame, b = (Math.min(w, h) * f.size) / 100;
  if (f.k === "none") return c.drawImage(pic(w, h), 0, 0, w, h);
  if (f.k === "round") {
    c.save();
    box(c, 0, 0, w, h, b * 2);
    c.clip();
    c.drawImage(pic(w, h), 0, 0, w, h);
    return c.restore();
  }
  c.fillStyle = f.k === "film" ? "#111" : f.color;
  c.fillRect(0, 0, w, h);
  // The picture keeps its shape and fills the window inside the frame.
  const win = f.k === "polaroid" ? { x: b, y: b, w: w - 2 * b, h: h - b * 4.2 } : f.k === "film" ? { x: b * 0.4, y: b * 1.6, w: w - b * 0.8, h: h - b * 3.2 } : { x: b, y: b, w: w - 2 * b, h: h - 2 * b };
  const s = Math.max(win.w / w, win.h / h);
  c.save();
  c.beginPath();
  c.rect(win.x, win.y, win.w, win.h);
  c.clip();
  c.drawImage(pic(w, h), win.x + (win.w - w * s) / 2, win.y + (win.h - h * s) / 2, w * s, h * s);
  c.restore();
  if (f.k === "film") {
    c.fillStyle = "#f4f1e6";
    const n = Math.max(4, Math.round(w / (b * 1.5))), g = w / n;
    for (let i = 0; i < n; i++) for (const y of [b * 0.42, h - b * 1.18]) (box(c, i * g + g * 0.25, y, g * 0.5, b * 0.76, b * 0.16), c.fill());
  }
}

async function renderDoc(d: Doc, scale = 1): Promise<HTMLCanvasElement> {
  const [w, h] = docSize(d);
  await readyFonts(d.objs);
  const { canvas, ctx } = makeCanvas(w * scale, h * scale);
  ctx.scale(canvas.width / w, canvas.height / h);
  paintDoc(ctx, d, w, h, scale);
  for (const o of d.objs) drawObj(ctx, o);
  return canvas;
}

/** No see-through parts, judged from a small copy. Such photos are saved as JPG at first: a PNG of one can be ten times the size. */
function solid(c: HTMLCanvasElement) {
  const { canvas, ctx } = makeCanvas(64, 64);
  ctx.drawImage(c, 0, 0, 64, 64);
  const a = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  for (let i = 3; i < a.length; i += 4) if (a[i] < 250) return false;
  return true;
}

/* ---------- crop box ---------- */

const RATIOS: [string, string, number][] = [["free", "Free", 0], ["orig", "Original", -1], ["1:1", "Square", 1], ["4:5", "4:5", 0.8], ["9:16", "9:16 Story", 9 / 16], ["16:9", "16:9", 16 / 9], ["4:3", "4:3", 4 / 3], ["3:2", "3:2", 1.5], ["3:4", "3:4", 0.75], ["35:45", "Passport", 35 / 45], ["A4", "A4", 210 / 297]];

function CropView({ d, rect, set, ratio }: { d: Doc; rect: Rect; set: (r: Rect) => void; ratio: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const cv = useRef<HTMLCanvasElement>(null);
  const [sz, setSz] = useState([0, 0]);
  const [W, H] = oriented(d);
  const drag = useRef<{ x: number; y: number; r: Rect; c: [number, number] } | null>(null);
  useEffect(() => {
    const fit = () => {
      const s = Math.min(wrap.current!.clientWidth / W, (innerHeight * 0.64) / H);
      setSz([W * s, H * s]);
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap.current!);
    return () => ro.disconnect();
  }, [W, H]);
  useEffect(() => {
    if (!sz[0]) return;
    const k = Math.min(2, devicePixelRatio);
    const g = geometry(d, sz[0] * k, sz[1] * k, FULL);
    const a = mixAdj(d), p = isPlain(a) ? g : adjust(g, a);
    cv.current!.width = p.width;
    cv.current!.height = p.height;
    cv.current!.getContext("2d")!.drawImage(p, 0, 0);
  }, [d, sz]);
  const move = (e: React.PointerEvent) => {
    const g = drag.current;
    if (!g) return;
    const dx = (e.clientX - g.x) / sz[0], dy = (e.clientY - g.y) / sz[1], r = g.r, [a, b] = g.c;
    if (!a && !b) return set({ ...r, x: Math.max(0, Math.min(1 - r.w, r.x + dx)), y: Math.max(0, Math.min(1 - r.h, r.y + dy)) });
    const mw = Math.min(0.9, 20 / sz[0]), mh = Math.min(0.9, 20 / sz[1]);
    let w = a ? Math.max(mw, Math.min(a > 0 ? 1 - r.x : r.x + r.w, r.w + dx * a)) : r.w;
    let h = b ? Math.max(mh, Math.min(b > 0 ? 1 - r.y : r.y + r.h, r.h + dy * b)) : r.h;
    if (ratio) {
      const k = (ratio * H) / W; // w/h in fractions
      if (!b) h = w / k;
      else if (!a) w = h * k;
      else if (w / h > k) w = h * k;
      else h = w / k;
      const maxW = a < 0 ? r.x + r.w : 1 - r.x, maxH = b < 0 ? r.y + r.h : 1 - r.y;
      const s = Math.min(1, maxW / w, maxH / h);
      w *= s;
      h *= s;
    }
    set({ x: a < 0 ? r.x + r.w - w : r.x, y: b < 0 ? r.y + r.h - h : r.y, w, h });
  };
  const start = (e: React.PointerEvent, c: [number, number]) => {
    e.stopPropagation();
    drag.current = { x: e.clientX, y: e.clientY, r: rect, c };
    wrap.current!.setPointerCapture(e.pointerId);
  };
  const S = { left: `${rect.x * 100}%`, top: `${rect.y * 100}%`, width: `${rect.w * 100}%`, height: `${rect.h * 100}%` };
  return (
    <div ref={wrap} className="grid w-full touch-none grid-cols-[minmax(0,1fr)] place-items-center" onPointerMove={move} onPointerUp={() => (drag.current = null)} onPointerCancel={() => (drag.current = null)}>
      <div className="relative select-none overflow-hidden" style={{ width: sz[0], height: sz[1] }}>
        <canvas ref={cv} className="size-full" />
        <div className="absolute cursor-move shadow-[0_0_0_9999px_rgb(0_0_0/0.55)]" style={S} onPointerDown={(e) => start(e, [0, 0])}>
          <div className="pointer-events-none absolute inset-0 border-2 border-white bg-[linear-gradient(90deg,transparent_33.1%,#fff8_33.1%,#fff8_33.5%,transparent_33.5%,transparent_66.5%,#fff8_66.5%,#fff8_66.9%,transparent_66.9%),linear-gradient(transparent_33.1%,#fff8_33.1%,#fff8_33.5%,transparent_33.5%,transparent_66.5%,#fff8_66.5%,#fff8_66.9%,transparent_66.9%)]" />
          {([[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]] as [number, number][]).map((c) => (
            <span key={c.join()} onPointerDown={(e) => start(e, c)} className="absolute grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center" style={{ left: `clamp(8px, ${(c[0] + 1) * 50}%, calc(100% - 8px))`, top: `clamp(8px, ${(c[1] + 1) * 50}%, calc(100% - 8px))`, cursor: c[0] && c[1] ? (c[0] === c[1] ? "nwse-resize" : "nesw-resize") : c[0] ? "ew-resize" : "ns-resize" }}>
              <span className={cx("rounded-full bg-white shadow", c[0] && c[1] ? "size-3.5" : c[0] ? "h-6 w-1.5" : "h-1.5 w-6")} />
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------- editor ---------- */

const TABS: Tab[] = [
  { id: "looks", name: "Looks", icon: Sparkles },
  { id: "adjust", name: "Adjust", icon: SlidersHorizontal },
  { id: "crop", name: "Crop", icon: Crop },
  { id: "erase", name: "Erase", icon: Eraser },
  { id: "cutout", name: "Cut out", icon: Scissors },
  { id: "text", name: "Text", icon: Type },
  { id: "draw", name: "Draw", icon: Pencil },
  { id: "shape", name: "Shapes", icon: Shapes },
  { id: "sticker", name: "Stickers", icon: SmilePlus },
  { id: "hide", name: "Hide", icon: EyeOff },
  { id: "frame", name: "Frame", icon: Frame },
  { id: "save", name: "Save", icon: Save },
];
const EMOJI = "😀 😂 😍 😎 🥳 🤔 😢 😡 👍 👏 🙏 💪 ❤️ 🔥 ⭐ ✨ 🎉 🎁 🏆 💯 ✅ ❌ ⚠️ 💡 📌 📍 🚀 🌈 ☀️ 🌙 🌸 🍕 ☕ 🐶 🐱 👑".split(" ");
/** Tab to the kind of object it draws first. */
const FIRST: Record<string, StageTool> = { draw: "draw", hide: "blur" };
const MODES: Record<string, [StageTool, string][]> = {
  draw: [["draw", "Pen"], ["mark", "Highlighter"], ["select", "Move"]],
  shape: [["rect", "Box"], ["ellipse", "Circle"], ["triangle", "Triangle"], ["star", "Star"], ["line", "Line"], ["arrow", "Arrow"], ["step", "Number"], ["check", "Tick"], ["cross", "Cross"], ["select", "Move"]],
  hide: [["blur", "Blur"], ["pixel", "Pixelate"], ["cover", "Solid block"], ["select", "Move"]],
};

function LookThumb({ d, look, on, onClick }: { d: Doc; look: (typeof LOOKS)[number]; on: boolean; onClick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { img, q, fx, fy, tilt, crop, bg } = d;
  useEffect(() => {
    const [w, h] = docSize(d), s = 160 / Math.max(w, h);
    const g = geometry(d, w * s, h * s);
    const p = Object.keys(look.a).length ? adjust(g, { ...ADJ0, ...look.a }) : g;
    const c = ref.current!, k = Math.max(c.width / p.width, c.height / p.height);
    c.getContext("2d")!.drawImage(p, (c.width - p.width * k) / 2, (c.height - p.height * k) / 2, p.width * k, p.height * k);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [img, q, fx, fy, tilt, crop, bg, look]);
  return (
    <button onClick={onClick} aria-pressed={on} className={cx("overflow-hidden rounded-xl border-2 text-left transition-colors", on ? "border-brand-500" : "border-transparent hover:border-[var(--line)]")}>
      <canvas ref={ref} width={160} height={120} className="aspect-[4/3] w-full rounded-t-lg" />
      <span className={cx("block px-1.5 py-1 text-[12px] font-medium", on && "text-brand-600 dark:text-brand-300")}>{look.name}</span>
    </button>
  );
}

function PhotoApp({ start = "looks", only, name: outName = "photo" }: { start?: string; only?: string[]; name?: string }) {
  const [open, setOpen] = useState<{ name: string; first: HTMLCanvasElement } | null>(null);
  const hist = useHistory<Doc | null>(null);
  const [tab, setTab] = useState(start);
  const [tool, setTool] = useState<StageTool>("select");
  const [sel, setSel] = useState<string | null>(null);
  const [style, setStyle] = useState<Record<string, Partial<Obj>>>({});
  const [rect, setRect] = useState<Rect>(FULL);
  const [ratio, setRatio] = useState("free");
  const [mask, setMask] = useState<Obj[]>([]);
  const [brush, setBrush] = useState(5);
  const [peek, setPeek] = useState(false);
  const [emoji, setEmoji] = useState("😀");
  const job = useJob();
  const d = hist.now;

  const load = async (fs: File[]) => {
    const f = fs.find((x) => x.type.startsWith("image/") || /\.(avif|heic|heif|svg)$/i.test(x.name));
    if (!f) return void toast.error("That isn't a picture.");
    try {
      const bmp = await loadBitmap(f);
      // Very large photos are capped so phones don't run out of memory.
      const k = Math.min(1, 6000 / Math.max(bmp.width, bmp.height));
      begin(drawTo(bmp, bmp.width * k, bmp.height * k).canvas, baseName(f.name));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const begin = (c: HTMLCanvasElement, name: string) => {
    hist.reset(fresh(c));
    setOpen({ name, first: c });
    setSel(null);
    setMask([]);
    go(start);
  };
  const addImage = async (fs: File[]) => {
    if (!d) return load(fs);
    const f = fs.find((x) => x.type.startsWith("image/"));
    if (!f) return;
    const b = await loadBitmap(f), [w, h] = docSize(d), k = Math.min((w * 0.4) / b.width, (h * 0.4) / b.height);
    const o: Obj = { id: Math.random().toString(36).slice(2), k: "image", img: drawTo(b, b.width, b.height).canvas, w: b.width * k, h: b.height * k, x: (w - b.width * k) / 2, y: (h - b.height * k) / 2 };
    hist.set((x) => x && { ...x, objs: [...x.objs, o] });
    setTool("select");
    setSel(o.id);
  };
  const latest = useRef(addImage);
  latest.current = addImage;
  usePasteFiles((f) => d && void latest.current(f));

  const up = (p: Partial<Doc>, tag?: string) => hist.set((x) => x && { ...x, ...p }, tag);
  const go = (t: string) => {
    setTab(t);
    setSel(null);
    setMask([]);
    setTool(FIRST[t] ?? "select");
  };
  useEffect(() => {
    if (tab === "crop" && d) setRect(d.crop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, d?.crop]);

  const [w, h] = d ? docSize(d) : [1, 1];
  const base = Math.min(w, h);
  const kind = tool === "select" ? undefined : tool;
  const cur = d?.objs.find((o) => o.id === sel);
  const defaults: Partial<Obj> = useMemo(() => {
    const k = kind ?? "text";
    const def: Partial<Record<string, Partial<Obj>>> = {
      text: { color: "#ffffff", size: Math.round(base * 0.09), bold: true, shadow: true, font: "Geist, sans-serif", align: "left" },
      mark: { color: "#fff27a", sw: Math.round(base * 0.045) },
      blur: { sw: Math.round(base * 0.03) }, pixel: { sw: Math.round(base * 0.03) }, cover: { color: "#111827" },
    };
    return { color: "#e5484d", sw: Math.max(2, Math.round(base * 0.008)), ...(k === "rect" || k === "ellipse" || k === "triangle" || k === "star" ? { fill: "none" } : {}), ...def[k], ...style[k], ...(k === "emoji" ? { text: emoji } : {}) };
  }, [kind, base, style, emoji]);

  /** Turn or flip the picture together with everything on it. */
  const turn = (dir: 1 | -1) => {
    if (!d) return;
    const [W, H] = [w, h];
    const c = d.crop;
    up({
      q: (d.q + dir + 4) % 4, fx: d.fy, fy: d.fx,
      crop: dir > 0 ? { x: 1 - c.y - c.h, y: c.x, w: c.h, h: c.w } : { x: c.y, y: 1 - c.x - c.w, w: c.h, h: c.w },
      objs: d.objs.map((o) => {
        const cx0 = o.x + o.w / 2, cy0 = o.y + o.h / 2;
        const [nx, ny] = dir > 0 ? [H - cy0, cx0] : [cy0, W - cx0];
        return { ...o, x: nx - o.w / 2, y: ny - o.h / 2, r: ((o.r ?? 0) + dir * 90 + 360) % 360 };
      }),
    });
  };
  const flip = (x: boolean) =>
    d && up({
      ...(x ? { fx: !d.fx } : { fy: !d.fy }), tilt: -d.tilt,
      crop: x ? { ...d.crop, x: 1 - d.crop.x - d.crop.w } : { ...d.crop, y: 1 - d.crop.y - d.crop.h },
      objs: d.objs.map((o) => ({ ...o, ...(x ? { x: w - o.x - o.w } : { y: h - o.y - o.h }), r: (360 - (o.r ?? 0)) % 360, ...(o.k === "line" || o.k === "arrow" || o.k === "draw" || o.k === "mark" ? { pts: o.pts?.map(([a, b]) => (x ? [1 - a, b] : [a, 1 - b]) as [number, number]) } : {}) })),
    });
  const setRatioTo = (v: string) => {
    setRatio(v);
    if (!d || v === "free") return;
    const [W, H] = oriented(d);
    const want = RATIOS.find((r) => r[0] === v)![2], R = want < 0 ? W / H : want;
    const k = (R * H) / W, fw = Math.min(1, k), fh = Math.min(1, 1 / k);
    setRect({ x: (1 - fw) / 2, y: (1 - fh) / 2, w: fw, h: fh });
  };
  const applyCrop = () => {
    if (!d) return;
    const [W, H] = oriented(d);
    const dx = (d.crop.x - rect.x) * W, dy = (d.crop.y - rect.y) * H;
    up({ crop: rect, objs: d.objs.map((o) => ({ ...o, x: o.x + dx, y: o.y + dy })) });
    toast.success(`Cropped to ${Math.round(W * rect.w)} × ${Math.round(H * rect.h)}`);
  };
  const erase = (strokes: Obj[]) =>
    d && job.run(async (ctx) => {
      const img = geometry(d, w, h);
      const m = makeCanvas(img.width, img.height);
      for (const o of strokes) drawObj(m.ctx, { ...o, color: "#000", o: 1 });
      const out = await eraseArea(img, m.canvas, ctx);
      if (ctx.signal.aborted) return;
      up({ img: out, q: 0, fx: false, fy: false, tilt: 0, crop: FULL });
      setMask([]);
    });
  const cutout = () =>
    d && job.run(async (ctx) => {
      const g = geometry({ ...d, bg: undefined }, w, h);
      const k = Math.min(1, 2048 / Math.max(w, h));
      const r = await runAI<{ data: Uint8ClampedArray; width: number; height: number }>("removebg", { blob: await canvasBlob(drawTo(g, w * k, h * k).canvas), portrait: false }, ctx);
      const cut = await loadBitmap(await rgbaToBlob(r));
      // Use the cut-out only as a mask, so the photo keeps its full sharpness.
      const c = g.getContext("2d")!;
      c.setTransform(1, 0, 0, 1, 0, 0); // geometry() leaves the page centred
      c.globalCompositeOperation = "destination-in";
      c.imageSmoothingQuality = "high";
      c.drawImage(cut, 0, 0, w, h);
      up({ img: g, q: 0, fx: false, fy: false, tilt: 0, crop: FULL });
      toast.success("Background removed. Pick a new one, or save as PNG");
    });

  const tabs = only ? TABS.filter((t) => only.includes(t.id)) : TABS;
  if (!d || !open)
    return (
      <OpenDrop accept="image/*,.heic,.heif,.avif" title={start === "erase" ? "Open the photo to clean up" : start === "hide" ? "Open the picture to hide things in" : "Open a photo to start"} hint="Drop it here, paste it, or pick it from your device. It never leaves this computer." onFiles={load}>
        <Button variant="soft" size="lg" onClick={() => begin(samplePhoto(), "sample")}>
          <Images className="size-4" /> Try a sample
        </Button>
      </OpenDrop>
    );

  const panel = () => {
    if (cur && tab !== "save" && tab !== "crop" && tab !== "erase")
      return (
        <>
          <h3 className="font-display font-semibold">{{ text: "Text", image: "Picture", emoji: "Sticker" }[cur.k as string] ?? "Selected item"}</h3>
          <ObjPanel o={cur} base={base} set={(p, tag) => hist.set((x) => x && { ...x, objs: x.objs.map((o) => (o.id === cur.id ? tweak(o, p) : o)) }, tag && tag + cur.id)} />
        </>
      );
    switch (tab) {
      case "looks":
        return (
          <>
            {d.look !== "Original" && <Range label="Strength" value={d.amt} min={0} max={150} suffix="%" onChange={(amt) => up({ amt }, "amt")} />}
            <div className="grid grid-cols-2 gap-2">
              {LOOKS.map((l) => (
                <LookThumb key={l.name} d={d} look={l} on={d.look === l.name} onClick={() => up({ look: l.name, amt: 100 })} />
              ))}
            </div>
          </>
        );
      case "adjust":
        return (
          <>
            {SLIDERS.map((g) => (
              <section key={g.group} className="space-y-3">
                <h3 className="font-display font-semibold">{g.group}</h3>
                {g.items.map(([k, n, a, b]) => (
                  <div key={k} onDoubleClick={() => up({ adj: { ...d.adj, [k]: 0 } })}>
                    <Range label={n} value={d.adj[k]} min={a} max={b} onChange={(v) => up({ adj: { ...d.adj, [k]: v } }, "adj" + k)} />
                  </div>
                ))}
              </section>
            ))}
            <Button variant="soft" className="w-full" disabled={isPlain(d.adj)} onClick={() => up({ adj: ADJ0 })}>
              <RotateCcw className="size-4" /> Reset sliders
            </Button>
          </>
        );
      case "crop":
        return (
          <>
            <div>
              <Label hint={`${Math.round(oriented(d)[0] * rect.w)} × ${Math.round(oriented(d)[1] * rect.h)} px`}>Shape</Label>
              <Chips value={ratio} onChange={setRatioTo} options={RATIOS.map((r) => [r[0], r[1]] as const)} />
            </div>
            <Range label="Straighten" value={d.tilt} min={-45} max={45} step={0.5} suffix="°" onChange={(tilt) => up({ tilt }, "tilt")} />
            <div className="grid grid-cols-4 gap-1.5">
              {([[RotateCcw, "Turn left", () => turn(-1)], [RotateCw, "Turn right", () => turn(1)], [FlipHorizontal2, "Flip sideways", () => flip(true)], [FlipVertical2, "Flip upside down", () => flip(false)]] as const).map(([I, n, f]) => (
                <Button key={n} variant="soft" aria-label={n} title={n} onClick={f}>
                  <I className="size-4" />
                </Button>
              ))}
            </div>
            <Button variant="primary" className="w-full" onClick={applyCrop}>
              <Crop className="size-4" /> Crop
            </Button>
          </>
        );
      case "erase":
        return (
          <>
            <p className="text-sm text-muted">Paint over a person, wire, spot or logo. Lift your finger and it disappears, with the background filled in.</p>
            <Range label="Brush size" value={brush} min={1} max={25} suffix="%" onChange={setBrush} />
            <p className="text-xs text-muted">The first use downloads a 28 MB model. For large areas, erase in a few smaller steps.</p>
          </>
        );
      case "cutout":
        return (
          <>
            <p className="text-sm text-muted">Keeps the main person or object and clears everything behind it.</p>
            <Button variant="primary" className="w-full" onClick={cutout} disabled={!!job.busy}>
              <Scissors className="size-4" /> Remove background
            </Button>
            <Swatches label="New background" none value={d.bg} onChange={(c) => up({ bg: c === "none" ? undefined : c }, "bg")} />
          </>
        );
      case "text":
        return (
          <>
            <Button variant="primary" className="w-full" onClick={() => setTool("text")}>
              <Type className="size-4" /> {tool === "text" ? "Now click on the photo" : "Add text"}
            </Button>
            <p className="text-sm text-muted">Click where the words should go. Double-click any text to change it.</p>
          </>
        );
      case "sticker":
        return (
          <>
            <FileButton accept="image/*" variant="soft" className="w-full" onFiles={addImage}>
              <ImagePlus className="size-4" /> Add your own picture
            </FileButton>
            <div className="grid grid-cols-6 gap-1">
              {EMOJI.map((x) => (
                <button key={x} aria-label={`Sticker ${x}`} onClick={() => (setEmoji(x), setTool("emoji"))} className={cx("grid aspect-square place-items-center rounded-lg text-2xl hover:bg-surface", emoji === x && tool === "emoji" && "bg-brand-500/20")}>
                  {x}
                </button>
              ))}
            </div>
            <p className="text-sm text-muted">Pick one, then click on the photo.</p>
          </>
        );
      case "frame":
        return (
          <>
            <Chips value={d.frame.k} onChange={(k) => up({ frame: { ...d.frame, k } })} options={[["none", "None"], ["border", "Border"], ["round", "Round corners"], ["polaroid", "Instant photo"], ["film", "Film strip"]]} />
            {d.frame.k !== "none" && <Range label="Width" value={d.frame.size} min={1} max={18} suffix="%" onChange={(size) => up({ frame: { ...d.frame, size } }, "frame")} />}
            {(d.frame.k === "border" || d.frame.k === "polaroid") && <Swatches label="Frame colour" value={d.frame.color} onChange={(color) => up({ frame: { ...d.frame, color } }, "fcol")} />}
          </>
        );
      case "save":
        return <ExportPanel w={w} h={h} name={`${open.name}-${outName}`} render={(k) => renderDoc(d, k)} start={(d.bg || solid(d.img)) && d.frame.k === "none" ? "image/jpeg" : "image/png"} />;
      default: {
        const modes = MODES[tab] ?? [];
        const now = modes.some((m) => m[0] === tool) ? tool : "select";
        return (
          <>
            <Chips value={now} onChange={(t) => (setTool(t), setSel(null))} options={modes.map((m) => [m[0], m[1]] as const)} />
            {tab === "hide" && <p className="text-sm text-muted">Drag a box over faces, number plates or private details. For passwords and account numbers use a solid block, which can't be undone in the saved file.</p>}
            {tab === "shape" && now === "select" && <p className="flex items-center gap-1.5 text-sm text-muted"><MoveUpRight className="size-4" /> Pick a shape, then drag on the photo.</p>}
            {kind && <ObjPanel o={{ k: kind, ...defaults }} base={base} set={(p) => setStyle((s) => ({ ...s, [kind]: { ...s[kind], ...p } }))} />}
          </>
        );
      }
    }
  };

  const erasing = tab === "erase";
  return (
    <EditorShell
      tabs={tabs}
      tab={tab}
      onTab={go}
      hist={hist}
      busy={job.busy}
      onCancel={job.cancel}
      panel={panel()}
      bar={
        <>
          <span className="tabular hidden text-xs text-muted sm:inline">
            {w} × {h}
          </span>
          <Button size="sm" variant="soft" onPointerDown={() => setPeek(true)} onPointerUp={() => setPeek(false)} onPointerLeave={() => setPeek(false)} title="Hold to see the original">
            <Columns2 className="size-4" /> <span className="max-sm:hidden">Hold to compare</span>
          </Button>
          <FileButton size="sm" variant="soft" accept="image/*,.avif" onFiles={load}>
            <ImagePlus className="size-4" /> <span className="max-sm:hidden">Open another</span>
          </FileButton>
          <Button size="sm" variant="primary" onClick={() => go("save")}>
            <Save className="size-4" /> Save
          </Button>
        </>
      }
    >
      {peek ? (
        <Still c={open.first} />
      ) : tab === "crop" ? (
        <CropView d={d} rect={rect} set={setRect} ratio={ratio === "free" ? 0 : ratio === "orig" ? oriented(d)[0] / oriented(d)[1] : RATIOS.find((r) => r[0] === ratio)![2]} />
      ) : (
        <Stage
          w={w}
          h={h}
          rev={[d.img, d.q, d.fx, d.fy, d.tilt, d.crop, d.adj, d.look, d.amt, d.frame, d.bg].map((x) => (x instanceof HTMLCanvasElement ? idOf(x) : JSON.stringify(x))).join()}
          paint={(c, s) => paintDoc(c, d, w, h, s)}
          checker
          maxH="66vh"
          objs={erasing ? [...d.objs.map((o) => ({ ...o, lock: true })), ...mask] : d.objs}
          onObjs={(f, tag) => {
            if (!erasing) return hist.set((x) => x && { ...x, objs: f(x.objs) }, tag);
            const m = f(mask);
            setMask(m);
            void erase(m);
          }}
          onSeal={hist.seal}
          sel={erasing ? null : sel}
          onSel={setSel}
          tool={erasing ? (job.busy ? "select" : "draw") : tool}
          onTool={setTool}
          style={erasing ? { color: "rgb(229 72 77 / .55)", sw: (base * brush) / 100 } : defaults}
        />
      )}
    </EditorShell>
  );
}

const ids = new WeakMap<object, number>();
let nid = 0;
const idOf = (o: object) => ids.get(o) ?? (ids.set(o, ++nid), nid);

function Still({ c }: { c: HTMLCanvasElement }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const k = Math.min(1, 1600 / Math.max(c.width, c.height));
    const s = drawTo(c, c.width * k, c.height * k).canvas;
    ref.current!.width = s.width;
    ref.current!.height = s.height;
    ref.current!.getContext("2d")!.drawImage(s, 0, 0);
  }, [c]);
  return <canvas ref={ref} className="max-h-[66vh] max-w-full" />;
}

export const PhotoEditor = () => <PhotoApp name="edited" />;
export const ObjectRemover = () => <PhotoApp start="erase" only={["erase", "crop", "adjust", "save"]} name="clean" />;
export const BlurRedact = () => <PhotoApp start="hide" only={["hide", "draw", "text", "shape", "crop", "save"]} name="redacted" />;
