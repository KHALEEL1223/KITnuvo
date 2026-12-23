// Window and device frames around a picture, drawn in code.
import { softBlur } from "./adjust";
import { makeCanvas } from "./helpers";
import { box, realFont } from "./paint";

export type FrameKind = "none" | "mac" | "browser" | "windows" | "phone" | "tablet" | "laptop";
export const FRAMES: [FrameKind, string][] = [["none", "None"], ["mac", "Mac window"], ["browser", "Browser"], ["windows", "Windows"], ["phone", "Phone"], ["tablet", "Tablet"], ["laptop", "Laptop"]];
type Look = { dark: boolean; title: string; radius: number };

/** Space the frame adds around the picture: top, right, bottom, left, plus the size of one design unit. */
export function frameBox(k: FrameKind, w: number, h: number) {
  const u = Math.max(w, h * 0.7) / 1000;
  const d: Record<FrameKind, [number, number, number, number]> = { none: [0, 0, 0, 0], mac: [38, 0, 0, 0], browser: [78, 0, 0, 0], windows: [40, 1, 1, 1], phone: [26, 26, 26, 26], tablet: [40, 40, 40, 40], laptop: [30, 26, 34, 26] };
  const s = k === "phone" ? Math.min(w, h) / 420 : k === "tablet" ? Math.min(w, h) / 760 : u;
  return { t: d[k][0] * s, r: d[k][1] * s, b: d[k][2] * s, l: d[k][3] * s, u: s };
}

const shadowOn = (c: CanvasRenderingContext2D, amt: number, size: number) => {
  const S = Math.hypot(c.getTransform().a, c.getTransform().b);
  c.shadowColor = `rgb(0 0 0 / ${0.12 + amt * 0.42})`;
  c.shadowBlur = size * (0.03 + amt * 0.1) * S;
  c.shadowOffsetY = size * (0.008 + amt * 0.035) * S;
};
const plain = (c: CanvasRenderingContext2D) => ((c.shadowColor = "transparent"), (c.shadowBlur = 0), (c.shadowOffsetY = 0));

/** Draw the framed picture so that the whole frame starts at (x, y). */
export function drawFramed(c: CanvasRenderingContext2D, img: HTMLCanvasElement, k: FrameKind, x: number, y: number, w: number, h: number, shadow: number, o: Look) {
  const f = frameBox(k, w, h), u = f.u, W = w + f.l + f.r, H = h + f.t + f.b;
  const font = (n: number, b = 500) => (c.font = `${b} ${n * u}px ${realFont("Geist, sans-serif")}`);
  const bar = o.dark ? "#26292c" : "#eceef0", ink = o.dark ? "#c8cdd2" : "#4b5359", field = o.dark ? "#3a3e42" : "#ffffff";
  const size = Math.max(W, H);
  const dot = (cx: number, cy: number, r: number, col: string) => (c.beginPath(), c.arc(cx, cy, r, 0, 7), (c.fillStyle = col), c.fill());
  c.save();
  c.imageSmoothingQuality = "high";
  if (k === "phone" || k === "tablet") {
    const r = (k === "phone" ? 62 : 46) * u;
    if (shadow) shadowOn(c, shadow, size);
    c.fillStyle = o.dark ? "#17191b" : "#d8dadd";
    box(c, x, y, W, H, r);
    c.fill();
    plain(c);
    c.fillStyle = "#050607";
    box(c, x + 5 * u, y + 5 * u, W - 10 * u, H - 10 * u, r - 5 * u);
    c.fill();
    c.fillStyle = o.dark ? "#2a2d30" : "#b9bcc0";
    if (k === "phone") {
      box(c, x - 4 * u, y + H * 0.2, 5 * u, H * 0.06, 2 * u), c.fill();
      box(c, x - 4 * u, y + H * 0.29, 5 * u, H * 0.09, 2 * u), c.fill();
      box(c, x + W - u, y + H * 0.26, 5 * u, H * 0.12, 2 * u), c.fill();
    }
    c.save();
    box(c, x + f.l, y + f.t, w, h, r - f.l * 0.9);
    c.clip();
    c.drawImage(img, x + f.l, y + f.t, w, h);
    c.restore();
    if (k === "phone") {
      c.fillStyle = "#050607";
      box(c, x + W / 2 - 58 * u, y + f.t + 13 * u, 116 * u, 32 * u, 16 * u);
      c.fill();
    } else dot(x + W / 2, y + f.t / 2, 5 * u, "#24282b");
    return c.restore();
  }
  if (k === "laptop") {
    const r = 22 * u;
    if (shadow) shadowOn(c, shadow, size);
    c.fillStyle = "#0b0c0d";
    box(c, x, y, W, H, r);
    c.fill();
    plain(c);
    c.strokeStyle = o.dark ? "#3a3d40" : "#b7babd";
    c.lineWidth = 3 * u;
    c.stroke();
    dot(x + W / 2, y + f.t / 2, 4 * u, "#25292c");
    c.drawImage(img, x + f.l, y + f.t, w, h);
    // The base sits just below, wider than the lid.
    const bw = W * 1.16, bx = x + W / 2 - bw / 2, by = y + H - 2 * u, bh = 26 * u;
    const g = c.createLinearGradient(0, by, 0, by + bh);
    (o.dark ? ["#4a4e52", "#2b2e31", "#17191b"] : ["#e6e8ea", "#c5c8cc", "#8f9499"]).forEach((s, i) => g.addColorStop(i / 2, s));
    c.fillStyle = g;
    c.beginPath();
    c.roundRect(bx, by, bw, bh, [4 * u, 4 * u, 22 * u, 22 * u]);
    c.fill();
    c.fillStyle = o.dark ? "#1c1e20" : "#a9adb1";
    c.beginPath();
    c.roundRect(x + W / 2 - 80 * u, by, 160 * u, 9 * u, [0, 0, 9 * u, 9 * u]);
    c.fill();
    return c.restore();
  }
  const r = k === "windows" ? Math.min(o.radius, 14 * u) || 8 * u : o.radius;
  if (shadow) {
    shadowOn(c, shadow, size);
    c.fillStyle = k === "none" ? "#fff" : bar;
    box(c, x, y, W, H, r);
    c.fill();
    plain(c);
  }
  c.save();
  box(c, x, y, W, H, r);
  c.clip();
  if (k !== "none") {
    c.fillStyle = bar;
    c.fillRect(x, y, W, H);
  }
  c.drawImage(img, x + f.l, y + f.t, w, h);
  c.textBaseline = "middle";
  c.lineCap = "round";
  if (k === "mac" || k === "browser") {
    const cy = y + (k === "mac" ? f.t / 2 : 21 * u);
    ["#ff5f57", "#febc2e", "#28c840"].forEach((q, i) => dot(x + (22 + i * 21) * u, cy, 6.5 * u, q));
  }
  c.fillStyle = ink;
  if (k === "mac" && o.title) (font(14), (c.textAlign = "center"), c.fillText(o.title, x + W / 2, y + f.t / 2 + u, W * 0.6));
  if (k === "browser") {
    c.fillStyle = field;
    c.beginPath();
    c.roundRect(x + 92 * u, y + 8 * u, Math.min(230 * u, W * 0.4), 32 * u, [10 * u, 10 * u, 0, 0]);
    c.fill();
    c.fillRect(x, y + 38 * u, W, 40 * u);
    c.fillStyle = ink;
    font(13);
    c.textAlign = "left";
    c.fillText((o.title || "New tab").replace(/^https?:\/\//, "").split("/")[0], x + 108 * u, y + 24 * u, Math.min(190 * u, W * 0.32));
    c.strokeStyle = ink;
    c.lineWidth = 2 * u;
    c.beginPath();
    for (const [cx, s] of [[24, 1], [54, -1]] as const) (c.moveTo(x + (cx + 4 * s) * u, y + 52 * u), c.lineTo(x + (cx - 3 * s) * u, y + 58 * u), c.lineTo(x + (cx + 4 * s) * u, y + 64 * u));
    c.stroke();
    c.fillStyle = bar;
    box(c, x + 82 * u, y + 45 * u, W - 104 * u, 27 * u, 13 * u);
    c.fill();
    c.fillStyle = ink;
    c.fillText(o.title || "example.com", x + 100 * u, y + 59 * u, W - 150 * u);
  }
  if (k === "windows") {
    font(14);
    c.textAlign = "left";
    c.fillText(o.title || "Window", x + 18 * u, y + 21 * u, W * 0.6);
    c.strokeStyle = ink;
    c.lineWidth = 1.5 * u;
    const m = y + 20 * u, a = x + W;
    c.beginPath();
    c.moveTo(a - 126 * u, m), c.lineTo(a - 115 * u, m);
    c.rect(a - 80 * u, m - 5 * u, 10 * u, 10 * u);
    c.moveTo(a - 34 * u, m - 5 * u), c.lineTo(a - 24 * u, m + 5 * u), c.moveTo(a - 24 * u, m - 5 * u), c.lineTo(a - 34 * u, m + 5 * u);
    c.stroke();
  }
  c.restore();
  if (k !== "none") {
    c.strokeStyle = o.dark ? "rgb(255 255 255 / .14)" : "rgb(0 0 0 / .12)";
    c.lineWidth = Math.max(1, u);
    box(c, x, y, W, H, r);
    c.stroke();
  }
  c.restore();
}

/* ---------- backdrops ---------- */

/** Several soft blobs over a base colour. Same list, same picture, at any size. */
export const MESH: { name: string; c: string[] }[] = [
  { name: "Meadow", c: ["#dff3c9", "#6fc38a", "#1f7a5c", "#f6e27a"] }, { name: "Sunset", c: ["#ffb36b", "#ff6f61", "#8e3b76", "#ffe0a3"] }, { name: "Lagoon", c: ["#bdf3ee", "#2aa7b8", "#155a80", "#f1f7c8"] },
  { name: "Mango", c: ["#ffe08a", "#ff9f43", "#ee5a24", "#fff3cf"] }, { name: "Orchid", c: ["#f8cdda", "#c45aa8", "#4c2f8f", "#ffd9a8"] }, { name: "Forest", c: ["#264d3b", "#0f2a22", "#5f9b6a", "#c9d98a"] },
  { name: "Night", c: ["#1b2440", "#0c1020", "#3c4f8f", "#7d5aa6"] }, { name: "Sand", c: ["#f7ecd9", "#e4c9a2", "#c99a6b", "#fffaf0"] }, { name: "Mint", c: ["#eafff5", "#a8ecd0", "#6fd0c5", "#fdf6d8"] },
  { name: "Ember", c: ["#2b0f14", "#7a1f2b", "#e2543a", "#ffb35c"] }, { name: "Slate", c: ["#e7ebee", "#b8c2ca", "#7c8a96", "#f8fafb"] }, { name: "Berry", c: ["#ffd3e0", "#ff5d8f", "#8a1c5b", "#ffc78a"] },
];
export type Back = { k: "mesh" | "color" | "blur" | "image" | "none" | "linear"; v: string; v2?: string; img?: HTMLCanvasElement };
export function paintBack(c: CanvasRenderingContext2D, b: Back, w: number, h: number, shot?: HTMLCanvasElement) {
  if (b.k === "none") return;
  if (b.k === "color") return (c.fillStyle = b.v), c.fillRect(0, 0, w, h);
  if (b.k === "linear") {
    const g = c.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, b.v);
    g.addColorStop(1, b.v2 ?? b.v);
    return (c.fillStyle = g), c.fillRect(0, 0, w, h);
  }
  const src = b.k === "image" ? b.img : b.k === "blur" ? shot : undefined;
  if (src) {
    const s = Math.max(w / src.width, h / src.height) * (b.k === "blur" ? 1.15 : 1);
    const k = b.k === "blur" ? Math.min(1, 400 / Math.max(w, h)) : 1;
    if (b.k === "image") return c.drawImage(src, (w - src.width * s) / 2, (h - src.height * s) / 2, src.width * s, src.height * s);
    const t = makeCanvas(w * k, h * k);
    t.ctx.drawImage(src, ((w - src.width * s) / 2) * k, ((h - src.height * s) / 2) * k, src.width * s * k, src.height * s * k);
    c.imageSmoothingQuality = "high";
    c.drawImage(softBlur(t.canvas, 0.08), 0, 0, w, h);
    c.fillStyle = "rgb(0 0 0 / .12)";
    return c.fillRect(0, 0, w, h);
  }
  const m = MESH.find((x) => x.name === b.v)?.c ?? MESH[0].c;
  c.fillStyle = m[1];
  c.fillRect(0, 0, w, h);
  const R = Math.max(w, h);
  ([[0.08, 0.1, 0.8, 0], [0.95, 0.12, 0.62, 3], [0.9, 0.95, 0.85, 2], [0.12, 0.98, 0.55, 1], [0.5, 0.42, 0.42, 0]] as const).forEach(([x, y, r, i]) => {
    const g = c.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * R);
    g.addColorStop(0, m[i]);
    g.addColorStop(1, m[i] + "00");
    c.fillStyle = g;
    c.fillRect(0, 0, w, h);
  });
}
