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
  // 1 KB is 1,000 bytes here, as on upload forms, so sizes and limits always agree.
  if (n < 1000) return `${n} B`;
  const u = ["KB", "MB", "GB"];
  let i = -1;
  do {
    n /= 1000;
    i++;
  } while (n >= 999.5 && i < u.length - 1);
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

/** Files an automation is working on. Pictures opened from them are let go as soon as the step is over, so 100 big photos fit in memory. */
const held = new Map<Blob, ImageBitmap[]>();
export const holdBitmaps = (blobs: Blob[]) => {
  for (const b of blobs) held.set(b, held.get(b) ?? []);
  return () => {
    for (const b of blobs) {
      held.get(b)?.forEach((x) => x.close());
      held.delete(b);
    }
  };
};

export async function loadBitmap(blob: Blob): Promise<ImageBitmap> {
  const bmp = await openBitmap(blob);
  held.get(blob)?.push(bmp);
  return bmp;
}

async function openBitmap(blob: Blob): Promise<ImageBitmap> {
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
    } catch {
      throw new Error("This picture can't be opened. It may be damaged, or not a picture at all.");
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
    // Not a kind this browser knows: let the video engine turn it into plain sound first.
    try {
      const { runFF } = await import("./ffmpeg"), wav = await runFF([{ name: (blob as File).name || "sound", data: blob }], ["-i", "{in0}", "-vn", "-c:a", "pcm_s16le", "{out}"], "x.wav"), again = new Ctx(sampleRate ? { sampleRate } : undefined);
      return await again.decodeAudioData(new Uint8Array(wav).buffer).finally(() => void again.close());
    } catch (e) {
      throw /no sound|damaged/.test((e as Error).message) ? e : new Error("This sound can't be opened. It may be damaged, or not a sound file at all.");
    }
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

/** Opens a PDF for reading, unlocking or mending it first when that is needed. */
export async function openPdf(blob: Blob) {
  return openPdfAsIs(await (await import("./pdfsafe")).readyPdf(blob));
}
export async function openPdfAsIs(blob: Blob) {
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

/** Some programs save a vowel sign apart from its letter. */
export const joinMarks = (t: string) => t.replace(/(\p{L}\p{M}*) (?=\p{M})/gu, "$1");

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

/** A text file as text, whichever way it was saved: UTF-8, UTF-16 (Excel, Notepad) or the older Windows alphabet. */
export async function readText(blob: Blob): Promise<string> {
  const b = new Uint8Array(await blob.arrayBuffer());
  const wide = b[0] === 0xff && b[1] === 0xfe ? "utf-16le" : b[0] === 0xfe && b[1] === 0xff ? "utf-16be" : b.length > 3 && b[1] === 0 && b[3] === 0 && b[0] && b[2] ? "utf-16le" : "";
  if (wide) return new TextDecoder(wide).decode(b);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(b);
  } catch {
    return new TextDecoder("windows-1252").decode(b);
  }
}


export const announceSaved = (blob: Blob, name: string) => window.dispatchEvent(new CustomEvent("kit:saved", { detail: { blob, name } }));

export function downloadBlob(blob: Blob, name: string, quiet = false) {
  // Excel only shows Hindi, Tamil or ₹ in a CSV when the file starts with this mark.
  if (/\.csv$/i.test(name) && !(blob as Blob & { marked?: boolean }).marked)
    return void readText(blob).then((t) => downloadBlob(Object.assign(/[^\x00-\x7f]/.test(t) && t[0] !== "\ufeff" ? new Blob(["\ufeff", blob], { type: "text/csv" }) : blob, { marked: true }), name, quiet));
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  if (!quiet) announceSaved(blob, name);
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function checkAbort(signal: AbortSignal) {
  if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
}

/* ---------- dates ---------- */

/** A day on the visitor's own calendar, at midnight. “2007-06-15” read by the browser means midnight in London, which is a day out in half the world. */
export function calendarDay(v: unknown): Date {
  const s = String(v ?? "").trim(), iso = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(s), dmy = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/.exec(s);
  const [y, m, d] = iso ? [+iso[1], +iso[2], +iso[3]] : dmy ? [+dmy[3], +dmy[2], +dmy[1]] : [0, 0, 0];
  if (y) return new Date(y, m - 1, d).getMonth() === m - 1 ? new Date(y, m - 1, d) : new Date(NaN);
  const t = !s || s.toLowerCase() === "today" ? new Date() : new Date(s);
  return new Date(t.getFullYear(), t.getMonth(), t.getDate());
}
/** 2026-12-29 for that day here, not in London. */
export const isoDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
