import { baseName, canvasBlob, drawTo, file, formatBytes, loadBitmap, makeCanvas, MIME_EXT, needFiles, text, withExt } from "@/lib/helpers";
import { atLeast, atMost, encodeImage, fitImage, goalOf, sizeFields } from "@/lib/compress";
import type { FileItem, Item, Options, RunContext, Tool } from "@/lib/types";

const IMAGES = "image/*";

/** Encode as JPEG, searching quality so the size lands inside [minKB, maxKB]. */
export async function jpegInRange(canvas: HTMLCanvasElement, minKB: number, maxKB: number) {
  let lo = 0.05,
    hi = 0.98,
    best: Blob | null = null;
  const top = await canvasBlob(canvas, "image/jpeg", hi);
  if (top.size <= atMost(maxKB)) return top; // even max quality fits
  for (let i = 0; i < 9; i++) {
    const q = (lo + hi) / 2;
    const b = await canvasBlob(canvas, "image/jpeg", q);
    if (b.size > atMost(maxKB)) hi = q;
    else {
      best = b;
      lo = q;
    }
  }
  if (!best) best = await canvasBlob(canvas, "image/jpeg", 0.05);
  if (best.size < atLeast(minKB, maxKB)) best = top.size <= atMost(maxKB) ? top : best;
  return best;
}

export const IMG_FORMATS = [
  { value: "same", label: "Same as original" },
  { value: "image/jpeg", label: "JPG" },
  { value: "image/webp", label: "WebP (smallest)" },
  { value: "image/png", label: "PNG (keeps transparency)" },
];

const fitUnder = (c: HTMLCanvasElement, kb: number) => fitImage(c, "image/jpeg", { min: 0, max: atMost(kb) });

const compress: Tool = {
  id: "compress-image",
  name: "Compress Image",
  category: "images",
  blurb: "Any size you like: pick a quality, type a limit in KB or MB, or set a from–to range.",
  keywords: ["compress", "reduce size", "smaller", "optimize", "kb", "mb", "shrink photo", "image size", "batch compressor", "image compressor", "image optimizer"],
  input: { kind: "files", accept: IMAGES, multiple: true, label: "Images" },
  output: "image",
  options: [...sizeFields({ max: 100 }), { key: "format", label: "Save as", type: "select", default: "same", choices: IMG_FORMATS }, { key: "maxSide", label: "Longest side (0 = keep)", type: "number", min: 0, default: 0, suffix: "px" }],
  async run(items, o, ctx) {
    const out: Item[] = [];
    const fs = needFiles(items, "images");
    for (const [i, f] of fs.entries()) {
      ctx.progress(i / fs.length, `Compressing ${f.name}`);
      // A moving GIF keeps moving.
      if (f.blob.type === "image/gif" && (!o.format || o.format === "same") && (await moves(f.blob))) out.push(await (await import("./gen/av")).compressGif(f, o, ctx));
      else out.push(await compressImage(f, o, ctx));
    }
    return out;
  },
};

/** True for a GIF with more than one picture in it. */
async function moves(b: Blob) {
  const d = new Uint8Array(await b.arrayBuffer());
  let n = 0;
  for (let i = 0; i < d.length - 9 && n < 2; i++) if (d[i] === 0x21 && d[i + 1] === 0xf9 && d[i + 2] === 4 && d[i + 7] === 0) n++;
  return n > 1;
}

export async function compressImage(f: FileItem, o: Options, ctx: RunContext): Promise<FileItem> {
  const type = o.format && o.format !== "same" ? String(o.format) : ["image/png", "image/webp"].includes(f.blob.type) ? f.blob.type : "image/jpeg";
  const bmp = await loadBitmap(f.blob);
  const side = Number(o.maxSide) || 0;
  const k = side ? Math.min(1, side / Math.max(bmp.width, bmp.height)) : 1;
  const { canvas } = drawTo(bmp, bmp.width * k, bmp.height * k, type === "image/jpeg");
  const goal = goalOf(o, f.blob.size);
  const sameType = type === f.blob.type && k === 1;
  if (goal && sameType && f.blob.size <= goal.max && f.blob.size >= goal.min) return f;
  let blob = goal ? await fitImage(canvas, type, goal, ctx.signal) : await encodeImage(canvas, type, Number(o.quality) / 100);
  if (!goal && sameType && blob.size >= f.blob.size) blob = f.blob; // already smaller than we can make it
  return file(blob, withExt(`${baseName(f.name)}-min`, MIME_EXT[type]));
}

const resize: Tool = {
  id: "resize-image",
  name: "Resize Image",
  category: "images",
  blurb: "Set exact pixels or a percentage, keeping the shape if you like.",
  keywords: ["resize", "scale", "dimensions", "width", "height", "pixels", "make bigger", "make smaller"],
  input: { kind: "files", accept: IMAGES, multiple: true, label: "Images" },
  output: "image",
  options: [
    { key: "by", label: "Resize by", type: "select", default: "percent", choices: [{ value: "percent", label: "Percentage" }, { value: "px", label: "Pixels" }] },
    { key: "percent", label: "Percentage", type: "range", min: 5, max: 400, default: 50, suffix: "%" },
    { key: "w", label: "Width", type: "number", min: 1, max: 10000, default: 1080, suffix: "px" },
    { key: "h", label: "Height", type: "number", min: 0, max: 10000, default: 0, suffix: "px (0 = auto)" },
  ],
  async run(items, o) {
    const out: Item[] = [];
    for (const f of needFiles(items, "images")) {
      const bmp = await loadBitmap(f.blob);
      let w: number, h: number;
      if (o.by === "percent") (w = (bmp.width * Number(o.percent)) / 100), (h = (bmp.height * Number(o.percent)) / 100);
      else {
        w = Number(o.w);
        h = Number(o.h) || (bmp.height * w) / bmp.width;
      }
      const type = f.blob.type === "image/webp" ? "image/webp" : f.blob.type === "image/jpeg" || /\.(heic|heif)$/i.test(f.name) ? "image/jpeg" : "image/png";
      out.push(file(await canvasBlob(drawTo(bmp, w, h, type === "image/jpeg").canvas, type, 0.92), withExt(`${baseName(f.name)}-${Math.round(w)}x${Math.round(h)}`, MIME_EXT[type])));
    }
    return out;
  },
};

const convert: Tool = {
  id: "convert-image",
  name: "Convert Image Format",
  category: "images",
  blurb: "PNG, JPG, WebP and AVIF, in any direction. HEIC and SVG in too.",
  keywords: ["convert", "png to jpg", "jpg to png", "webp", "avif", "format", "heic", "svg to png", "change format"],
  input: { kind: "files", accept: "image/*,.svg", multiple: true, label: "Images" },
  output: "image",
  options: [
    {
      key: "to",
      label: "Convert to",
      type: "select",
      default: "image/png",
      choices: [
        { value: "image/png", label: "PNG" },
        { value: "image/jpeg", label: "JPG" },
        { value: "image/webp", label: "WebP" },
        { value: "image/avif", label: "AVIF (if your browser supports it)" },
      ],
    },
  ],
  async run(items, o) {
    const to = String(o.to);
    const out: Item[] = [];
    for (const f of needFiles(items, "images")) {
      const bmp = await loadBitmap(f.blob);
      const blob = await canvasBlob(drawTo(bmp, bmp.width, bmp.height, to === "image/jpeg").canvas, to, 0.92);
      if (blob.type !== to) throw new Error(`Your browser can't save ${MIME_EXT[to].toUpperCase()}. Pick another format.`);
      out.push(file(blob, withExt(f.name, MIME_EXT[to])));
    }
    return out;
  },
};

const rotate: Tool = {
  id: "rotate-image",
  name: "Rotate & Flip Image",
  category: "images",
  blurb: "Turn or mirror photos without losing quality.",
  keywords: ["rotate", "flip", "mirror", "turn", "upside down", "sideways"],
  input: { kind: "files", accept: IMAGES, multiple: true, label: "Images" },
  output: "image",
  options: [
    { key: "angle", label: "Rotate", type: "select", default: "90", choices: [{ value: "0", label: "None" }, { value: "90", label: "90° right" }, { value: "180", label: "180°" }, { value: "270", label: "90° left" }] },
    { key: "flip", label: "Flip", type: "select", default: "none", choices: [{ value: "none", label: "None" }, { value: "h", label: "Horizontal (mirror)" }, { value: "v", label: "Vertical" }] },
  ],
  async run(items, o) {
    const out: Item[] = [];
    for (const f of needFiles(items, "images")) {
      const bmp = await loadBitmap(f.blob);
      const a = Number(o.angle);
      const swap = a === 90 || a === 270;
      const { canvas, ctx } = makeCanvas(swap ? bmp.height : bmp.width, swap ? bmp.width : bmp.height);
      ctx.translate(canvas.width / 2, canvas.height / 2);
      ctx.rotate((a * Math.PI) / 180);
      ctx.scale(o.flip === "h" ? -1 : 1, o.flip === "v" ? -1 : 1);
      ctx.drawImage(bmp, -bmp.width / 2, -bmp.height / 2);
      const type = f.blob.type === "image/jpeg" ? "image/jpeg" : "image/png";
      out.push(file(await canvasBlob(canvas, type, 0.95), withExt(`${baseName(f.name)}-rotated`, MIME_EXT[type])));
    }
    return out;
  },
};

/* ---------- India: exam form photos ---------- */

type Preset = { label: string; w: number; h: number; min: number; max: number; kind: "photo" | "sign"; note?: string };
const CM = 300 / 2.54; // 300 dpi
export const EXAM_PRESETS: Record<string, Preset> = {
  "neet-photo": { label: "NEET UG passport photo (3.5×4.5 cm, 10–200 KB)", w: 3.5 * CM, h: 4.5 * CM, min: 10, max: 200, kind: "photo", note: "White background, face 60–70% of frame." },
  "neet-postcard": { label: "NEET UG postcard photo (4×6 in, 50–300 KB)", w: 4 * 2.54 * CM * 0.5, h: 6 * 2.54 * CM * 0.5, min: 50, max: 300, kind: "photo" },
  "neet-sign": { label: "NEET / JEE signature (10–100 KB)", w: 600, h: 200, min: 10, max: 100, kind: "sign" },
  "jee-photo": { label: "JEE Main photo (3.5×4.5 cm, 10–200 KB)", w: 3.5 * CM, h: 4.5 * CM, min: 10, max: 200, kind: "photo" },
  "upsc-photo": { label: "UPSC photo (square, 20–300 KB)", w: 550, h: 550, min: 20, max: 300, kind: "photo" },
  "upsc-sign": { label: "UPSC signature (20–300 KB)", w: 550, h: 550 / 3, min: 20, max: 300, kind: "sign" },
  "ssc-photo": { label: "SSC photo (3.5×4.5 cm, 20–50 KB)", w: 3.5 * CM, h: 4.5 * CM, min: 20, max: 50, kind: "photo", note: "SSC needs the photo date visible." },
  "ssc-sign": { label: "SSC signature (6×2 cm, 10–20 KB)", w: 6 * CM * 0.6, h: 2 * CM * 0.6, min: 10, max: 20, kind: "sign" },
  "ibps-photo": { label: "IBPS / Bank photo (200×230 px, 20–50 KB)", w: 200, h: 230, min: 20, max: 50, kind: "photo" },
  "ibps-sign": { label: "IBPS / Bank signature (140×60 px, 10–20 KB)", w: 140, h: 60, min: 10, max: 20, kind: "sign" },
  passport: { label: "Passport size (3.5×4.5 cm, under 100 KB)", w: 3.5 * CM, h: 4.5 * CM, min: 10, max: 100, kind: "photo" },
  "us-visa": { label: "US visa (2×2 in, 600×600 px, under 240 KB)", w: 600, h: 600, min: 10, max: 240, kind: "photo" },
};

const examPhoto: Tool = {
  id: "exam-photo-resizer",
  name: "Exam Photo & Signature Resizer",
  category: "images",
  blurb: "Exact size and KB for NEET, JEE, UPSC, SSC, IBPS and passport forms, with name & date strip.",
  keywords: ["neet", "jee", "upsc", "ssc", "ibps", "exam photo", "form photo", "signature", "passport size", "application photo", "resize photo kb", "nta", "government form"],
  input: { kind: "files", accept: IMAGES, label: "Photo or signature", camera: true },
  output: "image",
  badge: "india",
  options: [
    { key: "preset", label: "Exam / form", type: "select", default: "neet-photo", choices: Object.entries(EXAM_PRESETS).map(([value, p]) => ({ value, label: p.label })) },
    { key: "fit", label: "Fit", type: "select", default: "crop", choices: [{ value: "crop", label: "Fill & crop (centre)" }, { value: "pad", label: "Fit inside, white edges" }] },
    { key: "name", label: "Name on photo (optional)", type: "text", default: "", placeholder: "Needed for NEET" },
    { key: "date", label: "Add today's date", type: "toggle", default: false, hint: "SSC and NEET ask for it." },
    { key: "clean", label: "Clean signature (pure white paper, dark ink)", type: "toggle", default: true },
  ],
  async run(items, o) {
    const [f] = needFiles(items, "a photo");
    const p = EXAM_PRESETS[String(o.preset)];
    const bmp = await loadBitmap(f.blob);
    const W = Math.round(p.w),
      H = Math.round(p.h);
    const { canvas, ctx } = makeCanvas(W, H);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, W, H);
    const strip = p.kind === "photo" && (String(o.name).trim() || o.date) ? Math.round(H * 0.14) : 0;
    const availH = H - strip;
    const s = o.fit === "crop" ? Math.max(W / bmp.width, availH / bmp.height) : Math.min(W / bmp.width, availH / bmp.height);
    const dw = bmp.width * s,
      dh = bmp.height * s;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, W, availH);
    ctx.clip();
    // For portraits bias the crop upward so the head isn't cut.
    const dy = o.fit === "crop" && p.kind === "photo" ? Math.min(0, (availH - dh) * 0.3) : (availH - dh) / 2;
    ctx.drawImage(bmp, (W - dw) / 2, dy, dw, dh);
    ctx.restore();
    if (p.kind === "sign" && o.clean) {
      // Ink is what is darker than the paper right around it, so a shadow over the page disappears.
      const id = ctx.getImageData(0, 0, W, H), g = new Float32Array(W * H), sum = new Float64Array((W + 1) * (H + 1)), r = Math.max(10, Math.round(H / 5));
      for (let y = 0; y < H; y++)
        for (let x = 0, row = 0; x < W; x++) {
          const i = y * W + x;
          g[i] = 0.3 * id.data[i * 4] + 0.59 * id.data[i * 4 + 1] + 0.11 * id.data[i * 4 + 2];
          row += g[i];
          sum[(y + 1) * (W + 1) + x + 1] = sum[y * (W + 1) + x + 1] + row;
        }
      for (let y = 0; y < H; y++)
        for (let x = 0; x < W; x++) {
          const a = Math.max(0, x - r), b = Math.min(W, x + r + 1), c = Math.max(0, y - r), d = Math.min(H, y + r + 1);
          const paper = (sum[d * (W + 1) + b] - sum[c * (W + 1) + b] - sum[d * (W + 1) + a] + sum[c * (W + 1) + a]) / ((b - a) * (d - c)), i = y * W + x, k = g[i] / Math.max(1, paper);
          id.data[i * 4] = id.data[i * 4 + 1] = id.data[i * 4 + 2] = k > 0.84 ? 255 : Math.max(0, Math.min(255, (k - 0.45) * 300));
        }
      ctx.putImageData(id, 0, 0);
    }
    if (strip) {
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, availH, W, strip);
      ctx.fillStyle = "#111";
      const lines = [String(o.name).trim().toUpperCase(), o.date ? new Date().toLocaleDateString("en-GB") : ""].filter(Boolean);
      const fs = Math.min(strip / (lines.length * 1.25), W / 12);
      ctx.font = `600 ${fs}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      lines.forEach((l, i) => ctx.fillText(l, W / 2, availH + (strip / (lines.length + 1)) * (i + 1), W - 8));
    }
    let blob = await jpegInRange(canvas, p.min, p.max);
    // If still too small, re-encode at a larger pixel size (forms reject tiny files).
    if (blob.size < atLeast(p.min, p.max)) {
      const big = drawTo(canvas, W * 1.6, H * 1.6, true).canvas;
      blob = await jpegInRange(big, p.min, p.max);
    }
    if (blob.size > atMost(p.max)) blob = await fitUnder(canvas, p.max);
    return [
      file(blob, `${String(o.preset)}.jpg`),
      text(`${p.label}\nOutput: ${W}×${H} px, ${formatBytes(blob.size)} (allowed ${p.min}–${p.max} KB).${p.note ? `\nTip: ${p.note}` : ""}\nAlways double-check the latest official notice for your exam.`, { name: "check.txt" }),
    ];
  },
};

/* ---------- Social ---------- */

const SOCIAL: Record<string, [number, number, string]> = {
  "ig-post": [1080, 1080, "Instagram post"],
  "ig-portrait": [1080, 1350, "Instagram portrait"],
  "ig-story": [1080, 1920, "Story / Reel / Status"],
  "yt-thumb": [1280, 720, "YouTube thumbnail"],
  "yt-banner": [2560, 1440, "YouTube banner"],
  "li-post": [1200, 627, "LinkedIn post"],
  "li-banner": [1584, 396, "LinkedIn banner"],
  "x-post": [1600, 900, "X (Twitter) post"],
  "fb-cover": [1640, 624, "Facebook cover"],
  "wa-dp": [500, 500, "WhatsApp DP"],
};

const social: Tool = {
  id: "social-image-resizer",
  name: "Social Media Image Resizer",
  category: "social",
  blurb: "Perfect sizes for Instagram, YouTube, LinkedIn, X and WhatsApp.",
  keywords: ["instagram", "youtube thumbnail", "linkedin banner", "story size", "social media", "post size", "reel", "whatsapp dp", "cover photo"],
  input: { kind: "files", accept: IMAGES, label: "Image" },
  output: "image",
  options: [
    { key: "size", label: "Platform", type: "select", default: "ig-post", choices: Object.entries(SOCIAL).map(([value, [w, h, l]]) => ({ value, label: `${l} (${w}×${h})` })) },
    { key: "fit", label: "Fit", type: "select", default: "blur", choices: [{ value: "crop", label: "Fill & crop" }, { value: "blur", label: "Fit with blurred backdrop" }, { value: "white", label: "Fit with white edges" }] },
  ],
  async run(items, o) {
    const [f] = needFiles(items, "an image");
    const [W, H] = SOCIAL[String(o.size)];
    const bmp = await loadBitmap(f.blob);
    const { canvas, ctx } = makeCanvas(W, H);
    const cover = Math.max(W / bmp.width, H / bmp.height);
    const contain = Math.min(W / bmp.width, H / bmp.height);
    if (o.fit === "white") (ctx.fillStyle = "#fff"), ctx.fillRect(0, 0, W, H);
    if (o.fit === "blur" || o.fit === "crop") {
      if (o.fit === "blur") ctx.filter = "blur(40px) brightness(0.8)";
      ctx.drawImage(bmp, (W - bmp.width * cover) / 2, (H - bmp.height * cover) / 2, bmp.width * cover, bmp.height * cover);
      ctx.filter = "none";
    }
    if (o.fit !== "crop") ctx.drawImage(bmp, (W - bmp.width * contain) / 2, (H - bmp.height * contain) / 2, bmp.width * contain, bmp.height * contain);
    return [file(await canvasBlob(canvas, "image/jpeg", 0.92), `${baseName(f.name)}-${String(o.size)}.jpg`)];
  },
};

/* ---------- Design ---------- */

export function extractPalette(data: Uint8ClampedArray, k: number) {
  const px: [number, number, number][] = [];
  for (let i = 0; i < data.length; i += 16) if (data[i + 3] > 128) px.push([data[i], data[i + 1], data[i + 2]]);
  if (!px.length) return [];
  // k-means++ lite
  let centers = Array.from({ length: k }, (_, i) => px[Math.floor((i + 0.5) * (px.length / k))]);
  for (let it = 0; it < 12; it++) {
    const sums = centers.map(() => [0, 0, 0, 0]);
    for (const p of px) {
      let bi = 0,
        bd = Infinity;
      centers.forEach((c, i) => {
        const d = (p[0] - c[0]) ** 2 + (p[1] - c[1]) ** 2 + (p[2] - c[2]) ** 2;
        if (d < bd) (bd = d), (bi = i);
      });
      const s = sums[bi];
      s[0] += p[0];
      s[1] += p[1];
      s[2] += p[2];
      s[3]++;
    }
    centers = sums.map((s, i) => (s[3] ? [s[0] / s[3], s[1] / s[3], s[2] / s[3]] : centers[i])) as [number, number, number][];
    centers.forEach((_, i) => ((centers[i] as unknown as { n: number }).n = sums[i][3]));
  }
  return centers
    .map((c) => ({ c, n: (c as unknown as { n: number }).n ?? 0 }))
    .sort((a, b) => b.n - a.n)
    .map(({ c }) => "#" + c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join(""));
}

const palette: Tool = {
  id: "palette-from-image",
  name: "Colour Palette from Image",
  category: "design",
  blurb: "Pull the main colours out of any photo, ready to copy as HEX.",
  keywords: ["palette", "colors", "colours", "extract colors", "color picker", "dominant color", "theme from photo"],
  input: { kind: "files", accept: IMAGES, label: "Image" },
  output: "text",
  options: [{ key: "k", label: "Colours", type: "range", min: 3, max: 10, default: 6 }],
  async run(items, o) {
    const [f] = needFiles(items, "an image");
    const bmp = await loadBitmap(f.blob);
    const s = Math.min(1, 200 / Math.max(bmp.width, bmp.height));
    const { ctx, canvas } = drawTo(bmp, bmp.width * s, bmp.height * s);
    const colors = extractPalette(ctx.getImageData(0, 0, canvas.width, canvas.height).data, Number(o.k));
    return [text(colors.join("\n"), { name: "palette.txt", view: { type: "palette", colors } })];
  },
};

/* ---------- Security ---------- */

const stripMeta: Tool = {
  id: "strip-metadata",
  name: "Remove Photo Location & EXIF",
  category: "security",
  blurb: "Wipe GPS location, camera and date data before you share a photo.",
  keywords: ["exif", "metadata", "gps", "location", "privacy", "remove exif", "strip", "anonymous photo"],
  input: { kind: "files", accept: "image/jpeg,image/png,image/webp", multiple: true, label: "Photos" },
  output: "image",
  async run(items) {
    const out: Item[] = [];
    for (const f of needFiles(items, "photos")) {
      const bmp = await loadBitmap(f.blob);
      const type = f.blob.type === "image/png" ? "image/png" : f.blob.type === "image/webp" ? "image/webp" : "image/jpeg";
      // Re-drawing the pixels on a canvas leaves every metadata block behind.
      out.push(file(await canvasBlob(drawTo(bmp, bmp.width, bmp.height, type === "image/jpeg").canvas, type, 0.95), withExt(`${baseName(f.name)}-clean`, MIME_EXT[type])));
    }
    return out;
  },
};

export const IMAGE_TOOLS = [examPhoto, compress, resize, convert, rotate, social, palette, stripMeta];
