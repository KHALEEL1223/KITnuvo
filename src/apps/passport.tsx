"use client";

import { Download, ImagePlus, Loader2, Sparkles, Wand2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Button, Label, Range, Segmented, Select, Toggle } from "@/components/ui";
import { rgbaToBlob, runAI } from "@/lib/ai";
import { canvasBlob, downloadBlob, formatBytes, loadBitmap, makeCanvas } from "@/lib/helpers";
import { jpegInRange } from "@/tools/image";
import { Panel, Split } from "./kit";
import { takePending } from "@/lib/store";

const SIZES: Record<string, { label: string; wmm: number; hmm: number; headTop: number; head: number }> = {
  in: { label: "India passport / visa (35×45 mm)", wmm: 35, hmm: 45, headTop: 0.1, head: 0.72 },
  us: { label: "US passport / visa (2×2 in)", wmm: 51, hmm: 51, headTop: 0.12, head: 0.6 },
  uk: { label: "UK / Schengen (35×45 mm)", wmm: 35, hmm: 45, headTop: 0.1, head: 0.75 },
  ca: { label: "Canada (50×70 mm)", wmm: 50, hmm: 70, headTop: 0.12, head: 0.5 },
  stamp: { label: "Stamp size (20×25 mm)", wmm: 20, hmm: 25, headTop: 0.08, head: 0.7 },
};
const DPI = 300;
const px = (mm: number) => Math.round((mm / 25.4) * DPI);

export default function PassportPhoto() {
  const [src, setSrc] = useState<ImageBitmap | null>(null);
  const [cut, setCut] = useState<ImageBitmap | null>(null);
  const [busy, setBusy] = useState("");
  const [size, setSize] = useState("in");
  const [bg, setBg] = useState("#ffffff");
  const [useCut, setUseCut] = useState(true);
  const [zoom, setZoom] = useState(100);
  const [ox, setOx] = useState(0);
  const [oy, setOy] = useState(0);
  const [guide, setGuide] = useState(true);
  const [sheet, setSheet] = useState<"4x6" | "a4">("4x6");
  const preview = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const fileIn = useRef<HTMLInputElement>(null);
  const spec = SIZES[size];
  const W = px(spec.wmm),
    H = px(spec.hmm);

  const load = async (f: File | Blob) => {
    const b = await loadBitmap(f);
    setSrc(b);
    setCut(null);
    setZoom(100);
    setOx(0);
    setOy(0);
  };
  useEffect(() => {
    const p = takePending();
    if (p?.[0]?.kind === "file") load(p[0].blob);
  }, []);

  const removeBg = async () => {
    if (!src) return;
    setBusy("Starting AI…");
    try {
      const { canvas } = makeCanvas(src.width, src.height);
      canvas.getContext("2d")!.drawImage(src, 0, 0);
      const ac = new AbortController();
      const r = await runAI<{ data: Uint8ClampedArray; width: number; height: number }>("removebg", { blob: await canvasBlob(canvas), portrait: true }, { signal: ac.signal, progress: (p, s) => setBusy(`${s ?? "Working"} ${p < 1 ? Math.round(p * 100) + "%" : ""}`) });
      const bmp = await loadBitmap(await rgbaToBlob(r));
      setCut(bmp);
      autoFrame(r);
      toast.success("Background removed");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy("");
    }
  };

  // Use the subject mask to place the head per the size's guide.
  const autoFrame = (r: { data: Uint8ClampedArray; width: number; height: number }) => {
    const { data, width, height } = r;
    let top = -1;
    const cols: number[] = [];
    for (let y = 0; y < height && top < 0; y++) for (let x = 0; x < width; x++) if (data[(y * width + x) * 4 + 3] > 128) { top = y; break; }
    if (top < 0) return;
    // Estimate head width from the mask a little below the crown.
    const probe = Math.min(height - 1, top + Math.round(height * 0.08));
    for (let x = 0; x < width; x++) if (data[(probe * width + x) * 4 + 3] > 128) cols.push(x);
    const cx = cols.length ? (cols[0] + cols[cols.length - 1]) / 2 : width / 2;
    const headW = cols.length ? cols[cols.length - 1] - cols[0] : width * 0.3;
    const headH = headW * 1.35; // crown to chin
    const scaleToFit = (spec.head * H) / headH; // source px → output px
    const base = Math.max(W / width, H / height);
    setZoom(Math.round((scaleToFit / base) * 100));
    const s = scaleToFit;
    // Offsets are relative to the centred image.
    setOx(Math.round(W / 2 - (cx * s + (W - width * s) / 2)));
    setOy(Math.round(spec.headTop * H - (top * s + (H - height * s) / 2)));
  };

  const render = (target: HTMLCanvasElement, w: number, h: number, withGuide: boolean) => {
    const img = useCut && cut ? cut : src;
    const ctx = target.getContext("2d")!;
    target.width = w;
    target.height = h;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    if (!img) return;
    const k = w / W;
    const s = Math.max(W / img.width, H / img.height) * (zoom / 100) * k;
    const dw = img.width * s,
      dh = img.height * s;
    ctx.drawImage(img, (w - dw) / 2 + ox * k, (h - dh) / 2 + oy * k, dw, dh);
    if (withGuide) {
      ctx.strokeStyle = "rgba(124,92,255,0.9)";
      ctx.setLineDash([6, 5]);
      ctx.lineWidth = 2;
      const hh = spec.head * h;
      ctx.beginPath();
      ctx.ellipse(w / 2, spec.headTop * h + hh / 2, hh * 0.37, hh / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  };

  useEffect(() => {
    if (preview.current) render(preview.current, 420, Math.round((420 * H) / W), guide);
  });

  const exportOne = async () => {
    const { canvas } = makeCanvas(W, H);
    render(canvas, W, H, false);
    const b = await jpegInRange(canvas, 10, 240);
    downloadBlob(b, `passport-${size}.jpg`);
    toast.success(`Saved ${W}×${H} px, ${formatBytes(b.size)}`);
  };
  const exportSheet = async () => {
    const [SW, SH] = sheet === "4x6" ? [px(152.4), px(101.6)] : [px(210), px(297)];
    const { canvas, ctx } = makeCanvas(SW, SH);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, SW, SH);
    const one = makeCanvas(W, H).canvas;
    render(one, W, H, false);
    const gap = px(3);
    const cols = Math.floor((SW - gap) / (W + gap)),
      rows = Math.floor((SH - gap) / (H + gap));
    const x0 = (SW - cols * (W + gap) + gap) / 2,
      y0 = (SH - rows * (H + gap) + gap) / 2;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const x = x0 + c * (W + gap),
          y = y0 + r * (H + gap);
        ctx.drawImage(one, x, y);
        ctx.strokeStyle = "#ddd";
        ctx.strokeRect(x - 0.5, y - 0.5, W + 1, H + 1);
      }
    downloadBlob(await canvasBlob(canvas, "image/jpeg", 0.95), `passport-sheet-${sheet}-${rows * cols}.jpg`);
    toast.success(`${rows * cols} photos on a ${sheet === "4x6" ? "4×6 in" : "A4"} sheet`);
  };

  return (
    <Split
      left={
        <>
          <input ref={fileIn} type="file" accept="image/*" capture="user" hidden onChange={(e) => e.target.files?.[0] && load(e.target.files[0])} />
          <Button variant={src ? "soft" : "primary"} className="w-full" onClick={() => fileIn.current?.click()}>
            <ImagePlus className="size-4" /> {src ? "Change photo" : "Choose a photo"}
          </Button>
          <div>
            <Label>Photo size</Label>
            <Select value={size} onChange={setSize}>
              {Object.entries(SIZES).map(([k, v]) => (
                <option key={k} value={k}>
                  {v.label}
                </option>
              ))}
            </Select>
          </div>
          <Button variant="soft" className="w-full" disabled={!src || !!busy} onClick={removeBg}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Wand2 className="size-4" />} {busy || (cut ? "Re-run AI background removal" : "Remove background with AI")}
          </Button>
          {cut && <Toggle label="Use AI cut-out" checked={useCut} onChange={setUseCut} />}
          <div>
            <Label>Background</Label>
            <div className="flex gap-2">
              {["#ffffff", "#eef3ff", "#dbeafe", "#f1f5f9", "#fee2e2"].map((c) => (
                <button key={c} aria-label={`Background ${c}`} onClick={() => setBg(c)} className={`size-9 rounded-xl border-2 transition ${bg === c ? "border-brand-500 scale-110" : "border-line"}`} style={{ background: c }} />
              ))}
              <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="size-9 cursor-pointer rounded-xl border border-line" aria-label="Custom background" />
            </div>
          </div>
          <Range label="Zoom" value={zoom} min={40} max={400} suffix="%" onChange={setZoom} />
          <Toggle label="Show head guide" checked={guide} onChange={setGuide} />
          <p className="text-xs text-muted">Drag the photo to position it. Fit the face inside the dashed oval.</p>
        </>
      }
      right={
        <>
          <Panel title="Preview" action={src && <span className="tabular text-xs text-muted">{W}×{H} px · 300 dpi</span>}>
            {src ? (
              <div className="flex justify-center">
                <canvas
                  ref={preview}
                  className="max-w-full cursor-grab touch-none rounded-xl shadow-lg active:cursor-grabbing"
                  style={{ width: 300 }}
                  onPointerDown={(e) => {
                    (e.target as HTMLElement).setPointerCapture(e.pointerId);
                    drag.current = { x: e.clientX, y: e.clientY, ox, oy };
                  }}
                  onPointerMove={(e) => {
                    if (!drag.current) return;
                    const k = W / 300;
                    setOx(drag.current.ox + (e.clientX - drag.current.x) * k);
                    setOy(drag.current.oy + (e.clientY - drag.current.y) * k);
                  }}
                  onPointerUp={() => (drag.current = null)}
                  onWheel={(e) => setZoom((z) => Math.max(40, Math.min(400, z - Math.sign(e.deltaY) * 4)))}
                />
              </div>
            ) : (
              <button onClick={() => fileIn.current?.click()} className="flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-line py-16 text-muted transition hover:border-brand-400 hover:text-fg">
                <Sparkles className="size-8 text-brand-500" />
                <span className="text-sm">Pick a front-facing photo with good light. The AI removes the background for you.</span>
              </button>
            )}
          </Panel>
          {src && (
            <Panel title="Download">
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" onClick={exportOne}>
                  <Download className="size-4" /> Single photo (JPG)
                </Button>
                <Segmented value={sheet} onChange={setSheet} options={[{ value: "4x6", label: "4×6 in" }, { value: "a4", label: "A4" }]} />
                <Button variant="soft" onClick={exportSheet}>
                  <Download className="size-4" /> Print sheet
                </Button>
              </div>
              <p className="mt-3 text-xs text-muted">Print the sheet at a studio or at home at 100% scale (no “fit to page”).</p>
            </Panel>
          )}
        </>
      }
    />
  );
}
