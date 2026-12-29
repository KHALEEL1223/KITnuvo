"use client";

// The Studio's video editor: canvas on top, timeline below, the same text, shapes and templates as the design editor.
import { AnimatePresence, motion } from "motion/react";
import { ArrowDown, ArrowUp, Captions, Check, Clapperboard, Copy, Download, Group, House, Image as ImageIcon, Layers, LayoutTemplate, Maximize2, Minimize2, Minus, Music, Pause, Play, Plus, Redo2, Scaling, Scissors, Shapes, SkipBack, SlidersHorizontal, Trash2, Type, Undo2, Ungroup, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { saveBlob, Status, useJob } from "@/components/editor";
import { typing, useHistory } from "@/components/stage";
import { Button, Kbd, cx } from "@/components/ui";
import { runAI, rgbaToBlob } from "@/lib/ai";
import { canvasBlob, drawTo, loadBitmap } from "@/lib/helpers";
import { dur, ease } from "@/lib/motion";
import { readyFonts } from "@/lib/paint";
import { Board } from "./board";
import { IconBtn, Sheet, stampOf, useAutosave, useWidth } from "./design";
import { artCanvas, fit, plainCanvas, toObj } from "./draw";
import { studioFonts } from "./fonts";
import { FilmSheet, SizePick } from "./filmsheet";
import { still } from "./film";
import { addSound, addVideo, fileUrl, seekTo } from "./media";
import { bounds, copyLayers, uid, type Layer } from "./model";
import { clip, drawMovie, fromDesign, isOn, lengthOf, place, stamp, type Clip, type Movie, type Sound } from "./movie";
import { EditPanel, ElementsPanel, LayersPanel, PhotosPanel, sized, TemplateGrid, TextPanel, type Acts } from "./panels";
import { Player } from "./player";
import { refit } from "./refit";
import { addCanvas, addPicture, loadPic, packProject, pic, usePics, type Project } from "./store";
import { build, type Template } from "./templates";
import { Timeline, useTime, type Sel } from "./timeline";
import { CaptionPanel, ClipPanel, CuePanel, MediaPanel, MotionPanel, MoviePanel, SoundPanel, SoundsPanel, TransPanel } from "./vpanels";

type Tab = "media" | "templates" | "text" | "photos" | "elements" | "sound" | "captions" | "layers" | "edit";
const TABS: [Tab, string, LucideIcon][] = [["media", "Media", Clapperboard], ["templates", "Templates", LayoutTemplate], ["text", "Text", Type], ["photos", "On top", ImageIcon], ["elements", "Elements", Shapes], ["sound", "Sound", Music], ["captions", "Captions", Captions], ["layers", "Layers", Layers]];
let copied: { layers?: Layer[]; clip?: Clip; sound?: Sound } = {};

/** Give the main pieces new places. Text and captions keep to the piece they start in. */
export function reflow(m: Movie, clips: Clip[]): Movie {
  const was = place(m.clips), now = new Map(place(clips).map((s) => [s.c.id, s]));
  const home = (t: number) => was.findLast((s) => t >= s.t0 - 0.001 && t < s.t1);
  const by = (t: number) => { const s = home(t), n = s && now.get(s.c.id); return s && n ? n.t0 - s.t0 : 0; };
  const gone = (t: number) => { const s = home(t); return !!s && !now.has(s.c.id); };
  // What stayed inside the clips before still does, so a shorter clip leaves no black tail.
  const was1 = was.at(-1)?.t1 ?? 0, end = place(clips).at(-1)?.t1 ?? 0;
  const keep = (l: Layer, t1: number): Layer => (end && t1 <= was1 + 0.05 && (l.t1 ?? 0) > end && end - (l.t0 ?? 0) > 0.3 ? { ...l, t1: end } : l);
  return {
    ...m,
    clips,
    layers: m.layers.filter((l) => !(gone(l.t0 ?? 0) && home(l.t0 ?? 0)!.c.kind === "bg")).map((l) => { const d = by(l.t0 ?? 0); return keep(d ? { ...l, t0: (l.t0 ?? 0) + d, t1: (l.t1 ?? 0) + d } : l, l.t1 ?? 0); }),
    cues: m.cues.filter((q) => !gone(q.t0)).map((q) => { const d = by(q.t0); return d ? { ...q, t0: q.t0 + d, t1: q.t1 + d } : q; }).sort((a, b) => a.t0 - b.t0),
  };
}

function Clock({ player, m }: { player: Player; m: Movie }) {
  const t = useTime(player);
  return <span data-clock className="tabular whitespace-nowrap px-1 text-xs text-muted"><b className="font-semibold text-fg">{stamp(t, true)}</b> / {stamp(lengthOf(m), true)}</span>;
}
function PlayBtn({ player, off }: { player: Player; off: boolean }) {
  useTime(player);
  return (
    <button type="button" aria-label={player.playing ? "Pause" : "Play"} title={player.playing ? "Pause (Space)" : "Play (Space)"} disabled={off} onClick={player.toggle} className="grid size-9 shrink-0 place-items-center rounded-full bg-[var(--btn)] text-white transition-[filter] hover:brightness-110 disabled:opacity-40">
      {player.playing ? <Pause className="size-4 fill-current" /> : <Play className="size-4 translate-x-px fill-current" />}
    </button>
  );
}
/** The canvas. Only this part redraws while playing. */
function Screen({ player, m, rev, ...p }: { player: Player; m: Movie; rev: string } & Omit<React.ComponentProps<typeof Board>, "w" | "h" | "layers" | "paint" | "rev">) {
  const t = useTime(player), shown = Math.max(0, Math.min(t, lengthOf(m) - 0.001));
  const layers = useMemo(() => (player.playing ? [] : m.layers.filter((l) => isOn(l, shown))), [m.layers, shown, player.playing]);
  return (
    <>
      <Board {...p} w={m.w} h={m.h} layers={layers} rev={`${rev}|${player.ver}`} paint={(c, skip, px) => drawMovie(c, m, t, player.live, Math.max(900, px), skip)} />
      {player.held && <span role="status" className="absolute left-1/2 top-3 z-20 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs text-white">Loading the clip…</span>}
    </>
  );
}

export function VideoEditor({ project, onHome, shell }: { project: Project; onHome: () => void; shell: { full: boolean; setFull: (f: boolean) => void } }) {
  const hist = useHistory<Movie>(project.data as Movie);
  const m = hist.now;
  const [player] = useState(() => new Player(m));
  const [name, setName] = useState(project.name);
  const [sel, setSel] = useState<Sel>(null);
  const [tab, setTab] = useState<Tab>("media");
  const [edit, setEdit] = useState<string | null>(null);
  const [crop, setCrop] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pps, setPps] = useState(40);
  const [sheet, setSheet] = useState<"size" | "save" | "keys" | null>(null);
  const [rec, setRec] = useState<{ stop: () => void } | null>(null);
  const assets = useRef(new Set(project.assets));
  const job = useJob();
  const pv = usePics();
  const [wrap, W] = useWidth<HTMLDivElement>();
  const mode = W >= 1040 ? "wide" : W >= 700 ? "mid" : "slim";
  const u = Math.min(m.w, m.h), total = lengthOf(m);
  const lids = sel?.k === "layer" ? sel.ids : [];
  const ls = m.layers.filter((l) => lids.includes(l.id));
  const [fontsIn, setFontsIn] = useState(0);
  const now = useRef(m);
  now.current = m;

  useEffect(() => studioFonts(), []);
  useEffect(() => () => player.close(), [player]);
  useEffect(() => player.set(m), [player, m]);
  const fkey = `${m.caps.font}${m.caps.bold}|${[...new Set(m.layers.filter((l) => l.k === "text").map((l) => `${l.font}${l.bold}${l.italic}`))].join()}`;
  useEffect(() => {
    let live = true;
    const cap = { id: "", k: "text", x: 0, y: 0, w: 9, h: 9, text: "Aa", size: 40, font: m.caps.font, bold: m.caps.bold } as Layer;
    void readyFonts([cap, ...m.layers.filter((l) => l.k === "text")].map(toObj)).then(() => live && setFontsIn((n) => n + 1));
    return () => void (live = false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fkey]);
  // Show the whole video when it is opened.
  const fitAll = useCallback(() => {
    const w = wrap.current?.querySelector("[data-timeline]")?.clientWidth ?? 800, n = lengthOf(now.current);
    if (n) setPps(Math.max(2, Math.min(160, (w - 90) / n)));
  }, [wrap]);
  useEffect(() => { const t = setTimeout(fitAll, 80); return () => clearTimeout(t); }, [fitAll, mode]);

  /* ---------- saving ---------- */
  const thumb = useRef(project.thumb);
  const make = (): Project => {
    try {
      const k = 300 / Math.max(m.w, m.h), c = document.createElement("canvas");
      c.width = m.w * k;
      c.height = m.h * k;
      const x = c.getContext("2d")!;
      x.scale(k, k);
      drawMovie(x, m, player.t, player.live, 400);
      thumb.current = c.toDataURL("image/webp", 0.8);
    } catch {}
    return { ...project, kind: "video", name: name.trim() || "My video", at: Date.now(), w: m.w, h: m.h, n: Math.round(total), thumb: thumb.current, data: m, assets: [...assets.current] };
  };
  const { state: saved, now: saveNow } = useAutosave(make, `${name}|${stampOf(m)}`);
  // Files are stored as they are added, so note them in the project at once too.
  const keep = (id: string) => (assets.current.add(id), id);

  /* ---------- changes ---------- */
  const set = hist.set;
  const layersDo = useCallback((f: (l: Layer[]) => Layer[], tag?: string) => set((o) => ({ ...o, layers: f(o.layers) }), tag), [set]);
  const up = (v: Partial<Layer> | ((l: Layer) => Partial<Layer>), tag?: string) => layersDo((o) => o.map((l) => (lids.includes(l.id) && !l.lock ? fit({ ...l, ...(typeof v === "function" ? v(l) : v) }) : l)), tag && tag + lids.join());
  const pick = useCallback((s: Sel) => {
    setSel(s);
    setCrop(null);
    if (mode !== "wide") setTab((t) => (s ? "edit" : t === "edit" ? "media" : t));
    // Picking something that isn't on screen goes to it, so you can see what you change.
    if (s?.k === "layer" || s?.k === "cue") {
      const o = now.current, x = s.k === "layer" ? o.layers.find((l) => l.id === s.ids[0]) : o.cues.find((q) => q.id === s.ids[0]);
      if (x && !player.playing && !isOn(x, player.t)) player.seek(Math.min((x.t0 ?? 0) + 0.6, ((x.t0 ?? 0) + (x.t1 ?? 1)) / 2));
    }
  }, [mode, player]);
  const selLayers = useCallback((ids: string[]) => pick(ids.length ? { k: "layer", ids: [...ids] } : null), [pick]);
  const setClips = (f: (c: Clip[]) => Clip[], tag?: string) => set((o) => reflow(o, f(o.clips)), tag);
  /** New things on top start at the playhead. */
  const span = (n = 4): [number, number] => {
    const t = player.t >= total - 0.15 && total ? Math.max(0, total - n) : player.t;
    return [t, total > t + 1 ? Math.min(total, t + n) : t + n];
  };
  const put = (raw: Partial<Layer>[], at?: [number, number], secs?: number) => {
    player.pause();
    const [t0, t1] = span(secs), f = raw.map((l) => fit({ id: uid(), x: 0, y: 0, w: 100, h: 100, t0, t1, in: l.k === "text" ? "rise" : l.vid ? "none" : "pop", out: "none", ...l } as Layer));
    const b = bounds(f), dx = (at?.[0] ?? m.w / 2) - b.x - b.w / 2, dy = (at?.[1] ?? m.h / 2) - b.y - b.h / 2, g = f.length > 1 ? uid() : undefined;
    const add = f.map((l) => ({ ...l, x: l.x + dx, y: l.y + dy, g: l.g ?? g }));
    layersDo((o) => [...o, ...add]);
    // Step past the entrance, so it is visible right away.
    player.seek(Math.min(t0 + 0.6, (t0 + t1) / 2));
    pick({ k: "layer", ids: add.map((l) => l.id) });
  };
  const putText = async (l: Partial<Layer>[]) => {
    await readyFonts(l.filter((x) => x.k === "text").map((x) => toObj({ id: "", x: 0, y: 0, w: 1, h: 1, ...x } as Layer)));
    // Over a video, white with a soft shadow reads best.
    put(l.map((x) => (l.length === 1 && x.k === "text" && x.color === "#16201b" && !x.effect ? { ...x, color: "#ffffff", effect: "lift", eamt: 45 } : x)));
  };
  const poster = async (id: string, t = 0.1) => {
    const v = document.createElement("video");
    v.muted = true;
    v.src = await fileUrl(id);
    await new Promise((ok, no) => ((v.onloadeddata = ok), (v.onerror = no)));
    await seekTo(v, t).catch(() => {});
    const k = Math.min(1, 720 / Math.max(v.videoWidth, v.videoHeight)), p = plainCanvas(v.videoWidth * k, v.videoHeight * k);
    p.x.drawImage(v, 0, 0, p.c.width, p.c.height);
    return keep(await addCanvas(p.c, "poster.png"));
  };

  const isVid = (f: File) => f.type.startsWith("video/") || /\.(mp4|mov|m4v|webm|mkv|avi|3gp|mpg|mpeg|wmv|flv|ts)$/i.test(f.name), isAud = (f: File) => f.type.startsWith("audio/") || /\.(mp3|wav|m4a|aac|ogg|opus|flac)$/i.test(f.name);
  const addFiles = (files: File[], onTop?: [number, number] | null) =>
    job.run(async (ctx) => {
      const clips: Clip[] = [], first = !now.current.clips.length && !now.current.layers.length;
      let size: [number, number] | null = null;
      for (const [i, f] of files.entries()) {
        ctx.progress(0, files.length > 1 ? `Opening ${i + 1} of ${files.length}` : `Opening ${f.name}`);
        try {
          if (isAud(f)) {
            const s = await addSound(f, f.name);
            keep(s.id);
            const t0 = now.current.clips.length || clips.length ? 0 : player.t;
            set((o) => ({ ...o, sounds: [...o.sounds, { id: uid(), src: s.id, name: s.name, t0, a: 0, b: Math.min(s.len, Math.max(5, lengthOf(o) - t0 || s.len)), len: s.len, vol: 0.8, fin: 0, fout: 1 }] }));
          } else if (isVid(f)) {
            const v = await addVideo(f, ctx);
            keep(v.id);
            size ??= [v.w, v.h];
            if (onTop) put([{ k: "pic", vid: v.id, src: await poster(v.id), va: 0, vlen: v.len, name: v.name, ...sized(v.w, v.h, u * 0.55) }], onTop, v.len);
            else clips.push(clip("video", { src: v.id, name: v.name, b: v.len, len: v.len, fit: Math.abs(v.w / v.h - m.w / m.h) < 0.35 ? "fill" : "blur" }));
          } else {
            const p = await addPicture(f, f.name);
            keep(p.id);
            size ??= [p.w, p.h];
            if (onTop) put([{ k: "pic", src: p.id, ...sized(p.w, p.h, u * 0.55) }], onTop);
            else clips.push(clip("pic", { src: p.id, name: f.name, b: 4, move: clips.length % 2 ? "out" : "in", fit: Math.abs(p.w / p.h - m.w / m.h) < 0.6 ? "fill" : "blur" }));
          }
        } catch (e) {
          if (ctx.signal.aborted) return;
          toast.error((e as Error).message);
        }
      }
      if (!clips.length) return;
      player.pause();
      const at = lengthOf({ ...now.current, layers: [], cues: [] });
      set((o) => ({ ...o, clips: [...o.clips, ...clips] }));
      player.seek(first ? 0 : at + 0.05);
      setTimeout(fitAll, 30);
      if (first && size && Math.abs(size[0] / size[1] - m.w / m.h) > 0.35) toast(`Your ${clips[0].kind === "pic" ? "photo" : "clip"} is a different shape from the video`, { action: { label: "Match its shape", onClick: () => resize(size[0] >= size[1] ? 1920 : 1080, size[0] >= size[1] ? 1080 : 1920) }, duration: 8000 });
    });
  const scene = (t: Template) => job.run(async (ctx) => {
    ctx.progress(0, "Opening the template");
    const b = await build(t), d = { w: m.w, h: m.h, pages: b.pages.map((x) => refit(x, b.w, b.h, m.w, m.h)) }, s = fromDesign(d);
    player.pause();
    set((o) => {
      const at = place(o.clips).at(-1)?.t1 ?? 0, join = at ? 0.5 : 0;
      return { ...o, clips: [...o.clips, ...s.clips.map((c, i) => (i || !at ? c : { ...c, tr: "fade" as const }))], layers: [...o.layers, ...s.layers.map((l) => ({ ...l, t0: l.t0! + at - join, t1: l.t1! + at - join }))] };
    });
    setTimeout(() => (fitAll(), player.seek((place(now.current.clips).at(-s.clips.length)?.t0 ?? 0) + 1.6)), 40);
  });
  const resize = (w: number, h: number) => {
    setSheet(null);
    setZoom(1);
    set((o) => ({ ...o, w, h, layers: refit({ id: "x", bg: { k: "none" }, layers: o.layers }, o.w, o.h, w, h).layers }));
  };

  /* ---------- editing ---------- */
  const del = () => {
    if (!sel) return;
    if (sel.k === "clip") setClips((c) => c.filter((x) => !sel.ids.includes(x.id)));
    else if (sel.k === "layer") {
      if (ls.every((l) => l.lock)) return void toast("That's locked. Unlock it first.");
      layersDo((o) => o.filter((l) => !sel.ids.includes(l.id) || l.lock));
    } else if (sel.k === "sound") set((o) => ({ ...o, sounds: o.sounds.filter((x) => !sel.ids.includes(x.id)) }));
    else if (sel.k === "cue") set((o) => ({ ...o, cues: o.cues.filter((x) => !sel.ids.includes(x.id)) }));
    else setClips((c) => c.map((x) => (sel.ids.includes(x.id) ? { ...x, tr: "none" } : x)));
    pick(null);
  };
  const dup = () => {
    if (sel?.k === "clip") {
      const c = m.clips.find((x) => x.id === sel.ids[0]);
      if (!c) return;
      const n = { ...c, id: uid(), tr: "none" as const };
      setClips((o) => o.flatMap((x) => (x === c ? [x, n] : [x])));
      pick({ k: "clip", ids: [n.id] });
    } else if (sel?.k === "sound") {
      const s = m.sounds.find((x) => x.id === sel.ids[0])!, n = { ...s, id: uid(), t0: s.t0 + s.b - s.a };
      set((o) => ({ ...o, sounds: [...o.sounds, n] }));
      pick({ k: "sound", ids: [n.id] });
    } else if (ls.length) {
      const c = copyLayers(ls, u * 0.03, u * 0.03);
      layersDo((o) => [...o, ...c]);
      pick({ k: "layer", ids: c.map((l) => l.id) });
    }
  };
  /** Cut at the playhead: the picked thing, or the clip under it. */
  const split = () => {
    const t = player.t, near = 0.06;
    if (sel?.k === "layer" || sel?.k === "sound" || sel?.k === "cue") {
      let hit = false;
      const cut = <X extends { id: string }>(xs: X[], a: (x: X) => number, b: (x: X) => number, f: (x: X) => [X, X]) => xs.flatMap((x) => (sel.ids.includes(x.id) && t > a(x) + near && t < b(x) - near ? ((hit = true), f(x)) : [x]));
      const next: Movie =
        sel.k === "layer" ? { ...m, layers: cut(m.layers, (l) => l.t0 ?? 0, (l) => l.t1 ?? total, (l) => [{ ...l, t1: t, out: "none" }, { ...l, id: uid(), t0: t, in: "none", va: l.vid ? (l.va ?? 0) + t - (l.t0 ?? 0) : l.va }]) }
        : sel.k === "sound" ? { ...m, sounds: cut(m.sounds, (s) => s.t0, (s) => s.t0 + s.b - s.a, (s) => [{ ...s, b: s.a + t - s.t0, fout: 0 }, { ...s, id: uid(), t0: t, a: s.a + t - s.t0, fin: 0 }]) }
        : { ...m, cues: cut(m.cues, (q) => q.t0, (q) => q.t1, (q) => { const w = q.text.split(/\s+/), n = Math.max(1, Math.min(w.length - 1, Math.round((w.length * (t - q.t0)) / (q.t1 - q.t0)))); return [{ ...q, t1: t, text: w.slice(0, n).join(" ") }, { ...q, id: uid(), t0: t, text: w.slice(n).join(" ") }]; }) };
      if (hit) return set(next);
    }
    const s = place(m.clips).find((x) => t > x.t0 + near && t < x.t1 - near);
    if (!s) return void toast("Move the playhead over a clip, then split it.");
    const at = s.c.kind === "video" ? s.c.a + (t - s.t0) * s.c.speed : t - s.t0;
    const a: Clip = { ...s.c, b: at, fout: 0 }, b: Clip = { ...s.c, id: uid(), a: s.c.kind === "video" ? at : 0, b: s.c.kind === "video" ? s.c.b : s.c.b - at, tr: "none", fin: 0 };
    set((o) => ({ ...o, clips: o.clips.flatMap((x) => (x.id === s.c.id ? [a, b] : [x])) }));
    pick({ k: "clip", ids: [b.id] });
  };
  const stack = (by: 1 | -1) => layersDo((o) => {
    const mine = o.filter((l) => lids.includes(l.id)), rest = o.filter((l) => !lids.includes(l.id));
    if (!mine.length) return o;
    const at = o.slice(0, by > 0 ? o.lastIndexOf(mine.at(-1)!) : o.indexOf(mine[0])).filter((l) => !lids.includes(l.id)).length, to = Math.max(0, Math.min(rest.length, at + by));
    return [...rest.slice(0, to), ...mine, ...rest.slice(to)];
  });
  const grouped = ls.length > 1 && ls.every((l) => l.g && l.g === ls[0].g);
  const group = () => { const g = grouped ? undefined : uid(); layersDo((o) => o.map((l) => (lids.includes(l.id) ? { ...l, g } : l))); };
  const nudge = (x: number, y: number) => layersDo((o) => o.map((l) => (lids.includes(l.id) && !l.lock ? { ...l, x: l.x + x, y: l.y + y } : l)), "nudge");

  /* ---------- pictures on top ---------- */
  const one = ls.length === 1 ? ls[0] : null;
  const acts: Acts = {
    replace: (f) => one && void job.run(async () => { const p = await addPicture(f[0], f[0].name); keep(p.id); up({ src: p.id, was: undefined, zoom: 1, px: 0, py: 0 }); }),
    cutout: () => one && void job.run(async (ctx) => {
      const c = one.src ? await loadPic(one.src) : artCanvas(one.art ?? "hills", one.w / one.h);
      if (!c) throw new Error("That picture is missing.");
      const k = Math.min(1, 2048 / Math.max(c.width, c.height));
      const r = await runAI<{ data: Uint8ClampedArray; width: number; height: number }>("removebg", { blob: await canvasBlob(drawTo(c, c.width * k, c.height * k).canvas), portrait: false }, ctx);
      const mask = await loadBitmap(await rgbaToBlob(r)), out = drawTo(c, c.width, c.height);
      out.ctx.globalCompositeOperation = "destination-in";
      out.ctx.drawImage(mask, 0, 0, c.width, c.height);
      const id = keep(await addCanvas(out.canvas, "cut-out.png"));
      layersDo((o) => o.map((x) => (x.id === one.id ? { ...x, src: id, was: x.was ?? x.src ?? `art:${x.art ?? "hills"}` } : x)));
      toast.success("Background removed");
    }),
    erase: () => toast("Open the photo in a design to use the eraser."),
    restore: () => one?.was && up(one.was.startsWith("art:") ? { src: undefined, art: one.was.slice(4), was: undefined } : { src: one.was, was: undefined }),
    crop: () => one && setCrop(crop ? null : one.id),
    align: (how) => layersDo((o) => {
      const on = o.filter((l) => lids.includes(l.id) && !l.lock);
      if (!on.length) return o;
      const b = bounds(on), x = how === "l" ? -b.x : how === "c" ? m.w / 2 - b.x - b.w / 2 : how === "r" ? m.w - b.x - b.w : 0, y = how === "t" ? -b.y : how === "m" ? m.h / 2 - b.y - b.h / 2 : how === "b" ? m.h - b.y - b.h : 0;
      if (how === "h" || how === "v") {
        const k = how === "h" ? "x" : "y", z = how === "h" ? "w" : "h", s = [...on].sort((p, q) => p[k] - q[k]), gap = (b[z] - s.reduce((n, l) => n + l[z], 0)) / Math.max(1, s.length - 1);
        let at = b[k];
        const to = new Map(s.map((l) => { const v = at; at += l[z] + gap; return [l.id, v]; }));
        return o.map((l) => (to.has(l.id) ? { ...l, [k]: to.get(l.id)! } : l));
      }
      return o.map((l) => (on.includes(l) ? { ...l, x: l.x + x, y: l.y + y } : l));
    }),
  };

  /* ---------- clips ---------- */
  const cur = sel?.k === "clip" ? m.clips.find((c) => c.id === sel.ids[0]) : undefined;
  const upClip = (p: Partial<Clip>, tag?: string) => cur && setClips((o) => o.map((c) => (c.id === cur.id ? { ...c, ...p } : c)), tag && tag + cur.id);
  const lift = () => cur && void job.run(async () => {
    // A clip from the main track becomes a small one on top.
    const s = place(m.clips).find((x) => x.c.id === cur.id)!, src = cur.kind === "pic" ? cur.src! : await poster(cur.src!, cur.a + 0.05), p = await loadPic(src);
    const l: Layer = { id: uid(), k: "pic", name: cur.name, src, ...(cur.kind === "video" ? { vid: cur.src, va: cur.a, vlen: cur.len, vol: cur.vol, mute: cur.mute } : {}), x: 0, y: 0, ...sized(p?.width ?? 16, p?.height ?? 9, u * 0.45), adj: cur.adj, look: cur.look, amt: cur.amt, t0: s.t0, t1: s.t0 + (cur.b - cur.a), radius: u * 0.02 };
    l.x = m.w - l.w - u * 0.05;
    l.y = u * 0.05;
    set((o) => { const n = reflow(o, o.clips.filter((c) => c.id !== cur.id)); const end = Math.max(1, place(n.clips).at(-1)?.t1 ?? l.t1!), t0 = Math.min(l.t0!, Math.max(0, end - 1)); return { ...n, layers: [...n.layers, { ...l, t0, t1: t0 + l.t1! - l.t0! }] }; });
    pick({ k: "layer", ids: [l.id] });
  });
  const detach = () => {
    if (!cur) return;
    const s = place(m.clips).find((x) => x.c.id === cur.id)!;
    if (cur.speed !== 1) return void toast("Set the speed back to 1× first, then take the sound out.");
    set((o) => ({ ...o, clips: o.clips.map((c) => (c.id === cur.id ? { ...c, mute: true } : c)), sounds: [...o.sounds, { id: uid(), src: cur.src!, name: `${cur.name ?? "Clip"} (sound)`, t0: s.t0, a: cur.a, b: cur.b, len: cur.len ?? cur.b, vol: cur.vol, fin: 0, fout: 0, voice: true }] }));
  };
  const freeze = () => void job.run(async (ctx) => {
    ctx.progress(0, "Saving this frame");
    const c = await still(m, Math.min(player.t, Math.max(0, total - 0.01)));
    saveBlob(await canvasBlob(c), `${name || "frame"} ${stamp(player.t).replace(":", "-")}.png`);
  });
  const record = async () => {
    if (rec) return rec.stop();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      const r = new MediaRecorder(stream), parts: Blob[] = [];
      let t0 = player.t >= total - 0.05 ? 0 : player.t;
      if (player.t !== t0) player.seek(t0);
      r.ondataavailable = (e) => e.data.size && parts.push(e.data);
      r.onstart = () => { t0 = player.t; if (total) void player.play().then(() => player.mute(true)); };
      r.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        player.pause();
        player.mute(false);
        setRec(null);
        void job.run(async () => {
          const s = await addSound(new Blob(parts, { type: r.mimeType }), "Voice.webm");
          keep(s.id);
          const n: Sound = { id: uid(), src: s.id, name: `Voice ${now.current.sounds.filter((x) => x.voice).length + 1}`, t0, a: 0, b: s.len, len: s.len, vol: 1, fin: 0, fout: 0, voice: true };
          set((o) => ({ ...o, sounds: [...o.sounds, n] }));
          pick({ k: "sound", ids: [n.id] });
        });
      };
      r.start();
      setRec({ stop: () => r.state !== "inactive" && r.stop() });
    } catch {
      toast.error("The microphone isn't available. Allow it for this site in your browser, then try again.");
    }
  };
  useEffect(() => () => rec?.stop(), [rec]);

  /* ---------- keyboard ---------- */
  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (typing(e) || sheet) return;
    const k = e.key.toLowerCase(), cmd = e.ctrlKey || e.metaKey, go = (f: () => void) => (e.preventDefault(), f());
    if (cmd) {
      if (k === "z") return go(e.shiftKey ? hist.redo : hist.undo);
      if (k === "y") return go(hist.redo);
      if (k === "d") return go(dup);
      if (k === "g" && ls.length > 1) return go(group);
      if (k === "b") return go(split);
      if (k === "s") return go(() => void saveNow().then(() => toast.success("Saved on this device")));
      return;
    }
    if (e.altKey) return;
    if (k === " ") return go(() => ((document.activeElement as HTMLElement | null)?.blur?.(), player.toggle()));
    if (k === "s") return go(split);
    if ((k === "delete" || k === "backspace") && sel) return go(del);
    if (k === "escape") return crop ? setCrop(null) : pick(null);
    if (k === "enter" && one?.k === "text") return go(() => setEdit(one.id));
    if (k === "home") return go(() => player.seek(0));
    if (k === "end") return go(() => player.seek(total));
    if (k === "?") return go(() => setSheet("keys"));
    if (k.startsWith("arrow")) {
      if (ls.length) { const n = e.shiftKey ? u * 0.02 : u * 0.002; return go(() => nudge(k === "arrowleft" ? -n : k === "arrowright" ? n : 0, k === "arrowup" ? -n : k === "arrowdown" ? n : 0)); }
      if (k === "arrowleft" || k === "arrowright") return go(() => player.seek(player.t + (k === "arrowleft" ? -1 : 1) * (e.shiftKey ? 1 : 1 / 30)));
    }
  };
  const board = useRef({ copy: (_: ClipboardEvent, __: boolean) => {}, paste: (_: ClipboardEvent) => {} });
  board.current = {
    copy: (e, cut) => {
      if (!sel || getSelection()?.toString()) return;
      copied = sel.k === "layer" ? { layers: ls } : sel.k === "clip" ? { clip: cur } : sel.k === "sound" ? { sound: m.sounds.find((x) => x.id === sel.ids[0]) } : {};
      e.clipboardData?.setData("text/plain", "kitnuvo:movie");
      e.preventDefault();
      if (cut) del();
    },
    paste: (e) => {
      const files = [...(e.clipboardData?.files ?? [])];
      e.preventDefault();
      if (files.length) return void addFiles(files);
      if (e.clipboardData?.getData("text/plain") !== "kitnuvo:movie") return;
      const c = copied, has = (id?: string) => !id || !!keep(id);
      if (c.layers?.length && c.layers.every((l) => has(l.src) && has(l.vid))) {
        const n = copyLayers(c.layers, u * 0.03, u * 0.03), by = player.t - Math.min(...n.map((l) => l.t0 ?? 0));
        layersDo((o) => [...o, ...n.map((l) => ({ ...l, t0: (l.t0 ?? 0) + by, t1: (l.t1 ?? 4) + by }))]);
        pick({ k: "layer", ids: n.map((l) => l.id) });
      } else if (c.clip && has(c.clip.src)) setClips((o) => { const i = place(o).findIndex((s) => player.t < s.t1); return i < 0 ? [...o, { ...c.clip!, id: uid() }] : [...o.slice(0, i + 1), { ...c.clip!, id: uid(), tr: "none" }, ...o.slice(i + 1)]; });
      else if (c.sound && has(c.sound.src)) set((o) => ({ ...o, sounds: [...o.sounds, { ...c.sound!, id: uid(), t0: player.t }] }));
    },
  };
  useEffect(() => {
    const k = (e: KeyboardEvent) => keys.current(e), no = (e: Event) => typing(e as KeyboardEvent);
    const c = (e: ClipboardEvent) => no(e) || board.current.copy(e, false), x = (e: ClipboardEvent) => no(e) || board.current.copy(e, true), v = (e: ClipboardEvent) => no(e) || board.current.paste(e);
    const hide = () => document.hidden && player.pause();
    addEventListener("keydown", k);
    addEventListener("copy", c);
    addEventListener("cut", x);
    addEventListener("paste", v);
    document.addEventListener("visibilitychange", hide);
    return () => (removeEventListener("keydown", k), removeEventListener("copy", c), removeEventListener("cut", x), removeEventListener("paste", v), document.removeEventListener("visibilitychange", hide));
  }, [player]);
  useEffect(() => { if (mode === "wide") setTab((t) => (t === "edit" ? "media" : t)); }, [mode]);
  // Undo can take away what was picked.
  useEffect(() => {
    setSel((s) => {
      if (!s) return s;
      const all: { id: string }[] = s.k === "layer" ? m.layers : s.k === "sound" ? m.sounds : s.k === "cue" ? m.cues : m.clips, ids = s.ids.filter((i) => all.some((x) => x.id === i));
      return ids.length === s.ids.length ? s : ids.length ? { ...s, ids } : null;
    });
  }, [m]);

  /* ---------- panels ---------- */
  const used = useMemo(() => [...new Set(m.layers.flatMap((l) => [l.color, l.bg, typeof l.fill === "string" ? l.fill : undefined]).filter((c): c is string => /^#[0-9a-f]{6}$/i.test(c ?? "")))].slice(0, 10), [m.layers]);
  const pics = [...assets.current].flatMap((id) => { const c = pic(id); return c ? [{ id, w: c.width, h: c.height }] : []; });
  const snd = sel?.k === "sound" ? m.sounds.find((s) => s.id === sel.ids[0]) : undefined, cue = sel?.k === "cue" ? m.cues.find((q) => q.id === sel.ids[0]) : undefined, tr = sel?.k === "trans" ? m.clips.find((c) => c.id === sel.ids[0]) : undefined;
  const editor = ls.length ? (
    <div className="space-y-4">
      <MotionPanel ls={ls} up={up} total={total} preview={() => { player.pause(); void player.play(Math.max(0, ls[0].t0 ?? 0)); setTimeout(() => player.pause(), Math.min(4, (ls[0].t1 ?? 4) - (ls[0].t0 ?? 0)) * 1000); }} />
      <EditPanel ls={ls} up={up} acts={acts} used={used} erasing={false} brush={7} setBrush={() => {}} busy={!!job.busy} u={u} cropping={!!crop} />
    </div>
  ) : cur ? <ClipPanel key={cur.id} c={cur} up={upClip} lift={lift} detach={detach} />
    : tr ? <TransPanel c={tr} up={(p, tag) => setClips((o) => o.map((c) => (c.id === tr.id ? { ...c, ...p } : c)), tag)} all={() => (setClips((o) => o.map((c, i) => (i ? { ...c, tr: tr.tr, td: tr.td } : c))), toast.success("Used between every clip"))} show={() => { const s = place(m.clips).find((x) => x.c.id === tr.id); if (s) { player.pause(); void player.play(Math.max(0, s.t0 - 0.6)); setTimeout(() => player.pause(), (s.d + 1.2) * 1000); } }} />
    : snd ? <SoundPanel s={snd} duck={!!m.duck} setDuck={(duck) => set((o) => ({ ...o, duck }))} up={(p, tag) => set((o) => ({ ...o, sounds: o.sounds.map((x) => (x.id === snd.id ? { ...x, ...p } : x)) }), tag && tag + snd.id)} />
    : cue ? <CuePanel q={cue} up={(p, tag) => set((o) => ({ ...o, cues: o.cues.map((x) => (x.id === cue.id ? { ...x, ...p } : x)) }), tag && tag + cue.id)} style={() => setTab("captions")} />
    : <MoviePanel m={m} set={set} size={() => setSheet("size")} freeze={freeze} keys={() => setSheet("keys")} />;
  const left = () => {
    switch (tab) {
      case "media": return <MediaPanel files={(f) => void addFiles(f)} bg={(bg) => { set((o) => ({ ...o, clips: [...o.clips, clip("bg", { bg, name: "Colour", b: 3 })] })); setTimeout(fitAll, 30); }} used={used} empty={!m.clips.length} />;
      case "templates": return <div className="space-y-3"><p className="text-xs text-muted">A template is added at the end as a moving scene.</p><TemplateGrid onPick={(t) => void scene(t)} /></div>;
      case "text": return <TextPanel add={(l) => void putText([l])} many={(l) => void putText(l)} u={u} />;
      case "photos": return <div className="space-y-3"><MediaPanel top files={(f) => void addFiles(f, [m.w / 2, m.h / 2])} used={used} /><PhotosPanel add={(l) => put([l])} u={u} files={(f) => void addFiles(f, [m.w / 2, m.h / 2])} assets={pics} /></div>;
      case "elements": return <ElementsPanel add={(l) => put([l])} many={(l) => void putText(l)} u={u} />;
      case "sound": return <SoundsPanel files={(f) => void addFiles(f)} rec={!!rec} record={() => void record()} busy={!!job.busy} add={(blob, n, hit) => void job.run(async (ctx) => {
        ctx.progress(0, "Composing");
        const s = await addSound(await blob(), `${n}.wav`), t0 = hit || !total ? player.t : 0;
        keep(s.id);
        const x: Sound = { id: uid(), src: s.id, name: n, t0, a: 0, b: hit ? s.len : Math.min(s.len, Math.max(2, total - t0 || s.len)), len: s.len, vol: hit ? 0.8 : 0.5, fin: 0, fout: hit ? 0 : 1.5 };
        set((o) => ({ ...o, sounds: [...o.sounds, x] }));
        pick({ k: "sound", ids: [x.id] });
      })} />;
      case "captions": return <CaptionPanel m={m} set={set} job={job} seek={(t) => (player.pause(), player.seek(t))} name={name} />;
      case "layers": return <LayersPanel layers={m.layers} sel={lids} onSel={(ids, add) => pick({ k: "layer", ids: add ? (lids.includes(ids[0]) ? lids.filter((i) => i !== ids[0]) : [...lids, ...ids]) : ids })} patch={(id, v) => layersDo((o) => o.map((l) => (l.id === id ? { ...l, ...v } : l)))} move={(id, to) => layersDo((o) => { const l = o.find((x) => x.id === id)!, r = o.filter((x) => x.id !== id); return [...r.slice(0, to), l, ...r.slice(to)]; })} />;
      case "edit": return editor;
    }
  };
  const tabs = mode === "wide" ? TABS : ([...TABS, ["edit", "Edit", SlidersHorizontal]] as typeof TABS);
  const rail = (
    <nav aria-label="Add to your video" className={cx("flex gap-1 [scrollbar-width:none]", mode === "slim" ? "shrink-0 overflow-x-auto border-y border-line p-1.5" : "flex-col overflow-y-auto border-r border-line p-2")}>
      {tabs.map(([id, n, Ic]) => (
        <button key={id} type="button" onClick={() => setTab(id)} aria-pressed={tab === id} className={cx("relative flex shrink-0 flex-col items-center gap-1 rounded-xl px-1 py-2 text-[11px] font-medium transition-colors", mode === "slim" ? "min-w-[68px]" : "w-[70px]", tab === id ? "text-brand-700 dark:text-brand-200" : "text-muted hover:bg-surface hover:text-fg")}>
          {tab === id && <motion.span layoutId="studio-tab" transition={{ duration: dur.base, ease }} className="absolute inset-0 rounded-xl bg-brand-500/16" />}
          <Ic className="relative size-5" />
          <span className="relative">{n}</span>
        </button>
      ))}
    </nav>
  );
  const screen = (
    <div className="relative min-h-0 min-w-0 flex-1 bg-[color-mix(in_oklab,var(--fg)_7%,var(--bg))]" onPointerDownCapture={(e) => player.playing && !(e.target as HTMLElement).closest("button") && (player.pause(), e.stopPropagation())}>
      <Screen
        player={player} m={m} rev={`${stampOf(m)}|${pv}|${fontsIn}`} change={layersDo} seal={hist.seal} sel={lids} onSel={selLayers} tool="select" brush={{}}
        crop={crop} onCrop={setCrop} edit={edit} onEdit={setEdit} zoom={zoom} onZoom={setZoom} onFiles={(f, at) => void addFiles(f, m.clips.length ? at : null)} className="absolute inset-0"
        bar={
          <div className="flex items-center rounded-xl border border-line bg-[var(--card)] p-0.5 shadow-lg">
            {ls.length > 1 && <IconBtn icon={grouped ? Ungroup : Group} label={grouped ? "Ungroup" : "Group"} onClick={group} />}
            <IconBtn icon={Copy} label="Duplicate" onClick={dup} />
            <IconBtn icon={ArrowUp} label="Bring forward" onClick={() => stack(1)} />
            <IconBtn icon={ArrowDown} label="Send backward" onClick={() => stack(-1)} />
            <IconBtn icon={Trash2} label="Delete" onClick={del} />
          </div>
        }
      />
      <Status s={job.busy} onCancel={job.cancel} className="absolute bottom-3 left-1/2 z-30 w-80 max-w-[90%] -translate-x-1/2 !bg-[var(--card)] shadow-lg" />
    </div>
  );
  const time = (
    <div className={cx("flex shrink-0 flex-col border-t border-line", mode === "slim" ? "h-[30%] min-h-[150px]" : "h-[36%] min-h-[190px]")}>
      <div className="flex shrink-0 items-center gap-0.5 border-b border-line px-2 py-1">
        <PlayBtn player={player} off={!total} />
        <IconBtn icon={SkipBack} label="Back to the start" onClick={() => player.seek(0)} />
        <Clock player={player} m={m} />
        <span className="mx-1 h-5 w-px bg-[var(--line)]" />
        <IconBtn icon={Scissors} label="Split at the playhead (S)" disabled={!total} onClick={split} />
        <IconBtn icon={Copy} label="Duplicate (Ctrl+D)" disabled={!sel || sel.k === "cue" || sel.k === "trans"} onClick={dup} />
        <IconBtn icon={Trash2} label="Delete (Del)" disabled={!sel} onClick={del} />
        <span className="flex-1" />
        {mode !== "slim" && <button type="button" onClick={fitAll} className="rounded-lg px-2 py-1.5 text-xs text-muted hover:bg-surface hover:text-fg">Fit</button>}
        <IconBtn icon={Minus} label="Zoom the timeline out" onClick={() => setPps((p) => Math.max(2, p / 1.4))} />
        <IconBtn icon={Plus} label="Zoom the timeline in" onClick={() => setPps((p) => Math.min(400, p * 1.4))} />
      </div>
      <Timeline m={m} player={player} sel={sel} onSel={pick} change={(f, tag) => set(f, tag)} seal={hist.seal} pps={pps} setPps={setPps} moveClip={reflow} />
    </div>
  );
  const panel = "min-h-0 overflow-y-auto p-3.5 [scrollbar-width:thin]";
  return (
    <div ref={wrap} data-dropzone data-studio-editor="video" className={cx("flex h-full flex-col overflow-hidden bg-[var(--card)]", !shell.full && "rounded-3xl border border-line")}>
      <header className="flex items-center gap-1 border-b border-line p-2">
        <IconBtn icon={House} label="All projects" onClick={() => (player.pause(), void saveNow().then(onHome))} />
        <input aria-label="Project name" value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} className="h-9 min-w-0 max-w-64 flex-1 rounded-lg bg-transparent px-2 text-sm font-semibold outline-none hover:bg-surface focus:bg-surface" />
        <span className="hidden items-center gap-1 whitespace-nowrap text-xs text-muted sm:flex" role="status">{saved === "saving" ? "Saving…" : saved === "off" ? "Not saved: this browser blocks storage" : <><Check className="size-3.5 text-[var(--ok)]" /> Saved here</>}</span>
        <span className="flex-1" />
        <IconBtn icon={Undo2} label="Undo (Ctrl+Z)" disabled={!hist.canUndo} onClick={hist.undo} />
        <IconBtn icon={Redo2} label="Redo (Ctrl+Y)" disabled={!hist.canRedo} onClick={hist.redo} />
        <IconBtn icon={Scaling} label="Change shape" onClick={() => setSheet("size")} />
        <IconBtn icon={shell.full ? Minimize2 : Maximize2} label={shell.full ? "Leave full screen" : "Full screen"} onClick={() => shell.setFull(!shell.full)} />
        <Button size="sm" variant="primary" onClick={() => (player.pause(), setSheet("save"))}><Download className="size-4" /> Export</Button>
      </header>
      {mode === "slim" ? (
        <>
          <div className="flex min-h-[30%] flex-1 flex-col">{screen}</div>
          {time}
          {rail}
          <div className={cx(panel, "h-[27%] shrink-0")}>{left()}</div>
        </>
      ) : (
        <div className="flex min-h-0 flex-1">
          {rail}
          <aside key={tab} className={cx(panel, "w-[292px] shrink-0 border-r border-line")}>{left()}</aside>
          <div className="flex min-w-0 flex-1 flex-col">{screen}{time}</div>
          {mode === "wide" && <aside aria-label="Settings for what you picked" className={cx(panel, "w-[272px] shrink-0 border-l border-line")}>{editor}</aside>}
        </div>
      )}
      <AnimatePresence>
        {sheet === "size" && <SizePick key="size" m={m} onClose={() => setSheet(null)} go={resize} />}
        {sheet === "save" && <FilmSheet key="save" m={m} name={name.trim() || "My video"} onClose={() => setSheet(null)} pack={async () => { const q = await saveNow(); saveBlob(await packProject(q), `${q.name}.kitnuvo`); }} />}
        {sheet === "keys" && (
          <Sheet key="keys" title="Keyboard shortcuts" onClose={() => setSheet(null)}>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-2 text-sm">
              {[["Play / pause", "Space"], ["Split at the playhead", "S"], ["Delete", "Del"], ["Duplicate", "Ctrl D"], ["Copy, cut, paste", "Ctrl C", "X", "V"], ["Undo / redo", "Ctrl Z", "Ctrl Y"], ["One frame back / on", "←", "→"], ["One second", "Shift ←", "Shift →"], ["Start / end", "Home", "End"], ["Zoom the timeline", "Ctrl wheel"], ["Move without snapping", "Alt drag"]].map(([n, ...k]) => (
                <div key={n} className="contents"><dt>{n}</dt><dd className="flex justify-end gap-1">{k.map((x) => <Kbd key={x}>{x}</Kbd>)}</dd></div>
              ))}
            </dl>
          </Sheet>
        )}
      </AnimatePresence>
    </div>
  );
}
