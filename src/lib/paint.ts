// Objects that can sit on top of a picture, slide or PDF page, and how to draw them.
import { makeCanvas } from "./helpers";

export type Kind = "text" | "rect" | "ellipse" | "line" | "arrow" | "draw" | "mark" | "image" | "emoji" | "blur" | "pixel" | "cover" | "step" | "triangle" | "star" | "check" | "cross";
export type Obj = {
  id: string;
  k: Kind;
  /** Top-left corner and size before rotation, in document pixels. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Rotation around the middle, in degrees. */
  r?: number;
  color?: string;
  fill?: string;
  sw?: number;
  o?: number;
  text?: string;
  font?: string;
  size?: number;
  bold?: boolean;
  italic?: boolean;
  align?: "left" | "center" | "right";
  lh?: number;
  /** Letter spacing as a share of the font size. */
  ls?: number;
  bg?: string;
  outline?: string;
  shadow?: boolean;
  caps?: boolean;
  /** Freehand points, 0..1 inside the box. For lines: start and end. */
  pts?: [number, number][];
  img?: CanvasImageSource & { width: number; height: number };
  radius?: number;
  cover?: boolean;
  lock?: boolean;
};

export const FONTS: { value: string; label: string }[] = [
  { value: "Geist, sans-serif", label: "Geist" },
  { value: "Fredoka, sans-serif", label: "Fredoka" },
  { value: "'Instrument Serif', serif", label: "Instrument Serif" },
  { value: "Caveat, cursive", label: "Caveat" },
  { value: "Audiowide, sans-serif", label: "Audiowide" },
  { value: "Georgia, serif", label: "Georgia" },
  { value: "Impact, 'Arial Narrow Bold', sans-serif", label: "Impact" },
  { value: "Arial, sans-serif", label: "Arial" },
  { value: "'Courier New', monospace", label: "Courier" },
  { value: "'Times New Roman', serif", label: "Times" },
  { value: "Nirmala UI, 'Noto Sans Devanagari', sans-serif", label: "Hindi / Tamil" },
];
/** next/font gives fonts private names; read the real ones from the CSS variables. */
const VARS: Record<string, string> = { Geist: "--font-geist", Fredoka: "--font-fredoka", "'Instrument Serif'": "--font-instrument", Caveat: "--font-caveat", Audiowide: "--font-audiowide" };
const cache: Record<string, string> = {};
export function realFont(f: string): string {
  const [head, ...rest] = f.split(",");
  if (!VARS[head] || typeof document === "undefined") return f;
  cache[head] ??= getComputedStyle(document.documentElement).getPropertyValue(VARS[head]).trim() || head;
  return [cache[head], ...rest].join(",");
}
export const fontOf = (o: Obj) => `${o.italic ? "italic " : ""}${o.bold ? "700" : "400"} ${o.size ?? 40}px ${realFont(o.font ?? FONTS[0].value)}`;
export async function readyFonts(objs: Obj[]) {
  await Promise.all([...new Set(objs.filter((o) => o.text).map(fontOf))].map((f) => document.fonts.load(f).catch(() => null)));
}

let mctx: CanvasRenderingContext2D | null = null;
const measure = () => (mctx ??= makeCanvas(1, 1).ctx);
const spacing = (c: CanvasRenderingContext2D, o: Obj) => ((c as unknown as { letterSpacing: string }).letterSpacing = `${(o.ls ?? 0) * (o.size ?? 40)}px`);

export function lines(o: Obj): string[] {
  const c = measure();
  c.font = fontOf(o);
  spacing(c, o);
  const pad = o.bg ? (o.size ?? 40) * 0.35 : 0;
  const max = Math.max(8, o.w - pad * 2);
  const out: string[] = [];
  for (const para of (o.caps ? (o.text ?? "").toUpperCase() : (o.text ?? "")).split("\n")) {
    let cur = "";
    for (let w of para.split(/(?<=\s)/)) {
      if (cur && c.measureText((cur + w).trimEnd()).width > max) (out.push(cur.trimEnd()), (cur = ""));
      while (c.measureText(w.trimEnd()).width > max && w.length > 1) {
        let n = w.length - 1;
        while (n > 1 && c.measureText(w.slice(0, n)).width > max) n--;
        out.push(w.slice(0, n));
        w = w.slice(n);
      }
      cur += w;
    }
    out.push(cur.trimEnd());
  }
  return out;
}
/** Height a text box needs. */
export const textH = (o: Obj) => lines(o).length * (o.size ?? 40) * (o.lh ?? 1.2) + (o.bg ? (o.size ?? 40) * 0.36 : 0);
export function fitText(o: Obj): Obj {
  return o.k === "text" ? { ...o, h: textH(o) } : o;
}
/** Width of the longest line when nothing wraps. */
export function naturalW(o: Obj) {
  const c = measure();
  c.font = fontOf(o);
  spacing(c, o);
  return Math.max(...(o.caps ? (o.text ?? "").toUpperCase() : (o.text ?? "")).split("\n").map((l) => c.measureText(l).width)) + (o.bg ? (o.size ?? 40) * 0.7 : 0) + 2;
}

export function box(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  c.beginPath();
  c.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
}

/** Blur part of what is already on the canvas. Works without ctx.filter (Safari). */
function veil(c: CanvasRenderingContext2D, o: Obj) {
  const T = c.getTransform();
  // Work in device pixels; rotation is ignored for the sampled area.
  const p = [[o.x, o.y], [o.x + o.w, o.y], [o.x, o.y + o.h], [o.x + o.w, o.y + o.h]].map(([x, y]) => [T.a * x + T.c * y + T.e, T.b * x + T.d * y + T.f]);
  const x0 = Math.max(0, Math.floor(Math.min(...p.map((q) => q[0])))), y0 = Math.max(0, Math.floor(Math.min(...p.map((q) => q[1]))));
  const x1 = Math.min(c.canvas.width, Math.ceil(Math.max(...p.map((q) => q[0])))), y1 = Math.min(c.canvas.height, Math.ceil(Math.max(...p.map((q) => q[1]))));
  const w = x1 - x0, h = y1 - y0;
  if (w < 1 || h < 1) return;
  const cell = Math.max(4, (o.sw ?? 14) * Math.hypot(T.a, T.b));
  const s = makeCanvas(Math.max(1, w / cell), Math.max(1, h / cell));
  s.ctx.imageSmoothingQuality = "high";
  // Halve step by step so every source pixel counts.
  let src: HTMLCanvasElement = c.canvas, sx = x0, sy = y0, sw = w, sh = h;
  while (sw / 2 > s.canvas.width && sh / 2 > s.canvas.height) {
    const m = makeCanvas(sw / 2, sh / 2);
    m.ctx.drawImage(src, sx, sy, sw, sh, 0, 0, m.canvas.width, m.canvas.height);
    [src, sx, sy, sw, sh] = [m.canvas, 0, 0, m.canvas.width, m.canvas.height];
  }
  s.ctx.drawImage(src, sx, sy, sw, sh, 0, 0, s.canvas.width, s.canvas.height);
  c.save();
  box(c, o.x, o.y, o.w, o.h, o.radius ?? 0);
  c.clip();
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.imageSmoothingEnabled = o.k === "blur";
  c.imageSmoothingQuality = "high";
  c.drawImage(s.canvas, x0, y0, w, h);
  c.restore();
}

function head(c: CanvasRenderingContext2D, x: number, y: number, a: number, s: number) {
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(x - s * Math.cos(a - 0.45), y - s * Math.sin(a - 0.45));
  c.lineTo(x - s * 0.72 * Math.cos(a), y - s * 0.72 * Math.sin(a));
  c.lineTo(x - s * Math.cos(a + 0.45), y - s * Math.sin(a + 0.45));
  c.closePath();
  c.fill();
}

export function drawObj(c: CanvasRenderingContext2D, o: Obj) {
  c.save();
  if (o.r) {
    c.translate(o.x + o.w / 2, o.y + o.h / 2);
    c.rotate((o.r * Math.PI) / 180);
    c.translate(-o.x - o.w / 2, -o.y - o.h / 2);
  }
  c.globalAlpha = o.o ?? 1;
  const sw = o.sw ?? 6;
  c.lineWidth = sw;
  c.lineCap = "round";
  c.lineJoin = "round";
  c.strokeStyle = o.color ?? "#e5484d";
  c.fillStyle = o.fill ?? o.color ?? "#e5484d";
  if (o.shadow && o.k !== "text") {
    const S = Math.hypot(c.getTransform().a, c.getTransform().b);
    c.shadowColor = "rgb(0 0 0 / .35)";
    c.shadowBlur = Math.max(6, Math.min(o.w, o.h) * 0.08) * S;
    c.shadowOffsetY = Math.max(2, Math.min(o.w, o.h) * 0.03) * S;
  }
  const P = (o.pts ?? []).map(([x, y]) => [o.x + x * o.w, o.y + y * o.h] as const);
  switch (o.k) {
    case "blur":
    case "pixel":
      veil(c, o);
      break;
    case "cover":
      c.fillStyle = o.color ?? "#000";
      box(c, o.x, o.y, o.w, o.h, o.radius ?? 0);
      c.fill();
      break;
    case "rect":
    case "ellipse":
    case "triangle":
    case "star": {
      const i = sw && o.color !== "none" ? sw / 2 : 0;
      if (o.k === "rect") box(c, o.x + i, o.y + i, o.w - 2 * i, o.h - 2 * i, o.radius ?? 0);
      else if (o.k === "ellipse") (c.beginPath(), c.ellipse(o.x + o.w / 2, o.y + o.h / 2, Math.max(0, o.w / 2 - i), Math.max(0, o.h / 2 - i), 0, 0, 7));
      else if (o.k === "triangle") (c.beginPath(), c.moveTo(o.x + o.w / 2, o.y + i), c.lineTo(o.x + o.w - i, o.y + o.h - i), c.lineTo(o.x + i, o.y + o.h - i), c.closePath());
      else {
        c.beginPath();
        for (let k = 0; k < 10; k++) {
          const a = -Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? 0.45 : 1;
          c.lineTo(o.x + o.w / 2 + Math.cos(a) * (o.w / 2 - i) * q, o.y + o.h / 2 + Math.sin(a) * (o.h / 2 - i) * q);
        }
        c.closePath();
      }
      if (o.fill && o.fill !== "none") c.fill();
      if (sw && o.color !== "none") c.stroke();
      break;
    }
    case "line":
    case "arrow": {
      const [a, b] = P;
      if (!a || !b) break;
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const hs = Math.min(Math.max(sw * 4, 14), Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.8);
      c.fillStyle = c.strokeStyle;
      c.beginPath();
      c.moveTo(a[0], a[1]);
      const cut = o.k === "arrow" ? hs * 0.7 : 0;
      c.lineTo(b[0] - Math.cos(ang) * cut, b[1] - Math.sin(ang) * cut);
      c.stroke();
      if (o.k === "arrow") head(c, b[0], b[1], ang, hs);
      break;
    }
    case "mark":
      c.globalCompositeOperation = "multiply";
      c.lineCap = "butt";
    // falls through
    case "draw":
      if (P.length === 1) {
        c.fillStyle = c.strokeStyle;
        c.beginPath();
        c.arc(P[0][0], P[0][1], sw / 2, 0, 7);
        c.fill();
        break;
      }
      c.beginPath();
      P.forEach((p, i) => {
        if (!i) return c.moveTo(p[0], p[1]);
        const q = P[i + 1];
        if (q) c.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
        else c.lineTo(p[0], p[1]);
      });
      c.stroke();
      break;
    case "check":
      c.beginPath();
      c.moveTo(o.x + o.w * 0.12, o.y + o.h * 0.55);
      c.lineTo(o.x + o.w * 0.4, o.y + o.h * 0.84);
      c.lineTo(o.x + o.w * 0.9, o.y + o.h * 0.16);
      c.stroke();
      break;
    case "cross":
      c.beginPath();
      c.moveTo(o.x + o.w * 0.15, o.y + o.h * 0.15);
      c.lineTo(o.x + o.w * 0.85, o.y + o.h * 0.85);
      c.moveTo(o.x + o.w * 0.85, o.y + o.h * 0.15);
      c.lineTo(o.x + o.w * 0.15, o.y + o.h * 0.85);
      c.stroke();
      break;
    case "image": {
      if (!o.img) break;
      const m = o.img;
      if (o.shadow) {
        box(c, o.x, o.y, o.w, o.h, o.radius ?? 0);
        c.fillStyle = "#000";
        c.fill();
        c.shadowColor = "transparent";
      }
      box(c, o.x, o.y, o.w, o.h, o.radius ?? 0);
      if (o.radius || o.cover) c.clip();
      if (o.cover) {
        const s = Math.max(o.w / m.width, o.h / m.height);
        c.drawImage(m, o.x + (o.w - m.width * s) / 2, o.y + (o.h - m.height * s) / 2, m.width * s, m.height * s);
      } else c.drawImage(m, o.x, o.y, o.w, o.h);
      break;
    }
    case "emoji": {
      const s = Math.min(o.w, o.h);
      c.font = `${s * 0.86}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillStyle = "#000";
      c.fillText(o.text ?? "⭐", o.x + o.w / 2, o.y + o.h / 2 + s * 0.05);
      break;
    }
    case "step": {
      const s = Math.min(o.w, o.h) / 2;
      c.fillStyle = o.color ?? "#e5484d";
      c.beginPath();
      c.arc(o.x + o.w / 2, o.y + o.h / 2, s, 0, 7);
      c.fill();
      c.fillStyle = "#fff";
      c.font = `700 ${s * 1.1}px ${realFont(FONTS[0].value)}`;
      c.textAlign = "center";
      c.textBaseline = "middle";
      c.fillText(o.text ?? "1", o.x + o.w / 2, o.y + o.h / 2 + s * 0.06);
      break;
    }
    case "text": {
      const s = o.size ?? 40, L = s * (o.lh ?? 1.2), pad = o.bg ? s * 0.35 : 0, al = o.align ?? "left";
      if (o.bg) {
        c.fillStyle = o.bg;
        box(c, o.x, o.y, o.w, o.h, o.radius ?? s * 0.18);
        c.fill();
      }
      c.font = fontOf(o);
      spacing(c, o);
      c.textBaseline = "alphabetic";
      c.textAlign = al;
      if (o.shadow) {
        const S = Math.hypot(c.getTransform().a, c.getTransform().b);
        c.shadowColor = "rgb(0 0 0 / .5)";
        c.shadowBlur = s * 0.16 * S;
        c.shadowOffsetY = s * 0.05 * S;
      }
      lines(o).forEach((t, i) => {
        const x = al === "left" ? o.x + pad : al === "center" ? o.x + o.w / 2 : o.x + o.w - pad;
        const y = o.y + (o.bg ? s * 0.18 : 0) + L * i + L / 2 + s * 0.35;
        if (o.outline) {
          c.strokeStyle = o.outline;
          c.lineWidth = s * 0.14;
          c.strokeText(t, x, y);
        }
        c.fillStyle = o.color ?? "#111";
        c.fillText(t, x, y);
      });
      break;
    }
  }
  c.restore();
}

/** Is this point (document pixels) on the object? */
export function hit(o: Obj, px: number, py: number, slack = 6): boolean {
  if (o.lock) return false;
  const a = (-(o.r ?? 0) * Math.PI) / 180, cx = o.x + o.w / 2, cy = o.y + o.h / 2;
  const x = cx + (px - cx) * Math.cos(a) - (py - cy) * Math.sin(a), y = cy + (px - cx) * Math.sin(a) + (py - cy) * Math.cos(a);
  if (x < o.x - slack || y < o.y - slack || x > o.x + o.w + slack || y > o.y + o.h + slack) return false;
  const seg = o.k === "line" || o.k === "arrow" || o.k === "draw" || o.k === "mark";
  if (!seg || !o.pts?.length) return true;
  const P = o.pts.map(([u, v]) => [o.x + u * o.w, o.y + v * o.h]);
  const reach = (o.sw ?? 6) / 2 + slack * 1.5;
  if (P.length === 1) return Math.hypot(P[0][0] - x, P[0][1] - y) <= reach;
  return P.slice(1).some((b, i) => {
    const q = P[i], dx = b[0] - q[0], dy = b[1] - q[1];
    const t = Math.max(0, Math.min(1, ((x - q[0]) * dx + (y - q[1]) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(q[0] + t * dx - x, q[1] + t * dy - y) <= reach;
  });
}

/** Turn absolute points into an object with a tight box. */
export function fromPoints(k: Kind, pts: [number, number][], extra: Partial<Obj>, id: string): Obj {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys), w = Math.max(1, Math.max(...xs) - x), h = Math.max(1, Math.max(...ys) - y);
  return { id, k, x, y, w, h, pts: pts.map(([a, b]) => [(a - x) / w, (b - y) / h]), ...extra };
}
