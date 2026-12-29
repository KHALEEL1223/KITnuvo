// A Studio video: what it is made of, when each part shows, and how one moment of it is drawn.
// The preview and the export both draw with this file, so they always match.
import type { Adj } from "@/lib/adjust";
import { drawBg, drawLayer, plainCanvas, snug, style, wash } from "./draw";
import { F } from "./fonts";
import { bounds, uid, type Bg, type Design, type Fx, type Layer, type Paint } from "./model";
import { pic } from "./store";

type C = CanvasRenderingContext2D;
export type Trans = "none" | "fade" | "black" | "white" | "slide" | "push" | "up" | "wipe" | "circle" | "zoom";
export const TRANS: [Trans, string][] = [["none", "Straight cut"], ["fade", "Cross-fade"], ["black", "Through black"], ["white", "Flash of white"], ["slide", "Slide over"], ["push", "Push"], ["up", "Slide up"], ["wipe", "Wipe"], ["circle", "Circle"], ["zoom", "Zoom through"]];

/** One piece on the main track. Pieces follow each other; a transition overlaps two of them. */
export type Clip = {
  id: string;
  kind: "video" | "pic" | "bg";
  src?: string;
  name?: string;
  /** The used part of the file, in its own seconds. Pictures and backgrounds start at 0. */
  a: number;
  b: number;
  /** How long the whole file is. */
  len?: number;
  speed: number;
  vol: number;
  mute?: boolean;
  fin?: number;
  fout?: number;
  fit: "fill" | "fit" | "blur";
  zoom?: number;
  px?: number;
  py?: number;
  fx?: boolean;
  fy?: boolean;
  r?: number;
  adj?: Partial<Adj>;
  look?: string;
  amt?: number;
  move?: "none" | "in" | "out" | "left" | "right";
  bg?: Bg;
  /** How it arrives from the piece before it, and for how long. */
  tr: Trans;
  td: number;
};
export type Sound = { id: string; src: string; name: string; t0: number; a: number; b: number; len: number; vol: number; fin: number; fout: number; mute?: boolean; voice?: boolean };
export type Cue = { id: string; t0: number; t1: number; text: string };
export type Caps = { show: boolean; font: string; size: number; color: string; bg?: string; effect: Fx; ecol?: string; eamt?: number; y: number; caps?: boolean; bold?: boolean; pop: "none" | "words" | "pop" };
export type Movie = { w: number; h: number; back: Paint; clips: Clip[]; layers: Layer[]; sounds: Sound[]; cues: Cue[]; caps: Caps; /** Turn music down while someone speaks. */ duck?: boolean };

export const CAPS: { name: string; c: Omit<Caps, "show" | "y"> }[] = [
  { name: "Clean", c: { font: F.Inter, size: 0.05, color: "#ffffff", bg: "#101614", effect: "none", bold: true, pop: "none" } },
  { name: "Outline", c: { font: F.Montserrat, size: 0.062, color: "#ffffff", effect: "outline", ecol: "#000000", eamt: 45, bold: true, pop: "none" } },
  { name: "Loud", c: { font: F["Archivo Black"], size: 0.076, color: "#ffe14d", effect: "outline", ecol: "#101010", eamt: 55, caps: true, pop: "pop" } },
  { name: "Word by word", c: { font: F.Poppins, size: 0.066, color: "#ffffff", effect: "lift", eamt: 70, bold: true, pop: "words" } },
  { name: "Marker", c: { font: F["Work Sans"], size: 0.052, color: "#16201b", bg: "#ffe14d", effect: "none", bold: true, pop: "pop" } },
  { name: "Soft", c: { font: F.Lora, size: 0.052, color: "#ffffff", effect: "lift", eamt: 45, pop: "none" } },
  { name: "Neon", c: { font: F.Poppins, size: 0.06, color: "#ffffff", effect: "neon", ecol: "#ff3d9a", eamt: 45, bold: true, pop: "none" } },
];
export const movie = (w: number, h: number): Movie => ({ w, h, back: "#000000", clips: [], layers: [], sounds: [], cues: [], caps: { show: true, y: 0.84, ...CAPS[0].c } });
export const clip = (kind: Clip["kind"], o: Partial<Clip>): Clip => ({ id: uid(), kind, a: 0, b: 4, speed: 1, vol: 1, fit: "fill", tr: "none", td: 0.6, ...o });

/* ---------- time ---------- */

export const lenOf = (c: Clip) => Math.max(0.05, (c.b - c.a) / c.speed);
export type Spot = { c: Clip; t0: number; t1: number; /** Seconds shared with the piece before. */ d: number };
const spots = new WeakMap<Clip[], Spot[]>();
export function place(clips: Clip[]): Spot[] {
  const had = spots.get(clips);
  if (had) return had;
  let t = 0, prev = 0;
  const out = clips.map((c, i) => {
    const n = lenOf(c), d = i && c.tr !== "none" ? Math.min(c.td, prev * 0.48, n * 0.48) : 0, t0 = t - d;
    prev = n;
    t = t0 + n;
    return { c, t0, t1: t, d };
  });
  spots.set(clips, out);
  return out;
}
export const lengthOf = (m: Movie) => {
  const see = Math.max(0, place(m.clips).at(-1)?.t1 ?? 0, ...m.layers.map((l) => l.t1 ?? 0), ...m.cues.map((c) => c.t1));
  return see || Math.max(0, ...m.sounds.map((s) => s.t0 + s.b - s.a));
};
export const srcTime = (s: Spot, t: number) => Math.max(s.c.a, Math.min(s.c.b - 0.02, s.c.a + (t - s.t0) * s.c.speed));
export const layerTime = (l: Layer, t: number) => Math.max(0, (l.va ?? 0) + (t - (l.t0 ?? 0)));
export const isOn = (l: { t0?: number; t1?: number }, t: number) => t >= (l.t0 ?? 0) - 1e-4 && t < (l.t1 ?? 1e9) - 1e-4;
export const stamp = (t: number, tenths = false) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}${tenths ? "." + Math.floor((t % 1) * 10) : ""}`;

/* ---------- sound levels ---------- */

const fade = (at: number, len: number, fin = 0, fout = 0) => Math.max(0, Math.min(1, fin ? at / fin : 1, fout ? (len - at) / fout : 1));
/** How loud a piece is at this moment, with its fades and its transitions. */
export function clipGain(all: Spot[], i: number, t: number): number {
  const s = all[i], c = s.c, at = t - s.t0, next = all[i + 1];
  if (c.mute || c.kind !== "video" || at < 0 || t > s.t1) return 0;
  return c.vol * fade(at, s.t1 - s.t0, c.fin, c.fout) * (s.d ? Math.min(1, at / s.d) : 1) * (next?.d ? Math.min(1, (s.t1 - t) / next.d) : 1);
}
export function soundGain(m: Movie, s: Sound, t: number): number {
  const at = t - s.t0, n = s.b - s.a;
  if (s.mute || at < 0 || at > n) return 0;
  let v = s.vol * fade(at, n, s.fin, s.fout);
  if (m.duck && !s.voice) {
    // Ease down a little before each spoken part and back up after it.
    const talk = [...m.cues.map((c) => [c.t0, c.t1]), ...m.sounds.filter((x) => x.voice && !x.mute).map((x) => [x.t0, x.t0 + x.b - x.a])];
    let near = 1;
    for (const [a, b] of talk) near = Math.min(near, Math.max(0, a - t, t - b) / 0.4);
    v *= 0.25 + 0.75 * near;
  }
  return v;
}
export const layerGain = (l: Layer, t: number) => (l.vid && !l.mute && !l.hide && isOn(l, t) ? (l.vol ?? 1) : 0);

/* ---------- movement ---------- */

export type Move = "none" | "fade" | "rise" | "drop" | "left" | "right" | "pop" | "zoom" | "wipe" | "spin" | "type" | "words";
export const MOVES: [Move, string][] = [["none", "None"], ["fade", "Fade"], ["rise", "Rise"], ["drop", "Drop"], ["left", "From left"], ["right", "From right"], ["pop", "Pop"], ["zoom", "Zoom"], ["wipe", "Wipe"], ["spin", "Spin"], ["type", "Typing"], ["words", "Word by word"]];
export const LOOPS: [string, string][] = [["none", "None"], ["pulse", "Pulse"], ["float", "Float"], ["sway", "Sway"], ["turn", "Turn"]];
const out3 = (k: number) => 1 - (1 - k) ** 3;
const back = (k: number) => 1 + 2.3 * (k - 1) ** 3 + 1.3 * (k - 1) ** 2;
const seg = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
const cutText = (l: Layer, how: "type" | "words", k: number): Layer => {
  const s = l.text ?? "", parts = how === "words" ? (s.match(/\S+\s*/g) ?? []) : seg ? [...seg.segment(s)].map((x) => x.segment) : [...s];
  return { ...l, text: parts.slice(0, Math.max(0, Math.ceil(parts.length * k))).join("") || " " };
};
function act(c: C, l: Layer, how: string, k: number, u: number, mid: [number, number], leaving: boolean): Layer {
  if (k >= 1) return l;
  const e = out3(k), far = (1 - e) * u, at = (f: () => void) => (c.translate(...mid), f(), c.translate(-mid[0], -mid[1]));
  switch (how) {
    case "fade": c.globalAlpha *= k; break;
    case "rise": c.globalAlpha *= e; c.translate(0, far * 0.1 * (leaving ? -1 : 1)); break;
    case "drop": c.globalAlpha *= e; c.translate(0, far * 0.1 * (leaving ? 1 : -1)); break;
    case "left": c.globalAlpha *= e; c.translate(-far * 0.22, 0); break;
    case "right": c.globalAlpha *= e; c.translate(far * 0.22, 0); break;
    case "pop": c.globalAlpha *= Math.min(1, k * 3); at(() => c.scale(Math.max(0.01, back(k)), Math.max(0.01, back(k)))); break;
    case "zoom": c.globalAlpha *= e; at(() => c.scale(1.5 - e * 0.5, 1.5 - e * 0.5)); break;
    case "spin": c.globalAlpha *= e; at(() => (c.rotate((1 - e) * -2.2), c.scale(0.4 + e * 0.6, 0.4 + e * 0.6))); break;
    case "wipe": {
      const b = bounds([l]), p = Math.max(b.w, b.h) * 0.12;
      c.beginPath();
      c.rect(b.x - p, b.y - p, (b.w + p * 2) * e, b.h + p * 2);
      c.clip();
      break;
    }
    case "type": case "words": return l.k === "text" && !l.curve ? cutText(l, how, k) : ((c.globalAlpha *= k), l);
  }
  return l;
}
/** How long an entrance takes: typing needs time to read along. */
const moveLen = (l: Layer, how?: string) => {
  const n = l.ad ?? 0.5;
  return how === "type" ? Math.max(n, (l.text?.length ?? 0) * 0.045 * (n / 0.5)) : how === "words" ? Math.max(n, (l.text?.split(/\s+/).length ?? 0) * 0.16 * (n / 0.5)) : n;
};
export type LiveAt = (key: string, src: string, t: number) => HTMLCanvasElement | null;
export function drawMoving(c: C, m: Movie, l: Layer, t: number, max: number, live?: LiveAt) {
  if (l.hide || !isOn(l, t)) return;
  const u = Math.min(m.w, m.h), t0 = l.t0 ?? 0, n = (l.t1 ?? 1e9) - t0;
  const b = bounds(l.g ? m.layers.filter((x) => x.g === l.g) : [l]), mid: [number, number] = [b.x + b.w / 2, b.y + b.h / 2];
  c.save();
  let d = l;
  if (l.loop && l.loop !== "none") {
    const w = (t - t0) * Math.PI;
    if (l.loop === "float") c.translate(0, Math.sin(w * 0.9) * u * 0.012);
    else {
      c.translate(...mid);
      if (l.loop === "pulse") c.scale(1 + Math.sin(w * 1.6) * 0.035, 1 + Math.sin(w * 1.6) * 0.035);
      if (l.loop === "sway") c.rotate(Math.sin(w * 0.9) * 0.05);
      if (l.loop === "turn") c.rotate(w * 0.25);
      c.translate(-mid[0], -mid[1]);
    }
  }
  if (l.in && l.in !== "none") d = act(c, d, l.in, (t - t0) / Math.min(n * 0.6, moveLen(l, l.in)), u, mid, false);
  if (l.out && l.out !== "none") d = act(c, d, l.out, (n - (t - t0)) / Math.min(n * 0.4, l.ad ?? 0.5), u, mid, true);
  drawLayer(c, d, max, l.vid ? () => live?.(l.id, l.vid!, layerTime(l, t)) ?? wait() : undefined);
  c.restore();
}
let blank: HTMLCanvasElement | null = null;
const wait = () => (blank ??= plainCanvas(16, 9).c);

/* ---------- one piece of the main track ---------- */

let soft: [HTMLCanvasElement, C, HTMLCanvasElement, C] | null = null;
export function drawClip(c: C, m: Movie, s: Spot, t: number, max: number, live?: LiveAt) {
  const k = s.c;
  if (k.kind === "bg") return drawBg(c, k.bg ?? { k: "paint", v: "#1f4a40" }, m.w, m.h, max);
  const raw = k.kind === "pic" ? pic(k.src!) : live?.(k.id, k.src!, srcTime(s, t));
  if (!raw || !raw.width) return;
  const turned = (k.r ?? 0) % 180 !== 0, W = turned ? m.h : m.w, H = turned ? m.w : m.h;
  const look = { adj: k.adj, look: k.look, amt: k.amt };
  if (k.fit === "blur") {
    // The same picture, tiny and stretched, makes a soft backdrop.
    soft ??= ((a, b) => [a.c, a.x, b.c, b.x])(plainCanvas(24, 24), plainCanvas(160, 160));
    soft[1].drawImage(raw, 0, 0, 24, 24);
    soft[3].drawImage(soft[0], -8, -8, 176, 176);
    const z = Math.max(m.w, m.h) * 1.1;
    c.drawImage(soft[2], (m.w - z) / 2, (m.h - z) / 2, z, z);
    c.fillStyle = "rgb(0 0 0 / .28)";
    c.fillRect(0, 0, m.w, m.h);
  }
  const f = k.fit === "fill" ? null : Math.min(W / raw.width, H / raw.height), w = f ? raw.width * f : W, h = f ? raw.height * f : H;
  let zoom = k.zoom ?? 1, px = k.px ?? 0;
  if (k.move && k.move !== "none") {
    const at = Math.max(0, Math.min(1, (t - s.t0) / (s.t1 - s.t0)));
    if (k.move === "in") zoom *= 1 + at * 0.16;
    else if (k.move === "out") zoom *= 1.16 - at * 0.16;
    else (zoom *= 1.16), (px = (k.move === "left" ? 1 : -1) * (1 - at * 2));
  }
  drawLayer(c, { id: k.id, k: "pic", x: (m.w - w) / 2, y: (m.h - h) / 2, w, h, r: k.r, fx: k.fx, fy: k.fy, zoom, px, py: k.py, src: k.src, ...look }, max, k.kind === "video" ? () => wash(raw, look) : undefined);
}

const over = new Map<string, { c: HTMLCanvasElement; x: C }>();
/** A piece on its own see-through sheet, for transitions that need to fade or scale it as a whole. */
function sheet(id: string, c: C, m: Movie, s: Spot, t: number, max: number, live?: LiveAt) {
  const { width, height } = c.canvas;
  let o = over.get(id);
  if (!o || o.c.width !== width || o.c.height !== height) over.set(id, (o = plainCanvas(width, height)));
  o.x.setTransform(1, 0, 0, 1, 0, 0);
  o.x.fillStyle = style(o.x, m.back, 0, 0, width, height);
  o.x.fillRect(0, 0, width, height);
  o.x.scale(width / m.w, height / m.h);
  drawClip(o.x, m, s, t, max, live);
  return o.c;
}

/* ---------- captions ---------- */

export function cueLayer(m: Movie, q: Cue, t: number): Layer {
  const k = m.caps, u = Math.min(m.w, m.h), size = u * k.size;
  const base: Layer = { id: "cap", k: "text", text: q.text, x: 0, y: 0, w: m.w * 0.86, h: 10, size, font: k.font, color: k.color, bold: k.bold, caps: k.caps, align: "center", lh: 1.22, bg: k.bg, radius: size * 0.28, effect: k.effect, ecol: k.ecol, eamt: k.eamt };
  const f = snug(base), l = f.w > base.w ? snug({ ...base, w: m.w * 0.86 }) : f;
  const n = l.w > m.w * 0.86 ? { ...l, w: m.w * 0.86 } : l;
  const y = Math.min(m.h - n.h - u * 0.02, Math.max(u * 0.02, k.y * m.h - n.h / 2));
  const o = { ...n, x: (m.w - n.w) / 2, y };
  return k.pop === "words" ? cutText(o, "words", Math.min(1, ((t - q.t0) / Math.max(0.2, q.t1 - q.t0)) * 1.15 + 0.02)) : o;
}
function drawCues(c: C, m: Movie, t: number) {
  const q = m.caps.show && m.cues.find((x) => isOn(x, t) && x.text.trim());
  if (!q) return;
  const l = cueLayer(m, q, t);
  c.save();
  if (m.caps.pop === "pop") act(c, l, "pop", (t - q.t0) / 0.18, m.w, [l.x + l.w / 2, l.y + l.h / 2], false);
  drawLayer(c, l);
  c.restore();
}

/* ---------- a whole frame ---------- */

/** The canvas must already be scaled so that one unit is one page pixel. */
export function drawMovie(c: C, m: Movie, time: number, live?: LiveAt, max = 1500, skip?: string | null) {
  const { w, h } = m, t = Math.max(0, Math.min(time, lengthOf(m) - 0.001)), all = place(m.clips);
  c.fillStyle = style(c, m.back, 0, 0, w, h);
  c.fillRect(0, 0, w, h);
  const on = all.filter((s) => t >= s.t0 && t < s.t1), [A, B] = on.length > 1 ? on.slice(-2) : [on[0]];
  if (A && !B) drawClip(c, m, A, t, max, live);
  else if (A && B) {
    const p = Math.max(0, Math.min(1, (t - B.t0) / B.d)), e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
    const a = () => drawClip(c, m, A, t, max, live), b = () => c.drawImage(sheet("b", c, m, B, t, max, live), 0, 0, w, h);
    const cover = (col: string, k: number) => ((c.fillStyle = `rgb(${col} / ${Math.max(0, Math.min(1, k))})`), c.fillRect(0, 0, w, h));
    c.save();
    switch (B.c.tr) {
      case "black": case "white": {
        if (p < 0.5) a();
        else b();
        cover(B.c.tr === "black" ? "0 0 0" : "255 255 255", 1 - Math.abs(p * 2 - 1));
        break;
      }
      case "slide": a(); c.translate((1 - e) * w, 0); b(); break;
      case "up": a(); c.translate(0, (1 - e) * h); b(); break;
      case "push": {
        const sa = sheet("a", c, m, A, t, max, live);
        c.drawImage(sa, -e * w, 0, w, h);
        c.translate((1 - e) * w, 0);
        b();
        break;
      }
      case "wipe": a(); c.beginPath(); c.rect(0, 0, w * e, h); c.clip(); b(); break;
      case "circle": a(); c.beginPath(); c.arc(w / 2, h / 2, (Math.hypot(w, h) / 2) * e, 0, 7); c.clip(); b(); break;
      case "zoom": {
        const sa = sheet("a", c, m, A, t, max, live), z = 1 + e * 0.6;
        c.drawImage(sa, (w - w * z) / 2, (h - h * z) / 2, w * z, h * z);
        c.globalAlpha = e;
        b();
        break;
      }
      default: a(); c.globalAlpha = p; b();
    }
    c.restore();
  }
  for (const l of m.layers) if (l.id !== skip) drawMoving(c, m, l, t, max, live);
  drawCues(c, m, t);
}

/* ---------- from a design ---------- */

/** Each page becomes a scene, and what is on it arrives one after the other. */
export function fromDesign(d: Design, secs = 4): Movie {
  const m = movie(d.w, d.h);
  let t = 0;
  d.pages.forEach((p, i) => {
    const c = clip("bg", { bg: p.bg.k === "none" ? { k: "paint", v: "#ffffff" } : p.bg, name: `Page ${i + 1}`, b: secs, tr: i ? "fade" : "none", td: 0.5 });
    const t0 = i ? t - 0.5 : 0, group: Record<string, number> = {};
    let n = 0;
    m.clips.push(c);
    p.layers.filter((l) => !l.hide).forEach((l) => {
      const big = l.w * l.h > d.w * d.h * 0.5, step = l.g ? (group[l.g] ??= n++) : big ? 0 : n++;
      const how: Move = big ? "fade" : l.k === "text" ? "rise" : l.k === "pic" ? "zoom" : ["blur", "pixel"].includes(l.k) ? "none" : "pop";
      m.layers.push({ ...l, id: uid(), t0: t0 + Math.min(secs * 0.4, step * 0.16) + (i ? 0.25 : 0), t1: t0 + secs - (i < d.pages.length - 1 ? 0.25 : 0), in: how, out: i < d.pages.length - 1 ? "fade" : "none", ad: 0.5 });
    });
    t = t0 + secs;
  });
  return m;
}
