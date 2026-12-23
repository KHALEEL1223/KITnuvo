"use client";

import { CircleUserRound, ImagePlus, Images, LayoutTemplate, Palette, Pencil, Save, Scissors, Shapes, SmilePlus, Type } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chips, EditorShell, ExportPanel, FileButton, ObjPanel, OpenDrop, samplePhoto, Swatches, tweak, useJob, usePasteFiles, type Tab } from "@/components/editor";
import { Stage, useHistory, type StageTool } from "@/components/stage";
import { Button, Label, Range, Select, cx } from "@/components/ui";
import { runAI, rgbaToBlob } from "@/lib/ai";
import { baseName, canvasBlob, drawTo, loadBitmap, makeCanvas } from "@/lib/helpers";
import { MESH, paintBack, type Back } from "@/lib/mock";
import { drawObj, fitText, readyFonts, type Obj } from "@/lib/paint";

const uid = () => Math.random().toString(36).slice(2, 9);
export const SIZES: [string, string, number, number][] = [
  ["ig", "Instagram post", 1080, 1080], ["ig45", "Instagram portrait", 1080, 1350], ["story", "Story / Reel / Status", 1080, 1920], ["yt", "YouTube thumbnail", 1280, 720], ["og", "Link preview (Open Graph)", 1200, 630],
  ["li", "LinkedIn post", 1200, 1200], ["x", "X post", 1600, 900], ["fb", "Facebook post", 1200, 1500], ["pin", "Pinterest pin", 1000, 1500], ["poster", "A4 poster", 1240, 1754], ["banner", "Wide banner", 1584, 396],
];

type D = { w: number; h: number; back: Back; objs: Obj[] };
/** Templates are written in shares of the canvas, so each works at every size. */
type T = Partial<Omit<Obj, "k">> & { k: Obj["k"]; X: number; Y: number; W: number; H?: number; S?: number };
const serif = "'Instrument Serif', serif", fun = "Fredoka, sans-serif", geist = "Geist, sans-serif", hand = "Caveat, cursive", future = "Audiowide, sans-serif";
const TPL: { name: string; back: Back; o: T[] }[] = [
  { name: "Announcement", back: { k: "mesh", v: "Meadow" }, o: [
    { k: "text", X: 0.08, Y: 0.1, W: 0.5, S: 0.034, text: "COLLEGE NEWS", font: geist, bold: true, color: "#14382a", ls: 0.14 },
    { k: "text", X: 0.08, Y: 0.3, W: 0.84, S: 0.135, text: "Tech fest\nstarts Friday", font: fun, bold: true, color: "#0f2a20", lh: 1.02 },
    { k: "text", X: 0.08, Y: 0.68, W: 0.7, S: 0.046, text: "Three days of talks, builds and music. Entry is free for students.", font: geist, color: "#14382a", lh: 1.35 },
    { k: "text", X: 0.08, Y: 0.86, W: 0.42, S: 0.04, text: "Save your seat", font: geist, bold: true, color: "#ffffff", bg: "#0f2a20", align: "center" } ] },
  { name: "Quote", back: { k: "mesh", v: "Sand" }, o: [
    { k: "text", X: 0.09, Y: 0.06, W: 0.3, S: 0.34, text: "“", font: serif, color: "#c1683c", lh: 1 },
    { k: "text", X: 0.1, Y: 0.32, W: 0.8, S: 0.088, text: "Small steps every day beat one big push on Sunday.", font: serif, color: "#33241a", lh: 1.12 },
    { k: "text", X: 0.1, Y: 0.83, W: 0.7, S: 0.038, text: "Asha Menon, runner", font: geist, bold: true, color: "#8a5a37" } ] },
  { name: "Sale", back: { k: "color", v: "#f5c400" }, o: [
    { k: "star", X: 0.6, Y: -0.08, W: 0.5, H: 0.5, color: "none", fill: "#e5484d", r: 14, sw: 0 },
    { k: "text", X: 0.07, Y: 0.1, W: 0.5, S: 0.05, text: "THIS WEEKEND", font: geist, bold: true, color: "#1a1a1a" },
    { k: "text", X: 0.06, Y: 0.36, W: 0.9, S: 0.3, text: "50%", font: "Impact, 'Arial Narrow Bold', sans-serif", color: "#111111", lh: 1 },
    { k: "text", X: 0.07, Y: 0.7, W: 0.8, S: 0.08, text: "off everything in store", font: fun, bold: true, color: "#1a1a1a" } ] },
  { name: "Video cover", back: { k: "mesh", v: "Ember" }, o: [
    { k: "text", X: 0.05, Y: 0.16, W: 0.9, S: 0.2, text: "I built this\nin 7 days", font: geist, bold: true, color: "#ffffff", outline: "#1a0709", lh: 1.05 },
    { k: "text", X: 0.05, Y: 0.76, W: 0.5, S: 0.075, text: "No budget", font: geist, bold: true, color: "#111111", bg: "#f5c400", align: "center", r: -3 } ] },
  { name: "Blog title", back: { k: "mesh", v: "Forest" }, o: [
    { k: "text", X: 0.07, Y: 0.12, W: 0.7, S: 0.045, text: "yourwebsite.com", font: geist, color: "#cfe3c4" },
    { k: "text", X: 0.07, Y: 0.34, W: 0.84, S: 0.125, text: "How we cut our page size in half", font: fun, bold: true, color: "#ffffff", lh: 1.08 },
    { k: "line", X: 0.07, Y: 0.81, W: 0.16, H: 0.001, color: "#c9d98a", sw: 8 },
    { k: "text", X: 0.07, Y: 0.86, W: 0.8, S: 0.045, text: "Khaleel · 6 min read", font: geist, color: "#cfe3c4" } ] },
  { name: "Birthday", back: { k: "mesh", v: "Berry" }, o: [
    { k: "emoji", X: 0.36, Y: 0.1, W: 0.28, H: 0.28, text: "🎂" },
    { k: "text", X: 0.05, Y: 0.44, W: 0.9, S: 0.2, text: "Happy Birthday", font: hand, bold: true, color: "#ffffff", align: "center", lh: 0.95, shadow: true },
    { k: "text", X: 0.1, Y: 0.84, W: 0.8, S: 0.05, text: "Wishing you a brilliant year, Rahul!", font: geist, color: "#ffffff", align: "center" } ] },
  { name: "Event", back: { k: "mesh", v: "Night" }, o: [
    { k: "text", X: 0.08, Y: 0.1, W: 0.84, S: 0.13, text: "CODE NIGHT", font: future, color: "#ffffff", lh: 1.1 },
    { k: "text", X: 0.08, Y: 0.5, W: 0.4, S: 0.16, text: "24", font: future, color: "#ffb35c" },
    { k: "text", X: 0.4, Y: 0.52, W: 0.5, S: 0.05, text: "January, 6 pm\nMain auditorium", font: geist, color: "#dfe4ff", lh: 1.4 },
    { k: "text", X: 0.08, Y: 0.83, W: 0.84, S: 0.045, text: "Bring a laptop. Pizza is on us.", font: geist, color: "#aab4e6" } ] },
  { name: "Hiring", back: { k: "color", v: "#ffffff" }, o: [
    { k: "rect", X: 0, Y: 0, W: 1, H: 0.34, color: "none", fill: "#1f7a5c", sw: 0 },
    { k: "text", X: 0.08, Y: 0.1, W: 0.84, S: 0.13, text: "We're hiring", font: fun, bold: true, color: "#ffffff" },
    { k: "text", X: 0.08, Y: 0.42, W: 0.84, S: 0.07, text: "Frontend developer", font: geist, bold: true, color: "#14241c" },
    { k: "text", X: 0.08, Y: 0.55, W: 0.84, S: 0.044, text: "Chennai or remote\nReact and good taste\nFreshers welcome", font: geist, color: "#46554d", lh: 1.55 },
    { k: "text", X: 0.08, Y: 0.86, W: 0.6, S: 0.042, text: "jobs@yourcompany.com", font: geist, bold: true, color: "#1f7a5c" } ] },
  { name: "Empty", back: { k: "mesh", v: "Mint" }, o: [] },
];
const build = (t: (typeof TPL)[number], w: number, h: number): D => {
  // Wide canvases use a smaller type size so headings still fit.
  const u = Math.min(w, h) * (h / w > 1.5 ? 1.05 : w / h > 1.5 ? 1.12 : 1);
  const objs = t.o.map(({ X, Y, W, H, S, ...o }) => fitText({ id: uid(), x: X * w, y: Y * h, w: W * w, h: (H ?? 0.1) * (o.k === "emoji" || o.k === "star" ? w : h), ...(S ? { size: Math.round(S * u) } : {}), ...o, ...(o.k === "line" ? { pts: [[0, 0], [1, 1]] as [number, number][] } : {}) }));
  // Push text down when the box above it grew.
  const flow = objs.filter((o) => o.k === "text").sort((a, b) => a.y - b.y);
  flow.forEach((o, i) => {
    for (const p of flow.slice(0, i)) if (p.x < o.x + o.w && o.x < p.x + p.w && p.text !== "“" && o.y < p.y + p.h) o.y = p.y + p.h + u * 0.015;
  });
  const over = Math.max(0, ...flow.map((o) => o.y + o.h)) / (h * 0.97);
  if (over > 1) for (const o of objs) if (o.k === "text") Object.assign(o, fitText({ ...o, y: o.y / over, size: Math.round((o.size ?? 40) / over) }));
  return { w, h, back: t.back, objs };
};

function Thumb({ t, w, h, onClick }: { t: (typeof TPL)[number]; w: number; h: number; onClick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const d = build(t, w, h);
    void readyFonts(d.objs).then(() => {
      const c = ref.current?.getContext("2d");
      if (!c) return;
      c.setTransform(1, 0, 0, 1, 0, 0);
      c.scale(ref.current!.width / w, ref.current!.height / h);
      paintBack(c, d.back, w, h);
      const f = build(t, w, h); // measured again with the real fonts
      for (const o of f.objs) drawObj(c, o);
    });
  }, [t, w, h]);
  const k = 260 / w;
  return (
    <button onClick={onClick} className="group text-left" aria-label={`Use the ${t.name} design`}>
      <canvas ref={ref} width={260} height={Math.round(h * k)} className="w-full rounded-xl border border-line transition-transform group-hover:-translate-y-0.5" />
      <span className="mt-1 block text-[12px] font-medium text-muted">{t.name}</span>
    </button>
  );
}

const TABS: Tab[] = [
  { id: "design", name: "Designs", icon: LayoutTemplate },
  { id: "back", name: "Backdrop", icon: Palette },
  { id: "text", name: "Text", icon: Type },
  { id: "photo", name: "Photos", icon: ImagePlus },
  { id: "shape", name: "Shapes", icon: Shapes },
  { id: "sticker", name: "Stickers", icon: SmilePlus },
  { id: "draw", name: "Draw", icon: Pencil },
  { id: "save", name: "Save", icon: Save },
];
const EMOJI = "🎉 🎂 🎁 🏆 ⭐ ✨ 🔥 💯 ❤️ 😍 😂 😎 🤩 👏 🙌 💪 🙏 👉 📣 📌 📍 📅 ⏰ 💡 🚀 💻 📚 🎓 🎵 🎬 📷 ⚽ 🏏 🍕 ☕ 🌸".split(" ");

export function MeshPicker({ back, onPick }: { back: Back; onPick: (b: Back) => void }) {
  return (
    <div className="grid grid-cols-4 gap-1.5">
      {MESH.map((m) => (
        <button key={m.name} title={m.name} aria-label={`Backdrop ${m.name}`} aria-pressed={back.k === "mesh" && back.v === m.name} onClick={() => onPick({ k: "mesh", v: m.name })} className={cx("overflow-hidden rounded-xl border-2", back.k === "mesh" && back.v === m.name ? "border-brand-500" : "border-transparent")}>
          <MeshCanvas name={m.name} />
        </button>
      ))}
    </div>
  );
}
function MeshCanvas({ name }: { name: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => paintBack(ref.current!.getContext("2d")!, { k: "mesh", v: name }, 96, 64), [name]);
  return <canvas ref={ref} width={96} height={64} className="block w-full rounded-[9px]" />;
}

function Maker({ size = "ig", first = "Announcement", name = "post" }: { size?: string; first?: string; name?: string }) {
  const s0 = SIZES.find((s) => s[0] === size)!;
  const [sizeId, setSizeId] = useState(size);
  const hist = useHistory<D>({ w: s0[2], h: s0[3], back: TPL.find((t) => t.name === first)!.back, objs: [] });
  const [tab, setTab] = useState("design");
  const [tool, setTool] = useState<StageTool>("select");
  const [sel, setSel] = useState<string | null>(null);
  const [style, setStyle] = useState<Record<string, Partial<Obj>>>({});
  const [emoji, setEmoji] = useState("🎉");
  const job = useJob();
  const d = hist.now, base = Math.min(d.w, d.h);
  const { reset } = hist;
  useEffect(() => {
    const t = TPL.find((x) => x.name === first)!;
    void readyFonts(build(t, s0[2], s0[3]).objs).then(() => reset(build(t, s0[2], s0[3])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const go = (t: string) => (setTab(t), setSel(null), setTool(t === "draw" ? "draw" : "select"));
  const resize = (id: string) => {
    const [, , w, h] = SIZES.find((s) => s[0] === id)!;
    setSizeId(id);
    const kx = w / d.w, ky = h / d.h, k = Math.min(w, h) / Math.min(d.w, d.h);
    hist.set({
      ...d, w, h,
      objs: d.objs.map((o) => {
        const wide = o.k === "text" || o.w > d.w * 0.9;
        const nw = wide ? o.w * kx : o.w * k, nh = o.h > d.h * 0.9 || (o.k === "rect" && o.w > d.w * 0.9) ? o.h * ky : o.h * k;
        const n = fitText({ ...o, w: nw, h: nh, size: o.size && Math.round(o.size * k), sw: o.sw && o.sw * k });
        return { ...n, x: wide ? o.x * kx : (o.x + o.w / 2) * kx - nw / 2, y: (o.y + o.h / 2) * ky - n.h / 2 };
      }),
    });
  };
  const add = (o: Obj) => {
    hist.set((x) => ({ ...x, objs: [...x.objs, o] }));
    setTool("select");
    setSel(o.id);
  };
  const addPhoto = useCallback(async (fs: File[]) => {
    for (const f of fs.filter((x) => x.type.startsWith("image/"))) {
      const b = await loadBitmap(f), c = Math.min(1, 2400 / Math.max(b.width, b.height)), img = drawTo(b, b.width * c, b.height * c).canvas;
      hist.set((x) => {
        const k = Math.min((x.w * 0.6) / b.width, (x.h * 0.6) / b.height);
        return { ...x, objs: [...x.objs, { id: uid(), k: "image", img, x: (x.w - b.width * k) / 2, y: (x.h - b.height * k) / 2, w: b.width * k, h: b.height * k, radius: Math.min(x.w, x.h) * 0.02 }] };
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  usePasteFiles(addPhoto);
  const kind = tool === "select" ? undefined : tool;
  const cur = d.objs.find((o) => o.id === sel);
  const defaults = useMemo<Partial<Obj>>(() => {
    const k = kind ?? "text";
    return { color: "#111827", sw: Math.max(3, Math.round(base * 0.01)), ...(k === "text" ? { size: Math.round(base * 0.08), bold: true, font: geist } : {}), ...(["rect", "ellipse", "triangle", "star"].includes(k) ? { fill: "#2f9e5b", color: "none" } : {}), ...(k === "emoji" ? { text: emoji } : {}), ...style[k] };
  }, [kind, base, style, emoji]);
  const setCur = (p: Partial<Obj>, tag?: string) => cur && hist.set((x) => ({ ...x, objs: x.objs.map((o) => (o.id === cur.id ? tweak(o, p) : o)) }), tag && tag + cur.id);
  const cut = () =>
    cur?.img && job.run(async (ctx) => {
      const src = cur.img as HTMLCanvasElement;
      const r = await runAI<{ data: Uint8ClampedArray; width: number; height: number }>("removebg", { blob: await canvasBlob(src), portrait: false }, ctx);
      const b = await loadBitmap(await rgbaToBlob(r));
      setCur({ img: drawTo(b, src.width, src.height).canvas, radius: 0 });
    });
  const textPreset = (t: string, S: number, o: Partial<Obj>) => add(fitText({ id: uid(), k: "text", x: d.w * 0.1, y: d.h * 0.42, w: d.w * 0.8, h: 10, text: t, size: Math.round(base * S), color: "#111827", align: "center", ...o }));

  const panel = () => {
    if (cur && tab !== "save")
      return (
        <>
          <h3 className="font-display font-semibold">{({ text: "Text", image: "Photo", emoji: "Sticker" } as Record<string, string>)[cur.k] ?? "Shape"}</h3>
          {cur.k === "image" && (
            <div className="grid gap-2">
              <Button variant="soft" onClick={cut} disabled={!!job.busy}>
                <Scissors className="size-4" /> Remove background
              </Button>
              <Button variant="soft" onClick={() => hist.set((x) => ({ ...x, objs: [{ ...cur, x: 0, y: 0, w: x.w, h: x.h, cover: true, radius: 0, r: 0 }, ...x.objs.filter((o) => o.id !== cur.id)] }))}>
                Fill the whole canvas
              </Button>
            </div>
          )}
          <ObjPanel o={cur} base={base} set={setCur} />
        </>
      );
    switch (tab) {
      case "design":
        return (
          <>
            <label className="block">
              <Label hint={`${d.w} × ${d.h}`}>Made for</Label>
              <Select value={sizeId} onChange={resize}>
                {SIZES.map((s) => (
                  <option key={s[0]} value={s[0]}>
                    {s[1]}
                  </option>
                ))}
              </Select>
            </label>
            <div className="columns-2 gap-2.5 [&>*]:mb-2.5 [&>*]:break-inside-avoid">
              {TPL.map((t) => (
                <Thumb key={t.name} t={t} w={d.w} h={d.h} onClick={() => (hist.set(build(t, d.w, d.h)), setSel(null))} />
              ))}
            </div>
          </>
        );
      case "back":
        return (
          <>
            <MeshPicker back={d.back} onPick={(back) => hist.set({ ...d, back })} />
            <Swatches label="One colour" none value={d.back.k === "color" ? d.back.v : d.back.k === "none" ? "none" : ""} onChange={(v) => hist.set({ ...d, back: v === "none" ? { k: "none", v } : { k: "color", v } }, "bcol")} />
            <FileButton variant="soft" className="w-full" accept="image/*" onFiles={async (f) => { const b = await loadBitmap(f[0]); const k = Math.min(1, 2400 / Math.max(b.width, b.height)); hist.set({ ...d, back: { k: "image", v: "", img: drawTo(b, b.width * k, b.height * k).canvas } }); }}>
              <ImagePlus className="size-4" /> Photo as backdrop
            </FileButton>
          </>
        );
      case "text":
        return (
          <div className="grid gap-2">
            {([["Big heading", 0.13, { font: fun, bold: true }], ["Elegant line", 0.09, { font: serif }], ["Handwritten note", 0.1, { font: hand, bold: true }], ["Plain text", 0.05, { font: geist }], ["Button label", 0.05, { font: geist, bold: true, color: "#ffffff", bg: "#111827", w: d.w * 0.44, x: d.w * 0.28 }]] as [string, number, Partial<Obj>][]).map(([t, S, o]) => (
              <button key={t} onClick={() => textPreset(t, S, o)} className="rounded-xl border border-line bg-surface px-4 py-3 text-left transition-colors hover:bg-[var(--line)]" style={{ fontFamily: `var(${{ [fun]: "--font-fredoka", [serif]: "--font-instrument", [hand]: "--font-caveat" }[o.font!] ?? "--font-geist"})`, fontSize: 14 + S * 90, fontWeight: o.bold ? 700 : 400 }}>
                {t}
              </button>
            ))}
            <p className="text-sm text-muted">Double-click any text on the canvas to change the words.</p>
          </div>
        );
      case "photo":
        return (
          <>
            <FileButton variant="primary" className="w-full" accept="image/*" multiple onFiles={addPhoto}>
              <ImagePlus className="size-4" /> Add photos
            </FileButton>
            <Button variant="soft" className="w-full" onClick={() => { const img = samplePhoto(1200, 800), k = (d.w * 0.7) / 1200; add({ id: uid(), k: "image", img, x: d.w * 0.15, y: d.h * 0.3, w: 1200 * k, h: 800 * k, radius: base * 0.02 }); }}>
              <Images className="size-4" /> Try a sample
            </Button>
            <p className="text-sm text-muted">Select a photo to cut out its background or fill the canvas with it. You can also paste pictures.</p>
          </>
        );
      case "sticker":
        return (
          <div className="grid grid-cols-6 gap-1">
            {EMOJI.map((x) => (
              <button key={x} aria-label={`Sticker ${x}`} onClick={() => { setEmoji(x); const s = base * 0.2; add({ id: uid(), k: "emoji", text: x, x: (d.w - s) / 2, y: (d.h - s) / 2, w: s, h: s }); }} className="grid aspect-square place-items-center rounded-lg text-2xl hover:bg-surface">
                {x}
              </button>
            ))}
          </div>
        );
      case "save":
        return (
          <ExportPanel
            w={d.w}
            h={d.h}
            name={name}
            render={async (k) => {
              await readyFonts(d.objs);
              const { canvas, ctx } = makeCanvas(d.w * k, d.h * k);
              ctx.scale(k, k);
              paintBack(ctx, d.back, d.w, d.h);
              for (const o of d.objs) drawObj(ctx, o);
              return canvas;
            }}
          />
        );
      default: {
        const modes: [StageTool, string][] = tab === "draw" ? [["draw", "Pen"], ["mark", "Highlighter"], ["select", "Move"]] : [["rect", "Box"], ["ellipse", "Circle"], ["triangle", "Triangle"], ["star", "Star"], ["line", "Line"], ["arrow", "Arrow"], ["check", "Tick"], ["select", "Move"]];
        return (
          <>
            <Chips value={tool} onChange={setTool} options={modes} />
            {tool === "select" && <p className="text-sm text-muted">Pick one, then drag on the canvas.</p>}
            {kind && <ObjPanel o={{ k: kind, ...defaults }} base={base} set={(p) => setStyle((s) => ({ ...s, [kind]: { ...s[kind], ...p } }))} />}
          </>
        );
      }
    }
  };
  return (
    <EditorShell tabs={TABS} tab={tab} onTab={go} hist={hist} busy={job.busy} onCancel={job.cancel} panel={panel()} bar={<><span className="tabular text-xs text-muted">{d.w} × {d.h}</span><Button size="sm" variant="primary" onClick={() => go("save")}><Save className="size-4" /> Save</Button></>}>
      <Stage w={d.w} h={d.h} rev={d.back} paint={(c) => paintBack(c, d.back, d.w, d.h)} checker maxH="68vh" objs={d.objs} onObjs={(f, tag) => hist.set((x) => ({ ...x, objs: f(x.objs) }), tag)} onSeal={hist.seal} sel={sel} onSel={setSel} tool={tool} onTool={setTool} style={defaults} />
    </EditorShell>
  );
}

/* ---------- profile picture ---------- */

function Profile() {
  const [img, setImg] = useState<HTMLCanvasElement | null>(null);
  const [cut, setCut] = useState<HTMLCanvasElement | null>(null);
  const [back, setBack] = useState<Back>({ k: "mesh", v: "Lagoon" });
  const [p, setP] = useState({ z: 1, x: 0, y: 0 });
  const [ring, setRing] = useState({ w: 4, c: "#ffffff" });
  const [shape, setShape] = useState<"circle" | "round" | "square">("circle");
  const [nm, setNm] = useState("profile");
  const cv = useRef<HTMLCanvasElement>(null);
  const drag = useRef<[number, number, number, number] | null>(null);
  const job = useJob();
  const N = 1024;
  const open = async (fs: File[]) => {
    const b = await loadBitmap(fs[0]).catch(() => null);
    if (!b) return;
    const k = Math.min(1, 2000 / Math.max(b.width, b.height));
    setImg(drawTo(b, b.width * k, b.height * k).canvas);
    setCut(null);
    setP({ z: 1, x: 0, y: 0 });
    setNm(baseName(fs[0].name));
  };
  const render = useCallback((k = 1) => {
    const { canvas, ctx: c } = makeCanvas(N * k, N * k);
    c.scale(k, k);
    c.beginPath();
    if (shape === "circle") c.arc(N / 2, N / 2, N / 2, 0, 7);
    else c.roundRect(0, 0, N, N, shape === "round" ? N * 0.22 : 0);
    c.clip();
    const src = cut ?? img;
    if (cut) paintBack(c, back, N, N);
    if (src) {
      const s = Math.max(N / src.width, N / src.height) * p.z;
      c.imageSmoothingQuality = "high";
      c.drawImage(src, (N - src.width * s) / 2 + p.x, (N - src.height * s) / 2 + p.y, src.width * s, src.height * s);
    }
    if (ring.w) {
      c.lineWidth = (N * ring.w) / 50;
      c.strokeStyle = ring.c;
      c.stroke();
    }
    return canvas;
  }, [img, cut, back, p, ring, shape]);
  useEffect(() => {
    const c = cv.current?.getContext("2d");
    if (!c) return;
    c.clearRect(0, 0, N, N);
    c.drawImage(render(), 0, 0);
  }, [render]);
  if (!img)
    return (
      <OpenDrop accept="image/*" title="Add a photo of yourself" hint="Get a clean circle or square picture with a fresh background, ready for WhatsApp, LinkedIn or Instagram." icon={CircleUserRound} onFiles={open}>
        <Button variant="soft" size="lg" onClick={() => setImg(samplePhoto(1200, 1200))}>
          <Images className="size-4" /> Try a sample
        </Button>
      </OpenDrop>
    );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="glass grid place-items-center rounded-3xl p-6">
        <canvas
          ref={cv}
          width={N}
          height={N}
          aria-label="Your profile picture. Drag to move it"
          className="w-full max-w-[460px] cursor-grab touch-none active:cursor-grabbing"
          onPointerDown={(e) => (e.currentTarget.setPointerCapture(e.pointerId), (drag.current = [e.clientX, e.clientY, p.x, p.y]))}
          onPointerMove={(e) => {
            const d = drag.current;
            if (!d) return;
            const k = N / e.currentTarget.getBoundingClientRect().width;
            setP((q) => ({ ...q, x: d[2] + (e.clientX - d[0]) * k, y: d[3] + (e.clientY - d[1]) * k }));
          }}
          onPointerUp={() => (drag.current = null)}
          onWheel={(e) => setP((q) => ({ ...q, z: Math.max(0.4, Math.min(4, q.z * (e.deltaY > 0 ? 0.95 : 1.05))) }))}
        />
        <p className="mt-3 text-sm text-muted">Drag to move. Scroll to zoom.</p>
      </div>
      <div className="glass space-y-4 self-start rounded-3xl p-5">
        <Button variant={cut ? "soft" : "primary"} className="w-full" disabled={!!job.busy} onClick={() => cut ? setCut(null) : job.run(async (ctx) => {
          const r = await runAI<{ data: Uint8ClampedArray; width: number; height: number }>("removebg", { blob: await canvasBlob(img), portrait: false }, ctx);
          const b = await loadBitmap(await rgbaToBlob(r));
          setCut(drawTo(b, img.width, img.height).canvas);
        })}>
          <Scissors className="size-4" /> {job.busy ?? (cut ? "Bring the background back" : "Change the background")}
        </Button>
        {cut && (
          <>
            <MeshPicker back={back} onPick={setBack} />
            <Swatches label="One colour" value={back.k === "color" ? back.v : ""} onChange={(v) => setBack({ k: "color", v })} />
          </>
        )}
        <Chips value={shape} onChange={setShape} options={[["circle", "Circle"], ["round", "Rounded"], ["square", "Square"]]} />
        <Range label="Zoom" value={Math.round(p.z * 100)} min={40} max={400} suffix="%" onChange={(z) => setP({ ...p, z: z / 100 })} />
        <Range label="Ring" value={ring.w} min={0} max={10} step={0.5} onChange={(w) => setRing({ ...ring, w })} />
        {ring.w > 0 && <Swatches label="Ring colour" value={ring.c} onChange={(c) => setRing({ ...ring, c })} />}
        <ExportPanel w={N} h={N} name={`${nm}-dp`} render={(k) => render(k)} />
        <FileButton variant="soft" className="w-full" accept="image/*" onFiles={open}>
          Use another photo
        </FileButton>
      </div>
    </div>
  );
}

export const SocialMaker = () => <Maker />;
export const OgImage = () => <Maker size="og" first="Blog title" name="og-image" />;
export const ProfileMaker = Profile;
