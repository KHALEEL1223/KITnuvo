// Images family: format converters, edits, effects and social presets.
import { baseName, canvasBlob, file, files, loadBitmap, makeCanvas, needFiles, text } from "@/lib/helpers";
import type { FileItem, Item, OptionField, Options, Tool } from "@/lib/types";
import { sel, statsItem, tog, txt } from "./factory";

const IMG = "image/*";
const mk = (w: number, h: number) => makeCanvas(w, h);

/* ---------- Encoders the browser lacks ---------- */
export function encodeBmp(c: HTMLCanvasElement): Blob {
  const { width: w, height: h } = c;
  const d = c.getContext("2d")!.getImageData(0, 0, w, h).data;
  const row = Math.ceil((w * 3) / 4) * 4, size = 54 + row * h;
  const b = new DataView(new ArrayBuffer(size));
  b.setUint16(0, 0x424d);
  b.setUint32(2, size, true);
  b.setUint32(10, 54, true);
  b.setUint32(14, 40, true);
  b.setInt32(18, w, true);
  b.setInt32(22, h, true);
  b.setUint16(26, 1, true);
  b.setUint16(28, 24, true);
  b.setUint32(34, row * h, true);
  b.setInt32(38, 2835, true);
  b.setInt32(42, 2835, true);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = ((h - 1 - y) * w + x) * 4, o = 54 + y * row + x * 3, a = d[i + 3] / 255;
      b.setUint8(o, d[i + 2] * a + 255 * (1 - a));
      b.setUint8(o + 1, d[i + 1] * a + 255 * (1 - a));
      b.setUint8(o + 2, d[i] * a + 255 * (1 - a));
    }
  return new Blob([b.buffer], { type: "image/bmp" });
}
export async function encodeIco(bmp: ImageBitmap | HTMLCanvasElement, sizes = [16, 32, 48, 64, 128, 256]): Promise<Blob> {
  const pngs: Uint8Array[] = [];
  for (const s of sizes) {
    const { canvas, ctx } = mk(s, s);
    const k = Math.min(s / bmp.width, s / bmp.height);
    ctx.drawImage(bmp, (s - bmp.width * k) / 2, (s - bmp.height * k) / 2, bmp.width * k, bmp.height * k);
    pngs.push(new Uint8Array(await (await canvasBlob(canvas)).arrayBuffer()));
  }
  const head = new DataView(new ArrayBuffer(6 + 16 * sizes.length));
  head.setUint16(2, 1, true);
  head.setUint16(4, sizes.length, true);
  let off = head.byteLength;
  sizes.forEach((s, i) => {
    const o = 6 + i * 16;
    head.setUint8(o, s >= 256 ? 0 : s);
    head.setUint8(o + 1, s >= 256 ? 0 : s);
    head.setUint16(o + 4, 1, true);
    head.setUint16(o + 6, 32, true);
    head.setUint32(o + 8, pngs[i].length, true);
    head.setUint32(o + 12, off, true);
    off += pngs[i].length;
  });
  return new Blob([head.buffer, ...pngs.map((p) => p as BlobPart)], { type: "image/x-icon" });
}
export async function loadAny(f: FileItem): Promise<ImageBitmap | HTMLImageElement> {
  if (/svg/.test(f.blob.type) || /\.svg$/i.test(f.name)) {
    const url = URL.createObjectURL(f.blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (!img.naturalWidth) ((img.width = 1024), (img.height = 1024));
      return img;
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 5000);
    }
  }
  return loadBitmap(f.blob);
}
const dims = (b: ImageBitmap | HTMLImageElement) => ("naturalWidth" in b ? [b.naturalWidth || b.width, b.naturalHeight || b.height] : [b.width, b.height]);

type Out = "png" | "jpg" | "webp" | "bmp" | "ico";
async function encode(c: HTMLCanvasElement, to: Out, q = 0.92) {
  if (to === "bmp") return encodeBmp(c);
  if (to === "ico") return encodeIco(c);
  return canvasBlob(c, to === "jpg" ? "image/jpeg" : `image/${to}`, q);
}
const LABEL: Record<string, string> = { jpg: "JPG", png: "PNG", webp: "WebP", gif: "GIF", bmp: "BMP", avif: "AVIF", svg: "SVG", ico: "ICO", heic: "HEIC" };
const ACCEPT: Record<string, string> = { jpg: "image/jpeg,.jpg,.jpeg", png: "image/png,.png", webp: "image/webp,.webp", gif: "image/gif,.gif", bmp: "image/bmp,.bmp", avif: "image/avif,.avif", svg: "image/svg+xml,.svg" };
const CONVERSIONS: [string, Out][] = [["jpg", "png"], ["png", "jpg"], ["webp", "jpg"], ["webp", "png"], ["jpg", "webp"], ["png", "webp"], ["gif", "png"], ["gif", "jpg"], ["bmp", "jpg"], ["bmp", "png"], ["avif", "jpg"], ["avif", "png"], ["svg", "png"], ["svg", "jpg"], ["png", "ico"], ["jpg", "ico"], ["png", "bmp"], ["jpg", "bmp"]];
const converters: Tool[] = CONVERSIONS.map(([from, to]) => ({
  id: `${from}-to-${to}`,
  name: `${LABEL[from]} to ${LABEL[to]}`,
  category: "images",
  blurb: `Convert ${LABEL[from]} images to ${LABEL[to]} in bulk${to === "jpg" ? ", with a white background for transparency" : to === "ico" ? " (multi-size icon file)" : ""}.`,
  keywords: [`${from} to ${to}`, `convert ${from}`, `${LABEL[from]} ${LABEL[to]}`, `${to} converter`],
  input: { kind: "files", accept: ACCEPT[from] ?? IMG, multiple: true, label: `${LABEL[from]} images` },
  output: "image",
  options: [
    ...(from === "svg" ? [{ key: "w", label: "Output width", type: "number", min: 16, max: 8192, default: 1024, suffix: "px" } as OptionField] : []),
    ...(to === "jpg" || to === "webp" ? [{ key: "q", label: "Quality", type: "range", min: 40, max: 100, default: 92, suffix: "%" } as OptionField] : []),
  ],
  async run(items, o) {
    const out = [];
    for (const f of needFiles(items, "an image")) {
      const b = await loadAny(f);
      let [w, h] = dims(b);
      if (from === "svg") (h = Math.round((h / w) * Number(o.w))), (w = Number(o.w));
      const { canvas, ctx } = mk(w, h);
      if (to === "jpg" || to === "bmp") (ctx.fillStyle = "#fff"), ctx.fillRect(0, 0, w, h);
      ctx.drawImage(b, 0, 0, w, h);
      out.push(file(await encode(canvas, to, Number(o.q ?? 92) / 100), `${baseName(f.name)}.${to}`));
    }
    return out;
  },
}));

/* ---------- Pixel helpers ---------- */
type Px = (d: Uint8ClampedArray, w: number, h: number, o: Options) => void;
type Dr = (ctx: CanvasRenderingContext2D, b: ImageBitmap, o: Options) => void | HTMLCanvasElement;
export const draw = (id: string, name: string, blurb: string, keywords: string[], fn: Dr, options: OptionField[] = []) => base(id, name, blurb, keywords, fn, options, true);
export const effect = (id: string, name: string, blurb: string, keywords: string[], fn: Px, options: OptionField[] = []) => base(id, name, blurb, keywords, fn, options, false);
function base(id: string, name: string, blurb: string, keywords: string[], px: Px | Dr, options: OptionField[] = [], canvasMode = false): Tool {
  return {
    id, name, category: "images", blurb, keywords,
    input: { kind: "files", accept: IMG, multiple: true, label: "Images" },
    output: "image",
    options,
    live: true,
    async run(items, o) {
      const out = [];
      for (const f of needFiles(items, "an image")) {
        const b = await loadBitmap(f.blob);
        const { canvas, ctx } = mk(b.width, b.height);
        let result: HTMLCanvasElement = canvas;
        if (canvasMode) result = ((px as (c: CanvasRenderingContext2D, b: ImageBitmap, o: Options) => void | HTMLCanvasElement)(ctx, b, o) as HTMLCanvasElement) ?? canvas;
        else {
          ctx.drawImage(b, 0, 0);
          const im = ctx.getImageData(0, 0, b.width, b.height);
          (px as Px)(im.data, b.width, b.height, o);
          ctx.putImageData(im, 0, 0);
        }
        const keepAlpha = /png|webp|gif/.test(f.blob.type) || canvasMode;
        out.push(file(await canvasBlob(result, keepAlpha ? "image/png" : "image/jpeg", 0.92), `${baseName(f.name)}-${id}.${keepAlpha ? "png" : "jpg"}`));
      }
      return out;
    },
  };
}
export function convolve(d: Uint8ClampedArray, w: number, h: number, k: number[], div = 1) {
  const src = new Uint8ClampedArray(d), s = Math.sqrt(k.length), half = Math.floor(s / 2);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let r = 0, g = 0, b = 0;
      for (let ky = 0; ky < s; ky++)
        for (let kx = 0; kx < s; kx++) {
          const yy = Math.min(h - 1, Math.max(0, y + ky - half)), xx = Math.min(w - 1, Math.max(0, x + kx - half)), i = (yy * w + xx) * 4, kv = k[ky * s + kx];
          r += src[i] * kv;
          g += src[i + 1] * kv;
          b += src[i + 2] * kv;
        }
      const o = (y * w + x) * 4;
      d[o] = r / div;
      d[o + 1] = g / div;
      d[o + 2] = b / div;
    }
}
export const gray = (d: Uint8ClampedArray, i: number) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
export function squirclePath(ctx: CanvasRenderingContext2D, w: number, h: number, r: number, n = 5) {
  // Apple-like continuous corners: each corner is a quarter superellipse.
  const centers = [[w - r, h - r], [r, h - r], [r, r], [w - r, r]];
  ctx.beginPath();
  for (let q = 0; q < 4; q++)
    for (let i = 0; i <= 24; i++) {
      const t = (q + i / 24) * (Math.PI / 2), c = Math.cos(t), s = Math.sin(t);
      const x = centers[q][0] + r * Math.sign(c) * Math.abs(c) ** (2 / n), y = centers[q][1] + r * Math.sign(s) * Math.abs(s) ** (2 / n);
      q === 0 && i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
  ctx.closePath();
}

const edits: Tool[] = [
  draw("flip-image", "Flip / Mirror Image", "Mirror photos horizontally (selfies!) or flip them vertically.", ["flip", "mirror", "selfie", "reverse image"], (ctx, b, o) => {
    ctx.translate(o.dir === "v" ? 0 : b.width, o.dir === "v" ? b.height : 0);
    ctx.scale(o.dir === "v" ? 1 : -1, o.dir === "v" ? -1 : 1);
    ctx.drawImage(b, 0, 0);
  }, [sel("dir", "Flip", "h", [["h", "Horizontal (mirror)"], ["v", "Vertical"]])]),
  effect("black-and-white", "Black & White Converter", "Proper grayscale, or pure black-and-white for scanned documents.", ["black and white", "grayscale", "monochrome", "b&w", "scan"], (d, _w, _h, o) => {
    for (let i = 0; i < d.length; i += 4) {
      const g = gray(d, i), v = o.mode === "bw" ? (g > Number(o.th) ? 255 : 0) : g;
      d[i] = d[i + 1] = d[i + 2] = v;
    }
  }, [sel("mode", "Mode", "gray", [["gray", "Grayscale"], ["bw", "Pure black & white"]]), { key: "th", label: "Threshold (B&W)", type: "range", min: 40, max: 220, default: 140 }]),
  draw("round-corners", "Round / Squircle Corners", "Rounded or Apple-style squircle corners on any image, with transparency.", ["rounded corners", "squircle", "round image", "app icon", "border radius"], (ctx, b, o) => {
    const r = (Math.min(b.width, b.height) * Number(o.r)) / 100;
    if (o.shape === "squircle") squirclePath(ctx, b.width, b.height, Math.min(r * 1.4, Math.min(b.width, b.height) / 2));
    else {
      ctx.beginPath();
      ctx.roundRect(0, 0, b.width, b.height, r);
    }
    ctx.clip();
    ctx.drawImage(b, 0, 0);
  }, [sel("shape", "Corner style", "squircle", [["squircle", "Squircle (Apple style)"], ["round", "Round"]]), { key: "r", label: "Corner size", type: "range", min: 2, max: 50, default: 18, suffix: "%" }]),
  draw("circle-crop", "Circle Crop", "Crop a photo into a circle with a transparent background, ready for DPs.", ["circle crop", "round profile picture", "circular image", "dp"], (_ctx, b) => {
    const s = Math.min(b.width, b.height), { canvas, ctx } = mk(s, s);
    ctx.beginPath();
    ctx.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(b, (b.width - s) / 2, (b.height - s) / 2, s, s, 0, 0, s, s);
    return canvas;
  }, []),
  draw("add-border", "Add Border / Frame", "Put a solid border around photos, in any colour and thickness.", ["border", "frame", "outline", "white border"], (_c, b, o) => {
    const t = Math.round((Math.max(b.width, b.height) * Number(o.t)) / 100), { canvas, ctx } = mk(b.width + 2 * t, b.height + 2 * t);
    ctx.fillStyle = String(o.color);
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(b, t, t);
    return canvas;
  }, [txt("color", "Colour", "#ffffff"), { key: "t", label: "Thickness", type: "range", min: 1, max: 20, default: 4, suffix: "%" }]),
  draw("make-square", "Make Square (No Crop)", "Fit any photo into a square with blurred or solid padding, for Instagram/WhatsApp.", ["square", "no crop", "instagram square", "pad image", "fit"], (_c, b, o) => {
    const s = Math.max(b.width, b.height), { canvas, ctx } = mk(s, s);
    if (o.bg === "blur") {
      ctx.filter = "blur(30px) brightness(0.9)";
      ctx.drawImage(b, -s * 0.1, -s * 0.1, s * 1.2, s * 1.2);
      ctx.filter = "none";
    } else (ctx.fillStyle = String(o.bg)), ctx.fillRect(0, 0, s, s);
    ctx.drawImage(b, (s - b.width) / 2, (s - b.height) / 2);
    return canvas;
  }, [sel("bg", "Padding", "blur", [["blur", "Blurred photo"], ["#ffffff", "White"], ["#000000", "Black"]])]),
  draw("pixelate-image", "Pixelate / Censor Image", "Pixelate a whole image for a retro look, or to hide details.", ["pixelate", "censor", "pixel art", "mosaic", "blur out"], (ctx, b, o) => {
    const k = Number(o.k), w = Math.max(1, Math.round(b.width / k)), h = Math.max(1, Math.round(b.height / k));
    const small = mk(w, h);
    small.ctx.drawImage(b, 0, 0, w, h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(small.canvas, 0, 0, b.width, b.height);
  }, [{ key: "k", label: "Block size", type: "range", min: 2, max: 64, default: 12, suffix: "px" }]),
  effect("sharpen-image", "Sharpen Image", "Make soft or slightly blurry photos crisper.", ["sharpen", "unblur", "crisp", "clarity"], (d, w, h, o) => {
    const a = Number(o.a);
    convolve(d, w, h, [0, -a, 0, -a, 1 + 4 * a, -a, 0, -a, 0]);
  }, [{ key: "a", label: "Strength", type: "range", min: 0.2, max: 2, step: 0.1, default: 0.6 }]),
  draw("image-to-sketch", "Photo to Pencil Sketch", "Turn a photo into a pencil drawing.", ["sketch", "pencil drawing", "cartoon", "drawing effect"], (ctx, b) => {
    const { width: w, height: h } = b;
    ctx.drawImage(b, 0, 0);
    const base = ctx.getImageData(0, 0, w, h);
    const g = new Uint8ClampedArray(w * h);
    for (let i = 0; i < w * h; i++) g[i] = gray(base.data, i * 4);
    const blur = mk(w, h);
    blur.ctx.filter = "invert(1) grayscale(1) blur(" + Math.max(4, Math.round(w / 150)) + "px)";
    blur.ctx.drawImage(b, 0, 0);
    const bl = blur.ctx.getImageData(0, 0, w, h).data;
    for (let i = 0; i < w * h; i++) {
      const v = Math.min(255, (g[i] * 255) / Math.max(1, 255 - bl[i * 4]));
      base.data[i * 4] = base.data[i * 4 + 1] = base.data[i * 4 + 2] = v;
    }
    ctx.putImageData(base, 0, 0);
  }, []),
  effect("emboss-image", "Emboss Effect", "Raised, metal-stamped look.", ["emboss", "relief", "3d effect"], (d, w, h) => {
    convolve(d, w, h, [-2, -1, 0, -1, 1, 1, 0, 1, 2]);
  }),
  effect("posterize-image", "Posterize", "Reduce colours to a few flat bands, pop-art style.", ["posterize", "pop art", "flat colors", "reduce colors"], (d, _w, _h, o) => {
    const n = Number(o.n) - 1;
    for (let i = 0; i < d.length; i += 4) for (let c = 0; c < 3; c++) d[i + c] = Math.round((d[i + c] / 255) * n) * (255 / n);
  }, [{ key: "n", label: "Levels", type: "range", min: 2, max: 8, default: 4 }]),
  effect("duotone-image", "Duotone Effect", "Two-colour Spotify-style duotone from any photo.", ["duotone", "two tone", "spotify effect", "color overlay"], (d, _w, _h, o) => {
    const p = (h: string) => [1, 3, 5].map((i) => parseInt(String(h).replace("#", "").padEnd(6, "0").slice(i - 1, i + 1), 16));
    const [a, b] = [p(String(o.dark)), p(String(o.light))];
    for (let i = 0; i < d.length; i += 4) {
      const t = gray(d, i) / 255;
      for (let c = 0; c < 3; c++) d[i + c] = a[c] + (b[c] - a[c]) * t;
    }
  }, [txt("dark", "Shadow colour", "#1c3925"), txt("light", "Highlight colour", "#c9d77a")]),
  draw("vignette-image", "Vignette", "Darken the edges to draw the eye to the centre.", ["vignette", "dark edges", "photo effect"], (ctx, b, o) => {
    ctx.drawImage(b, 0, 0);
    const g = ctx.createRadialGradient(b.width / 2, b.height / 2, Math.min(b.width, b.height) * 0.3, b.width / 2, b.height / 2, Math.hypot(b.width, b.height) / 2);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${Number(o.k) / 100})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, b.width, b.height);
  }, [{ key: "k", label: "Strength", type: "range", min: 10, max: 95, default: 60, suffix: "%" }]),
  effect("noise-reduction", "Reduce Noise (Median)", "Clean grainy low-light photos and scans with a median filter.", ["denoise", "noise reduction", "grain", "clean scan"], (d, w, h) => {
    const s = new Uint8ClampedArray(d), v: number[] = [];
    for (let y = 1; y < h - 1; y++)
      for (let x = 1; x < w - 1; x++)
        for (let c = 0; c < 3; c++) {
          v.length = 0;
          for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) v.push(s[((y + dy) * w + x + dx) * 4 + c]);
          v.sort((a, b) => a - b);
          d[(y * w + x) * 4 + c] = v[4];
        }
  }),
  effect("glitch-effect", "Glitch Effect", "RGB-split, scan-line glitch art for posters and thumbnails.", ["glitch", "rgb split", "vaporwave", "distort"], (d, w, h, o) => {
    const s = new Uint8ClampedArray(d), k = Math.round((w * Number(o.k)) / 100);
    for (let y = 0; y < h; y++) {
      const shift = Math.random() < 0.04 ? Math.round((Math.random() - 0.5) * k * 4) : 0;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, r = (y * w + Math.min(w - 1, Math.max(0, x + k + shift))) * 4, b = (y * w + Math.min(w - 1, Math.max(0, x - k + shift))) * 4;
        d[i] = s[r];
        d[i + 2] = s[b + 2];
        if (y % 3 === 0) (d[i] *= 0.85), (d[i + 1] *= 0.85), (d[i + 2] *= 0.85);
      }
    }
  }, [{ key: "k", label: "Strength", type: "range", min: 0.2, max: 4, step: 0.1, default: 1, suffix: "%" }]),
  effect("white-to-transparent", "Remove White Background", "Make white (or any flat colour) transparent: perfect for signatures and logos.", ["transparent background", "remove white", "signature png", "logo transparent"], (d, _w, _h, o) => {
    const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.replace("#", "").slice(i - 1, i + 1), 16));
    const [R, G, B] = p(String(o.color)), tol = Number(o.tol);
    for (let i = 0; i < d.length; i += 4) {
      const dist = Math.hypot(d[i] - R, d[i + 1] - G, d[i + 2] - B);
      if (dist < tol) d[i + 3] = 0;
      else if (dist < tol * 1.6) d[i + 3] = Math.round((255 * (dist - tol)) / (tol * 0.6));
    }
  }, [txt("color", "Colour to remove", "#ffffff"), { key: "tol", label: "Tolerance", type: "range", min: 5, max: 160, default: 60 }]),
];
// Ensure transparency is kept for white-to-transparent even with JPG input.
{
  const t = edits.find((x) => x.id === "white-to-transparent")!;
  t.run = async (items, o) => {
    const out = [];
    for (const f of needFiles(items, "an image")) {
      const b = await loadBitmap(f.blob), { canvas, ctx } = mk(b.width, b.height);
      ctx.drawImage(b, 0, 0);
      const im = ctx.getImageData(0, 0, b.width, b.height), d = im.data;
      const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.replace("#", "").slice(i - 1, i + 1), 16));
      const [R, G, B] = p(String(o.color)), tol = Number(o.tol);
      for (let i = 0; i < d.length; i += 4) {
        const dist = Math.hypot(d[i] - R, d[i + 1] - G, d[i + 2] - B);
        if (dist < tol) d[i + 3] = 0;
        else if (dist < tol * 1.6) d[i + 3] = Math.round((255 * (dist - tol)) / (tol * 0.6));
      }
      ctx.putImageData(im, 0, 0);
      out.push(file(await canvasBlob(canvas), `${baseName(f.name)}-transparent.png`));
    }
    return out;
  };
}

/* ---------- Multi-image & text tools ---------- */
const drawCover = (ctx: CanvasRenderingContext2D, b: ImageBitmap, x: number, y: number, w: number, h: number) => {
  const k = Math.max(w / b.width, h / b.height), sw = w / k, sh = h / k;
  ctx.drawImage(b, (b.width - sw) / 2, (b.height - sh) / 2, sw, sh, x, y, w, h);
};
function wrapLines(ctx: CanvasRenderingContext2D, t: string, max: number) {
  const out: string[] = [];
  for (const para of t.split("\n")) {
    let line = "";
    for (const w of para.split(" ")) {
      if (ctx.measureText(line + " " + w).width > max && line) out.push(line), (line = w);
      else line = line ? line + " " + w : w;
    }
    out.push(line);
  }
  return out;
}
const multi: Tool[] = [
  {
    id: "image-collage", name: "Photo Collage / Grid Maker", category: "images", blurb: "Arrange 2–16 photos into a neat grid with gaps and rounded corners.", keywords: ["collage", "photo grid", "combine photos", "montage"],
    input: { kind: "files", accept: IMG, multiple: true, label: "Photos" }, output: "image",
    options: [{ key: "cols", label: "Columns", type: "number", min: 1, max: 6, default: 2 }, { key: "size", label: "Tile size", type: "number", min: 100, max: 2000, default: 600, suffix: "px" }, { key: "gap", label: "Gap", type: "range", min: 0, max: 60, default: 16, suffix: "px" }, txt("bg", "Background", "#ffffff"), tog("round", "Rounded tiles", true)],
    async run(items, o) {
      const fs = needFiles(items, "some photos"), bs = await Promise.all(fs.map((f) => loadBitmap(f.blob)));
      const cols = Math.min(Number(o.cols), bs.length), rows = Math.ceil(bs.length / cols), s = Number(o.size), g = Number(o.gap);
      const { canvas, ctx } = mk(cols * s + (cols + 1) * g, rows * s + (rows + 1) * g);
      ctx.fillStyle = String(o.bg);
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      bs.forEach((b, i) => {
        const x = g + (i % cols) * (s + g), y = g + Math.floor(i / cols) * (s + g);
        ctx.save();
        if (o.round) (ctx.beginPath(), ctx.roundRect(x, y, s, s, s * 0.06), ctx.clip());
        drawCover(ctx, b, x, y, s, s);
        ctx.restore();
      });
      return [file(await canvasBlob(canvas, "image/jpeg", 0.92), "collage.jpg")];
    },
  },
  {
    id: "combine-images", name: "Join Images Side by Side", category: "images", blurb: "Stitch photos horizontally or vertically into one image (before/after, screenshots).", keywords: ["merge images", "stitch", "side by side", "before after", "join photos", "combine screenshots"],
    input: { kind: "files", accept: IMG, multiple: true, label: "Images" }, output: "image",
    options: [sel("dir", "Direction", "h", [["h", "Side by side"], ["v", "Stacked"]]), { key: "gap", label: "Gap", type: "number", min: 0, default: 0, suffix: "px" }, txt("bg", "Background", "#ffffff")],
    async run(items, o) {
      const bs = await Promise.all(needFiles(items, "two or more images").map((f) => loadBitmap(f.blob))), g = Number(o.gap), h = o.dir === "h";
      const ref = h ? Math.min(...bs.map((b) => b.height)) : Math.min(...bs.map((b) => b.width));
      const sizes = bs.map((b) => (h ? [(b.width * ref) / b.height, ref] : [ref, (b.height * ref) / b.width]));
      const W = h ? sizes.reduce((a, s) => a + s[0], 0) + g * (bs.length - 1) : ref, H = h ? ref : sizes.reduce((a, s) => a + s[1], 0) + g * (bs.length - 1);
      const { canvas, ctx } = mk(W, H);
      ctx.fillStyle = String(o.bg);
      ctx.fillRect(0, 0, W, H);
      let p = 0;
      bs.forEach((b, i) => {
        ctx.drawImage(b, h ? p : 0, h ? 0 : p, sizes[i][0], sizes[i][1]);
        p += (h ? sizes[i][0] : sizes[i][1]) + g;
      });
      return [file(await canvasBlob(canvas, "image/jpeg", 0.92), "combined.jpg")];
    },
  },
  {
    id: "split-image-grid", name: "Split Image into Grid (Instagram)", category: "images", blurb: "Cut one photo into a 3×1, 3×3 or any grid of tiles for a seamless Instagram profile.", keywords: ["instagram grid", "split image", "slice", "puzzle feed", "tiles"],
    input: { kind: "files", accept: IMG, label: "Image" }, output: "files",
    options: [{ key: "cols", label: "Columns", type: "number", min: 1, max: 10, default: 3 }, { key: "rows", label: "Rows", type: "number", min: 1, max: 10, default: 3 }],
    async run(items, o) {
      const [f] = needFiles(items, "an image"), b = await loadBitmap(f.blob), c = Number(o.cols), r = Number(o.rows), tw = Math.floor(b.width / c), th = Math.floor(b.height / r), out = [];
      for (let y = 0; y < r; y++)
        for (let x = 0; x < c; x++) {
          const { canvas, ctx } = mk(tw, th);
          ctx.drawImage(b, x * tw, y * th, tw, th, 0, 0, tw, th);
          out.push(file(await canvasBlob(canvas, "image/jpeg", 0.95), `${baseName(f.name)}-${y * c + x + 1}.jpg`));
        }
      return out;
    },
  },
  {
    id: "meme-generator", name: "Meme Generator", category: "images", blurb: "Classic top and bottom meme text in bold white Impact-style letters.", keywords: ["meme", "meme maker", "caption image", "funny"],
    input: { kind: "files", accept: IMG, label: "Image" }, output: "image",
    options: [txt("top", "Top text", "WHEN THE CODE WORKS"), txt("bottom", "Bottom text", "ON THE FIRST TRY"), { key: "size", label: "Text size", type: "range", min: 4, max: 16, default: 9, suffix: "%" }],
    async run(items, o) {
      const [f] = needFiles(items, "an image"), b = await loadBitmap(f.blob), { canvas, ctx } = mk(b.width, b.height);
      ctx.drawImage(b, 0, 0);
      const fs = (b.width * Number(o.size)) / 100;
      ctx.font = `900 ${fs}px Impact, "Arial Black", sans-serif`;
      ctx.textAlign = "center";
      ctx.fillStyle = "#fff";
      ctx.strokeStyle = "#000";
      ctx.lineWidth = fs / 9;
      ctx.lineJoin = "round";
      const put = (t: string, top: boolean) => {
        const ls = wrapLines(ctx, t.toUpperCase(), b.width * 0.92);
        ls.forEach((l, i) => {
          const y = top ? fs * 1.05 + i * fs * 1.05 : b.height - fs * 0.35 - (ls.length - 1 - i) * fs * 1.05;
          ctx.strokeText(l, b.width / 2, y);
          ctx.fillText(l, b.width / 2, y);
        });
      };
      if (String(o.top).trim()) put(String(o.top), true);
      if (String(o.bottom).trim()) put(String(o.bottom), false);
      return [file(await canvasBlob(canvas, "image/jpeg", 0.92), "meme.jpg")];
    },
  },
  {
    id: "add-text-to-image", name: "Add Text to Image", category: "images", blurb: "Captions, quotes or labels on photos, with a soft background band for readability.", keywords: ["add text", "caption", "quote image", "text on photo", "label image"],
    input: { kind: "files", accept: IMG, label: "Image" }, output: "image",
    options: [txt("text", "Text", "Exams start Monday 📚"), sel("pos", "Position", "bottom", ["top", "center", "bottom"]), { key: "size", label: "Size", type: "range", min: 2, max: 12, default: 5, suffix: "%" }, txt("color", "Text colour", "#ffffff"), tog("band", "Background band", true)],
    async run(items, o) {
      const [f] = needFiles(items, "an image"), b = await loadBitmap(f.blob), { canvas, ctx } = mk(b.width, b.height);
      ctx.drawImage(b, 0, 0);
      const fs = (Math.min(b.width, b.height) * Number(o.size)) / 100;
      ctx.font = `700 ${fs}px system-ui, sans-serif`;
      const ls = wrapLines(ctx, String(o.text), b.width * 0.86), bh = ls.length * fs * 1.3 + fs;
      const y0 = o.pos === "top" ? 0 : o.pos === "center" ? (b.height - bh) / 2 : b.height - bh;
      if (o.band) (ctx.fillStyle = "rgba(0,0,0,0.45)"), ctx.fillRect(0, y0, b.width, bh);
      ctx.fillStyle = String(o.color);
      ctx.textAlign = "center";
      ctx.textBaseline = "top";
      ls.forEach((l, i) => ctx.fillText(l, b.width / 2, y0 + fs * 0.5 + i * fs * 1.3));
      return [file(await canvasBlob(canvas, "image/jpeg", 0.92), `${baseName(f.name)}-text.jpg`)];
    },
  },
  {
    id: "image-to-ascii", name: "Image to ASCII Art", category: "images", blurb: "Turn a picture into text art made of characters.", keywords: ["ascii art", "text art", "image to text art"],
    input: { kind: "files", accept: IMG, label: "Image" }, output: "text",
    options: [{ key: "w", label: "Width (characters)", type: "number", min: 20, max: 240, default: 90 }, tog("inv", "Invert (for dark backgrounds)")],
    async run(items, o) {
      const [f] = needFiles(items, "an image"), b = await loadBitmap(f.blob), w = Number(o.w), h = Math.round(((b.height / b.width) * w) / 2);
      const { ctx } = mk(w, h);
      ctx.drawImage(b, 0, 0, w, h);
      const d = ctx.getImageData(0, 0, w, h).data, ramp = o.inv ? " .:-=+*#%@" : "@%#*+=-:. ";
      let s = "";
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) s += ramp[Math.floor((gray(d, (y * w + x) * 4) / 256) * ramp.length)];
        s += "\n";
      }
      return [text(s, { format: "code" })];
    },
  },
  {
    id: "image-info", name: "Image Info & Colours", category: "images", blurb: "Dimensions, megapixels, aspect ratio, file size and average colour of images.", keywords: ["image size", "dimensions", "resolution", "megapixels", "aspect ratio", "image details"],
    input: { kind: "files", accept: IMG, multiple: true, label: "Images" }, output: "text",
    async run(items) {
      const out: Item[] = [];
      for (const f of needFiles(items, "an image")) {
        const b = await loadBitmap(f.blob), { ctx } = mk(1, 1);
        ctx.drawImage(b, 0, 0, 1, 1);
        const [r, g, bl] = ctx.getImageData(0, 0, 1, 1).data;
        const gg = (a: number, c: number): number => (c ? gg(c, a % c) : a), k = gg(b.width, b.height);
        out.push(statsItem([{ label: "File", value: f.name }, { label: "Dimensions", value: `${b.width} × ${b.height} px` }, { label: "Megapixels", value: ((b.width * b.height) / 1e6).toFixed(2) }, { label: "Aspect ratio", value: `${b.width / k}:${b.height / k} (${(b.width / b.height).toFixed(3)})` }, { label: "File size", value: `${(f.blob.size / 1024).toFixed(1)} KB` }, { label: "Type", value: f.blob.type || "unknown" }, { label: "Average colour", value: "#" + [r, g, bl].map((x) => x.toString(16).padStart(2, "0")).join("") }, { label: "Print size @300 DPI", value: `${((b.width / 300) * 2.54).toFixed(1)} × ${((b.height / 300) * 2.54).toFixed(1)} cm` }]));
      }
      return out;
    },
  },
  {
    id: "compare-images", name: "Compare Two Images (Diff)", category: "images", blurb: "Highlight every pixel that differs between two versions of an image.", keywords: ["image diff", "compare images", "spot the difference", "visual diff"],
    input: { kind: "files", accept: IMG, multiple: true, label: "Two images" }, output: "image",
    async run(items) {
      const fs = needFiles(items, "two images");
      if (fs.length < 2) throw new Error("Add two images.");
      const [a, b] = await Promise.all(fs.slice(0, 2).map((f) => loadBitmap(f.blob)));
      const w = Math.min(a.width, b.width), h = Math.min(a.height, b.height);
      const A = mk(w, h), Bc = mk(w, h);
      A.ctx.drawImage(a, 0, 0, w, h);
      Bc.ctx.drawImage(b, 0, 0, w, h);
      const da = A.ctx.getImageData(0, 0, w, h), db = Bc.ctx.getImageData(0, 0, w, h).data;
      let diff = 0;
      for (let i = 0; i < da.data.length; i += 4) {
        const d = Math.abs(da.data[i] - db[i]) + Math.abs(da.data[i + 1] - db[i + 1]) + Math.abs(da.data[i + 2] - db[i + 2]);
        const g = gray(da.data, i) * 0.35 + 160;
        if (d > 30) (diff++, (da.data[i] = 230), (da.data[i + 1] = 40), (da.data[i + 2] = 60));
        else da.data[i] = da.data[i + 1] = da.data[i + 2] = g;
      }
      A.ctx.putImageData(da, 0, 0);
      return [statsItem([{ label: "Different pixels", value: `${diff.toLocaleString()} (${((diff / (w * h)) * 100).toFixed(2)}%)` }, { label: "Compared size", value: `${w} × ${h}` }]), file(await canvasBlob(A.canvas), "difference.png")];
    },
  },
  {
    id: "change-dpi", name: "Change Image DPI", category: "images", blurb: "Set JPG DPI to 72, 150, 200 or 300 for print shops and form uploads, without resizing.", keywords: ["dpi", "ppi", "300 dpi", "print resolution", "change resolution"],
    input: { kind: "files", accept: "image/jpeg,.jpg,.jpeg,image/png", multiple: true, label: "JPG or PNG" }, output: "image",
    options: [sel("dpi", "DPI", "300", ["72", "96", "150", "200", "300", "600"])],
    async run(items, o) {
      const out = [];
      for (const f of needFiles(items, "an image")) {
        let blob = f.blob;
        if (!/jpe?g/.test(blob.type)) {
          const b = await loadBitmap(blob), { canvas, ctx } = mk(b.width, b.height);
          ctx.fillStyle = "#fff";
          ctx.fillRect(0, 0, b.width, b.height);
          ctx.drawImage(b, 0, 0);
          blob = await canvasBlob(canvas, "image/jpeg", 0.95);
        }
        const u = new Uint8Array(await blob.arrayBuffer()), dpi = Number(o.dpi);
        let out8: Uint8Array;
        if (u[2] === 0xff && u[3] === 0xe0 && u[6] === 0x4a) {
          out8 = u.slice();
          out8[13] = 1;
          out8[14] = dpi >> 8;
          out8[15] = dpi & 255;
          out8[16] = dpi >> 8;
          out8[17] = dpi & 255;
        } else {
          const app0 = new Uint8Array([0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 1, dpi >> 8, dpi & 255, dpi >> 8, dpi & 255, 0, 0]);
          out8 = new Uint8Array(u.length + app0.length);
          out8.set(u.slice(0, 2));
          out8.set(app0, 2);
          out8.set(u.slice(2), 2 + app0.length);
        }
        out.push(file(new Blob([out8 as BlobPart], { type: "image/jpeg" }), `${baseName(f.name)}-${dpi}dpi.jpg`));
      }
      return out;
    },
  },
  {
    id: "image-to-base64", name: "Image to Base64", category: "images", blurb: "Data URI and CSS / HTML snippets for embedding small images in code.", keywords: ["base64 image", "data uri", "embed image", "inline image"],
    input: { kind: "files", accept: IMG, label: "Image" }, output: "text",
    async run(items) {
      const [f] = needFiles(items, "an image");
      const uri: string = await new Promise((res) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result));
        r.readAsDataURL(f.blob);
      });
      return [text(`${uri}\n\n<!-- HTML -->\n<img src="${uri.slice(0, 60)}…" alt="">\n\n/* CSS */\nbackground-image: url("${uri.slice(0, 60)}…");\n\nLength: ${uri.length.toLocaleString()} characters`, { format: "code" }), text(uri)];
    },
  },
  {
    id: "base64-to-image", name: "Base64 to Image", category: "images", blurb: "Paste a data URI or raw Base64 and get the image file back.", keywords: ["base64 to image", "decode base64", "data uri to image"],
    input: { kind: "text", placeholder: "data:image/png;base64,… or raw base64" }, output: "image",
    async run(items) {
      const t = items.map((i) => (i.kind === "text" ? i.text : "")).join("").trim();
      const m = t.match(/^data:([^;]+);base64,(.*)$/s), b64 = (m ? m[2] : t).replace(/\s/g, "");
      let bin: string;
      try {
        bin = atob(b64);
      } catch {
        throw new Error("That isn't valid Base64.");
      }
      const u = Uint8Array.from(bin, (c) => c.charCodeAt(0));
      const type = m?.[1] ?? (u[0] === 0x89 ? "image/png" : u[0] === 0xff ? "image/jpeg" : u[0] === 0x47 ? "image/gif" : u[0] === 0x52 ? "image/webp" : "image/png");
      return [file(new Blob([u], { type }), `image.${type.split("/")[1].replace("jpeg", "jpg").replace("svg+xml", "svg")}`)];
    },
  },
];

/* ---------- Social size presets ---------- */
const PRESETS: [id: string, name: string, w: number, h: number, kw: string[]][] = [
  ["youtube-thumbnail-resizer", "YouTube Thumbnail", 1280, 720, ["youtube thumbnail", "1280x720"]],
  ["instagram-post-resizer", "Instagram Post (4:5)", 1080, 1350, ["instagram post", "1080x1350", "portrait post"]],
  ["instagram-story-resizer", "Instagram / WhatsApp Story", 1080, 1920, ["story", "reels cover", "1080x1920", "status"]],
  ["whatsapp-dp-resizer", "WhatsApp DP (No Crop)", 640, 640, ["whatsapp dp", "profile photo", "full dp"]],
  ["linkedin-banner-resizer", "LinkedIn Banner", 1584, 396, ["linkedin cover", "linkedin background", "1584x396"]],
  ["x-header-resizer", "X / Twitter Header", 1500, 500, ["twitter header", "x banner", "1500x500"]],
  ["facebook-cover-resizer", "Facebook Cover", 851, 315, ["facebook cover", "fb banner"]],
  ["youtube-banner-resizer", "YouTube Channel Banner", 2560, 1440, ["youtube banner", "channel art", "2560x1440"]],
];
const social: Tool[] = PRESETS.map(([id, name, w, h, kw]) => ({
  id, name: `${name} Resizer`, category: "social", blurb: `Resize any photo to ${w}×${h} for ${name}, cropped or padded with a blur.`, keywords: [...kw, "resize for social"],
  input: { kind: "files", accept: IMG, multiple: true, label: "Images" }, output: "image",
  options: [sel("fit", "Fit", "cover", [["cover", "Fill (crop edges)"], ["blur", "Fit with blurred background"]])],
  async run(items, o) {
    const out = [];
    for (const f of needFiles(items, "an image")) {
      const b = await loadBitmap(f.blob), { canvas, ctx } = mk(w, h);
      if (o.fit === "cover") drawCover(ctx, b, 0, 0, w, h);
      else {
        ctx.filter = "blur(40px) brightness(0.85)";
        drawCover(ctx, b, -40, -40, w + 80, h + 80);
        ctx.filter = "none";
        const k = Math.min(w / b.width, h / b.height);
        ctx.drawImage(b, (w - b.width * k) / 2, (h - b.height * k) / 2, b.width * k, b.height * k);
      }
      out.push(file(await canvasBlob(canvas, "image/jpeg", 0.92), `${baseName(f.name)}-${w}x${h}.jpg`));
    }
    return out;
  },
}));

export const IMAGE_GEN_TOOLS: Tool[] = [...converters, ...edits, ...multi, ...social];
export { files };
