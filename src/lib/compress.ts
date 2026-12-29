// Shared "how small?" options and the encoders behind every compressor.
// Nothing here has a size cap: any target in KB or MB works.
import { zlibSync } from "fflate";
import { canvasBlob, checkAbort, drawTo, formatBytes, makeCanvas, openPdf, pdfLib } from "./helpers";
import type { OptionField, Options, RunContext } from "./types";

/** Upload forms count 1 KB as 1,000 bytes or as 1,024. A top limit uses the smaller count and a bottom limit the larger, so both agree. */
export const atMost = (kb: number) => Math.floor(kb * 1000);
export const atLeast = (kb: number, top = Infinity) => Math.min(Math.ceil(kb * 1024), Math.max(kb * 1000, atMost(top) * 0.98));
export type Goal = { min: number; max: number } | null;

export const sizeFields = (def: { mode?: string; quality?: number; max?: number; min?: number; percent?: number; qualityLabel?: string } = {}): OptionField[] => [
  {
    key: "mode", label: "Compress by", type: "select", default: def.mode ?? "quality",
    choices: [{ value: "quality", label: def.qualityLabel ?? "Quality" }, { value: "kb", label: "Under a size" }, { value: "range", label: "Between two sizes" }, { value: "percent", label: "Percent smaller" }],
  },
  { key: "quality", label: "Quality", type: "range", min: 5, max: 100, default: def.quality ?? 72, suffix: "%", when: ["mode", "quality"] },
  { key: "kb", label: "Maximum size", type: "size", default: def.max ?? 100, when: ["mode", "kb"] },
  { key: "minKb", label: "At least", type: "size", default: def.min ?? 20, picks: [5, 10, 20, 50, 100, 500, 1000], when: ["mode", "range"] },
  { key: "maxKb", label: "At most", type: "size", default: def.max ?? 50, picks: [20, 50, 100, 200, 300, 1000, 5000], when: ["mode", "range"] },
  { key: "percent", label: "Make it smaller by", type: "range", min: 5, max: 98, default: def.percent ?? 60, suffix: "%", when: ["mode", "percent"] },
];

/** Byte range the user asked for, or null for plain quality mode. */
export function goalOf(o: Options, size: number): Goal {
  if (o.mode === "kb") return { min: 0, max: atMost(Number(o.kb)) };
  if (o.mode === "range") {
    const [min, max] = [atLeast(Number(o.minKb), Number(o.maxKb)), atMost(Number(o.maxKb))];
    if (Number(o.minKb) >= Number(o.maxKb)) throw new Error("“At least” must be smaller than “At most”.");
    return { min, max };
  }
  if (o.mode === "percent") return { min: 0, max: Math.max(400, size * (1 - Number(o.percent) / 100)) };
  return null;
}

/* ---------- images ---------- */

/** 8-bit palette PNG (like pngquant): keeps transparency, usually 60-80% smaller. */
export function encodePng8(canvas: HTMLCanvasElement, colors = 256): Blob {
  const { width: w, height: h } = canvas;
  const px = canvas.getContext("2d")!.getImageData(0, 0, w, h).data;
  colors = Math.max(2, Math.min(256, colors));
  // Histogram on 5-5-5-4 bits, then median cut.
  const hist = new Map<number, [number, number, number, number, number]>();
  for (let i = 0; i < px.length; i += 4) {
    const a = px[i + 3];
    const k = a < 8 ? 0 : ((px[i] >> 3) << 14) | ((px[i + 1] >> 3) << 9) | ((px[i + 2] >> 3) << 4) | (a >> 4);
    const e = hist.get(k);
    if (e) (e[0] += px[i]), (e[1] += px[i + 1]), (e[2] += px[i + 2]), (e[3] += a), e[4]++;
    else hist.set(k, [px[i], px[i + 1], px[i + 2], a, 1]);
  }
  type P = { c: number[]; n: number; k: number };
  const pts: P[] = [...hist].map(([k, e]) => ({ k, n: e[4], c: [e[0] / e[4], e[1] / e[4], e[2] / e[4], e[3] / e[4]] }));
  const boxes: P[][] = [pts];
  const spread = (b: P[]) => {
    let best = 0, ch = 0;
    for (let c = 0; c < 4; c++) {
      let lo = 255, hi = 0;
      for (const p of b) (lo = Math.min(lo, p.c[c])), (hi = Math.max(hi, p.c[c]));
      const s = (hi - lo) * [0.9, 1.2, 0.7, 1.2][c];
      if (s > best) (best = s), (ch = c);
    }
    return { best, ch };
  };
  const score = new Map<P[], { best: number; ch: number; w: number }>();
  const rate = (b: P[]) => {
    const s = spread(b);
    score.set(b, { ...s, w: s.best * Math.cbrt(b.reduce((a, p) => a + p.n, 0)) });
  };
  rate(pts);
  while (boxes.length < colors) {
    let bi = -1, bw = 0;
    boxes.forEach((b, i) => b.length > 1 && score.get(b)!.w > bw && ((bw = score.get(b)!.w), (bi = i)));
    if (bi < 0) break;
    const b = boxes[bi];
    const ch = score.get(b)!.ch;
    b.sort((x, y) => x.c[ch] - y.c[ch]);
    const half = b.reduce((a, p) => a + p.n, 0) / 2;
    let acc = 0, cut = 0;
    while (cut < b.length - 1 && acc < half) acc += b[cut++].n;
    cut = Math.max(1, cut);
    const [l, r] = [b.slice(0, cut), b.slice(cut)];
    boxes.splice(bi, 1, l, r);
    rate(l);
    rate(r);
  }
  const pal = boxes.map((b) => {
    const n = b.reduce((a, p) => a + p.n, 0);
    return [0, 1, 2, 3].map((c) => Math.round(b.reduce((a, p) => a + p.c[c] * p.n, 0) / n));
  });
  const idx = new Map<number, number>();
  boxes.forEach((b, i) => b.forEach((p) => idx.set(p.k, i)));
  const raw = new Uint8Array((w + 1) * h);
  for (let y = 0, i = 0, o = 0; y < h; y++) {
    raw[o++] = 0;
    for (let x = 0; x < w; x++, i += 4) {
      const a = px[i + 3];
      raw[o++] = idx.get(a < 8 ? 0 : ((px[i] >> 3) << 14) | ((px[i + 1] >> 3) << 9) | ((px[i + 2] >> 3) << 4) | (a >> 4))!;
    }
  }
  const crcT = crcTable();
  const chunk = (type: string, data: Uint8Array) => {
    const out = new Uint8Array(12 + data.length);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, data.length);
    for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
    out.set(data, 8);
    let c = 0xffffffff;
    for (let i = 4; i < 8 + data.length; i++) c = crcT[(c ^ out[i]) & 255] ^ (c >>> 8);
    dv.setUint32(8 + data.length, (c ^ 0xffffffff) >>> 0);
    return out;
  };
  const ihdr = new Uint8Array(13);
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, w);
  dv.setUint32(4, h);
  ihdr.set([8, 3, 0, 0, 0], 8);
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("PLTE", new Uint8Array(pal.flatMap((p) => p.slice(0, 3)))), chunk("tRNS", new Uint8Array(pal.map((p) => p[3]))), chunk("IDAT", zlibSync(raw, { level: 9 })), chunk("IEND", new Uint8Array(0))];
  return new Blob(parts as BlobPart[], { type: "image/png" });
}
let crcCache: Uint32Array | null = null;
function crcTable() {
  if (crcCache) return crcCache;
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return (crcCache = t);
}

/** Encode at a 0-1 quality in any supported format. */
export async function encodeImage(canvas: HTMLCanvasElement, type: string, q: number): Promise<Blob> {
  if (type === "image/png") return q >= 0.995 ? canvasBlob(canvas, "image/png") : encodePng8(canvas, Math.round(4 + 252 * Math.pow(q, 1.4)));
  const b = await canvasBlob(canvas, type, q);
  if (b.type !== type) throw new Error("Your browser can't save this format. Pick JPG or WebP.");
  return b;
}

/** Add harmless comment segments so a JPEG reaches a minimum size (forms sometimes demand one). */
async function padJpeg(b: Blob, min: number): Promise<Blob> {
  const src = new Uint8Array(await b.arrayBuffer());
  const parts: BlobPart[] = [src.slice(0, 2)];
  let need = Math.ceil(min) - src.length + 64;
  while (need > 0) {
    const n = Math.min(65000, Math.max(8, need));
    const seg = new Uint8Array(n + 2);
    seg.set([0xff, 0xfe, n >> 8, n & 255]);
    parts.push(seg);
    need -= n + 2;
  }
  parts.push(src.slice(2));
  return new Blob(parts, { type: b.type });
}

/** Best-looking encode that lands inside the goal. Shrinks the picture only when quality alone isn't enough. */
export async function fitImage(canvas: HTMLCanvasElement, type: string, goal: NonNullable<Goal>, signal?: AbortSignal): Promise<Blob> {
  const { min, max } = goal;
  const floor = type === "image/png" ? 0.1 : 0.42;
  let c = canvas;
  for (let round = 0; round < 24; round++) {
    signal && checkAbort(signal);
    const top = await encodeImage(c, type, 0.98);
    if (top.size <= max) {
      if (top.size >= min) return top;
      const full = await encodeImage(c, type, 1);
      if (full.size >= min && full.size <= max) return full;
      return type === "image/jpeg" && min ? padJpeg(full.size <= max ? full : top, min) : top;
    }
    const low = await encodeImage(c, type, floor);
    if (low.size <= max) {
      let lo = floor, hi = 0.98, best = low;
      for (let i = 0; i < 8; i++) {
        const q = (lo + hi) / 2;
        const b = await encodeImage(c, type, q);
        if (b.size <= max) (best = b), (lo = q);
        else hi = q;
      }
      return best.size < min && type === "image/jpeg" ? padJpeg(best, min) : best;
    }
    if (c.width <= 16 || c.height <= 16) break;
    const k = Math.max(0.35, Math.min(0.9, Math.sqrt(max / low.size) * 0.98));
    c = drawTo(c, Math.max(8, c.width * k), Math.max(8, c.height * k), type === "image/jpeg").canvas;
  }
  throw new Error(`${formatBytes(max)} is too small for a picture. Try a slightly bigger size.`);
}

/* ---------- PDF ---------- */

type Level = { px: number; q: number };

/** Re-encode the pictures inside a PDF and leave text, links and vectors untouched. */
export async function recompressPdf(bytes: Uint8Array, { px, q }: Level, gray: boolean, ctx?: RunContext): Promise<Uint8Array> {
  const L = await pdfLib();
  const doc = await L.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
  const N = L.PDFName.of;
  const objs = doc.context.enumerateIndirectObjects().filter(([, o]) => o instanceof L.PDFRawStream && o.dict.get(N("Subtype")) === N("Image"));
  let done = 0;
  for (const [ref, obj] of objs) {
    ctx && checkAbort(ctx.signal);
    ctx?.progress(0.1 + (0.8 * done++) / objs.length, `Shrinking picture ${done} of ${objs.length}`);
    const s = obj as import("pdf-lib").PDFRawStream;
    const d = s.dict;
    const num = (k: string) => (d.lookup(N(k)) as { asNumber?: () => number } | undefined)?.asNumber?.() ?? 0;
    const [w, h] = [num("Width"), num("Height")];
    if (w * h < 5000 || d.has(N("ImageMask")) || d.has(N("Decode"))) continue;
    const fl = d.lookup(N("Filter"));
    const chain = fl instanceof L.PDFArray ? Array.from({ length: fl.size() }, (_, i) => fl.lookup(i)) : [fl];
    const filter = chain.at(-1);
    let contents = s.contents;
    if (chain.length > 1) {
      // Peel wrappers such as ASCII85 so only the picture codec is left.
      const wrap = d.clone(doc.context);
      const pre = L.PDFArray.withContext(doc.context);
      chain.slice(0, -1).forEach((x) => pre.push(x!));
      wrap.set(N("Filter"), pre);
      wrap.delete(N("DecodeParms"));
      try {
        contents = L.decodePDFRawStream(L.PDFRawStream.of(wrap, s.contents)).decode();
      } catch {
        continue;
      }
    }
    const cs = d.lookup(N("ColorSpace"));
    let comps = cs === N("DeviceRGB") ? 3 : cs === N("DeviceGray") ? 1 : 0;
    if (cs instanceof L.PDFArray && cs.lookup(0) === N("ICCBased")) comps = ((cs.lookup(1) as unknown as { dict: typeof d }).dict.lookup(N("N")) as unknown as { asNumber: () => number }).asNumber();
    if (cs instanceof L.PDFArray && cs.lookup(0) === N("CalRGB")) comps = 3;
    if (comps !== 1 && comps !== 3) continue;
    let bmp: ImageBitmap | HTMLCanvasElement;
    try {
      if (filter === N("DCTDecode")) bmp = await createImageBitmap(new Blob([contents as BlobPart], { type: "image/jpeg" }));
      else if (filter === N("FlateDecode") && num("BitsPerComponent") === 8) {
        const { unzlibSync } = await import("fflate");
        let raw = unzlibSync(contents);
        const dp = d.lookup(N("DecodeParms"));
        const parms = dp instanceof L.PDFArray ? dp.lookup(dp.size() - 1) : dp;
        const pred = parms instanceof L.PDFDict ? ((parms.lookup(N("Predictor")) as { asNumber?: () => number })?.asNumber?.() ?? 1) : 1;
        if (pred >= 10) raw = unfilter(raw, w * comps, h, comps);
        else if (pred > 1) continue;
        const m = makeCanvas(w, h);
        const id = m.ctx.createImageData(w, h);
        for (let i = 0, j = 0; i < id.data.length; i += 4, j += comps) {
          id.data[i] = raw[j];
          id.data[i + 1] = raw[j + (comps === 3 ? 1 : 0)];
          id.data[i + 2] = raw[j + (comps === 3 ? 2 : 0)];
          id.data[i + 3] = 255;
        }
        m.ctx.putImageData(id, 0, 0);
        bmp = m.canvas;
      } else continue;
    } catch {
      continue;
    }
    const k = Math.min(1, px / Math.max(w, h));
    const { canvas, ctx: c } = drawTo(bmp, w * k, h * k, true);
    if (gray) toGray(c, canvas);
    const jpg = new Uint8Array(await (await canvasBlob(canvas, "image/jpeg", q)).arrayBuffer());
    if (jpg.length >= s.contents.length && !gray) continue;
    const nd = d.clone(doc.context);
    nd.set(N("Width"), L.PDFNumber.of(canvas.width));
    nd.set(N("Height"), L.PDFNumber.of(canvas.height));
    nd.set(N("ColorSpace"), N("DeviceRGB"));
    nd.set(N("BitsPerComponent"), L.PDFNumber.of(8));
    nd.set(N("Filter"), N("DCTDecode"));
    nd.delete(N("DecodeParms"));
    nd.set(N("Length"), L.PDFNumber.of(jpg.length));
    doc.context.assign(ref, L.PDFRawStream.of(nd, jpg));
  }
  return doc.save({ useObjectStreams: true });
}

function unfilter(raw: Uint8Array, row: number, h: number, bpp: number) {
  const out = new Uint8Array(row * h);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const v = raw[y * (row + 1) + 1 + x];
      const a = x >= bpp ? out[y * row + x - bpp] : 0;
      const b = y ? out[(y - 1) * row + x] : 0;
      const c = x >= bpp && y ? out[(y - 1) * row + x - bpp] : 0;
      let p = 0;
      if (f === 1) p = a;
      else if (f === 2) p = b;
      else if (f === 3) p = (a + b) >> 1;
      else if (f === 4) {
        const e = a + b - c, pa = Math.abs(e - a), pb = Math.abs(e - b), pc = Math.abs(e - c);
        p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[y * row + x] = v + p;
    }
  }
  return out;
}

function toGray(c: CanvasRenderingContext2D, canvas: HTMLCanvasElement) {
  const id = c.getImageData(0, 0, canvas.width, canvas.height);
  for (let k = 0; k < id.data.length; k += 4) id.data[k] = id.data[k + 1] = id.data[k + 2] = 0.3 * id.data[k] + 0.59 * id.data[k + 1] + 0.11 * id.data[k + 2];
  c.putImageData(id, 0, 0);
}

const lvl = (t: number): { scale: number; q: number } => ({ scale: 0.45 + 1.9 * t, q: 0.28 + 0.6 * t });

/** Turn pages into pictures at the best quality that fits. Last resort, since text stops being selectable. */
async function rasterPdf(blob: Blob, max: number, gray: boolean, ctx: RunContext): Promise<Uint8Array | null> {
  const pdf = await openPdf(blob);
  const { PDFDocument } = await pdfLib();
  const page = async (i: number, t: number) => {
    checkAbort(ctx.signal);
    const p = await pdf.getPage(i);
    const { scale, q } = lvl(t);
    const vp = p.getViewport({ scale });
    const { canvas, ctx: c } = makeCanvas(vp.width, vp.height);
    c.fillStyle = "#fff";
    c.fillRect(0, 0, vp.width, vp.height);
    await p.render({ canvas, canvasContext: c, viewport: vp } as never).promise;
    if (gray) toGray(c, canvas);
    return { b: await canvasBlob(canvas, "image/jpeg", q), base: p.getViewport({ scale: 1 }) };
  };
  // Estimate from a few sample pages first, so long documents don't render many times.
  const n = pdf.numPages;
  const sample = [...new Set([1, Math.ceil(n / 3), Math.ceil((2 * n) / 3), n])];
  let lo = 0, hi = 1;
  for (let i = 0; i < 6; i++) {
    const t = (lo + hi) / 2;
    ctx.progress(0.3 + i * 0.04, "Finding the best quality that fits");
    let sum = 0;
    for (const s of sample) sum += (await page(s, t)).b.size + 600;
    if ((sum / sample.length) * n <= max * 0.97) lo = t;
    else hi = t;
  }
  for (let t = lo, tries = 0; tries < 5; tries++, t = Math.max(0, t * 0.75 - 0.02)) {
    const doc = await PDFDocument.create();
    for (let i = 1; i <= n; i++) {
      ctx.progress(0.55 + (0.4 * i) / n, `Building page ${i} of ${n}`);
      const { b, base } = await page(i, t);
      const jpg = await doc.embedJpg(await b.arrayBuffer());
      doc.addPage([base.width, base.height]).drawImage(jpg, { x: 0, y: 0, width: base.width, height: base.height });
    }
    const out = await doc.save({ useObjectStreams: true });
    if (out.length <= max) return out;
    if (t <= 0) break;
  }
  return null;
}

/** Compress a PDF by quality or to a goal. Tries to keep text selectable first. */
export async function compressPdf(blob: Blob, o: Options, ctx: RunContext): Promise<{ bytes: Uint8Array; flattened: boolean }> {
  blob = await (await import("./pdfsafe")).readyPdf(blob);
  const src = new Uint8Array(await blob.arrayBuffer());
  const gray = !!o.gray;
  const goal = goalOf(o, blob.size);
  if (!goal) {
    const q = Number(o.quality) / 100;
    const out = await recompressPdf(src, { px: 700 + 2000 * q, q: 0.25 + 0.65 * q }, gray, ctx);
    return { bytes: out.length < src.length || gray ? out : src, flattened: false };
  }
  let best: Uint8Array | null = !gray && src.length <= goal.max ? src : null;
  let smallest = src.length;
  if (!best)
    for (const L of [{ px: 2600, q: 0.86 }, { px: 2000, q: 0.78 }, { px: 1600, q: 0.68 }, { px: 1250, q: 0.58 }, { px: 1000, q: 0.5 }, { px: 760, q: 0.42 }]) {
      const out = await recompressPdf(src, L, gray, ctx);
      const same = out.length === smallest;
      smallest = Math.min(smallest, out.length);
      if (out.length <= goal.max) {
        best = out;
        break;
      }
      if (same) break; // no pictures left to shrink
    }
  let flattened = false;
  if (!best && o.flatten !== false) {
    best = await rasterPdf(blob, goal.max, gray, ctx);
    flattened = !!best;
  }
  if (!best)
    throw new Error(`The smallest this PDF can go is about ${formatBytes(smallest)}. ${o.flatten === false ? "Turn on “Allow turning pages into images” to go lower, or" : "Try Black & white, or"} split it first.`);
  if (best.length < goal.min) {
    // Forms with a minimum size: add an unused stream so the file grows without changing a page.
    const { PDFDocument, PDFRawStream, PDFDict, PDFNumber, PDFName } = await pdfLib();
    const doc = await PDFDocument.load(best, { ignoreEncryption: true, updateMetadata: false });
    const pad = crypto.getRandomValues(new Uint8Array(1024));
    const fill = new Uint8Array(Math.ceil(goal.min - best.length + 900));
    for (let i = 0; i < fill.length; i++) fill[i] = pad[i % 1024];
    const dict = PDFDict.withContext(doc.context);
    dict.set(PDFName.of("Length"), PDFNumber.of(fill.length));
    doc.context.register(PDFRawStream.of(dict, fill));
    const out = await doc.save({ useObjectStreams: true });
    if (out.length <= goal.max) best = out;
  }
  return { bytes: best, flattened };
}
