import type { FileItem, Item, TextItem } from "./types";

export const text = (t: string, extra: Partial<TextItem> = {}): TextItem => ({ kind: "text", text: t, ...extra });
export const file = (blob: Blob, name: string): FileItem => ({ kind: "file", blob, name });

export const files = (items: Item[]) => items.filter((i): i is FileItem => i.kind === "file");
export const joinText = (items: Item[]) =>
  items
    .filter((i): i is TextItem => i.kind === "text")
    .map((i) => i.text)
    .join("\n\n");

export function needFiles(items: Item[], what = "a file") {
  const f = files(items);
  if (!f.length) throw new Error(`Add ${what} first.`);
  return f;
}

export function needText(items: Item[]) {
  const t = joinText(items).trim();
  if (!t) throw new Error("Type or paste some text first.");
  return t;
}

export const baseName = (name: string) => name.replace(/\.[^.]+$/, "");
export const withExt = (name: string, ext: string) => `${baseName(name)}.${ext}`;

export function formatBytes(n: number) {
  if (!Number.isFinite(n)) return "–";
  if (n < 1024) return `${n} B`;
  const u = ["KB", "MB", "GB"];
  let i = -1;
  do {
    n /= 1024;
    i++;
  } while (n >= 1024 && i < u.length - 1);
  return `${n.toFixed(n < 10 ? 1 : 0)} ${u[i]}`;
}

export const isImage = (b: Blob, name = "") => b.type.startsWith("image/") || /\.(png|jpe?g|webp|gif|bmp|avif)$/i.test(name);

/* ---------- images ---------- */

/** iPhone photos (HEIC). Most browsers can't open them, so a small decoder does it. */
async function decodeHeic(blob: Blob): Promise<ImageBitmap> {
  const mod = (await import("libheif-js/wasm-bundle")) as unknown as { default?: Heif } & Heif;
  const { HeifDecoder } = mod.default ?? mod;
  const img = new HeifDecoder().decode(new Uint8Array(await blob.arrayBuffer()))[0];
  if (!img) throw new Error("This HEIC photo couldn't be opened. It may be damaged.");
  const w = img.get_width(), h = img.get_height(), data = new ImageData(w, h);
  await new Promise<void>((ok, no) => img.display(data, (d) => (d ? ok() : no(new Error("This HEIC photo couldn't be decoded.")))));
  return createImageBitmap(data);
}
type Heif = { HeifDecoder: new () => { decode(b: Uint8Array): { get_width(): number; get_height(): number; display(d: ImageData, cb: (d: ImageData | null) => void): void }[] } };

export async function loadBitmap(blob: Blob): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, { imageOrientation: "from-image" });
  } catch {
    if (/^ftyp(heic|heix|heim|heis|hevc|mif1|msf1)/.test(await blob.slice(4, 12).text())) return decodeHeic(blob);
    // Some formats (e.g. SVG) need an <img> first.
    const url = URL.createObjectURL(blob);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return await createImageBitmap(img);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

export function makeCanvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingQuality = "high";
  return { canvas: c, ctx };
}

export function canvasBlob(canvas: HTMLCanvasElement, type = "image/png", quality?: number): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Could not encode the image."))), type, quality));
}

export const MIME_EXT: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/avif": "avif" };

/** Draw a bitmap onto a canvas, filling white behind it when the target can't hold transparency. */
export function drawTo(bmp: ImageBitmap | HTMLCanvasElement, w: number, h: number, opaque = false) {
  const { canvas, ctx } = makeCanvas(w, h);
  if (opaque) {
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, w, h);
  }
  ctx.drawImage(bmp, 0, 0, w, h);
  return { canvas, ctx };
}

/* ---------- audio ---------- */

export async function decodeAudio(blob: Blob, sampleRate?: number): Promise<AudioBuffer> {
  const buf = await blob.arrayBuffer();
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ac = sampleRate ? new Ctx({ sampleRate }) : new Ctx();
  try {
    return await ac.decodeAudioData(buf);
  } catch {
    throw new Error("This audio format can't be decoded by your browser. Try MP3, WAV, M4A or OGG.");
  } finally {
    ac.close();
  }
}

/** Mono Float32 at the target rate (used by speech-to-text). */
export async function audioToMono(blob: Blob, rate = 16000): Promise<Float32Array> {
  const decoded = await decodeAudio(blob);
  const length = Math.ceil(decoded.duration * rate);
  const off = new OfflineAudioContext(1, length, rate);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  const out = await off.startRendering();
  return out.getChannelData(0);
}

export function encodeWav(buffer: AudioBuffer, from = 0, to = buffer.length): Blob {
  const ch = buffer.numberOfChannels;
  const len = Math.max(0, to - from);
  const bytes = 44 + len * ch * 2;
  const view = new DataView(new ArrayBuffer(bytes));
  const w = (o: number, s: string) => [...s].forEach((c, i) => view.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF");
  view.setUint32(4, bytes - 8, true);
  w(8, "WAVE");
  w(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, ch, true);
  view.setUint32(24, buffer.sampleRate, true);
  view.setUint32(28, buffer.sampleRate * ch * 2, true);
  view.setUint16(32, ch * 2, true);
  view.setUint16(34, 16, true);
  w(36, "data");
  view.setUint32(40, len * ch * 2, true);
  const data = Array.from({ length: ch }, (_, c) => buffer.getChannelData(c));
  let o = 44;
  for (let i = from; i < to; i++) {
    for (let c = 0; c < ch; c++) {
      const s = Math.max(-1, Math.min(1, data[c][i]));
      view.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true);
      o += 2;
    }
  }
  return new Blob([view], { type: "audio/wav" });
}

/* ---------- PDF ---------- */

type PdfJs = typeof import("pdfjs-dist");
let pdfjsPromise: Promise<PdfJs> | null = null;
export function pdfjs() {
  pdfjsPromise ??= import("pdfjs-dist").then((m) => {
    m.GlobalWorkerOptions.workerSrc = "/vendor/pdf/pdf.worker.min.mjs?v=4";
    return m;
  });
  return pdfjsPromise;
}

export async function openPdf(blob: Blob) {
  const lib = await pdfjs();
  return lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
}

export async function pdfLib() {
  return import("pdf-lib");
}

/** Parse "1-3, 5, 8-" into zero-based page indexes. */
export function parseRanges(spec: string, total: number): number[] {
  const out: number[] = [];
  const s = spec.trim();
  if (!s || s.toLowerCase() === "all") return Array.from({ length: total }, (_, i) => i);
  for (const part of s.split(/[,\s]+/).filter(Boolean)) {
    const m = part.match(/^(\d*)\s*-\s*(\d*)$/);
    if (m) {
      const a = m[1] ? +m[1] : 1;
      const b = m[2] ? +m[2] : total;
      for (let p = a; p <= b; p++) if (p >= 1 && p <= total) out.push(p - 1);
    } else if (/^\d+$/.test(part)) {
      const p = +part;
      if (p >= 1 && p <= total) out.push(p - 1);
    } else throw new Error(`"${part}" is not a page range. Use something like 1-3, 5.`);
  }
  if (!out.length) throw new Error(`No pages match "${spec}". This PDF has ${total} pages.`);
  return out;
}

/* ---------- OCR ---------- */

type TessWorker = import("tesseract.js").Worker;
let tessPromise: Promise<TessWorker> | null = null;
let tessProgress: ((p: number, s: string) => void) | null = null;
export function ocrWorker(onProgress?: (p: number, s: string) => void) {
  tessProgress = onProgress ?? null;
  tessPromise ??= import("tesseract.js").then(({ createWorker }) =>
    createWorker("eng", 1, {
      workerPath: "/vendor/tess/worker.min.js?v=4",
      corePath: "/vendor/tess/core",
      langPath: "/vendor/tess/lang",
      gzip: true,
      logger: (m) => tessProgress?.(m.progress, m.status === "recognizing text" ? "Reading text" : "Loading OCR engine"),
    }),
  );
  return tessPromise;
}

/* ---------- misc ---------- */

export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function checkAbort(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
}
