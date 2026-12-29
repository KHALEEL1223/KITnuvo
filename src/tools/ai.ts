import { rgbaToBlob, runAI } from "@/lib/ai";
import { audioToMono, baseName, canvasBlob, checkAbort, drawTo, file, loadBitmap, makeCanvas, needFiles, needText, ocrWorker, text, withExt } from "@/lib/helpers";
import { chunkWords, keywords, sentences, textRank } from "@/lib/nlp";
import type { Item, RunContext, Tool } from "@/lib/types";

const IMAGES = "image/png,image/jpeg,image/webp,image/bmp,image/gif";

/* ---------- OCR pre-processing ---------- */

/** Greyscale + contrast stretch + adaptive threshold (Bradley). Makes phone photos of notes far easier to read. */
async function cleanForOcr(blob: Blob, maxSide = 2200, binarize = true) {
  const bmp = await loadBitmap(blob);
  const s = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const { canvas, ctx } = drawTo(bmp, bmp.width * s, bmp.height * s, true);
  const { width: w, height: h } = canvas;
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const g = new Float32Array(w * h);
  let lo = 255,
    hi = 0;
  for (let i = 0; i < w * h; i++) {
    const v = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    g[i] = v;
    if (v < lo) lo = v;
    if (v > hi) hi = v;
  }
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < g.length; i++) g[i] = ((g[i] - lo) / span) * 255;
  const ink = new Uint8Array(w * h); // 1 = ink
  if (binarize) {
    const integral = new Float64Array((w + 1) * (h + 1));
    for (let y = 0; y < h; y++) {
      let row = 0;
      for (let x = 0; x < w; x++) {
        row += g[y * w + x];
        integral[(y + 1) * (w + 1) + x + 1] = integral[y * (w + 1) + x + 1] + row;
      }
    }
    const r = Math.max(8, Math.round(Math.max(w, h) / 40));
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const x0 = Math.max(0, x - r),
          x1 = Math.min(w - 1, x + r),
          y0 = Math.max(0, y - r),
          y1 = Math.min(h - 1, y + r);
        const area = (x1 - x0 + 1) * (y1 - y0 + 1);
        const sum = integral[(y1 + 1) * (w + 1) + x1 + 1] - integral[y0 * (w + 1) + x1 + 1] - integral[(y1 + 1) * (w + 1) + x0] + integral[y0 * (w + 1) + x0];
        ink[y * w + x] = g[y * w + x] * area < sum * 0.85 ? 1 : 0;
      }
  }
  for (let i = 0; i < w * h; i++) {
    const v = binarize ? (ink[i] ? 0 : 255) : g[i];
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v;
    d[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  return { canvas, ink, w, h };
}

/** Find text lines with a horizontal ink profile. */
function findLines(ink: Uint8Array, w: number, h: number) {
  const rows = new Float32Array(h);
  for (let y = 0; y < h; y++) {
    let c = 0;
    for (let x = 0; x < w; x++) c += ink[y * w + x];
    rows[y] = c / w;
  }
  // Smooth to bridge gaps inside a line.
  const k = Math.max(2, Math.round(h / 300));
  const sm = rows.map((_, y) => {
    let s = 0,
      n = 0;
    for (let j = y - k; j <= y + k; j++) if (j >= 0 && j < h) (s += rows[j]), n++;
    return s / n;
  });
  const mean = sm.reduce((a, b) => a + b, 0) / h;
  const thr = Math.max(0.004, mean * 0.35);
  const bands: [number, number][] = [];
  let start = -1;
  for (let y = 0; y < h; y++) {
    if (sm[y] > thr && start < 0) start = y;
    if ((sm[y] <= thr || y === h - 1) && start >= 0) {
      if (y - start > Math.max(8, h / 150)) bands.push([start, y]);
      start = -1;
    }
  }
  // Merge bands separated by tiny gaps (descenders, dots on i).
  const merged: [number, number][] = [];
  const heights = bands.map(([a, b]) => b - a).sort((a, b) => a - b);
  const typical = heights[Math.floor(heights.length / 2)] ?? 20;
  for (const b of bands) {
    const last = merged[merged.length - 1];
    if (last && b[0] - last[1] < typical * 0.25) last[1] = b[1];
    else merged.push([...b]);
  }
  return merged
    .filter(([a, b]) => b - a > typical * 0.35)
    .map(([a, b]) => {
      let x0 = w,
        x1 = 0;
      for (let y = a; y < b; y++)
        for (let x = 0; x < w; x++)
          if (ink[y * w + x]) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
          }
      const pad = Math.round((b - a) * 0.25);
      return { x: Math.max(0, x0 - pad), y: Math.max(0, a - pad), w: Math.min(w, x1 + pad) - Math.max(0, x0 - pad), h: Math.min(h, b + pad) - Math.max(0, a - pad) };
    })
    .filter((r) => r.w > 10 && r.h > 6);
}

export async function tesseractRead(canvas: HTMLCanvasElement, ctx: RunContext) {
  const worker = await ocrWorker((p, s) => ctx.progress(p, s));
  checkAbort(ctx.signal);
  type Page = Awaited<ReturnType<typeof worker.recognize>>["data"];
  // Specks at the edge of the paper come out as lone, doubtful letters.
  const words = (d: Page) => (d.blocks ?? []).map((b) => b.paragraphs.map((p) => p.lines.map((l) => l.words.filter((w) => w.confidence > 60 || /[\p{L}\p{N}]{2}/u.test(w.text) || (w.confidence > 35 && /[aI&\d]/.test(w.text) && w !== l.words.at(-1))).map((w) => w.text).join(" ")).filter(Boolean).join("\n")).filter(Boolean).join("\n\n")).filter(Boolean).join("\n\n").trim();
  const read = async (c: HTMLCanvasElement) => { const { data } = await worker.recognize(c, {}, { blocks: true, text: true }); return { text: words(data), confidence: data.confidence }; };
  let best = await read(canvas);
  // Sideways or upside down: turn the picture until the words make sense.
  for (const deg of [180, 90, 270]) {
    if (best.confidence > 62 && best.text) break;
    checkAbort(ctx.signal);
    const side = deg % 180 !== 0, { canvas: c, ctx: x } = makeCanvas(side ? canvas.height : canvas.width, side ? canvas.width : canvas.height);
    x.translate(c.width / 2, c.height / 2);
    x.rotate((deg * Math.PI) / 180);
    x.drawImage(canvas, -canvas.width / 2, -canvas.height / 2);
    const next = await read(c);
    if (next.text && next.confidence > best.confidence + 12) best = next;
  }
  return best;
}

/* ---------- tools ---------- */

const handwriting: Tool = {
  id: "handwriting-ocr",
  name: "Handwritten Notes to Text",
  category: "ai",
  blurb: "Turn photos of handwritten notes into editable text with an on-device AI model.",
  keywords: ["handwriting", "handwritten", "notes", "ocr", "scan", "photo to text", "read", "notebook", "digitize", "transcribe image"],
  input: { kind: "files", accept: IMAGES, multiple: true, label: "Photos of handwritten notes", camera: true },
  output: "text",
  badge: "star",
  ai: { model: "TrOCR handwriting", size: "≈ 60 MB" },
  options: [
    {
      key: "mode",
      label: "Engine",
      type: "select",
      default: "ai",
      choices: [
        { value: "ai", label: "AI handwriting model (best)" },
        { value: "fast", label: "Classic OCR (fast, neat writing)" },
      ],
    },
    { key: "clean", label: "Clean up photo (shadows, lined paper)", type: "toggle", default: true },
  ],
  async run(items, o, ctx) {
    const imgs = needFiles(items, "a photo of your notes");
    const pages: string[] = [];
    for (let i = 0; i < imgs.length; i++) {
      ctx.progress(0.02, `Cleaning page ${i + 1}`);
      const { canvas, ink, w, h } = await cleanForOcr(imgs[i].blob, 1800, true);
      checkAbort(ctx.signal);
      if (o.mode === "fast") {
        const src = o.clean ? canvas : (await cleanForOcr(imgs[i].blob, 1800, false)).canvas;
        pages.push((await tesseractRead(src, ctx)).text);
        continue;
      }
      const lines = findLines(ink, w, h);
      if (!lines.length) throw new Error("No writing found. Try a sharper, well-lit photo taken from straight above.");
      const source = o.clean ? canvas : (await cleanForOcr(imgs[i].blob, 1800, false)).canvas;
      const blobs: Blob[] = [];
      for (const r of lines) {
        const { canvas: c, ctx: cx } = makeCanvas(r.w, r.h);
        cx.drawImage(source, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
        blobs.push(await canvasBlob(c));
      }
      const res = await runAI<{ lines: string[] }>("handwriting", { lines: blobs }, ctx);
      pages.push(res.lines.filter(Boolean).join("\n"));
    }
    const out = pages.join("\n\n— page break —\n\n").trim();
    if (!out) throw new Error("Couldn't read any words. Try the other engine or a clearer photo.");
    return [text(out, { name: `${baseName(imgs[0].name)}-notes.txt` })];
  },
};

const imageOcr: Tool = {
  id: "image-to-text",
  name: "Image to Text (OCR)",
  category: "ai",
  blurb: "Extract printed text from screenshots, scans and photos.",
  keywords: ["ocr", "extract text", "screenshot", "scan", "copy text from image", "picture to text", "read text"],
  input: { kind: "files", accept: IMAGES, multiple: true, label: "Images with text", camera: true },
  output: "text",
  options: [{ key: "clean", label: "Clean up photo first", type: "toggle", default: false, hint: "Helps with photos of paper; skip for screenshots." }],
  async run(items, o, ctx) {
    const imgs = needFiles(items, "an image");
    const out: string[] = [];
    let conf = 0;
    for (const f of imgs) {
      const { canvas } = await cleanForOcr(f.blob, 2600, !!o.clean);
      let r = await tesseractRead(canvas, ctx);
      if (r.confidence < 72 && !o.clean) {
        // Probably a photo of paper: lift the shadows off and read it again.
        const again = await tesseractRead((await cleanForOcr(f.blob, 2600, true)).canvas, ctx);
        if (again.confidence > r.confidence) r = again;
      }
      out.push(r.text);
      conf += r.confidence;
    }
    const t = out.join("\n\n").trim();
    if (!t) throw new Error("No text found in this image.");
    if (conf / imgs.length < 45) throw new Error("The words couldn't be read well enough to be useful. Kitnuvo reads printed English here, not Hindi or Tamil yet. If it is English, try a sharper, brighter photo, or switch on “Clean up photo first”.");
    return [
      text(t, {
        name: `${baseName(imgs[0].name)}.txt`,
        view: { type: "stats", stats: [{ label: "Words", value: String(t.split(/\s+/).length) }, { label: "Confidence", value: `${Math.round(conf / imgs.length)}%` }] },
      }),
    ];
  },
};

const removeBg: Tool = {
  id: "remove-background",
  name: "Background Remover",
  category: "ai",
  blurb: "Cut out people, products and pets in one click. Transparent PNG out.",
  keywords: ["remove background", "background", "cutout", "cut out", "transparent", "bg remover", "erase background", "isolate"],
  input: { kind: "files", accept: IMAGES, multiple: true, label: "Photos" },
  output: "image",
  badge: "ai",
  ai: { model: "ormbg", size: "≈ 44 MB" },
  options: [
    {
      key: "bg",
      label: "New background",
      type: "select",
      default: "transparent",
      choices: [
        { value: "transparent", label: "Transparent" },
        { value: "#ffffff", label: "White" },
        { value: "#000000", label: "Black" },
        { value: "#e8f0ff", label: "Soft blue (ID photo)" },
      ],
    },
    { key: "portrait", label: "Portrait mode (people only, faster)", type: "toggle", default: false },
  ],
  async run(items, o, ctx) {
    const imgs = needFiles(items, "a photo");
    const out: Item[] = [];
    for (const f of imgs) {
      // Keep input to a sensible size for speed.
      const bmp = await loadBitmap(f.blob);
      const s = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
      const src = s < 1 ? await canvasBlob(drawTo(bmp, bmp.width * s, bmp.height * s).canvas) : f.blob;
      const r = await runAI<{ data: Uint8ClampedArray; width: number; height: number }>("removebg", { blob: src, portrait: !!o.portrait }, ctx);
      let blob = await rgbaToBlob(r);
      if (o.bg !== "transparent") {
        const cut = await loadBitmap(blob);
        const { canvas, ctx: c } = makeCanvas(cut.width, cut.height);
        c.fillStyle = String(o.bg);
        c.fillRect(0, 0, cut.width, cut.height);
        c.drawImage(cut, 0, 0);
        blob = await canvasBlob(canvas, "image/png");
      }
      out.push(file(blob, `${baseName(f.name)}-cutout.png`));
    }
    return out;
  },
};

const summarize: Tool = {
  id: "summarize",
  name: "AI Summarizer",
  category: "ai",
  blurb: "Shrink long notes, articles and chapters into key points.",
  keywords: ["summarize", "summarise", "summary", "shorten", "tldr", "key points", "condense", "notes", "brief"],
  input: { kind: "text", placeholder: "Paste an article, chapter or your notes…" },
  output: "text",
  badge: "ai",
  options: [
    {
      key: "mode",
      label: "Method",
      type: "select",
      default: "quick",
      choices: [
        { value: "quick", label: "Quick key points (instant)" },
        { value: "ai", label: "AI rewrite (deeper, ≈ 300 MB once)" },
      ],
    },
    {
      key: "length",
      label: "Length",
      type: "select",
      default: "medium",
      choices: [
        { value: "short", label: "Short" },
        { value: "medium", label: "Medium" },
        { value: "long", label: "Long" },
      ],
    },
  ],
  async run(items, o, ctx) {
    const t = needText(items);
    const n = sentences(t).length;
    if (n < 3) return [text(t, { name: "summary.txt", view: { type: "stats", stats: [{ label: "Note", value: "Already short, kept as is" }] } })];
    const ratio = o.length === "short" ? 0.15 : o.length === "long" ? 0.4 : 0.25;
    const kw = keywords(t, 6).map((k) => k.word);
    let summary: string;
    if (o.mode === "ai") {
      const r = await runAI<{ text: string }>("summarize", { chunks: chunkWords(t, 550), maxTokens: o.length === "short" ? 70 : o.length === "long" ? 200 : 130 }, ctx);
      summary = r.text;
    } else {
      summary = textRank(t, Math.max(2, Math.round(n * ratio)))
        .map((s) => `• ${s}`)
        .join("\n");
    }
    const before = t.split(/\s+/).length;
    const after = summary.split(/\s+/).length;
    return [
      text(summary, {
        name: "summary.txt",
        view: {
          type: "stats",
          stats: [
            { label: "Words", value: `${before} → ${after}` },
            { label: "Saved", value: `${Math.max(0, Math.round((1 - after / before) * 100))}%` },
            { label: "Topics", value: kw.slice(0, 4).join(", ") },
          ],
        },
      }),
    ];
  },
};

const stt: Tool = {
  id: "speech-to-text",
  name: "Speech to Text",
  category: "ai",
  blurb: "Transcribe lectures, voice notes and videos with Whisper, on your device.",
  keywords: ["speech to text", "transcribe", "transcription", "voice", "audio to text", "lecture", "subtitles", "whisper", "dictation", "video to text"],
  input: { kind: "files", accept: "audio/*,video/*", label: "Audio or video", record: true },
  output: "text",
  badge: "ai",
  ai: { model: "Whisper tiny", size: "≈ 75 MB" },
  options: [
    {
      key: "language",
      label: "Language",
      type: "select",
      default: "auto",
      choices: [
        { value: "auto", label: "Detect automatically" },
        { value: "english", label: "English" },
        { value: "hindi", label: "Hindi" },
        { value: "urdu", label: "Urdu" },
        { value: "tamil", label: "Tamil" },
        { value: "arabic", label: "Arabic" },
        { value: "french", label: "French" },
        { value: "spanish", label: "Spanish" },
      ],
    },
    { key: "stamps", label: "Add timestamps", type: "toggle", default: false },
  ],
  async run(items, o, ctx) {
    const [f] = needFiles(items, "an audio or video file");
    ctx.progress(0.05, "Decoding audio");
    const audio = await audioToMono(f.blob, 16000);
    if (audio.length < 16000 * 0.5) throw new Error("This recording is too short.");
    const r = await runAI<{ text: string; chunks: { text: string; timestamp: [number, number | null] }[] }>("asr", { audio, language: o.language }, ctx, [audio.buffer]);
    const fmt = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
    const out = o.stamps && r.chunks.length ? r.chunks.map((c) => `[${fmt(c.timestamp[0])}] ${c.text.trim()}`).join("\n") : r.text;
    if (!out.trim()) throw new Error("No speech was detected.");
    return [text(out, { name: `${baseName(f.name)}-transcript.txt` })];
  },
};

const upscale: Tool = {
  id: "upscale-image",
  name: "AI Image Upscaler",
  category: "ai",
  blurb: "Double the resolution of small or blurry images with a super-resolution model.",
  keywords: ["upscale", "enhance", "super resolution", "increase resolution", "enlarge", "hd", "sharpen", "improve quality", "2x"],
  input: { kind: "files", accept: IMAGES, label: "Image" },
  output: "image",
  badge: "ai",
  ai: { model: "Swin2SR ×2", size: "≈ 4 MB" },
  options: [{ key: "max", label: "Max input size", type: "select", default: "512", choices: [{ value: "384", label: "384 px (fast)" }, { value: "512", label: "512 px" }, { value: "768", label: "768 px (slow)" }] }],
  async run(items, o, ctx) {
    const [f] = needFiles(items, "an image");
    const bmp = await loadBitmap(f.blob);
    const max = Number(o.max);
    const s = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const { canvas } = drawTo(bmp, bmp.width * s, bmp.height * s, false);
    // Tile the image so big inputs don't run out of memory.
    const T = 192,
      P = 8;
    const W = canvas.width,
      H = canvas.height;
    const { canvas: outC, ctx: outX } = makeCanvas(W * 2, H * 2);
    const tiles: { x: number; y: number }[] = [];
    for (let y = 0; y < H; y += T) for (let x = 0; x < W; x += T) tiles.push({ x, y });
    for (let i = 0; i < tiles.length; i++) {
      checkAbort(ctx.signal);
      const { x, y } = tiles[i];
      const x0 = Math.max(0, x - P),
        y0 = Math.max(0, y - P);
      const x1 = Math.min(W, x + T + P),
        y1 = Math.min(H, y + T + P);
      const { canvas: tc, ctx: tx } = makeCanvas(x1 - x0, y1 - y0);
      tx.drawImage(canvas, x0, y0, x1 - x0, y1 - y0, 0, 0, x1 - x0, y1 - y0);
      const sub: RunContext = { ...ctx, progress: (p, st) => ctx.progress(p < 1 && st?.startsWith("Downloading") ? p : (i + 0.5) / tiles.length, st?.startsWith("Downloading") ? st : `Upscaling tile ${i + 1} of ${tiles.length}`) };
      const r = await runAI<{ data: Uint8ClampedArray; width: number; height: number }>("upscale", { blob: await canvasBlob(tc) }, sub);
      const up = await loadBitmap(await rgbaToBlob(r));
      const cw = Math.min(T, W - x),
        ch = Math.min(T, H - y);
      outX.drawImage(up, (x - x0) * 2, (y - y0) * 2, cw * 2, ch * 2, x * 2, y * 2, cw * 2, ch * 2);
    }
    return [file(await canvasBlob(outC, "image/png"), withExt(`${baseName(f.name)}-2x`, "png"))];
  },
};

export const AI_TOOLS = [handwriting, imageOcr, removeBg, summarize, stt, upscale];
