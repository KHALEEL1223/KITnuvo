// What a Studio project is made of. Everything here is plain data, so it can be saved, copied and undone.
import type { Adj } from "@/lib/adjust";
import type { Obj } from "@/lib/paint";

export type Blend = "source-over" | "multiply" | "screen" | "overlay" | "soft-light" | "darken" | "lighten" | "color-burn" | "luminosity";
export const BLENDS: [Blend, string][] = [["source-over", "Normal"], ["multiply", "Multiply"], ["screen", "Screen"], ["overlay", "Overlay"], ["soft-light", "Soft light"], ["darken", "Darken"], ["lighten", "Lighten"], ["color-burn", "Burn"], ["luminosity", "Brightness only"]];

export type Fx = "none" | "shadow" | "lift" | "outline" | "hollow" | "echo" | "neon" | "block";
export const FXS: [Fx, string][] = [["none", "None"], ["shadow", "Shadow"], ["lift", "Lift"], ["outline", "Outline"], ["hollow", "Hollow"], ["echo", "Echo"], ["neon", "Neon"], ["block", "3D block"]];

/** A colour, or two colours blended at an angle. */
export type Paint = string | { a: string; b: string; deg: number };

export type LayerKind = "text" | "shape" | "pic" | "icon" | "line" | "arrow" | "draw" | "mark" | "emoji" | "blur" | "pixel";
export type Layer = Omit<Obj, "k" | "img" | "cover" | "fill" | "bg"> & {
  k: LayerKind;
  name?: string;
  hide?: boolean;
  blend?: Blend;
  /** Layers with the same group id move together. */
  g?: string;
  /** Shape: its outline name. Picture: the frame it is cut to. */
  shape?: string;
  fill?: Paint;
  bg?: string;
  /** Picture: a stored file, or a built-in drawing until one is chosen. */
  src?: string;
  art?: string;
  /** Picture before a cut-out or erase, to go back to. */
  was?: string;
  /** Zoom (1 = just covers the frame) and which part shows, -1 to 1. */
  zoom?: number;
  px?: number;
  py?: number;
  fx?: boolean;
  fy?: boolean;
  adj?: Partial<Adj>;
  look?: string;
  amt?: number;
  icon?: string;
  color2?: string;
  /** Text. */
  effect?: Fx;
  ecol?: string;
  eamt?: number;
  /** -100 to 100: bend along a circle. */
  curve?: number;
  /** Video: when it shows, in seconds. */
  t0?: number;
  t1?: number;
  in?: string;
  out?: string;
  loop?: string;
  /** Seconds an entrance or exit takes. */
  ad?: number;
  /** A clip playing inside this frame, and where in the clip it starts. */
  vid?: string;
  va?: number;
  vlen?: number;
  vol?: number;
  mute?: boolean;
};

export type Page = { id: string; bg: Bg; layers: Layer[] };
export type Bg = { k: "none" } | { k: "paint"; v: Paint } | { k: "mesh"; v: string } | { k: "pic"; src?: string; art?: string; look?: string; amt?: number; adj?: Partial<Adj>; dim?: number };
export type Design = { w: number; h: number; pages: Page[] };

export const uid = () => Math.random().toString(36).slice(2, 10);
export const page = (bg: Bg = { k: "paint", v: "#ffffff" }, layers: Layer[] = []): Page => ({ id: uid(), bg, layers });
export const copyLayers = (ls: Layer[], dx = 0, dy = 0): Layer[] => {
  const groups: Record<string, string> = {};
  return ls.map((l) => ({ ...l, id: uid(), x: l.x + dx, y: l.y + dy, g: l.g && (groups[l.g] ??= uid()) }));
};

export const SIZES: { group: string; items: [string, string, number, number][] }[] = [
  { group: "Social", items: [["ig", "Instagram post", 1080, 1080], ["ig45", "Instagram portrait", 1080, 1350], ["story", "Story / Reel / Status", 1080, 1920], ["yt", "YouTube thumbnail", 1280, 720], ["fb", "Facebook post", 1200, 1500], ["x", "X post", 1600, 900], ["li", "LinkedIn post", 1200, 1200], ["pin", "Pinterest pin", 1000, 1500]] },
  { group: "Print", items: [["a4", "A4 page", 1240, 1754], ["poster", "A3 poster", 1754, 2480], ["resume", "Resume (A4)", 1240, 1754], ["card", "Business card", 1050, 600], ["invite", "Invitation 5 × 7", 1500, 2100], ["cert", "Certificate", 1754, 1240]] },
  { group: "Screen", items: [["slide", "Presentation 16:9", 1920, 1080], ["banner", "Channel banner", 2560, 1440], ["cover", "Page cover", 1640, 624], ["logo", "Logo", 1000, 1000], ["wall", "Phone wallpaper", 1170, 2532]] },
];
export const ALL_SIZES = SIZES.flatMap((s) => s.items);
export const sizeName = (w: number, h: number) => ALL_SIZES.find((s) => s[2] === w && s[3] === h)?.[1] ?? "Custom size";

/** Corners of a layer on the page, after rotation. */
export function corners(l: Layer): [number, number][] {
  const a = ((l.r ?? 0) * Math.PI) / 180, cx = l.x + l.w / 2, cy = l.y + l.h / 2, co = Math.cos(a), si = Math.sin(a);
  return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([i, j]) => [cx + (i * l.w * co - j * l.h * si) / 2, cy + (i * l.w * si + j * l.h * co) / 2]);
}
export type Box = { x: number; y: number; w: number; h: number };
export function bounds(ls: Layer[]): Box {
  const p = ls.flatMap(corners), xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
/** Everything selected along with these: the rest of their groups. */
export const withGroups = (ls: Layer[], ids: string[]) => {
  const gs = new Set(ls.filter((l) => l.g && ids.includes(l.id)).map((l) => l.g));
  return ls.filter((l) => ids.includes(l.id) || (l.g && gs.has(l.g))).map((l) => l.id);
};

const COLOR_KEYS = ["color", "color2", "bg", "ecol", "outline"] as const;
const isHex = (c: unknown): c is string => typeof c === "string" && /^#[0-9a-f]{6}$/i.test(c);
const lum = (h: string) => [1, 3, 5].reduce((s, i, n) => s + (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2 * [0.2126, 0.7152, 0.0722][n], 0);
const paintColors = (p?: Paint) => (typeof p === "string" ? [p] : p ? [p.a, p.b] : []);
export function colorsOf(pages: Page[]): string[] {
  const n = new Map<string, number>();
  const add = (c: unknown, k = 1) => isHex(c) && n.set(c.toLowerCase(), (n.get(c.toLowerCase()) ?? 0) + k);
  for (const p of pages) {
    if (p.bg.k === "paint") paintColors(p.bg.v).forEach((c) => add(c, 5));
    for (const l of p.layers) (COLOR_KEYS.forEach((k) => add(l[k])), paintColors(l.fill).forEach((c) => add(c)));
  }
  return [...n].sort((a, b) => b[1] - a[1]).map((x) => x[0]);
}
export function swapColors(p: Page, m: (c: string) => string): Page {
  const f = (c: unknown) => (isHex(c) ? m(c.toLowerCase()) : (c as string));
  const fp = (v?: Paint): Paint | undefined => (v && typeof v === "object" ? { ...v, a: f(v.a), b: f(v.b) } : v === undefined ? v : f(v));
  return {
    ...p,
    bg: p.bg.k === "paint" ? { ...p.bg, v: fp(p.bg.v)! } : p.bg,
    layers: p.layers.map((l) => {
      const n: Layer = { ...l };
      for (const k of COLOR_KEYS) if (n[k] !== undefined) n[k] = f(n[k]);
      if (n.fill !== undefined) n.fill = fp(n.fill);
      return n;
    }),
  };
}
/** Swap a design's colours for a palette. Light stays light and dark stays dark, so words stay readable. */
export function recolor(pages: Page[], palette: string[]): Page[] {
  const from = colorsOf(pages).sort((a, b) => lum(a) - lum(b)), to = [...new Set(palette.map((c) => c.toLowerCase()))].sort((a, b) => lum(a) - lum(b));
  if (!from.length || !to.length) return pages;
  const near = (c: string) => (lum(c) > 0.86 || lum(c) < 0.02 ? c : null); // plain white and black already go with everything
  const mids = from.filter((c) => !near(c));
  const map = Object.fromEntries(mids.map((c, i) => [c, mids.length === 1 ? to.reduce((a, b) => (Math.abs(lum(b) - lum(c)) < Math.abs(lum(a) - lum(c)) ? b : a)) : to[Math.round((i / (mids.length - 1)) * (to.length - 1))]]));
  return pages.map((p) => swapColors(p, (c) => map[c] ?? c));
}
export const readable = (bg: string) => (isHex(bg) && lum(bg) > 0.42 ? "#16201b" : "#ffffff");
