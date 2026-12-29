"use client";

import { AnimatePresence, motion } from "motion/react";
import { Clapperboard, ArrowDown, ArrowUp, Check, ChevronLeft, ClipboardPaste, Copy, Download, FilePlus2, Group, House, Image as ImageIcon, Keyboard, Layers, LayoutTemplate, Lock, LockOpen, Maximize2, Minimize2, Minus, MousePointer2, PaintBucket, Palette, Pencil, Plus, Redo2, Scaling, Shapes, SlidersHorizontal, Trash2, Type, Undo2, Ungroup, X, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Chips, saveBlob, Status, useJob } from "@/components/editor";
import { typing, useHistory } from "@/components/stage";
import { Button, Kbd, Label, NumberField, Range, Segmented, Toggle, cx, inputCls } from "@/components/ui";
import { runAI, rgbaToBlob } from "@/lib/ai";
import { eraseArea } from "@/lib/erase";
import { canvasBlob, drawTo, formatBytes, loadBitmap, makeCanvas } from "@/lib/helpers";
import { dur, ease } from "@/lib/motion";
import { readyFonts } from "@/lib/paint";
import { Board, grow, type BoardTool } from "./board";
import { artCanvas, drawPage, fit, renderPage, snug, toObj, toPicture } from "./draw";
import { PAIRS, studioFonts } from "./fonts";
import { bounds, colorsOf, copyLayers, page, recolor, SIZES, sizeName, uid, withGroups, type Design, type Layer, type Page } from "./model";
import { BgPanel, BrandPanel, Colors, EditPanel, ElementsPanel, LayersPanel, PhotosPanel, sized, TemplateGrid, TextPanel, tile, type Acts } from "./panels";
import { refit } from "./refit";
import { savePages, tooBig, zip, type Out } from "./save";
import { addCanvas, addPicture, brand, isMemory, leaveNote, loadPic, packProject, pic, saveProject, usePics, type Project } from "./store";
import { build, type Template } from "./templates";

type Tab = "templates" | "text" | "photos" | "elements" | "bg" | "draw" | "brand" | "layers" | "edit";
const TABS: [Tab, string, LucideIcon][] = [["templates", "Templates", LayoutTemplate], ["text", "Text", Type], ["photos", "Photos", ImageIcon], ["elements", "Elements", Shapes], ["bg", "Background", PaintBucket], ["draw", "Draw", Pencil], ["brand", "Brand", Palette], ["layers", "Layers", Layers]];
const PALETTES = [["#0f3d3e", "#e2703a", "#f6c667", "#fbf2e3"], ["#2b2d6e", "#ff5d8f", "#ffd23f", "#eef0ff"], ["#1f4a40", "#8fbf6a", "#f0a04b", "#fdf6ea"], ["#3a0f3f", "#c22a5a", "#ff9e5c", "#ffe9d6"], ["#17324d", "#2f8fb8", "#7fd1c1", "#f4efe4"], ["#33251a", "#a5562c", "#e8b04c", "#f7ecd9"], ["#1c1a14", "#e5333f", "#ffcf3f", "#ffffff"], ["#25204a", "#6f5cff", "#8fe3c4", "#f3f0ff"]];

let clip: Layer[] = [];

export function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const f = () => setW(ref.current?.clientWidth ?? 0);
    f();
    const ro = new ResizeObserver(f);
    ro.observe(ref.current!);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/** Saves a moment after the last change, and right away when the page is hidden or closed. */
export function useAutosave(make: () => Project, key: unknown) {
  const [state, setState] = useState<"saved" | "saving" | "off">("saved");
  const mk = useRef(make), first = useRef(true), due = useRef<ReturnType<typeof setTimeout> | null>(null);
  mk.current = make;
  const now = useCallback(async () => {
    if (due.current) clearTimeout(due.current);
    due.current = null;
    const p = mk.current();
    const ok = await saveProject(p);
    setState(ok ? "saved" : "off");
    return p;
  }, []);
  useEffect(() => {
    if (first.current) return void (first.current = false);
    setState("saving");
    if (due.current) clearTimeout(due.current);
    due.current = setTimeout(() => void now(), 700);
  }, [key, now]);
  useEffect(() => {
    const f = () => document.visibilityState === "hidden" && due.current && void now();
    // A closing page can't wait for the database, so leave a note that is read back next time.
    const g = () => {
      if (!due.current) return;
      leaveNote(mk.current());
      void now();
    };
    document.addEventListener("visibilitychange", f);
    addEventListener("pagehide", g);
    return () => (document.removeEventListener("visibilitychange", f), removeEventListener("pagehide", g), void (due.current && now()));
  }, [now]);
  return { state, now };
}

export function IconBtn({ icon: I, label, on, className, ...p }: { icon: LucideIcon; label: string; on?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" title={label} aria-label={label} aria-pressed={on} {...p} className={cx("grid size-9 shrink-0 place-items-center rounded-lg transition-colors disabled:opacity-35", on ? "bg-brand-500/20" : "hover:bg-surface", className)}>
      <I className="size-[18px]" />
    </button>
  );
}
export function Sheet({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const was = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const k = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[data-menu]") && (e.stopPropagation(), close.current());
    addEventListener("keydown", k, true);
    return () => (removeEventListener("keydown", k, true), was?.focus?.());
  }, []);
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: dur.fast }} className="fixed inset-0 z-[70] grid place-items-center bg-black/45 p-3" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <motion.div ref={ref} tabIndex={-1} role="dialog" aria-modal aria-label={title} initial={{ y: 10 }} animate={{ y: 0 }} exit={{ y: 6 }} transition={{ duration: dur.base, ease }} className={cx("max-h-[88dvh] w-full overflow-y-auto rounded-3xl border border-line bg-[var(--card)] p-5 shadow-2xl outline-none", wide ? "max-w-3xl" : "max-w-md")}>
        <div className="mb-4 flex items-center justify-between">
          <h2 className="font-display text-xl font-semibold">{title}</h2>
          <IconBtn icon={X} label="Close" onClick={onClose} />
        </div>
        {children}
      </motion.div>
    </motion.div>
  );
}

function PageShot({ d, p, on, i, onClick }: { d: Design; p: Page; on: boolean; i: number; onClick: () => void }) {
  const ref = useRef<HTMLCanvasElement>(null), v = usePics();
  const h = 58, w = Math.max(30, Math.min(110, (h * d.w) / d.h));
  useEffect(() => {
    const t = setTimeout(() => {
      const c = ref.current;
      if (!c) return;
      const x = c.getContext("2d")!;
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.clearRect(0, 0, c.width, c.height);
      x.scale(c.width / d.w, c.height / d.h);
      drawPage(x, d, p, 260);
    }, on ? 120 : 0);
    return () => clearTimeout(t);
  }, [d.w, d.h, p, v, on, d]);
  return (
    <button type="button" aria-label={`Page ${i + 1}`} aria-current={on} onClick={onClick} className="group shrink-0 text-center text-[11px] text-muted">
      <canvas ref={ref} width={w * 2} height={h * 2} style={{ width: w, height: h }} className={cx("block rounded-lg border bg-white transition-shadow", on ? "border-brand-500 ring-2 ring-brand-400" : "border-line-strong group-hover:border-brand-400")} />
      <span className={cx("mt-0.5 block", on && "font-semibold text-fg")}>{i + 1}</span>
    </button>
  );
}

const pickFile = (accept: string, multiple: boolean) =>
  new Promise<File[]>((ok) => {
    const i = document.createElement("input");
    i.type = "file";
    i.accept = accept;
    i.multiple = multiple;
    i.onchange = () => ok([...(i.files ?? [])]);
    i.click();
  });

export function DesignEditor({ project, onHome, shell, animate }: { project: Project; onHome: () => void; animate?: (p: Project) => void; shell: { full: boolean; setFull: (f: boolean) => void } }) {
  const hist = useHistory<Design>(project.data as Design);
  const d = hist.now;
  const [name, setName] = useState(project.name);
  const [pid, setPid] = useState(d.pages[0].id);
  const [sel, setSel] = useState<string[]>([]);
  const [tab, setTab] = useState<Tab>(d.pages.some((x) => x.layers.length) ? "text" : "templates");
  const [tool, setTool] = useState<BoardTool>("select");
  const [edit, setEdit] = useState<string | null>(null);
  const [crop, setCrop] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [sheet, setSheet] = useState<"size" | "save" | "keys" | null>(null);
  const [pen, setPen] = useState({ color: "#e2452f", size: 1.2, mark: false });
  const [eraser, setEraser] = useState(7);
  const assets = useRef(new Set(project.assets));
  const job = useJob();
  const pv = usePics();
  const myBrand = brand.use();
  const [wrap, W] = useWidth<HTMLDivElement>();
  const mode = W >= 1040 ? "wide" : W >= 700 ? "mid" : "slim";
  const p = d.pages.find((x) => x.id === pid) ?? d.pages[0];
  const pi = d.pages.indexOf(p);
  const u = Math.min(d.w, d.h);
  const ls = p.layers.filter((l) => sel.includes(l.id));
  const used = useMemo(() => colorsOf(d.pages).slice(0, 10), [d.pages]);
  const [fontsIn, setFontsIn] = useState(0);

  useEffect(() => studioFonts(), []);
  const fkey = [...new Set(d.pages.flatMap((x) => x.layers.filter((l) => l.k === "text").map((l) => `${l.font}${l.bold}${l.italic}`)))].join();
  useEffect(() => {
    let live = true;
    void readyFonts(d.pages.flatMap((x) => x.layers.filter((l) => l.k === "text").map(toObj))).then(() => live && setFontsIn((n) => n + 1));
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fkey]);

  /* ---------- saving ---------- */
  const thumb = useRef(project.thumb);
  const make = (): Project => {
    try {
      const k = 300 / Math.max(d.w, d.h), c = document.createElement("canvas");
      c.width = d.w * k;
      c.height = d.h * k;
      const x = c.getContext("2d")!;
      x.fillStyle = "#fff";
      x.fillRect(0, 0, c.width, c.height);
      x.scale(k, k);
      drawPage(x, d, d.pages[0], 400);
      thumb.current = c.toDataURL("image/webp", 0.8);
    } catch {}
    return { ...project, name: name.trim() || "My design", at: Date.now(), w: d.w, h: d.h, n: d.pages.length, thumb: thumb.current, data: d, assets: [...assets.current] };
  };
  const { state: saved, now: saveNow } = useAutosave(make, `${name}|${stampOf(d)}`);

  /* ---------- changes ---------- */
  const setPage = useCallback((f: (p: Page) => Page, tag?: string) => hist.set((o) => ({ ...o, pages: o.pages.map((x) => (x.id === p.id ? f(x) : x)) }), tag && tag + p.id), [hist, p.id]);
  const change = useCallback((f: (l: Layer[]) => Layer[], tag?: string) => setPage((x) => ({ ...x, layers: f(x.layers) }), tag), [setPage]);
  const up = (v: Partial<Layer> | ((l: Layer) => Partial<Layer>), tag?: string) => change((o) => o.map((l) => (sel.includes(l.id) && !l.lock ? fit({ ...l, ...(typeof v === "function" ? v(l) : v) }) : l)), tag && tag + sel.join());
  const pickTab = (t: Tab) => {
    setTab(t);
    setTool(t === "draw" ? (pen.mark ? "mark" : "draw") : "select");
    setCrop(null);
    if (t === "draw") setSel([]);
  };
  const select = useCallback((ids: string[]) => {
    setSel(ids);
    setTool((t) => (t === "erase" ? "select" : t));
    if (mode !== "wide") setTab((t) => (ids.length ? (t === "layers" ? t : "edit") : t === "edit" ? "elements" : t));
  }, [mode]);
  const place = (raw: Partial<Layer>[], at?: [number, number]) => {
    const f = raw.map((l) => fit({ id: uid(), x: 0, y: 0, w: 100, h: 100, ...l } as Layer));
    const b = bounds(f), dx = (at?.[0] ?? d.w / 2) - b.x - b.w / 2, dy = (at?.[1] ?? d.h / 2) - b.y - b.h / 2, g = f.length > 1 ? uid() : undefined;
    // Step aside when something was just added in the same place.
    const off = p.layers.some((l) => Math.abs(l.x - f[0].x - dx) < 2 && Math.abs(l.y - f[0].y - dy) < 2) ? u * 0.04 : 0;
    const add = f.map((l) => ({ ...l, x: l.x + dx + off, y: l.y + dy + off, g: l.g ?? g }));
    change((o) => [...o, ...add]);
    setTool("select");
    select(add.map((l) => l.id));
    return add;
  };
  const addOne = async (l: Partial<Layer> & { k: Layer["k"] }) => {
    if (l.k === "text") await readyFonts([toObj({ id: "", x: 0, y: 0, w: 1, h: 1, ...l } as Layer)]);
    place([l]);
  };
  const addMany = async (l: Partial<Layer>[]) => {
    await readyFonts(l.filter((x) => x.k === "text").map((x) => toObj({ id: "", x: 0, y: 0, w: 1, h: 1, ...x } as Layer)));
    place(l);
  };

  const keepPics = async (files: File[]) => {
    const out: { id: string; w: number; h: number }[] = [];
    for (const f of files) {
      try {
        const a = await addPicture(f, f.name);
        assets.current.add(a.id);
        out.push(a);
      } catch (e) {
        toast.error((e as Error).message);
      }
    }
    return out;
  };
  const addFiles = (files: File[], at?: [number, number], on?: string | null) =>
    job.run(async (ctx) => {
      ctx.progress(0, files.length > 1 ? `Opening ${files.length} photos` : "Opening the photo");
      const got = await keepPics(files);
      if (!got.length) return;
      const target = on ? p.layers.find((l) => l.id === on) : undefined;
      if (target) {
        const first = got.shift()!;
        change((o) => o.map((l) => (l.id === on ? { ...l, src: first.id, was: undefined, px: 0, py: 0, zoom: 1 } : l)));
      } else {
        // The first photos fill the template's own frames, if it still has drawn ones.
        const spare = at ? [] : p.layers.filter((l) => l.k === "pic" && !l.src && !l.lock && !l.hide);
        if (spare.length) {
          const m = new Map(spare.slice(0, got.length).map((l, i) => [l.id, got[i].id]));
          change((o) => o.map((l) => (m.has(l.id) ? { ...l, src: m.get(l.id), px: 0, py: 0 } : l)));
          got.splice(0, m.size);
        }
      }
      const inside = at && at[0] > 0 && at[1] > 0 && at[0] < d.w && at[1] < d.h ? at : ([d.w / 2, d.h / 2] as [number, number]);
      if (got.length) {
        const add = got.map((a, i) => ({ id: uid(), k: "pic" as const, src: a.id, ...sized(a.w, a.h, u * (got.length > 1 ? 0.5 : 0.7)), i })).map(({ i, ...l }) => ({ ...l, x: inside[0] - l.w / 2 + i * u * 0.05, y: inside[1] - l.h / 2 + i * u * 0.05 }) as Layer);
        change((o) => [...o, ...add]);
        select(add.map((l) => l.id));
      }
    });

  const del = () => {
    if (!sel.length) return;
    const ok = p.layers.filter((l) => sel.includes(l.id) && !l.lock).map((l) => l.id);
    if (!ok.length) return void toast("That's locked. Unlock it first.");
    change((o) => o.filter((l) => !ok.includes(l.id)));
    select([]);
  };
  const dup = () => {
    if (!ls.length) return;
    const c = copyLayers(ls, u * 0.03, u * 0.03).map((l) => ({ ...l, lock: false }));
    change((o) => [...o, ...c]);
    select(c.map((l) => l.id));
  };
  /** Move the picked layers one step, or all the way, keeping their own order. */
  const stack = (by: 1 | -1, far = false) =>
    change((o) => {
      const mine = o.filter((l) => sel.includes(l.id)), rest = o.filter((l) => !sel.includes(l.id));
      if (!mine.length) return o;
      const at = o.slice(0, by > 0 ? o.lastIndexOf(mine.at(-1)!) : o.indexOf(mine[0])).filter((l) => !sel.includes(l.id)).length;
      const to = far ? (by > 0 ? rest.length : 0) : Math.max(0, Math.min(rest.length, at + by));
      return [...rest.slice(0, to), ...mine, ...rest.slice(to)];
    });
  const group = () => {
    if (ls.length < 2) return;
    const g = uid();
    change((o) => {
      const mine = o.filter((l) => sel.includes(l.id)).map((l) => ({ ...l, g })), top = o.lastIndexOf(o.filter((l) => sel.includes(l.id)).at(-1)!);
      return [...o.slice(0, top + 1).filter((l) => !sel.includes(l.id)), ...mine, ...o.slice(top + 1)];
    });
  };
  const ungroup = () => change((o) => o.map((l) => (sel.includes(l.id) ? { ...l, g: undefined } : l)));
  const lock = () => change((o) => o.map((l) => (sel.includes(l.id) ? { ...l, lock: !ls.every((x) => x.lock) } : l)));
  const nudge = (x: number, y: number) => change((o) => o.map((l) => (sel.includes(l.id) && !l.lock ? { ...l, x: l.x + x, y: l.y + y } : l)), "nudge");
  const align: Acts["align"] = (how) =>
    change((o) => {
      const on = o.filter((l) => sel.includes(l.id) && !l.lock);
      if (!on.length) return o;
      const box = on.length > 1 && !(on[0].g && on.every((l) => l.g === on[0].g)) ? bounds(on) : { x: 0, y: 0, w: d.w, h: d.h };
      // Things in one group line up as a block.
      const sets = new Map<string, Layer[]>();
      for (const l of on) sets.set(l.g ?? l.id, [...(sets.get(l.g ?? l.id) ?? []), l]);
      const blocks = [...sets.values()].map((x) => ({ x, b: bounds(x.map((l) => (sets.size === 1 && x.length === 1 && how !== "l" && how !== "r" ? l : l))) }));
      const by = new Map<string, [number, number]>();
      if (how === "h" || how === "v") {
        const k = how === "h" ? "x" : "y", s = how === "h" ? "w" : "h", sorted = blocks.sort((a, b) => a.b[k] - b.b[k]);
        const gap = (box[s] - sorted.reduce((n, q) => n + q.b[s], 0)) / Math.max(1, sorted.length - 1);
        let at = box[k];
        for (const q of sorted) (q.x.forEach((l) => by.set(l.id, how === "h" ? [at - q.b.x, 0] : [0, at - q.b.y])), (at += q.b[s] + gap));
      } else
        for (const q of blocks) {
          const m: [number, number] = [how === "l" ? box.x - q.b.x : how === "c" ? box.x + box.w / 2 - q.b.x - q.b.w / 2 : how === "r" ? box.x + box.w - q.b.x - q.b.w : 0, how === "t" ? box.y - q.b.y : how === "m" ? box.y + box.h / 2 - q.b.y - q.b.h / 2 : how === "b" ? box.y + box.h - q.b.y - q.b.h : 0];
          q.x.forEach((l) => by.set(l.id, m));
        }
      return o.map((l) => (by.has(l.id) ? { ...l, x: l.x + by.get(l.id)![0], y: l.y + by.get(l.id)![1] } : l));
    });

  /* ---------- pages ---------- */
  const goPage = (id: string) => (setPid(id), setSel([]), setEdit(null), setCrop(null));
  const addPage = (copy: boolean) => {
    const n = copy ? { ...page(p.bg), layers: copyLayers(p.layers) } : page(p.bg.k === "paint" ? p.bg : undefined);
    hist.set((o) => ({ ...o, pages: [...o.pages.slice(0, pi + 1), n, ...o.pages.slice(pi + 1)] }));
    goPage(n.id);
  };
  const delPage = () => {
    if (d.pages.length < 2) return;
    hist.set((o) => ({ ...o, pages: o.pages.filter((x) => x.id !== p.id) }));
    goPage(d.pages[pi ? pi - 1 : 1].id);
  };
  const movePage = (by: number) => hist.set((o) => {
    const a = [...o.pages], j = pi + by;
    if (j < 0 || j >= a.length) return o;
    [a[pi], a[j]] = [a[j], a[pi]];
    return { ...o, pages: a };
  });
  const resize = (w: number, h: number, copy: boolean) => {
    const next: Design = { w, h, pages: d.pages.map((x) => refit(x, d.w, d.h, w, h)) };
    setSheet(null);
    setZoom(1);
    setSel([]);
    if (!copy) return hist.set(next);
    const n: Project = { ...make(), id: uid(), name: `${name} (${sizeName(w, h)})`, w, h, data: next };
    void saveProject(n).then(() => toast.success(`Saved as a new project: ${n.name}`));
  };
  const useTemplate = async (t: Template) => {
    const b = await build(t), ps = b.pages.map((x) => refit(x, b.w, b.h, d.w, d.h));
    const blank = !p.layers.length;
    hist.set((o) => ({ ...o, pages: ps.length === 1 ? o.pages.map((x) => (x.id === p.id ? { ...ps[0], id: p.id } : x)) : o.pages.length === 1 && blank ? ps : [...o.pages.slice(0, pi + 1), ...ps, ...o.pages.slice(pi + 1)] }));
    setSel([]);
    if (ps.length > 1) goPage(ps[0].id);
    if (!blank && ps.length === 1) toast(`${t.name} replaced this page`, { action: { label: "Undo", onClick: () => hist.undo() } });
  };

  /* ---------- picture tools ---------- */
  const one = ls.length === 1 ? ls[0] : null;
  const srcOf = async (l: Layer) => (l.src ? await loadPic(l.src) : artCanvas(l.art ?? "hills", l.w / l.h));
  const swap = async (l: Layer, c: HTMLCanvasElement, what: string) => {
    const id = await addCanvas(c, what);
    assets.current.add(id);
    change((o) => o.map((x) => (x.id === l.id ? { ...x, src: id, was: x.was ?? x.src ?? `art:${x.art ?? "hills"}` } : x)));
  };
  const cutout = () =>
    one && job.run(async (ctx) => {
      const c = await srcOf(one);
      if (!c) throw new Error("That picture is missing.");
      const k = Math.min(1, 2048 / Math.max(c.width, c.height));
      const r = await runAI<{ data: Uint8ClampedArray; width: number; height: number }>("removebg", { blob: await canvasBlob(drawTo(c, c.width * k, c.height * k).canvas), portrait: false }, ctx);
      const mask = await loadBitmap(await rgbaToBlob(r)), out = drawTo(c, c.width, c.height);
      // Only its outline is used, so the photo keeps its full sharpness.
      out.ctx.globalCompositeOperation = "destination-in";
      out.ctx.drawImage(mask, 0, 0, c.width, c.height);
      await swap(one, out.canvas, "cut-out.png");
      toast.success("Background removed");
    });
  const erase = (pts: [number, number][], sw: number) => {
    const l = p.layers.find((x) => x.id === sel[0]);
    if (l?.k !== "pic") return;
    void job.run(async (ctx) => {
      const c = await srcOf(l);
      if (!c) throw new Error("That picture is missing.");
      const m = makeCanvas(c.width, c.height), t = toPicture(l, c.width, c.height);
      m.ctx.setTransform(t.a, t.b, t.c, t.d, t.e, t.f);
      m.ctx.lineWidth = sw;
      m.ctx.lineCap = m.ctx.lineJoin = "round";
      m.ctx.beginPath();
      pts.forEach((q, i) => (i ? m.ctx.lineTo(q[0], q[1]) : m.ctx.moveTo(q[0], q[1])));
      if (pts.length === 1) m.ctx.lineTo(pts[0][0] + 0.1, pts[0][1]);
      m.ctx.stroke();
      m.ctx.setTransform(1, 0, 0, 1, 0, 0);
      await swap(l, await eraseArea(drawTo(c, c.width, c.height).canvas, m.canvas, ctx), "erased.png");
    });
  };
  const acts: Acts = {
    align, cutout,
    replace: (f) => one && void addFiles(f.slice(0, 1), [one.x, one.y], one.id),
    erase: (on) => setTool(on ? "erase" : "select"),
    restore: () => one?.was && change((o) => o.map((l) => (l.id === one.id ? { ...l, src: one.was!.startsWith("art:") ? undefined : one.was, art: one.was!.startsWith("art:") ? one.was!.slice(4) : l.art, was: undefined } : l))),
    crop: () => one && setCrop(crop ? null : one.id),
  };

  /* ---------- keyboard ---------- */
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (typing(e) || sheet) return;
    const k = e.key.toLowerCase(), cmd = e.ctrlKey || e.metaKey, far = e.shiftKey;
    const step = far ? u * 0.02 : u * 0.002;
    const go = (f: () => void) => (e.preventDefault(), f());
    if (cmd) {
      if (k === "z") return go(far ? hist.redo : hist.undo);
      if (k === "y") return go(hist.redo);
      if (k === "a") return go(() => select(p.layers.filter((l) => !l.lock && !l.hide).map((l) => l.id)));
      if (k === "d") return go(dup);
      if (k === "g") return go(far ? ungroup : group);
      if (k === "s") return go(() => void saveNow().then(() => toast.success(isMemory() ? "This browser blocks storage. Use Export to keep your work" : "Saved on this device")));
      if (k === "0") return go(() => setZoom(1));
      if (k === "=" || k === "+") return go(() => setZoom((z) => Math.min(8, z * 1.25)));
      if (k === "-") return go(() => setZoom((z) => Math.max(0.25, z / 1.25)));
      return;
    }
    if (e.altKey) return;
    const m: Record<string, () => void> = { delete: del, backspace: del, arrowleft: () => nudge(-step, 0), arrowright: () => nudge(step, 0), arrowup: () => nudge(0, -step), arrowdown: () => nudge(0, step), "]": () => stack(1), "[": () => stack(-1), "}": () => stack(1, true), "{": () => stack(-1, true) };
    if (sel.length && m[k]) return go(m[k]);
    if (k === "escape") return crop ? setCrop(null) : tool !== "select" ? (setTool("select"), tab === "draw" && setTab("text")) : select([]);
    if (k === "enter" && one?.k === "text") return go(() => setEdit(one.id));
    if (k === "t") return go(() => void addOne({ k: "text", text: "Your words", size: u * 0.08, w: u * 0.6, font: myBrand.head ?? PAIRS[8].head, bold: true, color: "#16201b", align: "center" }));
    if (k === "?") return go(() => setSheet("keys"));
    if (k === "pagedown" && d.pages[pi + 1]) return go(() => goPage(d.pages[pi + 1].id));
    if (k === "pageup" && d.pages[pi - 1]) return go(() => goPage(d.pages[pi - 1].id));
  };
  const paste = (e?: ClipboardEvent) => {
    const files = [...(e?.clipboardData?.files ?? [])].filter((f) => f.type.startsWith("image/"));
    if (files.length) return void addFiles(files);
    const t = e?.clipboardData?.getData("text/plain") ?? "";
    if (clip.length && (!e || t === "kitnuvo:layers")) {
      const c = copyLayers(clip, u * 0.03, u * 0.03).map((l) => ({ ...l, lock: false }));
      change((o) => [...o, ...c]);
      select(c.map((l) => l.id));
    } else if (t.trim()) void addOne({ k: "text", text: t.trim().slice(0, 4000), size: u * 0.045, w: u * 0.7, font: myBrand.body ?? PAIRS[4].body, color: "#16201b", lh: 1.35 });
  };
  const clipKeys = useRef<{ copy: (e: ClipboardEvent, cut: boolean) => void; paste: typeof paste }>({ copy: () => {}, paste });
  clipKeys.current = {
    paste,
    copy: (e, cut) => {
      if (!ls.length || getSelection()?.toString()) return;
      clip = ls;
      clip.forEach((l) => l.src && assets.current.add(l.src));
      e.clipboardData?.setData("text/plain", "kitnuvo:layers");
      e.preventDefault();
      if (cut) del();
    },
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => keys.current(e);
    const no = (e: Event) => typing(e as KeyboardEvent);
    const c = (e: ClipboardEvent) => no(e) || clipKeys.current.copy(e, false), x = (e: ClipboardEvent) => no(e) || clipKeys.current.copy(e, true);
    const v = (e: ClipboardEvent) => no(e) || (clipKeys.current.paste(e), e.preventDefault());
    addEventListener("keydown", k);
    addEventListener("copy", c);
    addEventListener("cut", x);
    addEventListener("paste", v);
    return () => (removeEventListener("keydown", k), removeEventListener("copy", c), removeEventListener("cut", x), removeEventListener("paste", v));
  }, []);
  useEffect(() => {
    if (mode === "wide") setTab((t) => (t === "edit" ? "layers" : t));
  }, [mode]);
  // Pages can disappear when undoing.
  useEffect(() => {
    if (!d.pages.some((x) => x.id === pid)) setPid(d.pages[0].id);
    setSel((s) => (s.every((i) => p.layers.some((l) => l.id === i)) ? s : s.filter((i) => p.layers.some((l) => l.id === i))));
  }, [d, pid, p.layers]);

  /* ---------- panels ---------- */
  const pics = [...assets.current].flatMap((id) => { const c = pic(id); return c ? [{ id, w: c.width, h: c.height }] : []; });
  const editor = ls.length ? (
    <EditPanel ls={ls} up={up} acts={acts} used={used} erasing={tool === "erase"} brush={eraser} setBrush={setEraser} busy={!!job.busy} u={u} cropping={!!crop} />
  ) : (
    <div className="space-y-4">
      <div>
        <h3 className="text-sm font-semibold">Page</h3>
        <p className="text-sm text-muted">{sizeName(d.w, d.h)}, {d.w} × {d.h}</p>
      </div>
      <Button variant="soft" className="w-full" onClick={() => setSheet("size")}><Scaling className="size-4" /> Change size</Button>
      <Button variant="soft" className="w-full" onClick={() => { const n = Math.floor(Math.random() * PALETTES.length); hist.set((o) => ({ ...o, pages: recolor(o.pages, PALETTES[n]) })); }}><Palette className="size-4" /> Try new colours</Button>
      <p className="text-sm text-muted">Pick something on the page to change it. Double-click words to type, or a photo to move it inside its frame.</p>
      <Button size="sm" onClick={() => setSheet("keys")}><Keyboard className="size-4" /> Keyboard shortcuts</Button>
    </div>
  );
  const left = () => {
    switch (tab) {
      case "templates": return <TemplateGrid onPick={(t) => void useTemplate(t)} />;
      case "text": return <TextPanel add={(l) => void addOne(l)} many={(l) => void addMany(l)} u={u} />;
      case "photos": return <PhotosPanel add={(l) => place([l])} u={u} files={(f) => void addFiles(f)} assets={pics} />;
      case "elements": return <ElementsPanel add={(l) => void addOne(l)} many={(l) => void addMany(l)} u={u} />;
      case "bg": return <BgPanel bg={p.bg} used={used} set={(bg, tag) => setPage((x) => ({ ...x, bg }), tag)} files={(f) => void job.run(async () => { const [a] = await keepPics(f.slice(0, 1)); if (a) setPage((x) => ({ ...x, bg: { k: "pic", src: a.id } })); })} />;
      case "draw": return (
        <div className="space-y-4">
          <Segmented value={pen.mark ? "mark" : "draw"} onChange={(m) => (setPen((o) => ({ ...o, mark: m === "mark", size: m === "mark" ? 5 : 1.2, color: m === "mark" ? "#ffe45c" : "#e2452f" })), setTool(m))} options={[{ value: "draw", label: "Pen" }, { value: "mark", label: "Highlighter" }]} />
          <Colors label="Colour" value={pen.color} used={used} onChange={(color) => setPen((o) => ({ ...o, color }))} />
          <Range label="Thickness" value={pen.size} min={0.2} max={10} step={0.2} onChange={(size) => setPen((o) => ({ ...o, size }))} />
          <Button variant={tool === "select" ? "primary" : "soft"} className="w-full" onClick={() => setTool(tool === "select" ? (pen.mark ? "mark" : "draw") : "select")}>{tool === "select" ? <Pencil className="size-4" /> : <MousePointer2 className="size-4" />} {tool === "select" ? "Keep drawing" : "Stop drawing"}</Button>
          <p className="text-xs text-muted">Hold Shift for a straight line.</p>
        </div>
      );
      case "brand": return (
        <BrandPanel
          used={used}
          apply={() => hist.set((o) => ({ ...o, pages: recolor(o.pages, myBrand.colors) }))}
          shuffle={() => { const n = Math.floor(Math.random() * PALETTES.length); hist.set((o) => ({ ...o, pages: recolor(o.pages, PALETTES[n]) })); }}
          fonts={() => void (async () => {
            const big = (l: Layer, x: Page) => { const s = x.layers.filter((q) => q.k === "text").map((q) => q.size ?? 0); return (l.size ?? 0) >= Math.max(...s) * 0.55; };
            const next = d.pages.map((x) => ({ ...x, layers: x.layers.map((l) => (l.k === "text" ? { ...l, font: (big(l, x) ? myBrand.head : myBrand.body) ?? l.font } : l)) }));
            await readyFonts(next.flatMap((x) => x.layers.filter((l) => l.k === "text").map(toObj)));
            hist.set((o) => ({ ...o, pages: next.map((x) => ({ ...x, layers: x.layers.map(fit) })) }));
          })()}
          logo={(f) => void job.run(async () => { const [a] = await keepPics(f.slice(0, 1)); if (a) brand.set((b) => ({ ...b, logo: a.id })); })}
          addLogo={() => void (async () => { const id = myBrand.logo!, c = await loadPic(id); if (!c) return void toast.error("Your logo file is missing. Add it again."); assets.current.add(id); place([{ k: "pic", src: id, ...sized(c.width, c.height, u * 0.25) }]); })()}
        />
      );
      case "layers": return <LayersPanel layers={p.layers} sel={sel} onSel={(ids, add) => select(add ? (sel.includes(ids[0]) ? sel.filter((i) => i !== ids[0]) : [...sel, ...ids]) : ids)} patch={(id, v) => change((o) => o.map((l) => (l.id === id ? { ...l, ...v } : l)))} move={(id, to) => change((o) => { const l = o.find((x) => x.id === id)!, r = o.filter((x) => x.id !== id); return [...r.slice(0, to), l, ...r.slice(to)]; })} />;
      case "edit": return editor;
    }
  };
  const tabs = mode === "wide" ? TABS : ([...TABS.slice(0, 6), TABS[7], TABS[6], ["edit", "Edit", SlidersHorizontal]] as typeof TABS);
  const grouped = ls.length > 1 && ls.every((l) => l.g && l.g === ls[0].g);

  const rail = (
    <nav aria-label="Add to your design" className={cx("flex gap-1 [scrollbar-width:none]", mode === "slim" ? "shrink-0 overflow-x-auto border-y border-line p-1.5" : "flex-col overflow-y-auto border-r border-line p-2")}>
      {tabs.map(([id, n, Ic]) => (
        <button key={id} type="button" onClick={() => pickTab(id)} aria-pressed={tab === id} className={cx("relative flex shrink-0 flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-medium transition-colors", mode === "slim" ? "min-w-[68px]" : "w-[70px]", tab === id ? "text-brand-700 dark:text-brand-200" : "text-muted hover:bg-surface hover:text-fg")}>
          {tab === id && <motion.span layoutId="studio-tab" transition={{ duration: dur.base, ease }} className="absolute inset-0 rounded-xl bg-brand-500/16" />}
          <Ic className="relative size-5" />
          <span className="relative">{n}</span>
        </button>
      ))}
    </nav>
  );
  const board = (
    <div className="relative min-h-0 min-w-0 flex-1 bg-[color-mix(in_oklab,var(--fg)_7%,var(--bg))]">
      <Board
        w={d.w} h={d.h} layers={p.layers} rev={`${stampOf(p)}|${pv}|${fontsIn}`} paint={(c, skip, px) => drawPage(c, d, p, Math.max(900, px), skip)}
        change={change} seal={hist.seal} sel={sel} onSel={select} tool={tool} brush={tool === "erase" ? { sw: (u * eraser) / 100 } : { color: pen.color, sw: (u * pen.size) / 100, o: pen.mark ? 0.75 : 1 }}
        crop={crop} onCrop={setCrop} edit={edit} onEdit={setEdit} onInk={erase} zoom={zoom} onZoom={setZoom} onFiles={(f, at, on) => void addFiles(f, at, on)} checker={p.bg.k === "none"} className="absolute inset-0"
        bar={
          <div className="flex items-center rounded-xl border border-line bg-[var(--card)] p-0.5 shadow-lg">
            {ls.length > 1 && <IconBtn icon={grouped ? Ungroup : Group} label={grouped ? "Ungroup" : "Group"} onClick={grouped ? ungroup : group} />}
            <IconBtn icon={Copy} label="Duplicate" onClick={dup} />
            <IconBtn icon={ArrowUp} label="Bring forward" onClick={() => stack(1)} />
            <IconBtn icon={ArrowDown} label="Send backward" onClick={() => stack(-1)} />
            <IconBtn icon={ls.every((l) => l.lock) ? LockOpen : Lock} label={ls.every((l) => l.lock) ? "Unlock" : "Lock"} onClick={lock} />
            <IconBtn icon={Trash2} label="Delete" onClick={del} />
          </div>
        }
      />
      <Status s={job.busy} onCancel={job.cancel} className="absolute bottom-4 left-1/2 z-30 w-80 max-w-[90%] -translate-x-1/2 !bg-[var(--card)] shadow-lg" />
      <div className="absolute bottom-3 right-3 z-20 flex items-center rounded-xl border border-line bg-[var(--card)] shadow-sm">
        <IconBtn icon={Minus} label="Zoom out" onClick={() => setZoom((z) => Math.max(0.25, z / 1.25))} />
        <button type="button" onClick={() => setZoom(1)} title="Fit to screen" className="tabular w-12 text-center text-xs font-medium">{Math.round(zoom * 100)}%</button>
        <IconBtn icon={Plus} label="Zoom in" onClick={() => setZoom((z) => Math.min(8, z * 1.25))} />
      </div>
    </div>
  );
  const strip = (
    <div className="flex shrink-0 items-center gap-2 border-t border-line px-3 py-2">
      <div className="flex min-w-0 flex-1 items-start gap-2 overflow-x-auto p-1 [scrollbar-width:thin]">
        {d.pages.map((x, i) => <PageShot key={x.id} d={d} p={x} i={i} on={x === p} onClick={() => goPage(x.id)} />)}
        <button type="button" onClick={() => addPage(false)} aria-label="Add a page" title="Add a page" className={cx(tile, "h-[58px] w-11 shrink-0")}><Plus className="size-5" /></button>
      </div>
      <div className="flex shrink-0 max-sm:flex-wrap max-sm:justify-end">
        <IconBtn icon={ChevronLeft} label="Move page earlier" disabled={!pi} onClick={() => movePage(-1)} />
        <IconBtn icon={ChevronLeft} label="Move page later" className="[&>svg]:rotate-180" disabled={pi === d.pages.length - 1} onClick={() => movePage(1)} />
        <IconBtn icon={FilePlus2} label="Duplicate page" onClick={() => addPage(true)} />
        <IconBtn icon={Trash2} label="Delete page" disabled={d.pages.length < 2} onClick={delPage} />
      </div>
    </div>
  );
  const panel = "min-h-0 overflow-y-auto p-3.5 [scrollbar-width:thin]";
  return (
    <div ref={wrap} data-dropzone data-studio-editor className={cx("flex h-full flex-col overflow-hidden bg-[var(--card)]", !shell.full && "rounded-3xl border border-line")}>
      <header className="flex items-center gap-1 border-b border-line p-2">
        <IconBtn icon={House} label="All projects" onClick={() => void saveNow().then(onHome)} />
        <input aria-label="Project name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} className="h-9 min-w-0 max-w-64 flex-1 rounded-lg bg-transparent px-2 text-sm font-semibold outline-none hover:bg-surface focus:bg-surface" />
        <span className="hidden items-center gap-1 whitespace-nowrap text-xs text-muted sm:flex" role="status">{saved === "saving" ? "Saving…" : saved === "off" ? "Not saved: this browser blocks storage" : <><Check className="size-3.5 text-[var(--ok)]" /> Saved here</>}</span>
        <span className="flex-1" />
        <IconBtn icon={Undo2} label="Undo (Ctrl+Z)" disabled={!hist.canUndo} onClick={hist.undo} />
        <IconBtn icon={Redo2} label="Redo (Ctrl+Y)" disabled={!hist.canRedo} onClick={hist.redo} />
        {mode !== "slim" && <Button size="sm" variant="soft" onClick={() => setSheet("size")}><Scaling className="size-4" /> {sizeName(d.w, d.h)}</Button>}
        {mode === "slim" && <IconBtn icon={Scaling} label="Change size" onClick={() => setSheet("size")} />}
        <IconBtn icon={shell.full ? Minimize2 : Maximize2} label={shell.full ? "Leave full screen" : "Full screen"} onClick={() => shell.setFull(!shell.full)} />
        {animate && (mode === "slim" ? <IconBtn icon={Clapperboard} label="Make it move" onClick={() => void saveNow().then(animate)} /> : <Button size="sm" variant="soft" title="Open a copy as a video, with animations" onClick={() => void saveNow().then(animate)}><Clapperboard className="size-4" /> Make it move</Button>)}
        <Button size="sm" variant="primary" onClick={() => setSheet("save")}><Download className="size-4" /> Export</Button>
      </header>
      {mode === "slim" ? (
        <>
          <div className="flex min-h-[38%] flex-1 flex-col">{board}</div>
          {strip}
          {rail}
          <div className={cx(panel, "h-[34%] shrink-0")}>{left()}</div>
        </>
      ) : (
        <div className="flex min-h-0 flex-1">
          {rail}
          <aside key={tab} className={cx(panel, "w-[292px] shrink-0 border-r border-line")}>{left()}</aside>
          <div className="flex min-w-0 flex-1 flex-col">{board}{strip}</div>
          {mode === "wide" && <aside aria-label="Settings for what you picked" className={cx(panel, "w-[272px] shrink-0 border-l border-line")}>{editor}</aside>}
        </div>
      )}
      <AnimatePresence>
        {sheet === "size" && <SizeSheet key="size" d={d} onClose={() => setSheet(null)} go={resize} />}
        {sheet === "save" && <SaveSheet key="save" d={d} p={p} name={name.trim() || "My design"} onClose={() => setSheet(null)} pack={async () => { const q = await saveNow(); saveBlob(await packProject(q), `${q.name}.kitnuvo`); }} />}
        {sheet === "keys" && (
          <Sheet key="keys" title="Keyboard shortcuts" onClose={() => setSheet(null)}>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
              {[["Undo / redo", "Ctrl Z", "Ctrl Y"], ["Copy, cut, paste", "Ctrl C", "X", "V"], ["Duplicate", "Ctrl D"], ["Pick everything", "Ctrl A"], ["Pick more than one", "Shift click"], ["Group / ungroup", "Ctrl G", "Ctrl Shift G"], ["Forward / backward", "]", "["], ["To the front / back", "Shift ]", "Shift ["], ["Nudge", "Arrows"], ["Nudge further", "Shift arrows"], ["Move without snapping", "Alt drag"], ["Add text", "T"], ["Zoom", "Ctrl wheel"], ["Fit to screen", "Ctrl 0"], ["Next / last page", "Page Down", "Page Up"]].map(([n, ...k]) => (
                <div key={n} className="contents"><dt>{n}</dt><dd className="flex justify-end gap-1">{k.map((x) => <Kbd key={x}>{x}</Kbd>)}</dd></div>
              ))}
            </dl>
          </Sheet>
        )}
      </AnimatePresence>
    </div>
  );
}

const marks = new WeakMap<object, number>();
let next = 0;
/** A number that changes when the object does. */
export const stampOf = (o: object) => marks.get(o) ?? (marks.set(o, ++next), next);

function SizeSheet({ d, onClose, go }: { d: Design; onClose: () => void; go: (w: number, h: number, copy: boolean) => void }) {
  const [w, setW] = useState(d.w), [h, setH] = useState(d.h);
  const bad = !(w >= 16 && h >= 16) || tooBig(w, h);
  return (
    <Sheet title="Change size" onClose={onClose} wide>
      <SizeGrid value={[w, h]} onPick={(a, b) => (setW(a), setH(b))} />
      <div className="mt-4 grid grid-cols-2 gap-3 sm:max-w-sm">
        <NumberField label="Width" value={w} onChange={(v) => setW(Math.round(v))} min={16} suffix="px" />
        <NumberField label="Height" value={h} onChange={(v) => setH(Math.round(v))} min={16} suffix="px" />
      </div>
      {bad && <p className="mt-2 text-sm text-[var(--bad)]">Use at least 16 pixels, and no more than a browser can draw.</p>}
      <p className="mt-3 text-sm text-muted">Everything is moved to fit the new shape. Have a quick look afterwards, as long text may need a nudge.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" disabled={bad || (w === d.w && h === d.h)} onClick={() => go(w, h, false)}>Resize this design</Button>
        <Button variant="soft" disabled={bad || (w === d.w && h === d.h)} onClick={() => go(w, h, true)}>Make a resized copy</Button>
      </div>
    </Sheet>
  );
}
export function SizeGrid({ value, onPick, few }: { value?: [number, number]; onPick: (w: number, h: number, id: string) => void; few?: string[] }) {
  return (
    <div className="space-y-4">
      {(few ? [{ group: "", items: few.map((id) => SIZES.flatMap((g) => g.items).find((x) => x[0] === id)!).filter(Boolean) }] : SIZES).map((g) => (
        <div key={g.group}>
          {g.group && <Label>{g.group}</Label>}
          <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2">
            {g.items.map(([id, n, w, h]) => {
              const s = 40 / Math.max(w, h);
              return (
                <button key={id} type="button" data-size={id} onClick={() => onPick(w, h, id)} aria-pressed={!!value && value[0] === w && value[1] === h} className={cx(tile, "gap-1.5 px-2 py-3 text-center text-xs", value && value[0] === w && value[1] === h && "!border-brand-400 !bg-brand-500/14")}>
                  <span className="grid h-10 place-items-center"><span className="block rounded-[3px] border-2 border-brand-500 bg-brand-500/20" style={{ width: w * s, height: h * s }} /></span>
                  <span className="font-medium leading-tight">{n}</span>
                  <span className="tabular text-[11px] text-muted">{w} × {h}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

function SaveSheet({ d, p, name, onClose, pack }: { d: Design; p: Page; name: string; onClose: () => void; pack: () => Promise<void> }) {
  const [type, setType] = useState<Out>("png");
  const [k, setK] = useState("1");
  const [q, setQ] = useState(92);
  const [which, setWhich] = useState<"all" | "one">(d.pages.length > 1 ? "all" : "one");
  const [clear, setClear] = useState(p.bg.k === "none");
  const [limit, setLimit] = useState(false);
  const [kb, setKb] = useState(500);
  const job = useJob();
  const [done, setDone] = useState("");
  const pages = which === "all" ? d.pages : [p], alpha = type === "png" || type === "webp" || type === "svg", pix = type !== "svg";
  const W = Math.round(d.w * +k), H = Math.round(d.h * +k);
  const make = (ctx: Parameters<Parameters<typeof job.run>[0]>[0], t: Out = type, ps = pages) => savePages(d, ps, name, { type: t, scale: +k, quality: q, clear: clear && (alpha || t === "png"), limit: limit && pix && t !== "pdf" ? kb * 1000 : undefined }, ctx);
  const go = () =>
    job.run(async (ctx) => {
      const f = await make(ctx);
      const out = f.length > 1 ? { name: `${name}.zip`, blob: await zip(f) } : f[0];
      saveBlob(out.blob, out.name);
      setDone(`${out.name}, ${formatBytes(out.blob.size)}`);
    });
  const copy = () =>
    job.run(async (ctx) => {
      const [f] = await make(ctx, "png", [p]);
      await navigator.clipboard.write([new ClipboardItem({ "image/png": f.blob })]);
      toast.success("Copied. Paste it anywhere");
    });
  const hint: Record<Out, string> = { png: "Best for logos and sharp edges", jpg: "Small, best for photos", webp: "Smallest, made for websites", svg: "Shapes and most text stay sharp at any size. Photos and special effects are placed as pictures", pdf: "Ready to print or send. Pages are pictures, so the words can't be selected" };
  return (
    <Sheet title="Export" onClose={onClose}>
      <div className="space-y-4">
        <Segmented value={type} onChange={(t) => (setType(t), t === "pdf" && k === "1" && d.w < 1500 && setK("2"))} options={(["png", "jpg", "webp", "svg", "pdf"] as Out[]).map((v) => ({ value: v, label: v === "webp" ? "WebP" : v.toUpperCase() }))} />
        <p className="text-sm text-muted">{hint[type]}.</p>
        {d.pages.length > 1 && <Segmented value={which} onChange={setWhich} options={[{ value: "all", label: `All ${d.pages.length} pages` }, { value: "one", label: "Just this page" }]} />}
        {pix && (
          <div>
            <Label hint={`${W} × ${H} px`}>{type === "pdf" ? "Sharpness" : "Size"}</Label>
            <Chips value={k} onChange={setK} options={[["0.5", "Half"], ["1", "Full"], ["2", "2×"], ["3", "3×"], ["4", "4×"]].filter(([v]) => v === k || !tooBig(d.w * +v, d.h * +v)) as [string, string][]} />
          </div>
        )}
        {alpha && <Toggle label="See-through background" checked={clear} onChange={setClear} hint="Leaves out the page colour" />}
        {pix && type !== "pdf" && <Toggle label="Keep under a file size" checked={limit} onChange={setLimit} />}
        {limit && pix && type !== "pdf" ? (
          <NumberField label="Largest file" value={kb} min={5} onChange={(v) => setKb(Math.max(5, v))} suffix="KB" />
        ) : (
          ["jpg", "webp", "pdf"].includes(type) && <Range label="Quality" value={q} min={30} max={100} suffix="%" onChange={setQ} />
        )}
        <div className="flex gap-2">
          <Button variant="primary" size="lg" className="flex-1" disabled={!!job.busy} onClick={() => void go()}><Download className="size-4" /> Save {pages.length > 1 && type !== "pdf" ? `${pages.length} files` : "file"}</Button>
          <Button variant="soft" size="lg" disabled={!!job.busy} onClick={() => void copy()} title="Copy this page as a picture" aria-label="Copy this page as a picture"><ClipboardPaste className="size-4" /></Button>
        </div>
        <Status s={job.busy} onCancel={job.cancel} />
        {done && <p className="flex items-center gap-1.5 text-sm text-muted"><Check className="size-4 text-[var(--ok)]" /> Saved {done}</p>}
        <div className="border-t border-line pt-3">
          <Button size="sm" variant="soft" className="w-full" onClick={() => void job.run(pack)}>Save an editable project file</Button>
          <p className="mt-1.5 text-xs text-muted">A backup you can open again here or on another device.</p>
        </div>
      </div>
    </Sheet>
  );
}
export { grow, inputCls, pickFile, renderPage, snug, withGroups };
