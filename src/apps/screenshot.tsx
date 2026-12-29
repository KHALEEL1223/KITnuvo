"use client";

import { ArrowUpRight, EyeOff, Image as Img, ImagePlus, Images, Palette, Pencil, Save, ScreenShare, Type } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Chips, EditorShell, ExportPanel, FileButton, ObjPanel, OpenDrop, Swatches, tweak, usePasteFiles, type Tab } from "@/components/editor";
import { Stage, useHistory, type StageTool } from "@/components/stage";
import { Button, Input, Label, Range, Toggle, cx } from "@/components/ui";
import { baseName, drawTo, loadBitmap, makeCanvas } from "@/lib/helpers";
import { drawFramed, frameBox, FRAMES, MESH, paintBack, type Back, type FrameKind } from "@/lib/mock";
import { box, drawObj, readyFonts, realFont, type Obj } from "@/lib/paint";

type S = { img: HTMLCanvasElement; frame: FrameKind; dark: boolean; title: string; back: Back; pad: number; radius: number; shadow: number; ratio: string; tilt: number; objs: Obj[] };
const RATIOS: [string, string][] = [["auto", "Auto"], ["16:9", "16:9"], ["4:3", "4:3"], ["1:1", "Square"], ["4:5", "4:5"], ["9:16", "Story"], ["1200:630", "Link preview"]];

function layout(s: S) {
  const w = s.img.width, h = s.img.height, f = frameBox(s.frame, w, h);
  const extra = s.frame === "laptop" ? { x: (w + f.l + f.r) * 0.08, b: 26 * f.u } : { x: 0, b: 0 };
  const W = w + f.l + f.r + extra.x * 2, H = h + f.t + f.b + extra.b;
  const a = (Math.abs(s.tilt) * Math.PI) / 180;
  const bw = W * Math.cos(a) + H * Math.sin(a), bh = W * Math.sin(a) + H * Math.cos(a);
  const p = (Math.max(bw, bh) * s.pad) / 100;
  let dw = bw + p * 2, dh = bh + p * 2;
  if (s.ratio !== "auto") {
    const [x, y] = s.ratio.split(":").map(Number);
    if (dw / dh > x / y) dh = (dw * y) / x;
    else dw = (dh * x) / y;
  }
  return { dw: Math.round(dw), dh: Math.round(dh), W, H, ex: extra.x, base: Math.min(w, h) };
}

function paintShot(c: CanvasRenderingContext2D, s: S) {
  const L = layout(s);
  paintBack(c, s.back, L.dw, L.dh, s.img);
  c.save();
  c.translate(L.dw / 2, L.dh / 2);
  c.rotate((s.tilt * Math.PI) / 180);
  drawFramed(c, s.img, s.frame, -L.W / 2 + L.ex, -L.H / 2, s.img.width, s.img.height, s.shadow / 100, { dark: s.dark, title: s.title, radius: (L.base * s.radius) / 100 });
  c.restore();
}

/** A small made-up dashboard, for trying the tool without a screenshot. */
function sampleShot(phone: boolean): HTMLCanvasElement {
  const w = phone ? 780 : 1440, h = phone ? 1688 : 900;
  const { canvas, ctx: c } = makeCanvas(w, h);
  const f = (n: number, b = 600) => (c.font = `${b} ${n}px ${realFont("Geist, sans-serif")}`);
  const R = (x: number, y: number, a: number, b: number, r: number, col: string) => (box(c, x, y, a, b, r), (c.fillStyle = col), c.fill());
  c.fillStyle = "#f6f8f5";
  c.fillRect(0, 0, w, h);
  const x0 = phone ? 44 : 280, W = w - x0 - (phone ? 44 : 48);
  if (!phone) {
    R(0, 0, 232, h, 0, "#1d3a2e");
    R(28, 30, 38, 38, 10, "#8fd0a0");
    for (let i = 0; i < 7; i++) R(28, 112 + i * 46, 120 + ((i * 37) % 50), 12, 6, i ? "#ffffff44" : "#ffffffcc");
  }
  let y = phone ? 150 : 60;
  c.fillStyle = "#14241c";
  f(phone ? 54 : 36, 700);
  c.fillText("Good morning, Asha", x0, y + 30);
  y += 80;
  const n = phone ? 2 : 4, g = 22, cw = (W - g * (n - 1)) / n;
  [["Orders", "1,284"], ["Revenue", "₹3.2 L"], ["Visitors", "18.4 k"], ["Rating", "4.8"]].forEach(([a, b], i) => {
    const X = x0 + (i % n) * (cw + g), Y = y + Math.floor(i / n) * 170;
    R(X, Y, cw, 148, 18, "#fff");
    c.fillStyle = "#6b7a71";
    f(22, 500);
    c.fillText(a, X + 24, Y + 46);
    c.fillStyle = "#14241c";
    f(38, 700);
    c.fillText(b, X + 24, Y + 106);
  });
  y += Math.ceil(4 / n) * 170 + 6;
  const ch = h - y - 48;
  R(x0, y, W, ch, 22, "#fff");
  const v = [30, 44, 38, 56, 50, 71, 64, 82, 76, 94, 88, 100], m = phone ? 7 : 12;
  for (let i = 0; i < m; i++) R(x0 + 36 + (i * (W - 72)) / m, y + ch - 40 - ((ch - 100) * v[i]) / 100, ((W - 72) / m) * 0.6, ((ch - 100) * v[i]) / 100, 8, i === m - 1 ? "#2f9e5b" : "#b9dcc3");
  return canvas;
}

const TABS: Tab[] = [
  { id: "frame", name: "Frame", icon: ScreenShare },
  { id: "back", name: "Backdrop", icon: Palette },
  { id: "arrow", name: "Point", icon: ArrowUpRight },
  { id: "text", name: "Text", icon: Type },
  { id: "draw", name: "Draw", icon: Pencil },
  { id: "hide", name: "Hide", icon: EyeOff },
  { id: "save", name: "Save", icon: Save },
];
const FIRST: Record<string, StageTool> = { arrow: "arrow", draw: "draw", hide: "blur" };
const MODES: Record<string, [StageTool, string][]> = {
  arrow: [["arrow", "Arrow"], ["step", "Number"], ["rect", "Box"], ["ellipse", "Circle"], ["select", "Move"]],
  draw: [["draw", "Pen"], ["mark", "Highlighter"], ["select", "Move"]],
  hide: [["blur", "Blur"], ["pixel", "Pixelate"], ["cover", "Solid block"], ["select", "Move"]],
};

function MeshDot({ name, on, onClick }: { name: string; on: boolean; onClick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => paintBack(ref.current!.getContext("2d")!, { k: "mesh", v: name }, 96, 64), [name]);
  return (
    <button title={name} aria-label={`Backdrop ${name}`} aria-pressed={on} onClick={onClick} className={cx("overflow-hidden rounded-xl border-2", on ? "border-brand-500" : "border-transparent")}>
      <canvas ref={ref} width={96} height={64} className="block w-full rounded-[9px]" />
    </button>
  );
}

function Studio({ frame = "mac", name = "screenshot" }: { frame?: FrameKind; name?: string }) {
  const hist = useHistory<S | null>(null);
  const [file, setFile] = useState("screenshot");
  const [tab, setTab] = useState("frame");
  const [tool, setTool] = useState<StageTool>("select");
  const [sel, setSel] = useState<string | null>(null);
  const [style, setStyle] = useState<Record<string, Partial<Obj>>>({});
  const s = hist.now;

  const start = (img: HTMLCanvasElement) => {
    const tall = img.height > img.width * 1.3;
    const f = frame === "mac" && tall ? "phone" : frame;
    hist.set((o) => (o ? { ...o, img } : { img, frame: f, dark: f === "phone" || f === "laptop", title: f === "browser" ? "yourwebsite.com" : "", back: { k: "mesh", v: "Meadow" }, pad: 8, radius: 2, shadow: 55, ratio: "auto", tilt: 0, objs: [] }));
  };
  const load = async (fs: File[]) => {
    const f = fs.find((x) => x.type.startsWith("image/"));
    if (!f) return void toast.error("That isn't a picture.");
    try {
      const b = await loadBitmap(f), k = Math.min(1, 4096 / Math.max(b.width, b.height));
      setFile(baseName(f.name) || "screenshot");
      start(drawTo(b, b.width * k, b.height * k).canvas);
    } catch {
      toast.error("This picture couldn't be opened.");
    }
  };
  const latest = useRef(load);
  latest.current = load;
  usePasteFiles((f) => s && void latest.current(f));
  const grab = async () => {
    try {
      const st = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const v = document.createElement("video");
      v.srcObject = st;
      await v.play();
      await new Promise((r) => setTimeout(r, 350));
      const { canvas, ctx } = makeCanvas(v.videoWidth, v.videoHeight);
      ctx.drawImage(v, 0, 0);
      st.getTracks().forEach((t) => t.stop());
      start(canvas);
    } catch {
      toast.error("Screen capture was cancelled or isn't available here.");
    }
  };
  const up = (p: Partial<S>, tag?: string) => hist.set((x) => x && { ...x, ...p }, tag);
  const go = (t: string) => (setTab(t), setSel(null), setTool(FIRST[t] ?? "select"));

  const L = s ? layout(s) : { dw: 1, dh: 1, base: 1, W: 1, H: 1, ex: 0 };
  const base = L.base;
  const kind = tool === "select" ? undefined : tool;
  const cur = s?.objs.find((o) => o.id === sel);
  const defaults = useMemo<Partial<Obj>>(() => {
    const k = kind ?? "text";
    const def: Partial<Record<string, Partial<Obj>>> = {
      text: { color: "#ffffff", size: Math.round(base * 0.07), bold: true, font: "Geist, sans-serif", bg: "#e5484d" }, mark: { color: "#fff27a", sw: Math.round(base * 0.04) },
      blur: { sw: Math.round(base * 0.025) }, pixel: { sw: Math.round(base * 0.025) }, cover: { color: "#111827" }, rect: { fill: "none", radius: Math.round(base * 0.015) }, ellipse: { fill: "none" },
    };
    return { color: "#e5484d", sw: Math.max(3, Math.round(base * 0.009)), ...def[k], ...style[k] };
  }, [kind, base, style]);
  const render = async (k: number) => {
    await readyFonts(s!.objs);
    const { canvas, ctx } = makeCanvas(L.dw * k, L.dh * k);
    ctx.scale(k, k);
    paintShot(ctx, s!);
    for (const o of s!.objs) drawObj(ctx, o);
    return canvas;
  };
  // Titles use the site font; repaint once it is ready.
  const [ready, setReady] = useState(0);
  useEffect(() => void document.fonts.ready.then(() => setReady(1)), []);

  if (!s)
    return (
      <OpenDrop accept="image/*" title={frame === "phone" ? "Add your app screenshot" : "Add a screenshot"} hint="Paste it with Ctrl+V, drop it here, or capture your screen. You'll get a polished picture in seconds." onFiles={load} icon={ScreenShare}>
        <Button variant="soft" size="lg" onClick={grab} className="max-sm:hidden">
          <ScreenShare className="size-4" /> Capture screen
        </Button>
        <Button variant="soft" size="lg" onClick={() => start(sampleShot(frame === "phone"))}>
          <Images className="size-4" /> Try a sample
        </Button>
      </OpenDrop>
    );

  const panel = () => {
    if (cur && tab !== "save")
      return (
        <>
          <h3 className="font-display font-semibold">{cur.k === "text" ? "Text" : "Selected item"}</h3>
          <ObjPanel o={cur} base={base} set={(p, tag) => hist.set((x) => x && { ...x, objs: x.objs.map((o) => (o.id === cur.id ? tweak(o, p) : o)) }, tag && tag + cur.id)} />
        </>
      );
    if (tab === "frame")
      return (
        <>
          <div>
            <Label>Around it</Label>
            <Chips value={s.frame} onChange={(f) => up({ frame: f, ...(f === "browser" && !s.title ? { title: "yourwebsite.com" } : {}) })} options={FRAMES} />
          </div>
          {["mac", "browser", "windows"].includes(s.frame) && (
            <label className="block">
              <Label>{s.frame === "browser" ? "Web address" : "Window title"}</Label>
              <Input value={s.title} onChange={(e) => up({ title: e.target.value }, "title")} />
            </label>
          )}
          {s.frame !== "none" && <Toggle label="Dark frame" checked={s.dark} onChange={(dark) => up({ dark })} />}
          {["none", "mac", "browser"].includes(s.frame) && <Range label="Round corners" value={s.radius} min={0} max={12} step={0.5} onChange={(radius) => up({ radius }, "radius")} />}
          <Range label="Shadow" value={s.shadow} min={0} max={100} onChange={(shadow) => up({ shadow }, "shadow")} />
          <Range label="Tilt" value={s.tilt} min={-20} max={20} step={0.5} suffix="°" onChange={(tilt) => up({ tilt }, "tilt")} />
        </>
      );
    if (tab === "back")
      return (
        <>
          <div className="grid grid-cols-4 gap-1.5">
            {MESH.map((m) => (
              <MeshDot key={m.name} name={m.name} on={s.back.k === "mesh" && s.back.v === m.name} onClick={() => up({ back: { k: "mesh", v: m.name } })} />
            ))}
          </div>
          <Swatches label="One colour" none value={s.back.k === "color" ? s.back.v : s.back.k === "none" ? "none" : ""} onChange={(v) => up({ back: v === "none" ? { k: "none", v } : { k: "color", v } }, "bcol")} />
          <div className="grid grid-cols-2 gap-2">
            <Button size="sm" variant="soft" onClick={() => up({ back: { k: "blur", v: "" } })}>
              <Img className="size-4" /> Blurred copy
            </Button>
            <FileButton size="sm" variant="soft" accept="image/*" onFiles={async (f) => { const b = await loadBitmap(f[0]); const k = Math.min(1, 2400 / Math.max(b.width, b.height)); up({ back: { k: "image", v: "", img: drawTo(b, b.width * k, b.height * k).canvas } }); }}>
              <ImagePlus className="size-4" /> My picture
            </FileButton>
          </div>
          <Range label="Space around" value={s.pad} min={0} max={30} suffix="%" onChange={(pad) => up({ pad }, "pad")} />
          <div>
            <Label>Picture shape</Label>
            <Chips value={s.ratio} onChange={(ratio) => up({ ratio })} options={RATIOS} />
          </div>
        </>
      );
    if (tab === "save") return <ExportPanel w={L.dw} h={L.dh} name={`${file}-${name}`} render={render} />;
    if (tab === "text")
      return (
        <>
          <Button variant="primary" className="w-full" onClick={() => setTool("text")}>
            <Type className="size-4" /> {tool === "text" ? "Now click on the picture" : "Add text"}
          </Button>
          <p className="text-sm text-muted">Double-click any text to change it.</p>
        </>
      );
    const modes = MODES[tab];
    return (
      <>
        <Chips value={tool} onChange={(t) => (setTool(t), setSel(null))} options={modes} />
        {tab === "hide" && <p className="text-sm text-muted">Drag over emails, names or keys. Use a solid block for passwords.</p>}
        {kind && <ObjPanel o={{ k: kind, ...defaults }} base={base} set={(p) => setStyle((x) => ({ ...x, [kind]: { ...x[kind], ...p } }))} />}
      </>
    );
  };

  return (
    <EditorShell
      tabs={TABS}
      tab={tab}
      onTab={go}
      hist={hist}
      panel={panel()}
      bar={
        <>
          <span className="tabular hidden text-xs text-muted sm:inline">
            {L.dw} × {L.dh}
          </span>
          <FileButton size="sm" variant="soft" accept="image/*" onFiles={load}>
            <ImagePlus className="size-4" /> Swap picture
          </FileButton>
          <Button size="sm" variant="primary" onClick={() => go("save")}>
            <Save className="size-4" /> Save
          </Button>
        </>
      }
    >
      <Stage w={L.dw} h={L.dh} rev={hist.now === null ? 0 : key(s) + ready} paint={(c) => paintShot(c, s)} checker maxH="66vh" objs={s.objs} onObjs={(f, tag) => hist.set((x) => x && { ...x, objs: f(x.objs) }, tag)} onSeal={hist.seal} sel={sel} onSel={setSel} tool={tool} onTool={setTool} style={defaults} />
    </EditorShell>
  );
}
const ids = new WeakMap<object, number>();
let nid = 0;
const idOf = (o?: object) => (o ? (ids.get(o) ?? (ids.set(o, ++nid), nid)) : 0);
const key = (s: S) => JSON.stringify([idOf(s.img), s.frame, s.dark, s.title, s.back.k, s.back.v, idOf(s.back.img), s.pad, s.radius, s.shadow, s.ratio, s.tilt]);

export const ScreenshotStudio = () => <Studio name="polished" />;
export const BrowserMockup = () => <Studio frame="browser" name="browser" />;
export const MacFrame = () => <Studio frame="mac" name="mac" />;
export const WindowsFrame = () => <Studio frame="windows" name="windows" />;
export const PhoneMockup = () => <Studio frame="phone" name="phone" />;
export const LaptopMockup = () => <Studio frame="laptop" name="laptop" />;
