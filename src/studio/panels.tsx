"use client";

// The side panels of the design editor: things to add on the left, and how the picked thing looks on the right.
import { AlignCenter, AlignCenterHorizontal, AlignCenterVertical, AlignEndHorizontal, AlignEndVertical, AlignLeft, AlignRight, AlignStartHorizontal, AlignStartVertical, AlignHorizontalSpaceAround, AlignVerticalSpaceAround, Bold, CaseUpper, ChevronDown, Crop, Eraser, Eye, EyeOff, FlipHorizontal2, FlipVertical2, GripVertical, ImagePlus, Italic, Lock, LockOpen, Pipette, RefreshCw, RotateCcw, Scissors, Search } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { Chips, FileButton, SWATCH } from "@/components/editor";
import { Button, Label, Range, Segmented, Select, Toggle, cx, inputCls } from "@/components/ui";
import { ADJ0, LOOKS, SLIDERS, type Adj } from "@/lib/adjust";
import { PATHS } from "@/lib/glyph-paths";
import { MESH } from "@/lib/mock";
import { ART } from "./art";
import { artCanvas, drawLayer, paintCss, plainCanvas, renderPage, sourceOf, treated } from "./draw";
import { PAIRS, STUDIO_FONTS } from "./fonts";
import { BLENDS, FXS, type Bg, type Fx, type Layer, type Paint } from "./model";
import { FRAMES, SHAPES } from "./shapes";
import { brand, usePics } from "./store";
import { build, CATS, TEMPLATES, type Template } from "./templates";

/* ---------- small controls ---------- */

export function Section({ title, children, open: o = true, right }: { title: string; children: React.ReactNode; open?: boolean; right?: React.ReactNode }) {
  const [open, setOpen] = useState(o);
  return (
    <section className="border-b border-line pb-4 last:border-0 last:pb-0">
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex min-w-0 flex-1 items-center justify-between py-1 text-left text-sm font-semibold">
          {title}
          <ChevronDown className={cx("size-4 text-muted transition-transform duration-200", open && "rotate-180")} />
        </button>
        {right}
      </div>
      {open && <div className="mt-2.5 space-y-4">{children}</div>}
    </section>
  );
}
const isHex = (c?: string) => /^#[0-9a-f]{6}$/i.test(c ?? "");
type EyeDrop = new () => { open(): Promise<{ sRGBHex: string }> };
/** Brand colours first, then the ones already in the design, then some good starters. */
export function Colors({ label, value, onChange, none, used = [] }: { label: string; value?: string; onChange: (c: string) => void; none?: boolean; used?: string[] }) {
  const b = brand.use().colors;
  const list = [...new Set([...b, ...used, ...SWATCH].map((c) => c.toLowerCase()))].slice(0, none ? 14 : 15);
  const Eye = typeof window === "undefined" ? undefined : (window as unknown as { EyeDropper?: EyeDrop }).EyeDropper;
  const dot = "size-7 rounded-lg border border-line-strong transition-transform hover:scale-110";
  const on = "ring-2 ring-brand-400 ring-offset-1 ring-offset-[var(--card)]";
  return (
    <div>
      <Label hint={value && value !== "none" ? value : undefined}>{label}</Label>
      <div className="flex flex-wrap items-center gap-1.5">
        {none && <button type="button" aria-label={`${label}: none`} title="None" onClick={() => onChange("none")} className={cx(dot, "bg-[linear-gradient(135deg,transparent_46%,#e5484d_46%,#e5484d_54%,transparent_54%)]", (!value || value === "none") && on)} />}
        {list.map((c) => <button key={c} type="button" aria-label={`${label}: ${c}`} title={b.includes(c) ? `${c} (your brand)` : c} onClick={() => onChange(c)} className={cx(dot, value?.toLowerCase() === c && on)} style={{ background: c }} />)}
        <label className={cx(dot, "relative cursor-pointer overflow-hidden bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]")} title="Any colour">
          <input type="color" aria-label={`${label}: pick any colour`} value={isHex(value) ? value : "#2f9e5b"} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
        </label>
        {Eye && (
          <button type="button" aria-label={`${label}: pick from the screen`} title="Pick from the screen" onClick={() => void new Eye().open().then((r) => onChange(r.sRGBHex), () => {})} className={cx(dot, "grid place-items-center bg-surface")}>
            <Pipette className="size-3.5" />
          </button>
        )}
      </div>
    </div>
  );
}
const BLEND2: [string, string][] = [["#ff7a59", "#e02f74"], ["#ffb02e", "#ff5a36"], ["#3bd6c6", "#2743d6"], ["#c8f169", "#1f7a5c"], ["#b9a7ff", "#5a3bd6"], ["#ffd7e2", "#ff5d8f"], ["#1f3a86", "#0b1030"], ["#fff3cf", "#f2b632"]];
export function PaintPick({ label, value, onChange, none, used }: { label: string; value?: Paint; onChange: (p: Paint) => void; none?: boolean; used?: string[] }) {
  const mix = typeof value === "object";
  return (
    <div className="space-y-3">
      <Segmented value={mix ? "blend" : "solid"} onChange={(m) => onChange(m === "blend" ? { a: isHex(value as string) ? (value as string) : "#ff7a59", b: "#e02f74", deg: 45 } : (value as { a: string }).a)} options={[{ value: "solid", label: "One colour" }, { value: "blend", label: "Blend" }]} />
      {mix ? (
        <>
          <div className="grid grid-cols-8 gap-1.5">
            {BLEND2.map(([a, b]) => <button key={a + b} type="button" aria-label={`Blend ${a} to ${b}`} onClick={() => onChange({ ...value, a, b })} className="aspect-square rounded-lg border border-line" style={{ background: `linear-gradient(135deg,${a},${b})` }} />)}
          </div>
          <Colors label="From" value={value.a} used={used} onChange={(a) => onChange({ ...value, a })} />
          <Colors label="To" value={value.b} used={used} onChange={(b) => onChange({ ...value, b })} />
          <Range label="Direction" value={value.deg} min={0} max={360} step={5} suffix="°" onChange={(deg) => onChange({ ...value, deg })} />
        </>
      ) : (
        <Colors label={label} none={none} value={value} used={used} onChange={onChange} />
      )}
    </div>
  );
}
const pill = (on?: boolean) => cx("grid h-9 flex-1 place-items-center rounded-lg border border-line text-sm transition-colors", on ? "bg-[var(--btn)] text-[var(--on-btn)]" : "bg-surface hover:bg-[var(--line)]");
const wideBtn = "flex h-9 flex-1 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface text-xs transition-colors hover:bg-[var(--line)]";
export const tile = "grid place-items-center rounded-xl border border-line bg-surface transition-[background,transform] duration-200 hover:-translate-y-0.5 hover:bg-[var(--line)]";

/* ---------- things to add ---------- */

const thumbs = new Map<string, string>();
/** Draws itself the first time it is scrolled into view. */
function Shot({ id, draw, className, ratio }: { id: string; draw: () => Promise<HTMLCanvasElement>; className?: string; ratio?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [src, setSrc] = useState(thumbs.get(id));
  useEffect(() => {
    if (src) return;
    let live = true;
    const io = new IntersectionObserver((e) => {
      if (!e.some((x) => x.isIntersecting)) return;
      io.disconnect();
      void draw().then((c) => {
        const u = c.toDataURL("image/webp", 0.86);
        thumbs.set(id, u);
        if (live) setSrc(u);
      }).catch(() => {});
    }, { rootMargin: "200px" });
    io.observe(ref.current!);
    return () => ((live = false), io.disconnect());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);
  return (
    <span ref={ref} className={cx("block overflow-hidden", !src && "skeleton", className)} style={{ aspectRatio: ratio }}>
      {src && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-full object-cover" draggable={false} />
      )}
    </span>
  );
}
export function TemplateGrid({ onPick, cols = "columns-2", start = "All" }: { onPick: (t: Template) => void; cols?: string; start?: string }) {
  const [cat, setCat] = useState(start);
  const [q, setQ] = useState("");
  const find = useDeferredValue(q.trim().toLowerCase());
  const list = TEMPLATES.filter((t) => (cat === "All" || t.cat === cat) && (!find || `${t.name} ${t.cat}`.toLowerCase().includes(find)));
  return (
    <div className="space-y-3">
      <SearchBox value={q} onChange={setQ} label="Search templates" />
      <Chips value={cat} onChange={setCat} className={cols === "columns-2" ? "!flex-nowrap overflow-x-auto pb-1 [scrollbar-width:none] [&>button]:shrink-0" : ""} options={["All", ...CATS].map((c) => [c, c] as const)} />
      <div className={cx("[column-gap:0.625rem]", cols)}>
        {list.map((t) => (
          <button key={t.id} type="button" data-template={t.id} onClick={() => onPick(t)} title={t.name} className="group mb-2.5 block w-full break-inside-avoid text-left">
            <Shot id={"t-" + t.id} ratio={t.w / t.h} className="rounded-xl border border-line transition-transform duration-200 group-hover:-translate-y-0.5" draw={async () => { const d = await build(t); return renderPage(d, d.pages[0], 360 / Math.max(t.w, t.h), true); }} />
            <span className="mt-1 block truncate text-xs text-muted group-hover:text-fg">{t.name}{t.pages.length > 1 && ` · ${t.pages.length} pages`}</span>
          </button>
        ))}
      </div>
      {!list.length && <p className="text-sm text-muted">Nothing called that. Try “sale” or “birthday”.</p>}
    </div>
  );
}
export function SearchBox({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <div className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
      <input type="search" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} className={cx(inputCls, "pl-9")} />
    </div>
  );
}

type Add = (l: Partial<Layer> & { k: Layer["k"] }, o?: { keep?: boolean }) => void;
export type AddMany = (ls: Partial<Layer>[]) => void;
/** Sizes here are shares of the page's shorter side. */
const COMBOS: { name: string; l: (u: number) => Partial<Layer>[] }[] = [
  { name: "Magazine", l: (u) => [{ k: "text", x: 0, y: 0, w: u * 0.72, text: "Golden hour", size: u * 0.12, font: PAIRS[0].head, italic: true, color: "#16201b" }, { k: "text", x: 0, y: u * 0.15, w: u * 0.72, text: "A SHORT WALK HOME", size: u * 0.03, font: PAIRS[0].body, bold: true, ls: 0.24, color: "#16201b" }] },
  { name: "Loud", l: (u) => [{ k: "text", x: 0, y: 0, w: u * 0.7, text: "BIG NEWS", size: u * 0.18, font: PAIRS[2].head, color: "#e2452f", lh: 1 }, { k: "text", x: 0, y: u * 0.185, w: u * 0.5, text: "read all about it", size: u * 0.04, font: PAIRS[2].body, bold: true, color: "#ffffff", bg: "#16201b", align: "center" }] },
  { name: "Offer", l: (u) => [{ k: "text", x: 0, y: 0, w: u * 0.52, text: "50%", size: u * 0.2, font: PAIRS[5].head, color: "#2743d6", lh: 1 }, { k: "text", x: u * 0.54, y: u * 0.045, w: u * 0.32, text: "off, only\nthis week", size: u * 0.055, font: PAIRS[5].body, bold: true, color: "#2743d6", lh: 1.1 }] },
  { name: "Wavy name", l: (u) => [{ k: "text", x: 0, y: 0, w: u * 0.6, text: "SUNDAY CLUB", size: u * 0.09, font: PAIRS[9].head, bold: true, color: "#1f7a5c", curve: 34, align: "center" }, { k: "icon", icon: "sun", x: u * 0.22, y: u * 0.13, w: u * 0.16, h: u * 0.16, color: "#f2820d" }] },
  { name: "Handmade", l: (u) => [{ k: "text", x: 0, y: 0, w: u * 0.6, text: "with love", size: u * 0.15, font: "Caveat, cursive", bold: true, color: "#c94767", lh: 1, align: "center" }, { k: "shape", shape: "rect", x: u * 0.16, y: u * 0.155, w: u * 0.28, h: u * 0.007, fill: "#c94767", color: "none", sw: 0, radius: 99 }] },
];
export const TXT = { k: "text", color: "#16201b", lh: 1.2, align: "center" } as const;
export function TextPanel({ add, many, u }: { add: Add; many: AddMany; u: number }) {
  const b = brand.use();
  const say = (text: string, size: number, o: Partial<Layer> = {}) => add({ ...TXT, text, size: u * size, w: u * 0.7, ...o } as Layer);
  const fx: [Fx, string, Partial<Layer>][] = [["lift", "Lift", { color: "#ffffff", eamt: 60 }], ["block", "Block", { color: "#ffd23f", ecol: "#7a2ff2", eamt: 45 }], ["neon", "Neon", { color: "#ffffff", ecol: "#ff4fa3", eamt: 50 }], ["hollow", "Hollow", { color: "#16201b", eamt: 40 }], ["echo", "Echo", { color: "#16201b", ecol: "#3bb6a6", eamt: 40 }], ["outline", "Outline", { color: "#ffffff", ecol: "#e2452f", eamt: 45 }]];
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <button type="button" onClick={() => say("Add a heading", 0.088, { bold: true, font: b.head ?? PAIRS[8].head })} className={cx(tile, "h-16 w-full font-display text-2xl font-bold")}>Add a heading</button>
        <button type="button" onClick={() => say("Add a smaller heading", 0.06, { bold: true, font: b.head ?? PAIRS[8].head })} className={cx(tile, "h-12 w-full text-lg font-semibold")}>Add a smaller heading</button>
        <button type="button" onClick={() => say("Add a line or two of text", 0.036, { font: b.body ?? PAIRS[4].body, lh: 1.4 })} className={cx(tile, "h-11 w-full text-sm")}>Add a line or two of text</button>
      </div>
      <Section title="Styled words">
        <div className="grid grid-cols-3 gap-2">
          {fx.map(([e, n, o]) => (
            <button key={e} type="button" aria-label={`Add ${n} text`} onClick={() => say(n, 0.14, { font: PAIRS[5].head, effect: e, ...o })} className={cx(tile, "h-16 overflow-hidden !bg-[#8aa39a]")}>
              <Shot id={"fx-" + e} className="size-full !bg-transparent [&>img]:object-contain" draw={async () => { await document.fonts.load(`40px ${PAIRS[5].head}`); const { c, x } = plainCanvas(240, 128); drawLayer(x, { id: "", ...TXT, x: 10, y: 38, w: 220, h: 50, size: 42, text: n, font: PAIRS[5].head, effect: e, ...o } as Layer); return c; }} />
            </button>
          ))}
        </div>
      </Section>
      <Section title="Ready-made pairs">
        <div className="grid grid-cols-2 gap-2">
          {COMBOS.map((c) => (
            <button key={c.name} type="button" aria-label={`Add ${c.name} text`} onClick={() => many(c.l(u))} className={cx(tile, "h-24 overflow-hidden !bg-[#f4efe4] p-2")}>
              <Shot id={"combo-" + c.name} className="size-full !bg-transparent [&>img]:object-contain" draw={async () => { const ls = c.l(400).map((l, i) => ({ id: String(i), h: 60, ...l }) as Layer); await Promise.all(ls.filter((l) => l.font).map((l) => document.fonts.load(`${l.bold ? 700 : 400} 40px ${l.font}`))); const { fit } = await import("./draw"); const { bounds } = await import("./model"); const f = ls.map(fit), b = bounds(f), { c: cv, x } = plainCanvas(320, 176), k = Math.min(300 / b.w, 156 / b.h); x.translate((320 - b.w * k) / 2, (176 - b.h * k) / 2); x.scale(k, k); x.translate(-b.x, -b.y); f.forEach((l) => drawLayer(x, l)); return cv; }} />
            </button>
          ))}
        </div>
      </Section>
    </div>
  );
}

const EMOJI = "😀 😂 🥹 😍 😎 🥳 🤔 😴 😢 😡 👋 👍 👎 👏 🙏 💪 🫶 👀 ❤️ 💛 💚 💙 💜 💔 🔥 ⭐ ✨ ⚡ 💥 💯 ✅ ❌ ⚠️ 💡 📌 📍 📣 🎉 🎁 🎂 🎈 🪔 🏆 🥇 🚀 ✈️ 🚗 🏠 🌈 ☀️ 🌙 ☁️ ❄️ 🌊 🌸 🌹 🌻 🌿 🌴 🍕 🍔 🍜 🍰 🍓 🥭 ☕ 🍵 🐶 🐱 🦊 🐼 🦋 👑 💎 🎵 🎧 📷 🎬 🎮 ⚽ 🏏 📚 ✏️ 💻 📱 💰 ⏰".split(" ");
const chip = (text: string, shape: string, fill: string, color: string, font: string, r = 0) => (u: number): Partial<Layer>[] => [{ k: "shape", shape, x: 0, y: 0, w: u * 0.3, h: u * (["badge", "burst", "flower"].includes(shape) ? 0.3 : 0.13), fill, color: "none", sw: 0, r }, { k: "text", x: 0, y: u * (["badge", "burst", "flower"].includes(shape) ? 0.105 : 0.022), w: u * 0.3, size: u * 0.072, text, font, color, align: "center", bold: true, lh: 1.2, r }];
export const STICKERS: { name: string; l: (u: number) => Partial<Layer>[] }[] = [
  { name: "New", l: chip("NEW", "burst", "#f2502e", "#ffffff", PAIRS[5].head, -10) }, { name: "Sale", l: chip("SALE", "tag", "#ffd23f", "#16201b", PAIRS[5].head, -6) }, { name: "Wow", l: chip("wow!", "speech", "#7a5cff", "#ffffff", "Fredoka, sans-serif", 4) }, { name: "Best", l: chip("BEST", "badge", "#1f7a5c", "#ffffff", PAIRS[8].head) },
  { name: "Yes", l: chip("yes", "flower", "#ff9bbd", "#7a1240", "Fredoka, sans-serif", 8) }, { name: "Free", l: chip("FREE", "ticket", "#3bd6c6", "#0e3a36", PAIRS[8].head, 5) }, { name: "Swipe", l: chip("swipe", "pointer", "#16201b", "#ffffff", PAIRS[1].head) }, { name: "Live", l: chip("LIVE", "ribbon", "#d3202d", "#ffffff", PAIRS[8].head) },
];
const ICONS = Object.keys(PATHS);
export function ElementsPanel({ add, many, u }: { add: Add; many: AddMany; u: number }) {
  const [q, setQ] = useState("");
  const find = useDeferredValue(q.trim().toLowerCase());
  const icons = find ? ICONS.filter((i) => i.includes(find.replace(/\s+/g, "-"))) : ICONS;
  const shapes = Object.entries(SHAPES).filter(([k, s]) => !find || `${k} ${s.name}`.toLowerCase().includes(find));
  const [all, setAll] = useState(false);
  const s = u * 0.3;
  return (
    <div className="space-y-5">
      <SearchBox value={q} onChange={setQ} label="Search shapes and icons" />
      {!!shapes.length && (
        <Section title="Shapes">
          <div className="grid grid-cols-5 gap-1.5">
            {shapes.map(([k, v]) => (
              <button key={k} type="button" title={v.name} aria-label={`Add ${v.name}`} onClick={() => add({ k: "shape", shape: k, w: s * (["ribbon", "tag", "pointer", "ticket", "slant", "speech"].includes(k) ? 1.5 : 1), h: s * (["ribbon", "tag", "pointer", "slant"].includes(k) ? 0.6 : 1), fill: "#3bb6a6", color: "none", sw: 0 })} className={cx(tile, "aspect-square p-2.5")}>
                <svg viewBox="-2 -2 104 104" className="size-full" aria-hidden><path d={v.d} fill="currentColor" fillRule="evenodd" opacity=".78" /></svg>
              </button>
            ))}
          </div>
        </Section>
      )}
      {!find && (
        <>
          <Section title="Lines and hiding">
            <div className="grid grid-cols-4 gap-1.5 text-xs">
              {([["Line", { k: "line", w: s * 1.6, h: 1, pts: [[0, 0], [1, 1]], sw: u * 0.008, color: "#16201b" }], ["Arrow", { k: "arrow", w: s * 1.4, h: s * 0.5, pts: [[0, 1], [1, 0]], sw: u * 0.01, color: "#e2452f" }], ["Blur", { k: "blur", w: s * 1.4, h: s * 0.7, sw: u * 0.025 }], ["Pixelate", { k: "pixel", w: s * 1.4, h: s * 0.7, sw: u * 0.03 }]] as [string, Partial<Layer> & { k: Layer["k"] }][]).map(([n, l]) => (
                <button key={n} type="button" onClick={() => add(l)} className={cx(tile, "h-11")}>{n}</button>
              ))}
            </div>
          </Section>
          <Section title="Stickers">
            <div className="grid grid-cols-4 gap-1.5">
              {STICKERS.map((t) => (
                <button key={t.name} type="button" aria-label={`Add ${t.name} sticker`} onClick={() => many(t.l(u))} className={cx(tile, "aspect-square overflow-hidden p-1")}>
                  <Shot id={"st-" + t.name} className="size-full !bg-transparent" draw={async () => { const ls = t.l(400).map((l, i) => ({ id: String(i), h: 48, ...l }) as Layer); await document.fonts.load(`700 40px ${ls[1].font}`); const { bounds } = await import("./model"); const b = bounds(ls), { c, x } = plainCanvas(170, 170), k = 156 / Math.max(b.w, b.h); x.translate((170 - b.w * k) / 2, (170 - b.h * k) / 2); x.scale(k, k); x.translate(-b.x, -b.y); ls.forEach((l) => drawLayer(x, l)); return c; }} />
                </button>
              ))}
            </div>
            <div className="grid grid-cols-8 gap-0.5 text-2xl">
              {EMOJI.map((e) => <button key={e} type="button" aria-label={`Add ${e}`} onClick={() => add({ k: "emoji", text: e, w: s * 0.7, h: s * 0.7 })} className="grid aspect-square place-items-center rounded-lg hover:bg-surface">{e}</button>)}
            </div>
          </Section>
        </>
      )}
      <Section title={find ? `Icons (${icons.length})` : "Icons"}>
        <div className="grid grid-cols-6 gap-1.5">
          {icons.slice(0, all || find ? 400 : 48).map((i) => (
            <button key={i} type="button" title={i.replaceAll("-", " ")} aria-label={`Add ${i.replaceAll("-", " ")} icon`} onClick={() => add({ k: "icon", icon: i, w: s * 0.8, h: s * 0.8, color: "#16201b" })} className={cx(tile, "aspect-square p-1.5")}>
              <svg viewBox="0 0 256 256" className="size-full" fill="currentColor" aria-hidden><path d={PATHS[i][0]} opacity=".25" /><path d={PATHS[i][1]} /></svg>
            </button>
          ))}
        </div>
        {!all && !find && <Button variant="soft" size="sm" className="w-full" onClick={() => setAll(true)}>Show all {ICONS.length}</Button>}
        {find && !icons.length && !shapes.length && <p className="text-sm text-muted">Nothing called that. Try a simple word such as “music” or “home”.</p>}
      </Section>
    </div>
  );
}

export function PhotosPanel({ add, u, files, assets }: { add: Add; u: number; files: (f: File[]) => void; assets: { id: string; w: number; h: number }[] }) {
  usePics();
  return (
    <div className="space-y-5">
      <FileButton variant="primary" className="w-full" accept="image/*,.heic,.heif,.avif,.svg" multiple onFiles={files}>
        <ImagePlus className="size-4" /> Add your photos
      </FileButton>
      <p className="text-xs text-muted">Or drop them on the page. Drop one on a picture to swap it. Photos stay on this device.</p>
      {!!assets.length && (
        <Section title="In this project">
          <div className="grid grid-cols-3 gap-2">
            {assets.map((a) => (
              <button key={a.id} type="button" aria-label="Add this photo again" onClick={() => add({ k: "pic", src: a.id, ...sized(a.w, a.h, u * 0.6) })} className={cx(tile, "aspect-square overflow-hidden")}>
                <Mini l={{ id: "", k: "pic", src: a.id, x: 0, y: 0, w: 100, h: 100 }} />
              </button>
            ))}
          </div>
        </Section>
      )}
      <Section title="Photo frames">
        <div className="grid grid-cols-4 gap-1.5">
          {FRAMES.map((k) => (
            <button key={k} type="button" title={SHAPES[k].name} aria-label={`Add ${SHAPES[k].name} frame`} onClick={() => add({ k: "pic", art: "hills", shape: k, w: u * 0.42, h: u * 0.42 })} className={cx(tile, "aspect-square p-1.5")}>
              <Mini l={{ id: "", k: "pic", art: "hills", shape: k, x: 0, y: 0, w: 100, h: 100 }} />
            </button>
          ))}
        </div>
      </Section>
      <Section title="Drawn scenes" open={false}>
        <div className="grid grid-cols-3 gap-2">
          {Object.entries(ART).map(([k, a]) => (
            <button key={k} type="button" aria-label={`Add ${a.name} picture`} title={a.name} onClick={() => add({ k: "pic", art: k, w: u * 0.5, h: u * 0.5 })} className={cx(tile, "aspect-square overflow-hidden")}>
              <Mini l={{ id: "", k: "pic", art: k, x: 0, y: 0, w: 100, h: 100 }} />
            </button>
          ))}
        </div>
      </Section>
    </div>
  );
}
/** A picture's own shape, fitted inside a square of this size. */
export const sized = (w: number, h: number, s: number) => ({ w: w >= h ? s : (s * w) / h, h: w >= h ? (s * h) / w : s });
function Mini({ l }: { l: Layer }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const v = usePics(), key = JSON.stringify(l);
  useEffect(() => {
    const x = ref.current!.getContext("2d")!;
    x.setTransform(1.6, 0, 0, 1.6, 0, 0);
    x.clearRect(0, 0, 100, 100);
    drawLayer(x, l, 260);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, v]);
  return <canvas ref={ref} width={160} height={160} className="size-full" />;
}

export function BgPanel({ bg, set, files, used, busy }: { bg: Bg; set: (b: Bg, tag?: string) => void; files: (f: File[]) => void; used: string[]; busy?: boolean }) {
  return (
    <div className="space-y-5">
      <PaintPick label="Page colour" none value={bg.k === "paint" ? bg.v : bg.k === "none" ? "none" : undefined} used={used} onChange={(v) => set(v === "none" ? { k: "none" } : { k: "paint", v }, "bg")} />
      <Section title="Soft backdrops">
        <div className="grid grid-cols-4 gap-1.5">
          {MESH.map((m) => <button key={m.name} type="button" title={m.name} aria-label={`${m.name} backdrop`} onClick={() => set({ k: "mesh", v: m.name })} className={cx("aspect-square rounded-xl border border-line", bg.k === "mesh" && bg.v === m.name && "ring-2 ring-brand-400")} style={{ background: `radial-gradient(circle at 10% 10%,${m.c[0]},transparent 60%),radial-gradient(circle at 90% 10%,${m.c[3]},transparent 55%),radial-gradient(circle at 90% 95%,${m.c[2]},transparent 65%),${m.c[1]}` }} />)}
        </div>
      </Section>
      <Section title="Photo behind everything">
        <FileButton variant="soft" className="w-full" disabled={busy} accept="image/*,.heic,.heif,.avif" onFiles={files}><ImagePlus className="size-4" /> Choose a photo</FileButton>
        {bg.k === "pic" && (
          <>
            <Range label="Darken" value={bg.dim ?? 0} min={0} max={80} suffix="%" onChange={(dim) => set({ ...bg, dim }, "dim")} />
            <Range label="Blur" value={bg.adj?.blur ?? 0} min={0} max={100} onChange={(blur) => set({ ...bg, adj: { ...bg.adj, blur } }, "blur")} />
            <Looks l={{ src: bg.src, art: bg.art, look: bg.look }} set={(look) => set({ ...bg, look, amt: 100 })} />
          </>
        )}
      </Section>
    </div>
  );
}

export function LayersPanel({ layers, sel, onSel, patch, move }: { layers: Layer[]; sel: string[]; onSel: (ids: string[], add: boolean) => void; patch: (id: string, p: Partial<Layer>) => void; move: (id: string, to: number) => void }) {
  const [drag, setDrag] = useState<string | null>(null);
  const [over, setOver] = useState<string | null>(null);
  const [name, setName] = useState<string | null>(null);
  if (!layers.length) return <p className="text-sm text-muted">Nothing on this page yet. Add some text, a photo or a template.</p>;
  return (
    <ul className="space-y-1" aria-label="Layers, front to back">
      {[...layers].reverse().map((l) => (
        <li
          key={l.id}
          draggable={name !== l.id}
          onDragStart={(e) => (e.stopPropagation(), e.dataTransfer.setData("text/plain", ""), (e.dataTransfer.effectAllowed = "move"), setDrag(l.id))}
          onDragOver={(e) => drag && (e.preventDefault(), setOver(l.id))}
          onDragEnd={() => (setDrag(null), setOver(null))}
          onDrop={(e) => {
            if (!drag) return;
            e.preventDefault();
            e.stopPropagation();
            if (drag !== l.id) move(drag, layers.findIndex((x) => x.id === l.id));
            setDrag(null);
            setOver(null);
          }}
          className={cx("group flex items-center gap-1.5 rounded-xl border p-1.5 transition-colors", sel.includes(l.id) ? "border-brand-400 bg-brand-500/14" : "border-transparent hover:bg-surface", over === l.id && drag !== l.id && "ring-2 ring-brand-400", drag === l.id && "opacity-40", l.g && "ml-3")}
        >
          <GripVertical className="size-3.5 shrink-0 cursor-grab text-muted opacity-50" />
          <span className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-[#cfd8d2]"><LayerMini l={l} /></span>
          {name === l.id ? (
            <input autoFocus aria-label="Layer name" defaultValue={l.name ?? label(l)} onFocus={(e) => e.target.select()} onBlur={(e) => (patch(l.id, { name: e.target.value.trim() || undefined }), setName(null))} onKeyDown={(e) => (e.stopPropagation(), (e.key === "Enter" || e.key === "Escape") && (e.target as HTMLInputElement).blur())} className={cx(inputCls, "h-8 min-w-0 flex-1 px-2")} />
          ) : (
            <button type="button" onClick={(e) => onSel([l.id], e.shiftKey || e.ctrlKey || e.metaKey)} onDoubleClick={() => setName(l.id)} title="Double-click to rename" className={cx("min-w-0 flex-1 truncate py-1.5 text-left text-[13px]", l.hide && "text-muted line-through")}>{l.name ?? label(l)}</button>
          )}
          <button type="button" aria-label={l.lock ? "Unlock" : "Lock"} aria-pressed={!!l.lock} onClick={() => patch(l.id, { lock: !l.lock })} className={cx("grid size-7 place-items-center rounded-lg text-muted hover:text-fg", !l.lock && "opacity-45 group-hover:opacity-100")}>{l.lock ? <Lock className="size-3.5" /> : <LockOpen className="size-3.5" />}</button>
          <button type="button" aria-label={l.hide ? "Show" : "Hide"} aria-pressed={!!l.hide} onClick={() => patch(l.id, { hide: !l.hide })} className={cx("grid size-7 place-items-center rounded-lg text-muted hover:text-fg", !l.hide && "opacity-45 group-hover:opacity-100")}>{l.hide ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}</button>
        </li>
      ))}
    </ul>
  );
}
export const label = (l: Layer) => (l.k === "text" ? l.text?.replace(/\s+/g, " ").slice(0, 40) || "Text" : l.k === "shape" ? (SHAPES[l.shape ?? "rect"]?.name ?? "Shape") : l.k === "icon" ? `${(l.icon ?? "").replaceAll("-", " ")} icon` : { pic: "Picture", line: "Line", arrow: "Arrow", draw: "Drawing", mark: "Highlighter", emoji: `Emoji ${l.text ?? ""}`, blur: "Blur", pixel: "Pixelate" }[l.k as string] ?? l.k);
function LayerMini({ l }: { l: Layer }) {
  const ref = useRef<HTMLCanvasElement>(null), v = usePics();
  useEffect(() => {
    const x = ref.current!.getContext("2d")!, k = 66 / Math.max(l.w, l.h, 1);
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, 72, 72);
    if (l.k === "blur" || l.k === "pixel") return void ((x.fillStyle = "#7c8a83"), x.fillRect(8, 20, 56, 32));
    x.translate((72 - l.w * k) / 2, (72 - l.h * k) / 2);
    x.scale(k, k);
    x.translate(-l.x, -l.y);
    drawLayer(x, { ...l, r: 0, hide: false, blend: undefined, o: 1, shadow: false }, 200);
  }, [l, v]);
  return <canvas ref={ref} width={72} height={72} className="size-full" />;
}

/* ---------- the picked thing ---------- */

export function Looks({ l, set, shot }: { l: Pick<Layer, "src" | "art" | "look">; set: (look: string) => void; shot?: HTMLCanvasElement | null }) {
  const v = usePics();
  const src = shot === undefined ? sourceOf({ ...l, w: 1, h: 1 }) : shot;
  const small = useMemo(() => src && treated(src, {}, 180), [src]);
  return (
    <div className="grid grid-cols-4 gap-2" data-v={v}>
      {LOOKS.map((k) => (
        <button key={k.name} type="button" aria-pressed={(l.look ?? "Original") === k.name} onClick={() => set(k.name)} className="text-center text-[11px] text-muted">
          <span className={cx("mb-1 block aspect-square overflow-hidden rounded-xl border border-line", (l.look ?? "Original") === k.name && "ring-2 ring-brand-400")}>{small && <LookShot c={small} name={k.name} />}</span>
          {k.name}
        </button>
      ))}
    </div>
  );
}
function LookShot({ c, name }: { c: HTMLCanvasElement; name: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const t = treated(c, { look: name }, 180), x = ref.current!.getContext("2d")!, s = Math.max(120 / t.width, 120 / t.height);
    x.clearRect(0, 0, 120, 120);
    x.drawImage(t, (120 - t.width * s) / 2, (120 - t.height * s) / 2, t.width * s, t.height * s);
  }, [c, name]);
  return <canvas ref={ref} width={120} height={120} className="size-full" />;
}

export type Acts = { replace: (f: File[]) => void; cutout: () => void; erase: (on: boolean) => void; restore: () => void; crop: () => void; align: (how: "l" | "c" | "r" | "t" | "m" | "b" | "h" | "v") => void };
export function EditPanel({ ls, up, acts, used, erasing, brush, setBrush, busy, u, cropping }: { ls: Layer[]; up: (p: Partial<Layer> | ((l: Layer) => Partial<Layer>), tag?: string) => void; acts: Acts; used: string[]; erasing: boolean; brush: number; setBrush: (n: number) => void; busy: boolean; u: number; cropping: boolean }) {
  const film = !!ls[0].vid;
  const l = ls[0], many = ls.length > 1, all = (k: Layer["k"]) => ls.every((x) => x.k === k);
  const px = (s: number) => Math.max(1, Math.round(u * s));
  return (
    <div className="space-y-4" data-edit={many ? "many" : l.k}>
      {all("text") && <TextLook l={l} up={up} used={used} px={px} />}
      {all("shape") && (
        <Section title="Shape">
          <PaintPick label="Fill" none value={l.fill} used={used} onChange={(fill) => up({ fill }, "fill")} />
          <Colors label="Border" none value={l.color} used={used} onChange={(color) => up((x) => ({ color, sw: x.sw || px(0.008) }), "color")} />
          {l.color && l.color !== "none" && <Range label="Border width" value={Math.round(l.sw ?? 0)} min={0} max={px(0.06)} onChange={(sw) => up({ sw }, "sw")} />}
          {(!l.shape || l.shape === "rect") && <Range label="Round corners" value={Math.round(l.radius ?? 0)} min={0} max={Math.round(Math.min(l.w, l.h) / 2)} onChange={(radius) => up({ radius }, "radius")} />}
          {!many && <ShapePick value={l.shape ?? "rect"} keys={Object.keys(SHAPES)} onChange={(shape) => up({ shape })} />}
        </Section>
      )}
      {all("pic") && !many && (
        <>
          {erasing ? (
            <Section title="Magic eraser">
              <p className="text-sm text-muted">Paint over something in the picture. It is removed and the gap is filled in.</p>
              <Range label="Brush size" value={brush} min={1} max={25} suffix="%" onChange={setBrush} />
              <Button variant="primary" className="w-full" onClick={() => acts.erase(false)}>Done</Button>
            </Section>
          ) : (
            <Section title="Picture">
              <div className="grid grid-cols-2 gap-1.5 [&_svg]:shrink-0 [&>button]:px-1.5">
                {!film && <FileButton variant="soft" size="sm" accept="image/*,.heic,.heif,.avif,.svg" onFiles={acts.replace}><ImagePlus className="size-4" /> Replace</FileButton>}
                <Button variant={cropping ? "primary" : "soft"} size="sm" onClick={acts.crop}><Crop className="size-4" /> {cropping ? "Done" : "Move inside"}</Button>
                {!film && <Button variant="soft" size="sm" onClick={acts.cutout} disabled={busy}><Scissors className="size-4" /> Cut out</Button>}
                {!film && <Button variant="soft" size="sm" onClick={() => acts.erase(true)} disabled={busy}><Eraser className="size-4" /> Erase</Button>}
                <Button variant="soft" size="sm" onClick={() => up((x) => ({ fx: !x.fx }))}><FlipHorizontal2 className="size-4" /> Flip</Button>
                <Button variant="soft" size="sm" onClick={() => up((x) => ({ fy: !x.fy }))}><FlipVertical2 className="size-4" /> Flip down</Button>
              </div>
              {l.was && <Button variant="soft" size="sm" className="w-full" onClick={acts.restore}><RotateCcw className="size-4" /> Back to the original picture</Button>}
              <Range label="Zoom inside the frame" value={Math.round((l.zoom ?? 1) * 100)} min={100} max={600} suffix="%" onChange={(z) => up({ zoom: z / 100 }, "zoom")} />
            </Section>
          )}
          <Section title="Filters">
            <Looks l={l} set={(look) => up({ look, amt: 100 })} />
            {l.look && l.look !== "Original" && <Range label="Strength" value={l.amt ?? 100} min={0} max={100} suffix="%" onChange={(amt) => up({ amt }, "amt")} />}
          </Section>
          <Section title="Light and colour" open={false} right={l.adj && Object.values(l.adj).some(Boolean) ? <button type="button" onClick={() => up({ adj: undefined })} className="text-xs text-muted hover:text-fg">Reset</button> : undefined}>
            {SLIDERS.flatMap((g) => g.items).map(([k, n, a, b]) => <Range key={k} label={n} value={l.adj?.[k as keyof Adj] ?? ADJ0[k as keyof Adj]} min={a} max={b} onChange={(v) => up((x) => ({ adj: { ...x.adj, [k]: v } }), "adj" + k)} />)}
          </Section>
          <Section title="Frame and border" open={false}>
            <ShapePick value={l.shape ?? "rect"} keys={FRAMES} onChange={(shape) => up({ shape })} />
            {(!l.shape || l.shape === "rect") && <Range label="Round corners" value={Math.round(l.radius ?? 0)} min={0} max={Math.round(Math.min(l.w, l.h) / 2)} onChange={(radius) => up({ radius }, "radius")} />}
            <Colors label="Border" none value={l.color} used={used} onChange={(color) => up((x) => ({ color, sw: x.sw || px(0.012) }), "color")} />
            {l.color && l.color !== "none" && <Range label="Border width" value={Math.round(l.sw ?? 0)} min={0} max={px(0.08)} onChange={(sw) => up({ sw }, "sw")} />}
            <Colors label="Sticker edge" none value={l.outline} used={used} onChange={(c) => up({ outline: c === "none" ? undefined : c }, "outline")} />
          </Section>
        </>
      )}
      {all("icon") && (
        <Section title="Icon">
          <Colors label="Colour" value={l.color} used={used} onChange={(color) => up({ color }, "color")} />
          <Colors label="Second colour" none value={l.color2} used={used} onChange={(c) => up({ color2: c === "none" ? undefined : c }, "color2")} />
        </Section>
      )}
      {ls.every((x) => ["line", "arrow", "draw", "mark"].includes(x.k)) && (
        <Section title={label(l)}>
          <Colors label="Colour" value={l.color} used={used} onChange={(color) => up({ color }, "color")} />
          <Range label="Thickness" value={Math.round(l.sw ?? 6)} min={1} max={px(0.08)} onChange={(sw) => up({ sw }, "sw")} />
        </Section>
      )}
      {ls.every((x) => x.k === "blur" || x.k === "pixel") && (
        <Section title="Hide">
          <Range label="Strength" value={Math.round(l.sw ?? 14)} min={px(0.006)} max={px(0.09)} onChange={(sw) => up({ sw }, "sw")} />
          <p className="text-xs text-muted">Hides whatever is underneath, in every picture you save.</p>
        </Section>
      )}
      <Section title={many ? `${ls.length} things together` : "Place"}>
        <div className="grid grid-cols-6 gap-1">
          {([["l", "Left", AlignStartVertical], ["c", "Centre", AlignCenterVertical], ["r", "Right", AlignEndVertical], ["t", "Top", AlignStartHorizontal], ["m", "Middle", AlignCenterHorizontal], ["b", "Bottom", AlignEndHorizontal]] as const).map(([k, n, Ic]) => <button key={k} type="button" title={`${n}${many ? "" : " of the page"}`} aria-label={`Align ${n.toLowerCase()}`} onClick={() => acts.align(k)} className={pill()}><Ic className="size-4" /></button>)}
        </div>
        {ls.length > 2 && (
          <div className="flex gap-1">
            <button type="button" onClick={() => acts.align("h")} className={wideBtn}><AlignHorizontalSpaceAround className="size-4" /> Even across</button>
            <button type="button" onClick={() => acts.align("v")} className={wideBtn}><AlignVerticalSpaceAround className="size-4" /> Even down</button>
          </div>
        )}
        {!["blur", "pixel"].includes(l.k) && <Range label="See-through" value={Math.round((1 - (l.o ?? 1)) * 100)} min={0} max={95} suffix="%" onChange={(v) => up({ o: 1 - v / 100 }, "o")} />}
        {!many && (
          <div className="grid grid-cols-2 gap-2">
            {([["x", "Across"], ["y", "Down"], ["w", "Width"], ["h", "Height"], ["r", "Turn"]] as const).filter(([k]) => !(k === "h" && l.k === "text")).map(([k, n]) => (
              <label key={k} className="flex items-center gap-2 text-xs text-muted">
                <span className="w-11 shrink-0">{n}</span>
                <input type="number" aria-label={n} value={Math.round(l[k] ?? 0)} onChange={(e) => { const v = +e.target.value; if (Number.isFinite(v)) up({ [k]: k === "w" || k === "h" ? Math.max(1, v) : v }, k); }} className={cx(inputCls, "tabular h-8 min-w-0 px-2")} />
              </label>
            ))}
          </div>
        )}
      </Section>
      {!ls.some((x) => ["blur", "pixel", "text"].includes(x.k)) && (
        <Section title="Shadow and mixing" open={!!l.shadow || !!l.blend}>
          {(all("pic") || all("shape") || all("icon")) && <Toggle label="Shadow" checked={!!l.shadow} onChange={(shadow) => up({ shadow })} />}
          {l.shadow && <Range label="Shadow size" value={l.eamt ?? 40} min={0} max={100} onChange={(eamt) => up({ eamt }, "eamt")} />}
          <Mix l={l} up={up} />
        </Section>
      )}
    </div>
  );
}
function Mix({ l, up }: { l: Layer; up: (p: Partial<Layer>) => void }) {
  return (
    <label className="block">
      <Label>Mix with what&apos;s below</Label>
      <Select value={l.blend ?? "source-over"} onChange={(v) => up({ blend: v === "source-over" ? undefined : (v as Layer["blend"]) })}>
        {BLENDS.map(([v, n]) => <option key={v} value={v}>{n}</option>)}
      </Select>
    </label>
  );
}
function ShapePick({ value, keys, onChange }: { value: string; keys: string[]; onChange: (s: string) => void }) {
  return (
    <div className="grid grid-cols-7 gap-1">
      {keys.map((k) => <button key={k} type="button" title={SHAPES[k].name} aria-label={SHAPES[k].name} aria-pressed={value === k} onClick={() => onChange(k)} className={cx("aspect-square rounded-lg p-1.5", value === k ? "bg-brand-500/25 text-fg" : "text-muted hover:bg-surface")}><svg viewBox="0 0 100 100" className="size-full" aria-hidden><path d={SHAPES[k].d} fill="currentColor" fillRule="evenodd" /></svg></button>)}
    </div>
  );
}
export function FontPick({ value, onChange }: { value?: string; onChange: (f: string) => void }) {
  const b = brand.use(), mine = [b.head, b.body].filter(Boolean) as string[];
  const opt = (f: (typeof STUDIO_FONTS)[number], k = "") => <option key={k + f.value} value={f.value} style={{ fontFamily: f.value }}>{f.label}</option>;
  return (
    <Select label="Font" value={value ?? STUDIO_FONTS[0].value} onChange={onChange} face={cx(inputCls, "text-[15px]")} style={{ fontFamily: value }}>
      {!!mine.length && <optgroup label="Your brand">{STUDIO_FONTS.filter((f) => mine.includes(f.value)).map((f) => opt(f, "b"))}</optgroup>}
      <optgroup label="All fonts">{STUDIO_FONTS.filter((f) => !mine.includes(f.value)).map((f) => opt(f))}</optgroup>
    </Select>
  );
}
function TextLook({ l, up, used, px }: { l: Layer; up: (p: Partial<Layer> | ((l: Layer) => Partial<Layer>), tag?: string) => void; used: string[]; px: (s: number) => number }) {
  const fx = l.effect ?? "none";
  return (
    <>
      <Section title="Text">
        <FontPick value={l.font} onChange={(font) => up({ font })} />
        <Range label="Size" value={Math.round(l.size ?? 40)} min={px(0.012)} max={px(0.5)} onChange={(size) => up({ size }, "size")} />
        <div className="flex gap-1.5">
          <button type="button" aria-label="Bold" aria-pressed={!!l.bold} className={pill(l.bold)} onClick={() => up({ bold: !l.bold })}><Bold className="size-4" /></button>
          <button type="button" aria-label="Italic" aria-pressed={!!l.italic} className={pill(l.italic)} onClick={() => up({ italic: !l.italic })}><Italic className="size-4" /></button>
          <button type="button" aria-label="Capitals" aria-pressed={!!l.caps} className={pill(l.caps)} onClick={() => up({ caps: !l.caps })}><CaseUpper className="size-4" /></button>
          {([["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]] as const).map(([a, Ic]) => <button key={a} type="button" aria-label={`Text ${a}`} aria-pressed={(l.align ?? "left") === a} className={pill((l.align ?? "left") === a)} onClick={() => up({ align: a })}><Ic className="size-4" /></button>)}
        </div>
        <PaintPick label="Colour" value={typeof l.fill === "object" ? l.fill : l.color} used={used} onChange={(v) => up(typeof v === "object" ? { fill: v, color: v.a } : { fill: undefined, color: v }, "color")} />
      </Section>
      <Section title="Effects">
        <Chips value={fx} onChange={(e) => up((x) => ({ effect: e === "none" ? undefined : e, ecol: x.ecol ?? (e === "neon" ? "#ff4fa3" : e === "outline" ? "#ffffff" : "#16201b"), eamt: x.eamt ?? 50 }))} options={FXS} />
        {fx !== "none" && <Range label="Strength" value={l.eamt ?? 50} min={0} max={100} onChange={(eamt) => up({ eamt }, "eamt")} />}
        {!["none", "lift", "hollow"].includes(fx) && <Colors label="Effect colour" value={l.ecol} used={used} onChange={(ecol) => up({ ecol }, "ecol")} />}
        <Range label="Curve" value={l.curve ?? 0} min={-100} max={100} onChange={(curve) => up({ curve: Math.abs(curve) < 4 ? undefined : curve }, "curve")} />
        {!l.curve && <Colors label="Box behind the words" none value={l.bg} used={used} onChange={(c) => up({ bg: c === "none" ? undefined : c }, "bg")} />}
      </Section>
      <Section title="Spacing" open={false}>
        {!l.curve && <Range label="Between lines" value={l.lh ?? 1.2} min={0.7} max={2.4} step={0.05} onChange={(lh) => up({ lh }, "lh")} />}
        <Range label="Between letters" value={Math.round((l.ls ?? 0) * 100)} min={-10} max={60} suffix="%" onChange={(v) => up({ ls: v / 100 }, "ls")} />
        <Mix l={l} up={up} />
      </Section>
    </>
  );
}

/* ---------- your brand ---------- */

export function BrandPanel({ apply, fonts, shuffle, logo, addLogo, used }: { apply: () => void; fonts: () => void; shuffle: () => void; logo: (f: File[]) => void; addLogo: () => void; used: string[] }) {
  const b = brand.use();
  const put = (c: string) => brand.set((v) => ({ ...v, colors: [...new Set([...v.colors, c.toLowerCase()])].slice(0, 12) }));
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted">Set it once. Your colours and fonts then come first in every picker.</p>
      <Section title="Colours">
        <div className="flex flex-wrap gap-1.5">
          {b.colors.map((c) => <button key={c} type="button" title={`${c}. Click to remove`} aria-label={`Remove ${c}`} onClick={() => brand.set((v) => ({ ...v, colors: v.colors.filter((x) => x !== c) }))} className="group relative size-10 rounded-xl border border-line-strong" style={{ background: c }}><span className="absolute inset-0 grid place-items-center rounded-xl bg-black/45 text-white opacity-0 group-hover:opacity-100">×</span></button>)}
          <Picker onDone={put} />
        </div>
        {!!used.length && <Button size="sm" variant="soft" className="w-full" onClick={() => brand.set((v) => ({ ...v, colors: used.slice(0, 6) }))}>Take them from this design</Button>}
        <div className="grid grid-cols-2 gap-1.5">
          <Button size="sm" variant="soft" disabled={b.colors.length < 2} onClick={apply}>Use on design</Button>
          <Button size="sm" variant="soft" onClick={shuffle}><RefreshCw className="size-3.5" /> New colours</Button>
        </div>
      </Section>
      <Section title="Fonts">
        <div><Label>Headings</Label><FontPick value={b.head} onChange={(head) => brand.set((v) => ({ ...v, head }))} /></div>
        <div><Label>Everything else</Label><FontPick value={b.body} onChange={(body) => brand.set((v) => ({ ...v, body }))} /></div>
        <Chips value="" onChange={(n) => { const p = PAIRS.find((x) => x.name === n)!; brand.set((v) => ({ ...v, head: p.head, body: p.body })); }} options={PAIRS.map((p) => [p.name, p.name] as const)} />
        <Button size="sm" variant="soft" className="w-full" disabled={!b.head && !b.body} onClick={fonts}>Use on design</Button>
      </Section>
      <Section title="Logo">
        {b.logo && <button type="button" aria-label="Add your logo to the page" onClick={addLogo} className={cx(tile, "h-28 w-full overflow-hidden p-3 [&>canvas]:w-auto")}><Mini l={{ id: "", k: "pic", src: b.logo, x: 0, y: 0, w: 100, h: 100 }} /></button>}
        <FileButton size="sm" variant="soft" className="w-full" accept="image/*,.svg" onFiles={logo}><ImagePlus className="size-4" /> {b.logo ? "Change the logo" : "Add your logo"}</FileButton>
      </Section>
    </div>
  );
}
/** Waits until the colour window closes, so dragging through colours doesn't add them all. */
function Picker({ onDone }: { onDone: (c: string) => void }) {
  const ref = useRef<HTMLInputElement>(null), cb = useRef(onDone);
  cb.current = onDone;
  useEffect(() => {
    const el = ref.current!, f = () => cb.current(el.value);
    el.addEventListener("change", f);
    return () => el.removeEventListener("change", f);
  }, []);
  return <label className="relative grid size-10 cursor-pointer place-items-center rounded-xl border border-dashed border-line-strong text-lg text-muted hover:text-fg" title="Add a colour">+<input ref={ref} type="color" aria-label="Add a brand colour" defaultValue="#2f9e5b" className="absolute inset-0 cursor-pointer opacity-0" /></label>;
}
export { artCanvas, paintCss };
