"use client";

import { Download, ImagePlus, Trash2, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Chips, FileButton, OpenDrop, samplePhoto, saveBlob, Status, Swatches, useJob, usePasteFiles } from "@/components/editor";
import { Button, Input, Label, NumberField, Range, Select, Toggle, cx } from "@/components/ui";
import { ADJ0, adjust, LOOKS } from "@/lib/adjust";
import { encodeImage, fitImage } from "@/lib/compress";
import { baseName, canvasBlob, checkAbort, formatBytes, loadBitmap, makeCanvas } from "@/lib/helpers";
import { usePersist } from "./kit";

type Pic = { id: string; f: File; url: string; w: number; h: number; out?: number };
const SET0 = {
  size: "side" as "keep" | "side" | "percent" | "exact", side: 1600, percent: 50, w: 1080, h: 1080, fit: "cover" as "cover" | "contain" | "stretch", up: false,
  crop: "none", turn: 0, flip: false, look: 0, strength: 100,
  mark: "", markPos: "br", markSize: 4, markColor: "#ffffff", markOpacity: 80,
  border: 0, borderColor: "#ffffff", round: 0,
  type: "image/jpeg", q: 85, limit: false, kb: 300, name: "{name}", start: 1,
};
type Set0 = typeof SET0;
const RATIO: [string, string][] = [["none", "None"], ["1:1", "1:1"], ["4:5", "4:5"], ["3:4", "3:4"], ["4:3", "4:3"], ["3:2", "3:2"], ["16:9", "16:9"], ["9:16", "9:16"]];

/** Every step in order: crop, turn, resize, colours, border, corners, text. */
function make(bmp: ImageBitmap, s: Set0): HTMLCanvasElement {
  let sw = bmp.width, sh = bmp.height, sx = 0, sy = 0;
  if (s.crop !== "none") {
    const [a, b] = s.crop.split(":").map(Number), r = a / b;
    const nw = Math.min(sw, sh * r), nh = nw / r;
    (sx = (sw - nw) / 2), (sy = (sh - nh) / 2), (sw = nw), (sh = nh);
  }
  const side = s.turn % 180 !== 0, tw = side ? sh : sw, th = side ? sw : sh; // size after turning
  let w = tw, h = th;
  if (s.size === "side") { const k = s.side / Math.max(tw, th); if (k < 1 || s.up) (w = tw * k), (h = th * k); }
  if (s.size === "percent") (w = (tw * s.percent) / 100), (h = (th * s.percent) / 100);
  if (s.size === "exact") (w = s.w), (h = s.h);
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  let { canvas, ctx } = makeCanvas(w, h);
  ctx.imageSmoothingQuality = "high";
  if (s.size === "exact" && s.fit === "contain") (ctx.fillStyle = s.borderColor), ctx.fillRect(0, 0, w, h);
  const k = s.size === "exact" && s.fit !== "stretch" ? (s.fit === "cover" ? Math.max(w / tw, h / th) : Math.min(w / tw, h / th)) : 0;
  const dw = k ? tw * k : w, dh = k ? th * k : h;
  ctx.save();
  ctx.translate(w / 2, h / 2);
  if (s.flip) ctx.scale(-1, 1);
  ctx.rotate((s.turn * Math.PI) / 180);
  const [pw, ph] = side ? [dh, dw] : [dw, dh];
  ctx.drawImage(bmp, sx, sy, sw, sh, -pw / 2, -ph / 2, pw, ph);
  ctx.restore();
  if (s.look) {
    const a = { ...ADJ0 };
    for (const [key, v] of Object.entries(LOOKS[s.look].a)) a[key as keyof typeof a] = ((v as number) * s.strength) / 100;
    canvas = adjust(canvas, a);
  }
  if (s.border || s.round) {
    const b = Math.round((Math.min(w, h) * s.border) / 100), n = makeCanvas(w + b * 2, h + b * 2);
    if (b) (n.ctx.fillStyle = s.borderColor), n.ctx.beginPath(), n.ctx.roundRect(0, 0, w + b * 2, h + b * 2, s.round ? (Math.min(w, h) * s.round) / 100 + b * 0.6 : 0), n.ctx.fill();
    n.ctx.save();
    n.ctx.beginPath();
    n.ctx.roundRect(b, b, w, h, (Math.min(w, h) * s.round) / 100);
    n.ctx.clip();
    n.ctx.drawImage(canvas, b, b);
    n.ctx.restore();
    ({ canvas } = n);
  } else if (s.mark.trim()) { const n = makeCanvas(w, h); n.ctx.drawImage(canvas, 0, 0); ({ canvas } = n); }
  if (s.mark.trim()) {
    const c = canvas.getContext("2d")!, W = canvas.width, H = canvas.height, px = Math.max(9, (Math.min(W, H) * s.markSize) / 100 * 1.3), m = px * 0.9;
    c.font = `600 ${px}px ${getComputedStyle(document.body).fontFamily}`;
    c.globalAlpha = s.markOpacity / 100;
    c.fillStyle = s.markColor;
    c.shadowColor = "rgb(0 0 0 / .45)";
    c.shadowBlur = px * 0.25;
    if (s.markPos === "tile") {
      c.textAlign = "center";
      c.translate(W / 2, H / 2);
      c.rotate(-Math.PI / 6);
      const gx = c.measureText(s.mark).width + px * 3, gy = px * 5, R = Math.hypot(W, H) / 2;
      for (let y = -R, i = 0; y < R; y += gy, i++) for (let x = -R - (i % 2) * gx / 2; x < R + gx; x += gx) c.fillText(s.mark, x, y);
    } else {
      const [v, z] = s.markPos;
      c.textAlign = z === "l" ? "left" : z === "r" ? "right" : "center";
      c.textBaseline = v === "t" ? "top" : v === "b" ? "alphabetic" : "middle";
      c.fillText(s.mark, z === "l" ? m : z === "r" ? W - m : W / 2, v === "t" ? m : v === "b" ? H - m : H / 2, W - 2 * m);
    }
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalAlpha = 1;
  }
  return canvas;
}
const nameOf = (s: Set0, f: File, i: number, ext: string) => (s.name || "{name}").replace(/\{name\}/g, baseName(f.name)).replace(/\{n\}/g, String(s.start + i).padStart(3, "0")).replace(/\{date\}/g, new Date().toISOString().slice(0, 10)).replace(/[\\/:*?"<>|]/g, "-") + "." + ext;
const Step = ({ t, open, children }: { t: string; open?: boolean; children: React.ReactNode }) => (
  <details open={open} className="group border-b border-line last:border-0">
    <summary className="flex cursor-pointer list-none items-center justify-between px-4 py-3 font-semibold [&::-webkit-details-marker]:hidden">{t}<span className="text-muted transition-transform group-open:rotate-45">+</span></summary>
    <div className="space-y-4 px-4 pb-4">{children}</div>
  </details>
);

export function BatchImages() {
  const [pics, setPics] = useState<Pic[]>([]);
  const [s, setAll] = usePersist<Set0>("batch-images", SET0);
  const [at, setAt] = useState(0);
  const view = useRef<HTMLCanvasElement>(null);
  const [dim, setDim] = useState("");
  const job = useJob();
  const set = (p: Partial<Set0>) => setAll({ ...s, ...p });
  const S = useMemo(() => ({ ...SET0, ...s }), [s]);
  const add = async (list: File[]) => {
    const ok: Pic[] = [];
    let bad = 0;
    for (const f of list) {
      try {
        const b = await loadBitmap(f);
        ok.push({ id: Math.random().toString(36).slice(2), f, url: URL.createObjectURL(f), w: b.width, h: b.height });
        b.close();
      } catch {
        bad++;
      }
    }
    setPics((p) => [...p, ...ok]);
    if (bad) toast.error(`${bad} file${bad > 1 ? "s" : ""} couldn't be opened as a picture`);
  };
  usePasteFiles((f) => void add(f));
  const cur = pics[Math.min(at, pics.length - 1)];
  useEffect(() => {
    if (!cur) return;
    let dead = false;
    const t = setTimeout(async () => {
      const b = await loadBitmap(cur.f), c = make(b, S);
      b.close();
      const v = view.current;
      if (dead || !v) return;
      const k = Math.min(1, 1100 / Math.max(c.width, c.height));
      v.width = Math.max(1, c.width * k);
      v.height = Math.max(1, c.height * k);
      const x = v.getContext("2d")!;
      x.imageSmoothingQuality = "high";
      x.drawImage(c, 0, 0, v.width, v.height);
      setDim(`${cur.w} × ${cur.h} becomes ${c.width} × ${c.height}`);
    }, 120);
    return () => { dead = true; clearTimeout(t); };
  }, [cur, S]);

  const go = () =>
    job.run(async (ctx) => {
      const { zipSync } = await import("fflate");
      const out: Record<string, Uint8Array> = {}, sizes: Record<string, number> = {};
      const ext = S.type.split("/")[1].replace("jpeg", "jpg");
      let last: Blob | null = null;
      for (let i = 0; i < pics.length; i++) {
        checkAbort(ctx.signal);
        ctx.progress(i / pics.length, `Picture ${i + 1} of ${pics.length}`);
        const b = await loadBitmap(pics[i].f);
        let c = make(b, S);
        b.close();
        if (S.type === "image/jpeg") { const f = makeCanvas(c.width, c.height); (f.ctx.fillStyle = "#fff"), f.ctx.fillRect(0, 0, c.width, c.height), f.ctx.drawImage(c, 0, 0); c = f.canvas; }
        last = S.limit ? await fitImage(c, S.type, { min: 0, max: S.kb * 1000 }, ctx.signal) : await encodeImage(c, S.type, S.type === "image/png" ? 1 : S.q / 100);
        let n = nameOf(S, pics[i].f, i, ext);
        for (let k = 2; out[n]; k++) n = nameOf(S, pics[i].f, i, ext).replace(/(\.\w+)$/, `-${k}$1`);
        out[n] = new Uint8Array(await last.arrayBuffer());
        sizes[pics[i].id] = last.size;
        await new Promise((r) => setTimeout(r));
      }
      setPics((p) => p.map((x) => ({ ...x, out: sizes[x.id] ?? x.out })));
      const names = Object.keys(out);
      if (names.length === 1) saveBlob(last!, names[0]);
      else saveBlob(new Blob([zipSync(out, { level: 0 }) as BlobPart], { type: "application/zip" }), "pictures.zip");
      toast.success(`${names.length} picture${names.length > 1 ? "s" : ""} ready`);
    });

  if (!pics.length)
    return (
      <OpenDrop accept="image/*,.heic,.heif" multiple title="Add your pictures" hint="Set it up once, and every picture gets the same crop, size, colours, text and format." onFiles={(f) => void add(f)}>
        <Button variant="soft" size="lg" onClick={async () => { const list = [samplePhoto(1600, 1067), samplePhoto(1067, 1600), samplePhoto(1400, 1400)]; add(await Promise.all(list.map(async (c, i) => new File([await canvasBlob(c, "image/jpeg", 0.95)], `holiday-${i + 1}.jpg`, { type: "image/jpeg" })))); }}>Try with samples</Button>
      </OpenDrop>
    );
  const total = pics.reduce((a, p) => a + p.f.size, 0), done = pics.every((p) => p.out) ? pics.reduce((a, p) => a + p.out!, 0) : 0;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_330px]">
      <div className="min-w-0 space-y-3">
        <div className="glass rounded-3xl p-4">
          <div className="grid h-[46vh] place-items-center overflow-hidden rounded-2xl bg-[repeating-conic-gradient(var(--surface)_0_25%,transparent_0_50%)] bg-[length:22px_22px]">
            <canvas ref={view} className="max-h-[46vh] max-w-full object-contain" aria-label="Preview of the result" />
          </div>
          <p className="tabular mt-3 text-center text-[13px] text-muted">{dim}</p>
        </div>
        <div className="glass rounded-3xl p-4">
          <div className="mb-3 flex items-center gap-2">
            <span className="font-semibold">{pics.length} picture{pics.length > 1 ? "s" : ""}</span>
            <span className="tabular text-sm text-muted">{formatBytes(total)}{done ? ` → ${formatBytes(done)}` : ""}</span>
            <span className="flex-1" />
            <FileButton size="sm" variant="soft" multiple accept="image/*,.heic,.heif" onFiles={(f) => void add(f)}><ImagePlus className="size-4" /> Add</FileButton>
            <Button size="sm" onClick={() => setPics([])} aria-label="Remove all"><Trash2 className="size-4" /></Button>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(104px,1fr))] gap-2.5">
            {pics.map((p, i) => (
              <div key={p.id} className="group relative">
                <button onClick={() => setAt(i)} aria-label={`Show ${p.f.name}`} className={cx("block w-full overflow-hidden rounded-xl border-2", cur === p ? "border-brand-500" : "border-transparent")}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="" className="aspect-square w-full object-cover" />
                </button>
                <button aria-label={`Remove ${p.f.name}`} onClick={() => (URL.revokeObjectURL(p.url), setPics(pics.filter((x) => x !== p)))} className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-lg bg-black/60 text-white"><X className="size-3.5" /></button>
                <div className="tabular mt-1 truncate text-center text-xs text-muted">{p.out ? formatBytes(p.out) : formatBytes(p.f.size)}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="glass self-start overflow-hidden rounded-3xl lg:sticky lg:top-4">
        <Step t="Size" open>
          <Chips value={S.size} onChange={(size) => set({ size })} options={[["keep", "Keep"], ["side", "Longest side"], ["percent", "Percent"], ["exact", "Exact"]]} />
          {S.size === "side" && <><NumberField label="Longest side" suffix="px" min={8} max={12000} value={S.side} onChange={(side) => set({ side })} /><Toggle label="Enlarge small pictures too" checked={S.up} onChange={(up) => set({ up })} /></>}
          {S.size === "percent" && <Range label="Scale" suffix="%" min={5} max={300} value={S.percent} onChange={(percent) => set({ percent })} />}
          {S.size === "exact" && <><div className="grid grid-cols-2 gap-2"><NumberField label="Width" min={1} max={12000} value={S.w} onChange={(w) => set({ w })} /><NumberField label="Height" min={1} max={12000} value={S.h} onChange={(h) => set({ h })} /></div><Chips value={S.fit} onChange={(fit) => set({ fit })} options={[["cover", "Fill"], ["contain", "Fit inside"], ["stretch", "Stretch"]]} /></>}
        </Step>
        <Step t="Crop and turn">
          <Chips value={S.crop} onChange={(crop) => set({ crop })} options={RATIO} />
          <Chips value={String(S.turn)} onChange={(t) => set({ turn: +t })} options={[["0", "0°"], ["90", "90°"], ["180", "180°"], ["270", "270°"]]} />
          <Toggle label="Mirror" checked={S.flip} onChange={(flip) => set({ flip })} />
        </Step>
        <Step t="Colours">
          <Chips value={String(S.look)} onChange={(l) => set({ look: +l })} options={LOOKS.map((l, i) => [String(i), l.name] as const)} />
          {S.look > 0 && <Range label="Strength" suffix="%" min={10} max={150} value={S.strength} onChange={(strength) => set({ strength })} />}
        </Step>
        <Step t="Watermark">
          <Input value={S.mark} onChange={(e) => set({ mark: e.target.value })} placeholder="© Your name" aria-label="Watermark text" />
          {S.mark && <><Select value={S.markPos} onChange={(markPos) => set({ markPos })}>{[["br", "Bottom right"], ["bl", "Bottom left"], ["bc", "Bottom middle"], ["tr", "Top right"], ["tl", "Top left"], ["mc", "Centre"], ["tile", "Repeat all over"]].map(([v, n]) => <option key={v} value={v}>{n}</option>)}</Select><Range label="Size" min={1} max={20} value={S.markSize} onChange={(markSize) => set({ markSize })} /><Range label="Opacity" suffix="%" min={5} max={100} value={S.markOpacity} onChange={(markOpacity) => set({ markOpacity })} /><Swatches label="Colour" value={S.markColor} onChange={(markColor) => set({ markColor })} /></>}
        </Step>
        <Step t="Border and corners">
          <Range label="Border" suffix="%" min={0} max={20} value={S.border} onChange={(border) => set({ border })} />
          <Range label="Round corners" suffix="%" min={0} max={50} value={S.round} onChange={(round) => set({ round })} />
          <Swatches label="Border colour" value={S.borderColor} onChange={(borderColor) => set({ borderColor })} />
        </Step>
        <Step t="Save as" open>
          <Chips value={S.type} onChange={(type) => set({ type })} options={[["image/jpeg", "JPG"], ["image/png", "PNG"], ["image/webp", "WebP"]]} />
          <Toggle label="Keep each file under a size" checked={S.limit} onChange={(limit) => set({ limit })} />
          {S.limit ? <NumberField label="Largest file" suffix="KB" min={5} value={S.kb} onChange={(kb) => set({ kb })} /> : S.type !== "image/png" && <Range label="Quality" suffix="%" min={20} max={100} value={S.q} onChange={(q) => set({ q })} />}
          <label className="block"><Label hint="{name} {n} {date}">File names</Label><Input value={S.name} onChange={(e) => set({ name: e.target.value })} /></label>
          <p className="truncate text-xs text-muted">First file: {nameOf(S, pics[0].f, 0, S.type.split("/")[1].replace("jpeg", "jpg"))}</p>
        </Step>
        <div className="p-4">
          {job.busy ? <Status s={job.busy} onCancel={job.cancel} /> : <Button variant="primary" size="lg" className="w-full" onClick={go}><Download className="size-4" /> Save {pics.length > 1 ? `all ${pics.length} pictures` : "picture"}</Button>}
          <button className="mt-3 w-full text-center text-[13px] text-muted hover:text-fg" onClick={() => setAll(SET0)}>Reset the settings</button>
        </div>
      </div>
    </div>
  );
}
