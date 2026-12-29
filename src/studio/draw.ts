// Draws a Studio page. The editor, the page thumbnails and every export use this same code, so what you see is what you save.
import { ADJ0, adjust, isPlain, LOOKS, type Adj } from "@/lib/adjust";
import { PATHS } from "@/lib/glyph-paths";
import { paintBack } from "@/lib/mock";
import { box, drawObj, fontOf, hit as hitObj, lines, naturalW, readyFonts, textH, type Obj } from "@/lib/paint";
import { ART } from "./art";
import type { Bg, Design, Layer, Page, Paint } from "./model";
import { SHAPES } from "./shapes";
import { loadPic, pic } from "./store";

type C = CanvasRenderingContext2D;
export const plainCanvas = (w: number, h: number) => {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const x = c.getContext("2d")!;
  x.imageSmoothingQuality = "high";
  return { c, x };
};
const scaleOf = (c: C) => {
  const t = c.getTransform();
  return Math.hypot(t.a, t.b);
};
export const toObj = (l: Layer): Obj => ({ ...l, k: (l.k === "shape" ? "rect" : l.k === "pic" || l.k === "icon" ? "image" : l.k) as Obj["k"], fill: typeof l.fill === "string" ? l.fill : undefined });
export const style = (c: C, p: Paint, x: number, y: number, w: number, h: number): string | CanvasGradient => {
  if (typeof p === "string") return p;
  const a = (p.deg * Math.PI) / 180, dx = Math.cos(a), dy = Math.sin(a), r = (Math.abs(w * dx) + Math.abs(h * dy)) / 2;
  const g = c.createLinearGradient(x + w / 2 - dx * r, y + h / 2 - dy * r, x + w / 2 + dx * r, y + h / 2 + dy * r);
  g.addColorStop(0, p.a);
  g.addColorStop(1, p.b);
  return g;
};
export const paintCss = (p?: Paint) => (!p || p === "none" ? "transparent" : typeof p === "string" ? p : `linear-gradient(${p.deg + 90}deg, ${p.a}, ${p.b})`);

/* ---------- pictures ---------- */

const arts = new Map<string, HTMLCanvasElement>();
export function artCanvas(name: string, ratio = 1): HTMLCanvasElement {
  const r = Math.min(3, Math.max(0.33, Math.round(ratio * 4) / 4)), key = `${name}${r}`;
  let c = arts.get(key);
  if (!c) {
    const W = r >= 1 ? 1100 * Math.min(r, 1.6) : 1100, H = W / r;
    const m = plainCanvas(W, H);
    (ART[name] ?? ART.hills).draw(m.x, m.c.width, m.c.height);
    arts.set(key, (c = m.c));
  }
  return c;
}
const nums = new WeakMap<HTMLCanvasElement, number>();
let count = 0;
const numOf = (c: HTMLCanvasElement) => nums.get(c) ?? (nums.set(c, ++count), count);
export const mixAdj = (adj?: Partial<Adj>, look?: string, amt = 100): Adj => {
  const l = LOOKS.find((x) => x.name === look)?.a ?? {};
  return Object.fromEntries(Object.entries({ ...ADJ0, ...adj }).map(([k, v]) => [k, v + ((l[k as keyof Adj] ?? 0) * amt) / 100])) as Adj;
};
const cache = new Map<string, HTMLCanvasElement>();
/** The picture with its light and colour changes. Results are remembered, so moving things stays quick. */
export function treated(src: HTMLCanvasElement, l: { adj?: Partial<Adj>; look?: string; amt?: number }, max: number): HTMLCanvasElement {
  const a = mixAdj(l.adj, l.look, l.amt);
  const k = Math.min(1, max / Math.max(src.width, src.height));
  if (isPlain(a) && k > 0.5) return src;
  const key = `${numOf(src)}|${k < 1 ? max : 0}|${Object.values(a).join()}`;
  let c = cache.get(key);
  if (c) return cache.delete(key), cache.set(key, c), c;
  let s = src;
  if (k < 1) {
    // Halve first, so big photos stay sharp and don't shimmer.
    let w = src.width, h = src.height;
    while (w / 2 > src.width * k) {
      const m = plainCanvas(w / 2, h / 2);
      m.x.drawImage(s, 0, 0, m.c.width, m.c.height);
      [s, w, h] = [m.c, m.c.width, m.c.height];
    }
    const m = plainCanvas(src.width * k, src.height * k);
    m.x.drawImage(s, 0, 0, m.c.width, m.c.height);
    s = m.c;
  }
  c = isPlain(a) ? s : adjust(s, a);
  cache.set(key, c);
  let px = 0;
  for (const x of cache.values()) px += x.width * x.height;
  for (const [q, x] of cache) {
    if (px < 60e6 || q === key) break;
    cache.delete(q);
    px -= x.width * x.height;
  }
  return c;
}
/** The same for a video frame. Frames change all the time, so nothing is remembered. */
const moving = new WeakSet<HTMLCanvasElement>();
export function wash(src: HTMLCanvasElement, l: { adj?: Partial<Adj>; look?: string; amt?: number }): HTMLCanvasElement {
  const a = mixAdj(l.adj, l.look, l.amt), c = isPlain(a) ? src : adjust(src, a);
  moving.add(c);
  return c;
}
/** A live video frame can stand in for the stored picture. */
export type Live = (l: Layer) => CanvasImageSource | null | undefined;
export const sourceOf = (l: Pick<Layer, "src" | "art" | "w" | "h">) => (l.src ? pic(l.src) : artCanvas(l.art ?? "hills", l.w / l.h));

/** Where the whole picture sits, in page units, before rotation. The frame shows part of it. */
export function placed(l: Layer, sw: number, sh: number) {
  const s = Math.max(l.w / sw, l.h / sh) * (l.zoom ?? 1), w = sw * s, h = sh * s;
  return { x: l.x + (l.w - w) / 2 + ((l.px ?? 0) * (w - l.w)) / 2, y: l.y + (l.h - h) / 2 + ((l.py ?? 0) * (h - l.h)) / 2, w, h, s };
}

/* ---------- outlines ---------- */

const paths = new Map<string, Path2D>();
export function trace(l: Layer): Path2D {
  if (l.shape && l.shape !== "rect") {
    let base = paths.get(l.shape);
    if (!base) paths.set(l.shape, (base = new Path2D((SHAPES[l.shape] ?? SHAPES.rect).d)));
    const p = new Path2D();
    p.addPath(base, new DOMMatrix([l.w / 100, 0, 0, l.h / 100, l.x, l.y]));
    return p;
  }
  const p = new Path2D();
  p.roundRect(l.x, l.y, l.w, l.h, Math.max(0, Math.min(l.radius ?? 0, l.w / 2, l.h / 2)));
  return p;
}
const softShadow = (c: C, l: Layer) => {
  const S = scaleOf(c), m = Math.min(l.w, l.h), a = (l.eamt ?? 40) / 100;
  c.shadowColor = (l.ecol ?? "#000000") + Math.round(60 + a * 110).toString(16).padStart(2, "0");
  c.shadowBlur = m * (0.03 + a * 0.16) * S;
  c.shadowOffsetY = m * (0.01 + a * 0.06) * S;
};

/* ---------- text ---------- */

const seg = typeof Intl !== "undefined" && "Segmenter" in Intl ? new Intl.Segmenter(undefined, { granularity: "grapheme" }) : null;
const letters = (s: string) => (seg ? [...seg.segment(s)].map((x) => x.segment) : [...s]);
let mc: C | null = null;
const flat = (l: Layer) => (l.caps ? (l.text ?? "").toUpperCase() : (l.text ?? "")).replace(/\n/g, " ");
function arc(l: Layer) {
  const c = (mc ??= plainCanvas(1, 1).x), size = l.size ?? 40;
  c.font = fontOf(toObj(l));
  const ls = (l.ls ?? 0) * size, t = letters(flat(l));
  let run = "", at = 0;
  const mids = t.map((ch) => {
    const x0 = at;
    run += ch;
    at = c.measureText(run).width + ls * letters(run).length;
    return (x0 + at) / 2;
  });
  const W = Math.max(1, at), th = (Math.abs(l.curve!) / 100) * 5.6, R = W / th;
  const half = Math.min(th / 2, Math.PI);
  return { t, mids, W, R, w: (half > Math.PI / 2 ? 2 * R : 2 * R * Math.sin(half)) + size * 1.3, h: R * (1 - Math.cos(half)) + size * 1.3 };
}
/** Give a text layer the height (and, when bent, the width) its words need. */
export function fit(l: Layer): Layer {
  if (l.k !== "text") return l;
  if (l.curve) {
    const a = arc(l);
    return { ...l, x: l.x + (l.w - a.w) / 2, w: a.w, h: a.h };
  }
  return { ...l, h: textH(toObj(l)) };
}
/** Shrink the box around short text, so it can be lined up properly. */
export const snug = (l: Layer): Layer => (l.k === "text" && !l.curve ? fit({ ...l, w: Math.ceil(naturalW(toObj(l))) }) : l);

function drawText(c: C, l: Layer) {
  const size = l.size ?? 40, o = toObj(l), S = scaleOf(c), fx = l.effect ?? "none", amt = (l.eamt ?? 50) / 100, ec = l.ecol ?? "#16201b";
  if (l.bg && !l.curve) {
    c.fillStyle = l.bg;
    box(c, l.x, l.y, l.w, l.h, l.radius ?? size * 0.18);
    c.fill();
  }
  c.font = fontOf(o);
  c.textBaseline = "alphabetic";
  c.lineJoin = "round";
  c.lineCap = "round";
  let each: (f: (t: string, x: number, y: number) => void) => void;
  if (l.curve) {
    const a = arc(l), up = l.curve > 0, X = l.x + l.w / 2, Y = up ? l.y + size * 0.65 + a.R : l.y + l.h - size * 0.65 - a.R;
    c.textAlign = "center";
    (c as unknown as { letterSpacing: string }).letterSpacing = "0px";
    each = (f) =>
      a.t.forEach((ch, i) => {
        const g = (a.mids[i] - a.W / 2) / a.R;
        c.save();
        c.translate(X, Y);
        c.rotate(up ? g : -g);
        f(ch, 0, (up ? -a.R : a.R) + size * 0.35);
        c.restore();
      });
  } else {
    const L = size * (l.lh ?? 1.2), pad = l.bg ? size * 0.35 : 0, al = l.align ?? "left", ls = lines(o);
    c.textAlign = al;
    (c as unknown as { letterSpacing: string }).letterSpacing = `${(l.ls ?? 0) * size}px`;
    each = (f) => ls.forEach((t, i) => f(t, al === "left" ? l.x + pad : al === "center" ? l.x + l.w / 2 : l.x + l.w - pad, l.y + (l.bg ? size * 0.18 : 0) + L * i + L / 2 + size * 0.35));
  }
  const fillIt = (dx = 0, dy = 0) => each((t, x, y) => c.fillText(t, x + dx, y + dy));
  const strokeIt = (w: number) => ((c.lineWidth = w), each((t, x, y) => c.strokeText(t, x, y)));
  const ink = typeof l.fill === "object" && !l.curve ? style(c, l.fill, l.x, l.y, l.w, l.h) : (l.color ?? "#16201b");
  const base = c.globalAlpha;
  if (fx === "shadow" || fx === "lift") {
    c.shadowColor = fx === "lift" ? "rgb(0 0 0 / .45)" : ec;
    c.shadowBlur = size * (fx === "lift" ? 0.1 + amt * 0.5 : amt * 0.12) * S;
    c.shadowOffsetY = size * (fx === "lift" ? 0.03 + amt * 0.12 : 0.03 + amt * 0.09) * S;
    c.shadowOffsetX = fx === "lift" ? 0 : c.shadowOffsetY;
  } else if (fx === "outline") {
    c.strokeStyle = ec;
    strokeIt(size * (0.04 + amt * 0.24));
  } else if (fx === "hollow") {
    c.strokeStyle = ink;
    return strokeIt(size * (0.012 + amt * 0.06));
  } else if (fx === "echo") {
    const d = size * (0.03 + amt * 0.12);
    c.fillStyle = ec;
    for (const [n, a] of [[3, 0.25], [2, 0.5], [1, 0.8]]) (c.globalAlpha = base * a), fillIt(d * n, d * n);
    c.globalAlpha = base;
  } else if (fx === "neon") {
    c.strokeStyle = c.shadowColor = l.ecol ?? (typeof ink === "string" ? ink : "#ff4fa3");
    for (const b of [0.7, 0.35, 0.16]) (c.shadowBlur = size * b * (0.4 + amt * 1.4) * S), strokeIt(size * 0.045);
  } else if (fx === "block") {
    const n = Math.max(2, Math.round(size * (0.03 + amt * 0.16) * S)), d = 1 / S;
    c.fillStyle = ec;
    for (let i = n; i > 0; i--) fillIt(i * d, i * d);
  }
  c.fillStyle = ink;
  fillIt();
}

/* ---------- one layer ---------- */

const glyphs = new Map<string, [Path2D, Path2D]>();
function drawBody(c: C, l: Layer, max: number, live?: Live) {
  switch (l.k) {
    case "text":
      return drawText(c, l);
    case "shape": {
      const p = trace(l), fill = l.fill && l.fill !== "none", sw = l.color && l.color !== "none" ? (l.sw ?? 0) : 0;
      if (l.shadow) softShadow(c, l);
      if (fill) (c.fillStyle = style(c, l.fill!, l.x, l.y, l.w, l.h)), c.fill(p, "evenodd");
      if (!sw) return;
      if (fill) c.shadowColor = "transparent";
      // The line stays inside the shape, so its size is the size you see.
      c.clip(p, "evenodd");
      c.strokeStyle = l.color!;
      c.lineWidth = sw * 2;
      return c.stroke(p);
    }
    case "pic": {
      const raw = live?.(l) ?? sourceOf(l);
      const p = trace(l);
      if (!raw) return (c.fillStyle = "rgb(128 140 134 / .25)"), c.fill(p);
      const isCanvas = raw instanceof HTMLCanvasElement;
      const src = isCanvas ? (live ? (moving.has(raw) ? raw : wash(raw, l)) : treated(raw, l, max)) : raw;
      const [sw, sh] = isCanvas ? [(src as HTMLCanvasElement).width, (src as HTMLCanvasElement).height] : [(raw as { width: number }).width, (raw as { height: number }).height];
      const at = placed(l, sw, sh);
      const paint = (x: C) => {
        x.save();
        x.clip(p, "evenodd");
        x.translate(l.fx ? 2 * l.x + l.w : 0, l.fy ? 2 * l.y + l.h : 0);
        x.scale(l.fx ? -1 : 1, l.fy ? -1 : 1);
        x.imageSmoothingQuality = "high";
        x.drawImage(src, at.x, at.y, at.w, at.h);
        x.restore();
        if (l.sw && l.color && l.color !== "none") (x.save(), x.clip(p, "evenodd"), (x.strokeStyle = l.color), (x.lineWidth = l.sw * 2), x.stroke(p), x.restore());
      };
      if (!l.shadow && !l.outline) return paint(c);
      // Shadow and sticker edge follow the picture itself, so cut-outs look right.
      const S = Math.min(scaleOf(c), 4000 / Math.max(l.w, l.h)), edge = l.outline ? Math.min(l.w, l.h) * (0.008 + ((l.eamt ?? 40) / 100) * 0.05) : 0, pad = edge + 2;
      const t = plainCanvas((l.w + pad * 2) * S, (l.h + pad * 2) * S);
      t.x.scale(S, S);
      t.x.translate(pad - l.x, pad - l.y);
      paint(t.x);
      let out = t.c;
      if (edge) {
        const m = plainCanvas(t.c.width, t.c.height), e = plainCanvas(t.c.width, t.c.height);
        m.x.drawImage(t.c, 0, 0);
        m.x.globalCompositeOperation = "source-in";
        m.x.fillStyle = l.outline!;
        m.x.fillRect(0, 0, m.c.width, m.c.height);
        for (let i = 0; i < 32; i++) e.x.drawImage(m.c, Math.cos(i * 0.19635) * edge * S, Math.sin(i * 0.19635) * edge * S);
        e.x.drawImage(t.c, 0, 0);
        out = e.c;
      }
      if (l.shadow) softShadow(c, l);
      return c.drawImage(out, l.x - pad, l.y - pad, l.w + pad * 2, l.h + pad * 2);
    }
    case "icon": {
      const d = PATHS[l.icon ?? "star"] ?? PATHS.star;
      let g = glyphs.get(l.icon ?? "star");
      if (!g) glyphs.set(l.icon ?? "star", (g = [new Path2D(d[0]), new Path2D(d[1])]));
      if (l.shadow) softShadow(c, l);
      c.translate(l.x, l.y);
      c.scale(l.w / 256, l.h / 256);
      const base = c.globalAlpha;
      c.fillStyle = l.color2 ?? l.color ?? "#16201b";
      c.globalAlpha = base * (l.color2 ? 1 : 0.2);
      if (d[0]) c.fill(g[0]);
      c.globalAlpha = base;
      c.fillStyle = l.color ?? "#16201b";
      return c.fill(g[1]);
    }
  }
}
export function drawLayer(c: C, l: Layer, max = 1500, live?: Live) {
  if (l.hide) return;
  c.save();
  if (l.blend) c.globalCompositeOperation = l.blend;
  if (l.k === "text" || l.k === "shape" || l.k === "pic" || l.k === "icon") {
    if (l.r) (c.translate(l.x + l.w / 2, l.y + l.h / 2), c.rotate((l.r * Math.PI) / 180), c.translate(-l.x - l.w / 2, -l.y - l.h / 2));
    c.globalAlpha *= l.o ?? 1;
    drawBody(c, l, max, live);
  } else drawObj(c, { ...toObj(l), o: (l.o ?? 1) * c.globalAlpha });
  c.restore();
}

export function drawBg(c: C, b: Bg, w: number, h: number, max = 1500) {
  if (b.k === "none") return;
  if (b.k === "paint") return (c.fillStyle = style(c, b.v, 0, 0, w, h)), c.fillRect(0, 0, w, h);
  if (b.k === "mesh") return paintBack(c, { k: "mesh", v: b.v }, w, h);
  drawLayer(c, { id: "bg", k: "pic", x: 0, y: 0, w, h, src: b.src, art: b.art, look: b.look, amt: b.amt, adj: b.adj }, max);
  if (b.dim) (c.fillStyle = `rgb(0 0 0 / ${b.dim / 100})`), c.fillRect(0, 0, w, h);
}
export function drawPage(c: C, d: Design, p: Page, max = 1500, skip?: string | null) {
  drawBg(c, p.bg, d.w, d.h, max);
  for (const l of p.layers) if (l.id !== skip) drawLayer(c, l, max);
}

/** Everything a page needs before it can be drawn properly. */
export async function readyPage(p: Page) {
  const ids = [p.bg.k === "pic" ? p.bg.src : undefined, ...p.layers.map((l) => l.src)].filter((x): x is string => !!x);
  await Promise.all([readyFonts(p.layers.filter((l) => l.k === "text").map(toObj)), ...ids.map((i) => loadPic(i))]);
}
export async function renderPage(d: Design, p: Page, scale = 1, opaque = false): Promise<HTMLCanvasElement> {
  await readyPage(p);
  const { c, x } = plainCanvas(d.w * scale, d.h * scale);
  if (opaque) (x.fillStyle = "#fff"), x.fillRect(0, 0, c.width, c.height);
  x.scale(c.width / d.w, c.height / d.h);
  drawPage(x, d, p, scale < 0.6 ? 700 : 8000);
  return c;
}

/** Is this point on the layer? */
export function hit(l: Layer, x: number, y: number, slack = 6): boolean {
  if (l.hide || l.lock) return false;
  return hitObj({ ...toObj(l), lock: false }, x, y, slack);
}
/** Page point → the picture's own pixels, undoing turn, crop and flip. */
export function toPicture(l: Layer, sw: number, sh: number) {
  const at = placed(l, sw, sh);
  const m = new DOMMatrix();
  m.scaleSelf(1 / at.s);
  m.translateSelf(-at.x, -at.y);
  m.translateSelf(l.fx ? 2 * l.x + l.w : 0, l.fy ? 2 * l.y + l.h : 0);
  m.scaleSelf(l.fx ? -1 : 1, l.fy ? -1 : 1);
  m.translateSelf(l.x + l.w / 2, l.y + l.h / 2);
  m.rotateSelf(-(l.r ?? 0));
  m.translateSelf(-l.x - l.w / 2, -l.y - l.h / 2);
  return m;
}
