"use client";

import { AnimatePresence, motion } from "motion/react";
import { AlignCenter, AlignLeft, AlignRight, Bold, CaseUpper, Check, Clipboard, Download, ImagePlus, Italic, Loader2, Redo2, Undo2, X, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { encodeImage, fitImage } from "@/lib/compress";
import { drawTo, formatBytes, makeCanvas } from "@/lib/helpers";
import { dur, ease } from "@/lib/motion";
import { FONTS, fitText, type Obj } from "@/lib/paint";
import type { RunContext } from "@/lib/types";
import { typing } from "./stage";
import { Button, Label, Range, Segmented, Select, Toggle, cx } from "./ui";

/* ---------- jobs ---------- */

/** One cancellable job at a time, with status text and error toasts. */
export function useJob() {
  const [busy, setBusy] = useState<string | null>(null);
  const ab = useRef<AbortController | null>(null);
  const run = useCallback(async <T,>(fn: (ctx: RunContext) => Promise<T>): Promise<T | undefined> => {
    ab.current?.abort();
    const a = (ab.current = new AbortController());
    setBusy("Getting ready…");
    try {
      return await fn({ signal: a.signal, progress: (p, s) => !a.signal.aborted && setBusy(`${s ?? "Working"}${p > 0.01 && p < 1 ? ` · ${Math.round(p * 100)}%` : ""}`) });
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error((e as Error).message);
    } finally {
      if (ab.current === a) setBusy(null);
    }
  }, []);
  const cancel = useCallback(() => {
    ab.current?.abort();
    setBusy(null);
  }, []);
  return { busy, run, cancel };
}

export const saveBlob = (blob: Blob, name: string) => {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
};

export function Status({ s, onCancel, className }: { s: string | null; onCancel?: () => void; className?: string }) {
  return (
    <AnimatePresence>
      {s && (
        <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 6 }} transition={{ duration: dur.base, ease }} className={cx("flex items-center gap-2 rounded-xl border border-line bg-[var(--glass-strong)] px-3 py-2 text-sm", className)} role="status">
          <Loader2 className="size-4 shrink-0 animate-spin text-brand-500" />
          <span className="min-w-0 flex-1 truncate">{s}</span>
          {onCancel && (
            <button onClick={onCancel} aria-label="Cancel" className="text-muted hover:text-fg">
              <X className="size-4" />
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------- opening files ---------- */

/** Big drop area shown before a file is open. Also accepts paste. */
export function OpenDrop({ accept, title, hint, onFiles, multiple, children, icon: Icon = ImagePlus }: { accept: string; title: string; hint: string; onFiles: (f: File[]) => void; multiple?: boolean; children?: React.ReactNode; icon?: LucideIcon }) {
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  usePasteFiles(onFiles);
  return (
    <div
      onDragOver={(e) => (e.preventDefault(), setOver(true))}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        if (e.dataTransfer.files.length) onFiles([...e.dataTransfer.files]);
      }}
      className={cx("glass grid min-h-[52vh] place-items-center rounded-3xl p-6 text-center transition-colors", over && "ring-2 ring-brand-400")}
    >
      <div>
        <button onClick={() => ref.current?.click()} className="group mx-auto grid size-24 place-items-center rounded-3xl bg-brand-500/14 text-brand-600 transition-transform hover:-translate-y-1 dark:text-brand-300" aria-label={title}>
          <Icon className="size-10" strokeWidth={1.7} />
        </button>
        <h2 className="mt-5 font-display text-2xl font-semibold">{title}</h2>
        <p className="mx-auto mt-1.5 max-w-md text-[15px] text-muted">{hint}</p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button variant="primary" size="lg" onClick={() => ref.current?.click()}>
            Choose {multiple ? "files" : "a file"}
          </Button>
          {children}
        </div>
        <input ref={ref} hidden type="file" accept={accept} multiple={multiple} onChange={(e) => (e.target.files?.length && onFiles([...e.target.files]), (e.target.value = ""))} />
      </div>
    </div>
  );
}

export function usePasteFiles(onFiles: (f: File[]) => void) {
  const cb = useRef(onFiles);
  cb.current = onFiles;
  useEffect(() => {
    const p = (e: ClipboardEvent) => {
      const f = [...(e.clipboardData?.files ?? [])];
      if (f.length) (e.preventDefault(), cb.current(f));
    };
    addEventListener("paste", p);
    return () => removeEventListener("paste", p);
  }, []);
}

export function FileButton({ accept, onFiles, children, multiple, ...p }: { accept: string; onFiles: (f: File[]) => void; multiple?: boolean } & Omit<React.ComponentProps<typeof Button>, "onClick">) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button {...p} onClick={() => ref.current?.click()}>
        {children}
      </Button>
      <input ref={ref} hidden type="file" accept={accept} multiple={multiple} onChange={(e) => (e.target.files?.length && onFiles([...e.target.files]), (e.target.value = ""))} />
    </>
  );
}

/** A made-up landscape, so people can try an editor without a photo. */
export function samplePhoto(w = 1600, h = 1067): HTMLCanvasElement {
  const { canvas, ctx: c } = makeCanvas(w, h);
  const g = c.createLinearGradient(0, 0, 0, h * 0.7);
  g.addColorStop(0, "#35597a");
  g.addColorStop(0.55, "#e8a77b");
  g.addColorStop(1, "#f8dfae");
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  const s = c.createRadialGradient(w * 0.68, h * 0.42, 0, w * 0.68, h * 0.42, w * 0.3);
  s.addColorStop(0, "rgb(255 248 220 / .95)");
  s.addColorStop(0.16, "rgb(255 236 180 / .75)");
  s.addColorStop(1, "rgb(255 220 160 / 0)");
  c.fillStyle = s;
  c.fillRect(0, 0, w, h);
  const cols = ["#8d8fa3", "#5f6f80", "#3e5a5c", "#24443d", "#132a24"];
  cols.forEach((col, i) => {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w; x += 6) c.lineTo(x, h * (0.48 + i * 0.105) + Math.sin(x / (210 - i * 26) + i * 2.1) * h * (0.075 - i * 0.006) + Math.sin(x / (61 - i * 5) + i) * h * 0.018);
    c.lineTo(w, h);
    c.fill();
  });
  c.fillStyle = "#0d1f1a";
  for (let i = 0; i < 46; i++) {
    const x = ((i * 137.5) % 100) / 100 * w, b = h * (0.9 + ((i * 53) % 20) / 130), t = h * (0.09 + ((i * 31) % 17) / 160);
    c.beginPath();
    c.moveTo(x, b - t);
    c.lineTo(x + t * 0.24, b);
    c.lineTo(x - t * 0.24, b);
    c.fill();
  }
  return canvas;
}

/* ---------- shell ---------- */

export type Tab = { id: string; name: string; icon: LucideIcon };

export function EditorShell({ tabs, tab, onTab, bar, panel, children, busy, onCancel, hist }: {
  tabs: Tab[];
  tab: string;
  onTab: (t: string) => void;
  /** Buttons on the right of the top bar. */
  bar?: React.ReactNode;
  panel: React.ReactNode;
  children: React.ReactNode;
  busy?: string | null;
  onCancel?: () => void;
  hist?: { undo: () => void; redo: () => void; canUndo: boolean; canRedo: boolean };
}) {
  const h = useRef(hist);
  h.current = hist;
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || typing(e)) return;
      const key = e.key.toLowerCase();
      if (key === "z") (e.preventDefault(), e.shiftKey ? h.current?.redo() : h.current?.undo());
      if (key === "y") (e.preventDefault(), h.current?.redo());
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  }, []);
  return (
    <div className="glass overflow-hidden rounded-3xl">
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-2.5">
        {hist && (
          <>
            <Button size="sm" onClick={hist.undo} disabled={!hist.canUndo} aria-label="Undo" title="Undo (Ctrl+Z)">
              <Undo2 className="size-4" />
            </Button>
            <Button size="sm" onClick={hist.redo} disabled={!hist.canRedo} aria-label="Redo" title="Redo (Ctrl+Y)">
              <Redo2 className="size-4" />
            </Button>
          </>
        )}
        <span className="flex-1" />
        {bar}
      </div>
      <div className="grid lg:grid-cols-[84px_minmax(0,1fr)_300px]">
        <nav aria-label="Editor tools" className="flex gap-1 overflow-x-auto border-b border-line p-2 [scrollbar-width:none] lg:flex-col lg:border-b-0 lg:border-r">
          {tabs.map((t) => (
            <button key={t.id} onClick={() => onTab(t.id)} aria-pressed={tab === t.id} className={cx("relative flex min-w-16 flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11.5px] font-medium transition-colors", tab === t.id ? "text-brand-700 dark:text-brand-200" : "text-muted hover:bg-surface hover:text-fg")}>
              {tab === t.id && <motion.span layoutId="ed-tab" transition={{ duration: dur.base, ease }} className="absolute inset-0 rounded-xl bg-brand-500/16" />}
              <t.icon className="relative size-5" />
              <span className="relative">{t.name}</span>
            </button>
          ))}
        </nav>
        <div className="relative grid min-h-[46vh] min-w-0 grid-cols-[minmax(0,1fr)] place-items-center bg-[color-mix(in_oklab,var(--fg)_5%,var(--bg))] p-3 sm:p-6">
          {children}
          <Status s={busy ?? null} onCancel={onCancel} className="absolute bottom-4 left-1/2 z-30 w-72 max-w-[90%] -translate-x-1/2 shadow-lg" />
        </div>
        <div className="min-w-0 border-t border-line lg:border-l lg:border-t-0">
          <div className="space-y-4 overflow-y-auto p-4 lg:max-h-[78vh]">{panel}</div>
        </div>
      </div>
    </div>
  );
}

/* ---------- controls ---------- */

export const SWATCH = ["#111827", "#ffffff", "#e5484d", "#f2820d", "#f5c400", "#2f9e5b", "#1597a5", "#2f6fdb", "#8a4fd3", "#e0559b"];
export function Swatches({ label, value, onChange, none, colors = SWATCH }: { label: string; value?: string; onChange: (c: string) => void; none?: boolean; colors?: string[] }) {
  return (
    <div>
      <Label>{label}</Label>
      <div className="flex flex-wrap items-center gap-1.5">
        {none && (
          <button type="button" aria-label={`${label}: none`} title="None" onClick={() => onChange("none")} className={cx("grid size-7 place-items-center rounded-lg border border-line bg-[linear-gradient(135deg,transparent_47%,#e5484d_47%,#e5484d_53%,transparent_53%)]", (!value || value === "none") && "ring-2 ring-brand-400 ring-offset-1 ring-offset-[var(--glass-strong)]")} />
        )}
        {colors.map((c) => (
          <button key={c} type="button" aria-label={`${label}: ${c}`} onClick={() => onChange(c)} className={cx("size-7 rounded-lg border border-line", value?.toLowerCase() === c && "ring-2 ring-brand-400 ring-offset-1 ring-offset-[var(--glass-strong)]")} style={{ background: c }} />
        ))}
        <label className="relative size-7 cursor-pointer overflow-hidden rounded-lg border border-line bg-[conic-gradient(red,yellow,lime,cyan,blue,magenta,red)]" title="Any colour">
          <input type="color" aria-label={`${label}: pick any colour`} value={/^#[0-9a-f]{6}$/i.test(value ?? "") ? value : "#2f9e5b"} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
        </label>
      </div>
    </div>
  );
}

const pill = (on?: boolean) => cx("grid h-9 flex-1 place-items-center rounded-lg border border-line text-sm transition-colors", on ? "bg-brand-500 text-white" : "bg-surface hover:bg-[var(--line)]");

/** Look of the selected object, or of the next one drawn. */
export function ObjPanel({ o, set, base }: { o: Partial<Obj> & { k: Obj["k"] }; set: (p: Partial<Obj>, tag?: string) => void; base: number }) {
  const px = (share: number) => Math.max(1, Math.round(base * share));
  const isText = o.k === "text", hide = o.k === "blur" || o.k === "pixel";
  const shape = ["rect", "ellipse", "triangle", "star"].includes(o.k), stroke = shape || ["line", "arrow", "draw", "mark", "check", "cross"].includes(o.k);
  return (
    <div className="space-y-4">
      {isText && (
        <>
          <label className="block">
            <Label>Font</Label>
            <Select value={o.font ?? FONTS[0].value} onChange={(font) => set({ font })}>
              {FONTS.map((f) => (
                <option key={f.value} value={f.value}>
                  {f.label}
                </option>
              ))}
            </Select>
          </label>
          <Range label="Size" value={Math.round(o.size ?? 40)} min={px(0.012)} max={px(0.4)} onChange={(size) => set({ size }, "size")} />
          <div className="flex gap-1.5">
            <button type="button" aria-label="Bold" aria-pressed={!!o.bold} className={pill(o.bold)} onClick={() => set({ bold: !o.bold })}><Bold className="size-4" /></button>
            <button type="button" aria-label="Italic" aria-pressed={!!o.italic} className={pill(o.italic)} onClick={() => set({ italic: !o.italic })}><Italic className="size-4" /></button>
            <button type="button" aria-label="Capitals" aria-pressed={!!o.caps} className={pill(o.caps)} onClick={() => set({ caps: !o.caps })}><CaseUpper className="size-4" /></button>
            {([["left", AlignLeft], ["center", AlignCenter], ["right", AlignRight]] as const).map(([a, I]) => (
              <button key={a} type="button" aria-label={`Align ${a}`} aria-pressed={(o.align ?? "left") === a} className={pill((o.align ?? "left") === a)} onClick={() => set({ align: a })}><I className="size-4" /></button>
            ))}
          </div>
        </>
      )}
      {!hide && o.k !== "emoji" && o.k !== "image" && <Swatches label={shape ? "Outline" : "Colour"} none={shape} value={o.color} onChange={(color) => set({ color }, "color")} />}
      {shape && <Swatches label="Fill" none value={o.fill} onChange={(fill) => set({ fill }, "fill")} />}
      {isText && <Swatches label="Label behind text" none value={o.bg} onChange={(bg) => set({ bg: bg === "none" ? undefined : bg }, "bg")} />}
      {isText && <Swatches label="Text outline" none value={o.outline} onChange={(c) => set({ outline: c === "none" ? undefined : c }, "outline")} />}
      {isText && <Range label="Line spacing" value={o.lh ?? 1.2} min={0.8} max={2.4} step={0.05} onChange={(lh) => set({ lh }, "lh")} />}
      {isText && <Range label="Letter spacing" value={Math.round((o.ls ?? 0) * 100)} min={-8} max={60} suffix="%" onChange={(v) => set({ ls: v / 100 }, "ls")} />}
      {stroke && <Range label={o.k === "mark" ? "Marker width" : "Line width"} value={Math.round(o.sw ?? 6)} min={shape ? 0 : 1} max={px(o.k === "mark" ? 0.12 : 0.05)} onChange={(sw) => set({ sw }, "sw")} />}
      {hide && <Range label="Strength" value={Math.round(o.sw ?? 14)} min={px(0.006)} max={px(0.09)} onChange={(sw) => set({ sw }, "sw")} />}
      {(o.k === "rect" || o.k === "image" || o.k === "cover" || hide) && <Range label="Round corners" value={Math.round(o.radius ?? 0)} min={0} max={px(0.3)} onChange={(radius) => set({ radius }, "radius")} />}
      {!hide && <Range label="Opacity" value={Math.round((o.o ?? 1) * 100)} min={5} max={100} suffix="%" onChange={(v) => set({ o: v / 100 }, "o")} />}
      {(isText || shape || o.k === "image" || o.k === "arrow" || o.k === "line") && <Toggle label="Shadow" checked={!!o.shadow} onChange={(shadow) => set({ shadow })} />}
    </div>
  );
}
/** Apply a change and keep text boxes the right height. */
export const tweak = (o: Obj, p: Partial<Obj>): Obj => fitText({ ...o, ...p });

export function Chips<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: readonly (readonly [T, string])[]; className?: string }) {
  return (
    <div className={cx("flex flex-wrap gap-1.5", className)}>
      {options.map(([v, n]) => (
        <button key={v} type="button" onClick={() => onChange(v)} aria-pressed={v === value} className={cx("rounded-lg border px-2.5 py-1.5 text-[13px] font-medium transition-colors", v === value ? "border-brand-500 bg-brand-500 text-white" : "border-line bg-surface hover:bg-[var(--line)]")}>
          {n}
        </button>
      ))}
    </div>
  );
}

/* ---------- export ---------- */

/** Save panel shared by the picture editors. `render(scale)` returns the finished picture. */
export function ExportPanel({ w, h, name, render, alpha = true, scales = true }: { w: number; h: number; name: string; render: (scale: number) => HTMLCanvasElement | Promise<HTMLCanvasElement>; alpha?: boolean; scales?: boolean }) {
  const [type, setType] = useState<"image/png" | "image/jpeg" | "image/webp">("image/png");
  const [q, setQ] = useState(92);
  const [k, setK] = useState("1");
  const [limit, setLimit] = useState(false);
  const [kb, setKb] = useState(200);
  const [unit, setUnit] = useState<"KB" | "MB">("KB");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState("");
  const make = async (t: typeof type) => {
    let c = await render(+k);
    if (t === "image/jpeg") c = drawTo(c, c.width, c.height, true).canvas;
    const max = kb * (unit === "MB" ? 1048576 : 1024);
    return limit ? fitImage(c, t, { min: 0, max }) : encodeImage(c, t, t === "image/png" ? 1 : q / 100);
  };
  const go = async (copy: boolean) => {
    setBusy(true);
    await new Promise((r) => setTimeout(r, 30));
    try {
      const b = await make(copy ? "image/png" : type);
      if (copy) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": b })]);
        toast.success("Copied. Paste it anywhere");
      } else {
        saveBlob(b, `${name}.${type.split("/")[1].replace("jpeg", "jpg")}`);
        setDone(formatBytes(b.size));
        toast.success(`Saved, ${formatBytes(b.size)}`);
      }
    } catch (e) {
      toast.error((e as Error).message);
    }
    setBusy(false);
  };
  return (
    <div className="space-y-4">
      <Segmented value={type} onChange={setType} options={[{ value: "image/png", label: "PNG" }, { value: "image/jpeg", label: "JPG" }, { value: "image/webp", label: "WebP" }]} />
      {scales && (
        <div>
          <Label hint={`${Math.round(w * +k)} × ${Math.round(h * +k)} px`}>Size</Label>
          <Chips value={k} onChange={setK} options={[["0.5", "½"], ["1", "Full"], ["2", "2×"], ["3", "3×"]]} />
        </div>
      )}
      <Toggle label="Keep under a file size" checked={limit} onChange={setLimit} />
      {limit ? (
        <div className="flex gap-2">
          <input aria-label="Maximum size" type="number" min={1} value={kb} onChange={(e) => setKb(Math.max(1, +e.target.value))} className="h-10 w-full rounded-xl border border-line bg-[var(--glass-strong)] px-3 text-sm" />
          <Segmented value={unit} onChange={setUnit} options={[{ value: "KB", label: "KB" }, { value: "MB", label: "MB" }]} />
        </div>
      ) : (
        type !== "image/png" && <Range label="Quality" value={q} min={20} max={100} suffix="%" onChange={setQ} />
      )}
      {alpha && type === "image/jpeg" && <p className="text-xs text-muted">JPG can't be see-through, so empty areas turn white.</p>}
      <Button variant="primary" size="lg" className="w-full" disabled={busy} onClick={() => go(false)}>
        {busy ? <Loader2 className="size-4 animate-spin" /> : <Download className="size-4" />} Save picture
      </Button>
      <Button variant="soft" className="w-full" disabled={busy} onClick={() => go(true)}>
        <Clipboard className="size-4" /> Copy to clipboard
      </Button>
      {done && (
        <p className="flex items-center gap-1.5 text-sm text-muted">
          <Check className="size-4 text-[var(--ok)]" /> Last save: {done}
        </p>
      )}
    </div>
  );
}
