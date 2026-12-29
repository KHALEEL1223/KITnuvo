// Video, audio and media family. Heavy lifting runs in ffmpeg.wasm (offline, in a worker);
// generators and analysers use the Web Audio API and canvas.
import { blobOf, runFF, runFFMulti, type FFInput, ffInfo } from "@/lib/ffmpeg";
import { baseName, canvasBlob, decodeAudio, encodeWav, file, formatBytes, makeCanvas, needFiles, needText, text } from "@/lib/helpers";
import { goalOf, sizeFields } from "@/lib/compress";
import type { CategoryId, FileItem, Item, OptionField, Options, OutputKind, RunContext, Tool } from "@/lib/types";
import { calcTool, nf, sel, statsItem, textTool, tog, txt } from "./factory";

type Base = { id: string; name: string; category: CategoryId; blurb: string; keywords: string[]; badge?: Tool["badge"] };
type Probe = { duration?: number; width?: number; height?: number };

const VID = "video/*,.mkv,.avi,.mov,.wmv,.flv,.3gp,.m4v,.mts";
const AUD = "audio/*,.flac,.m4a,.aac,.opus,.wma,.amr";
const AV = `${VID},${AUD}`;
const num = (key: string, label: string, def: number, suffix?: string, min = 0, step?: number): OptionField => ({ key, label, type: "number", default: def, suffix, min, step: step ?? (Number.isInteger(def) ? 1 : 0.1) });
const range = (key: string, label: string, min: number, max: number, def: number, suffix?: string, step?: number): OptionField => ({ key, label, type: "range", min, max, default: def, suffix, step });

/** Duration and size from the browser's own decoder; quietly empty for formats it can't open. */
export function probe(blob: Blob): Promise<Probe> {
  const tag = blob.type.startsWith("audio/") ? "audio" : "video";
  return new Promise((res) => {
    const el = document.createElement(tag) as HTMLVideoElement;
    const url = URL.createObjectURL(blob);
    const done = (p: Probe) => {
      clearTimeout(t);
      URL.revokeObjectURL(url);
      res(p);
    };
    const t = setTimeout(() => done({}), 4000);
    el.preload = "metadata";
    el.muted = true;
    el.onloadedmetadata = () => done({ duration: Number.isFinite(el.duration) ? el.duration : undefined, width: el.videoWidth || undefined, height: el.videoHeight || undefined });
    el.onerror = () => done({});
    el.src = url;
  });
}

/* ---------- codec presets ---------- */
const EVEN = "scale=trunc(iw/2)*2:trunc(ih/2)*2";
const H264 = ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "26", "-pix_fmt", "yuv420p"];
const AAC = ["-c:a", "aac", "-b:a", "128k"];
function vcodec(e: string, crf = 26): string[] {
  if (e === "webm") return ["-c:v", "libvpx", "-crf", String(Math.round(crf / 3 + 1)), "-b:v", "1500k", "-deadline", "realtime", "-cpu-used", "8", "-pix_fmt", "yuv420p", "-c:a", "libvorbis"];
  if (e === "avi") return ["-c:v", "mpeg4", "-q:v", "5", "-c:a", "libmp3lame", "-b:a", "160k"];
  const v = ["-c:v", "libx264", "-preset", "ultrafast", "-crf", String(crf), "-pix_fmt", "yuv420p", ...AAC];
  return e === "mp4" || e === "mov" ? [...v, "-movflags", "+faststart"] : v;
}
function acodec(e: string, kbps = 192): string[] {
  const m: Record<string, string[]> = {
    mp3: ["-c:a", "libmp3lame", "-b:a", `${kbps}k`],
    ogg: ["-c:a", "libvorbis", "-q:a", "5"],
    opus: ["-c:a", "libopus", "-b:a", `${Math.min(kbps, 160)}k`],
    m4a: ["-c:a", "aac", "-b:a", `${kbps}k`],
    aac: ["-c:a", "aac", "-b:a", `${kbps}k`],
    flac: ["-c:a", "flac"],
    wav: ["-c:a", "pcm_s16le"],
  };
  return ["-vn", ...(m[e] ?? m.mp3)];
}
const vf = (...f: string[]) => ["-vf", [...f.filter(Boolean), EVEN].join(",")];
const gifChain = (fps: number, width: number, colors = 256, pre = "") =>
  `${pre ? pre + "," : ""}fps=${fps},scale=${width}:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=${colors}:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4`;
const atempo = (s: number) => {
  const parts: string[] = [];
  while (s > 2) (parts.push("atempo=2"), (s /= 2));
  while (s < 0.5) (parts.push("atempo=0.5"), (s /= 0.5));
  parts.push(`atempo=${s.toFixed(4)}`);
  return parts.join(",");
};
const outName = (f: FileItem, e: string, suffix?: string) => `${baseName(f.name)}${suffix ? "-" + suffix : ""}.${e}`;
const inp = (f: FileItem): FFInput => ({ name: f.name, data: f.blob });

/** One ffmpeg pass per file. `args` must include `-i {in0}` and end with `{out}`. */
function ff(
  b: Base & {
    accept: string;
    label?: string;
    multiple?: boolean;
    output: OutputKind;
    options?: OptionField[];
    ext: string | ((o: Options, f: FileItem) => string);
    args: (o: Options, m: Probe, e: string, f: FileItem) => string[];
    suffix?: string;
  },
): Tool {
  return {
    id: b.id,
    name: b.name,
    category: b.category,
    blurb: b.blurb,
    keywords: b.keywords,
    badge: b.badge ?? "new",
    input: { kind: "files", accept: b.accept, multiple: b.multiple ?? true, label: b.label },
    output: b.output,
    options: b.options,
    async run(items, o, ctx) {
      const out: Item[] = [];
      const fs = needFiles(items, "a media file");
      for (const [i, f] of fs.entries()) {
        ctx.progress(i / fs.length, `Reading ${f.name}`);
        const m = await probe(f.blob);
        const e = typeof b.ext === "string" ? b.ext : b.ext(o, f);
        const data = await runFF([inp(f)], [...b.args(o, m, e, f), "{out}"], `x.${e}`, ctx, m.duration);
        out.push(file(blobOf(data, e), outName(f, e, b.suffix)));
      }
      return out;
    },
  };
}

/* ---------- compressors: any target size ---------- */
const tooSmall = (n: number, what: string) => new Error(`${formatBytes(n)} is too small for this ${what}. Try a bigger size, or trim it first.`);

export async function compressVideo(f: FileItem, o: Options, ctx: RunContext): Promise<FileItem> {
  let m = await probe(f.blob);
  if (!m.duration) m = await ffInfo(inp(f), ctx);
  const goal = goalOf(o, f.blob.size);
  const cap = Number(o.h) || 0;
  const mute = o.mute ? ["-an"] : [];
  const name = `${baseName(f.name)}-compressed.mp4`;
  if (!goal) {
    const crf = Math.round(42 - 0.24 * Number(o.quality));
    const d = await runFF([inp(f)], ["-i", "{in0}", ...vf(cap && (m.height ?? 9999) > cap ? `scale=-2:${cap}` : ""), ...vcodec("mp4", crf).map((x) => (x === "128k" ? "96k" : x)), ...mute, "{out}"], "x.mp4", ctx, m.duration);
    if (d.length >= f.blob.size && !o.mute && /mp4$/i.test(f.name)) return f; // already well compressed
    return file(blobOf(d, "mp4"), name);
  }
  if (f.blob.size <= goal.max && f.blob.size >= goal.min && /mp4$/i.test(f.name) && !o.mute) return f;
  if (!m.duration) throw new Error("This video is damaged or wasn't saved completely, so it can't be opened.");
  let ratio = 0.95;
  for (let t = 0; t < 4; t++) {
    const total = ((goal.max * 8) / m.duration / 1000) * ratio;
    const audio = o.mute ? 0 : total > 700 ? 96 : total > 260 ? 64 : total > 90 ? 32 : 16;
    const kbps = Math.floor(Math.min(total - audio, 20000));
    if (kbps < 12) throw tooSmall(goal.max, "video");
    // Drop resolution when there are too few bits per pixel to look decent.
    const fit = kbps < 60 ? 144 : kbps < 140 ? 240 : kbps < 320 ? 360 : kbps < 800 ? 480 : kbps < 2200 ? 720 : 2160;
    const h = Math.min(cap || 9999, fit, m.height ?? 9999);
    const d = await runFF([inp(f)], ["-i", "{in0}", ...vf(h < (m.height ?? 9999) ? `scale=-2:${h}` : "", kbps < 200 ? "fps=20" : ""), "-c:v", "libx264", "-preset", "veryfast", "-b:v", `${kbps}k`, "-maxrate", `${Math.round(kbps * 1.2)}k`, "-bufsize", `${kbps * 2}k`, "-pix_fmt", "yuv420p", ...(o.mute ? ["-an"] : ["-c:a", "aac", "-b:a", `${audio}k`, ...(audio < 40 ? ["-ac", "1", "-ar", "22050"] : [])]), "-movflags", "+faststart", "{out}"], "x.mp4", ctx, m.duration);
    if (d.length <= goal.max) return file(blobOf(d, "mp4"), name);
    ratio *= (goal.max / d.length) * 0.94;
    ctx.progress(0.1, "A little over, trying again");
  }
  throw tooSmall(goal.max, "video");
}

export async function compressAudio(f: FileItem, o: Options, ctx: RunContext): Promise<FileItem> {
  const m = await probe(f.blob);
  const goal = goalOf(o, f.blob.size);
  const name = `${baseName(f.name)}-small.mp3`;
  const enc = async (kbps: number) => runFF([inp(f)], ["-i", "{in0}", ...(o.mono || kbps < 48 ? ["-ac", "1"] : []), "-ar", kbps < 24 ? "16000" : kbps < 48 ? "22050" : "44100", "-vn", "-map_metadata", "-1", "-c:a", "libmp3lame", "-b:a", `${kbps}k`, "{out}"], "x.mp3", ctx, m.duration);
  const steps = [320, 256, 224, 192, 160, 128, 112, 96, 80, 64, 56, 48, 40, 32, 24, 16, 8];
  if (!goal) return file(blobOf(await enc(steps[Math.round((1 - Number(o.quality) / 100) * 14)]), "mp3"), name);
  if (f.blob.size <= goal.max && f.blob.size >= goal.min && /mp3$/i.test(f.name)) return f;
  if (!m.duration) throw new Error("This file's length can't be read here. Convert it to MP3 first, then compress.");
  const want = (goal.max * 8) / m.duration / 1000;
  for (const k of steps.filter((s) => s <= want)) {
    const d = await enc(k);
    if (d.length <= goal.max) return file(blobOf(d, "mp3"), name);
  }
  throw tooSmall(goal.max, "recording");
}

export async function compressGif(f: FileItem, o: Options, ctx: RunContext): Promise<FileItem> {
  const goal = goalOf(o, f.blob.size);
  const bmp = await createImageBitmap(f.blob);
  const enc = (q: number) => runFF([inp(f)], ["-i", "{in0}", "-vf", gifChain(Math.round(5 + 15 * q), Math.max(40, Math.round(bmp.width * (0.22 + 0.78 * q))), Math.max(8, Math.round(256 * Math.pow(q, 1.3)))), "-loop", "0", "{out}"], "x.gif", ctx);
  const name = `${baseName(f.name)}-small.gif`;
  if (!goal) return file(blobOf(await enc(Number(o.quality) / 100), "gif"), name);
  if (f.blob.size <= goal.max && f.blob.size >= goal.min) return f;
  let lo = 0, hi = 1, best: Uint8Array | null = null;
  for (let i = 0; i < 7; i++) {
    const q = i === 0 ? 0.6 : (lo + hi) / 2;
    const d = await enc(q);
    if (d.length <= goal.max) (best = d), (lo = q);
    else hi = q;
  }
  best ??= await enc(0);
  if (best.length > goal.max) throw tooSmall(goal.max, "GIF");
  return file(blobOf(best, "gif"), name);
}

/* ======================= VIDEO ======================= */

const convPairs: [string, string, string][] = [
  ["mp4", "webm", "Open web format for sites and Discord."],
  ["webm", "mp4", "Turn WebM screen recordings into MP4 that plays everywhere."],
  ["mov", "mp4", "iPhone and Mac videos to universal MP4."],
  ["avi", "mp4", "Old AVI clips to modern MP4."],
  ["mkv", "mp4", "MKV movies to MP4 for phones and TVs."],
  ["wmv", "mp4", "Windows Media video to MP4."],
  ["flv", "mp4", "Flash video to MP4."],
  ["3gp", "mp4", "Old phone videos to MP4."],
  ["mp4", "mov", "MP4 to QuickTime MOV for Apple apps."],
  ["mp4", "mkv", "MP4 to MKV container."],
  ["mp4", "avi", "MP4 to AVI for older players."],
];
const VIDEO_CONVERTERS = convPairs.map(([a, z, blurb]) =>
  ff({
    id: `${a}-to-${z}`,
    name: `${a.toUpperCase()} to ${z.toUpperCase()}`,
    category: "video",
    blurb,
    keywords: [`${a} to ${z}`, `convert ${a}`, `${z} converter`, "video converter"],
    accept: a === "mp4" ? "video/mp4,.mp4,.m4v" : `.${a},video/*`,
    label: `${a.toUpperCase()} videos`,
    output: "files",
    ext: z,
    args: (_, __, e) => ["-i", "{in0}", ...vf(), ...vcodec(e)],
  }),
);

const VIDEO_TOOLS: Tool[] = [
  ...VIDEO_CONVERTERS,
  ff({
    id: "video-converter", name: "Video Converter", category: "video", blurb: "Any video to MP4, WebM, MOV, MKV or AVI.",
    keywords: ["convert video", "video format", "change video format", "video to mp4"], accept: VID, label: "Videos", output: "files",
    options: [sel("to", "Convert to", "mp4", ["mp4", "webm", "mov", "mkv", "avi"])], ext: (o) => String(o.to),
    args: (_, __, e) => ["-i", "{in0}", ...vf(), ...vcodec(e)],
  }),
  {
    id: "compress-video", name: "Compress Video", category: "video", badge: "new", blurb: "Type any size in KB or MB, choose a percentage, or pick a quality. No limits.",
    keywords: ["compress video", "reduce video size", "shrink mp4", "video compressor", "whatsapp video", "video under 16 mb"], input: { kind: "files", accept: VID, multiple: true, label: "Videos" }, output: "files",
    options: [...sizeFields({ quality: 55, max: 16000, min: 5000, percent: 60 }).map((f) => (f.type === "size" && f.key !== "minKb" ? { ...f, picks: [500, 1000, 2000, 5000, 10000, 16000, 25000, 50000, 100000] } : f)), sel("h", "Max height", "720", [["0", "Keep"], ["1080", "1080p"], ["720", "720p"], ["480", "480p"], ["360", "360p"], ["240", "240p"]]), tog("mute", "Remove sound")],
    async run(items, o, ctx) {
      const out: Item[] = [];
      for (const f of needFiles(items, "a video")) out.push(await compressVideo(f, o, ctx));
      return out;
    },
  },
  ff({
    id: "trim-video", name: "Trim Video", category: "video", blurb: "Cut a clip out of a video by start and end time.",
    keywords: ["trim video", "cut video", "clip video", "video cutter", "shorten video"], accept: VID, label: "Video", output: "files", multiple: false,
    options: [num("start", "Start", 0, "sec", 0, 0.5), num("end", "End", 10, "sec", 0, 0.5), tog("fast", "Fast cut (no re-encode, cuts at keyframes)")],
    ext: (_, f) => (/\.webm$/i.test(f.name) ? "webm" : "mp4"), suffix: "trim",
    args: (o, _, e) => {
      if (Number(o.end) <= Number(o.start)) throw new Error("End must be after start.");
      const t = ["-ss", String(o.start), "-i", "{in0}", "-t", String(Number(o.end) - Number(o.start))];
      return o.fast ? [...t, "-c", "copy"] : [...t, ...vf(), ...vcodec(e)];
    },
  }),
  ff({
    id: "mute-video", name: "Mute Video", category: "video", blurb: "Remove the sound from a video, instantly.",
    keywords: ["mute video", "remove audio from video", "silent video", "strip audio"], accept: VID, label: "Videos", output: "files",
    ext: (_, f) => (/\.webm$/i.test(f.name) ? "webm" : "mp4"), suffix: "muted", args: () => ["-i", "{in0}", "-c:v", "copy", "-an"],
  }),
  ff({
    id: "rotate-video", name: "Rotate Video", category: "video", blurb: "Fix sideways phone videos: rotate 90°, 180° or 270°.",
    keywords: ["rotate video", "turn video", "sideways video", "video orientation"], accept: VID, label: "Videos", output: "files",
    options: [sel("r", "Rotate", "cw", [["cw", "90° clockwise"], ["ccw", "90° anticlockwise"], ["180", "180°"]])], ext: "mp4", suffix: "rotated",
    args: (o) => ["-i", "{in0}", ...vf(o.r === "cw" ? "transpose=1" : o.r === "ccw" ? "transpose=2" : "transpose=1,transpose=1"), ...vcodec("mp4")],
  }),
  ff({
    id: "flip-video", name: "Flip / Mirror Video", category: "video", blurb: "Mirror a selfie video or flip it upside down.",
    keywords: ["flip video", "mirror video", "reverse selfie", "horizontal flip"], accept: VID, label: "Videos", output: "files",
    options: [sel("d", "Flip", "h", [["h", "Horizontal (mirror)"], ["v", "Vertical"]])], ext: "mp4", suffix: "flipped",
    args: (o) => ["-i", "{in0}", ...vf(o.d === "h" ? "hflip" : "vflip"), ...vcodec("mp4")],
  }),
  ff({
    id: "resize-video", name: "Resize Video", category: "video", blurb: "Scale a video to 1080p, 720p, 480p or a custom width.",
    keywords: ["resize video", "scale video", "video resolution", "720p", "downscale video"], accept: VID, label: "Videos", output: "files",
    options: [sel("h", "Height", "720", [["2160", "4K (2160p)"], ["1080", "1080p"], ["720", "720p"], ["480", "480p"], ["360", "360p"], ["240", "240p"]])], ext: "mp4", suffix: "resized",
    args: (o) => ["-i", "{in0}", ...vf(`scale=-2:${o.h}`), ...vcodec("mp4")],
  }),
  ff({
    id: "crop-video", name: "Crop Video", category: "video", blurb: "Crop to 9:16 Reels, 1:1 square, 4:5 or 16:9 from the centre.",
    keywords: ["crop video", "reels crop", "square video", "9:16", "instagram video size"], accept: VID, label: "Videos", output: "files",
    options: [sel("ar", "Aspect", "9:16", ["9:16", "1:1", "4:5", "16:9", "4:3", "21:9"])], ext: "mp4", suffix: "cropped",
    args: (o, m) => {
      if (!m.width || !m.height) throw new Error("Couldn't read this video's size. Convert it to MP4 first.");
      const [a, b] = String(o.ar).split(":").map(Number);
      let w = m.width, h = Math.round((w * b) / a);
      if (h > m.height) (h = m.height), (w = Math.round((h * a) / b));
      return ["-i", "{in0}", ...vf(`crop=${w - (w % 2)}:${h - (h % 2)}`), ...vcodec("mp4")];
    },
  }),
  ff({
    id: "video-speed", name: "Change Video Speed", category: "video", blurb: "Slow motion or fast forward, with the sound kept in sync.",
    keywords: ["video speed", "slow motion", "speed up video", "fast forward", "slow down video"], accept: VID, label: "Videos", output: "files",
    options: [sel("s", "Speed", "2", [["0.25", "0.25× (very slow)"], ["0.5", "0.5× slow-mo"], ["0.75", "0.75×"], ["1.25", "1.25×"], ["1.5", "1.5×"], ["2", "2× fast"], ["4", "4×"]]), tog("audio", "Keep audio", true)],
    ext: "mp4", suffix: "speed",
    args: (o) => ["-i", "{in0}", ...vf(`setpts=PTS/${o.s}`), ...(o.audio ? ["-af", atempo(Number(o.s))] : ["-an"]), ...vcodec("mp4")],
  }),
  ff({
    id: "reverse-video", name: "Reverse Video", category: "video", blurb: "Play a clip backwards. Best for short clips under a minute.",
    keywords: ["reverse video", "backwards video", "rewind video", "play backwards"], accept: VID, label: "Video", output: "files", multiple: false,
    options: [tog("audio", "Reverse audio too", true)], ext: "mp4", suffix: "reversed",
    args: (o) => ["-i", "{in0}", ...vf("reverse"), ...(o.audio ? ["-af", "areverse"] : ["-an"]), ...vcodec("mp4")],
  }),
  ff({
    id: "loop-video", name: "Loop Video", category: "video", blurb: "Repeat a clip 2 to 10 times in one file.",
    keywords: ["loop video", "repeat video", "video loop", "replay"], accept: VID, label: "Video", output: "files",
    options: [range("n", "Times", 2, 10, 3)], ext: "mp4", suffix: "loop",
    args: (o) => ["-stream_loop", String(Number(o.n) - 1), "-i", "{in0}", ...vf(), ...vcodec("mp4")],
  }),
  ff({
    id: "boomerang-video", name: "Boomerang Maker", category: "video", blurb: "Forward then backward loop, like Instagram Boomerang.",
    keywords: ["boomerang", "ping pong video", "forward backward", "loop gif"], accept: VID, label: "Video", output: "files", multiple: false,
    options: [num("len", "Use first", 3, "sec", 0.5, 0.5), sel("loops", "Repeat", "3", ["1", "2", "3", "4"])], ext: "mp4", suffix: "boomerang",
    args: (o) => ["-t", String(o.len), "-i", "{in0}", "-filter_complex", `[0:v]${EVEN},setpts=PTS-STARTPTS,split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1:a=0,loop=${Number(o.loops) - 1}:32767:0[v]`, "-map", "[v]", "-an", ...H264],
  }),
  ff({
    id: "video-to-gif", name: "Video to GIF", category: "video", blurb: "Turn a clip into a crisp, small animated GIF.",
    keywords: ["video to gif", "mp4 to gif", "make gif", "gif maker", "animated gif"], accept: VID, label: "Video", output: "image", multiple: false,
    options: [num("start", "Start", 0, "sec", 0, 0.5), num("len", "Length", 5, "sec", 0.5, 0.5), range("fps", "FPS", 5, 25, 12), sel("w", "Width", "480", ["240", "320", "480", "640", "800"])],
    ext: "gif", args: (o) => ["-ss", String(o.start), "-t", String(o.len), "-i", "{in0}", "-vf", gifChain(Number(o.fps), Number(o.w)), "-loop", "0"],
  }),
  ff({
    id: "video-to-webp", name: "Video to Animated WebP", category: "video", blurb: "Animated WebP: smaller than GIF with full colour.",
    keywords: ["video to webp", "animated webp", "webp animation", "sticker"], accept: VID, label: "Video", output: "image", multiple: false,
    options: [num("start", "Start", 0, "sec", 0, 0.5), num("len", "Length", 5, "sec", 0.5, 0.5), range("fps", "FPS", 5, 30, 15), sel("w", "Width", "480", ["320", "480", "512", "640"])],
    ext: "webp", args: (o) => ["-ss", String(o.start), "-t", String(o.len), "-i", "{in0}", "-vf", `fps=${o.fps},scale=${o.w}:-1`, "-c:v", "libwebp", "-loop", "0", "-q:v", "65", "-an"],
  }),
  ff({
    id: "video-to-mp3", name: "Video to MP3", category: "video", blurb: "Pull the soundtrack out of any video as MP3.",
    keywords: ["video to mp3", "mp4 to mp3", "extract audio", "convert video to audio", "song from video"], accept: VID, label: "Videos", output: "audio",
    options: [sel("br", "Quality", "192", [["128", "128 kbps"], ["192", "192 kbps"], ["320", "320 kbps"]])], ext: "mp3",
    args: (o) => ["-i", "{in0}", ...acodec("mp3", Number(o.br))],
  }),
  ff({
    id: "extract-audio", name: "Extract Audio from Video", category: "video", blurb: "Save a video's sound as WAV, M4A, OGG or FLAC.",
    keywords: ["extract audio", "audio from video", "rip audio", "video sound"], accept: VID, label: "Videos", output: "audio",
    options: [sel("to", "Format", "m4a", ["m4a", "wav", "ogg", "flac", "mp3"])], ext: (o) => String(o.to), args: (_, __, e) => ["-i", "{in0}", ...acodec(e)],
  }),
  ff({
    id: "change-video-fps", name: "Change Video FPS", category: "video", blurb: "Convert frame rate to 24, 30 or 60 fps.",
    keywords: ["fps", "frame rate", "60fps", "30fps", "24fps"], accept: VID, label: "Videos", output: "files",
    options: [sel("fps", "Frame rate", "30", ["15", "24", "25", "30", "50", "60"])], ext: "mp4", suffix: "fps",
    args: (o) => ["-i", "{in0}", ...vf(`fps=${o.fps}`), ...vcodec("mp4")],
  }),
  ff({
    id: "vertical-video", name: "Vertical Video (Blur Background)", category: "video", blurb: "Fit a landscape clip into 9:16 with a blurred fill, for Reels and Shorts.",
    keywords: ["vertical video", "9:16", "reels", "shorts", "blur background", "tiktok format"], accept: VID, label: "Videos", output: "files",
    options: [sel("size", "Size", "720x1280", [["720x1280", "720×1280"], ["1080x1920", "1080×1920 (slower)"]]), range("blur", "Blur", 5, 40, 20)], ext: "mp4", suffix: "vertical",
    args: (o) => {
      const [w, h] = String(o.size).split("x");
      return ["-i", "{in0}", "-filter_complex", `[0:v]scale=${w}:${h}:force_original_aspect_ratio=increase,crop=${w}:${h},boxblur=${o.blur}:2[bg];[0:v]scale=${w}:-2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2[v]`, "-map", "[v]", "-map", "0:a?", ...vcodec("mp4")];
    },
  }),
  ff({
    id: "video-grayscale", name: "Black & White Video", category: "video", blurb: "Classic monochrome or sepia look for any clip.",
    keywords: ["black and white video", "grayscale video", "sepia video", "monochrome"], accept: VID, label: "Videos", output: "files",
    options: [sel("look", "Look", "bw", [["bw", "Black & white"], ["sepia", "Sepia"]])], ext: "mp4", suffix: "bw",
    args: (o) => ["-i", "{in0}", ...vf(o.look === "bw" ? "hue=s=0" : "colorchannelmixer=.393:.769:.189:0:.349:.686:.168:0:.272:.534:.131"), ...vcodec("mp4")],
  }),
  ff({
    id: "video-color-adjust", name: "Video Brightness & Contrast", category: "video", blurb: "Brighten dark clips, boost contrast or saturation.",
    keywords: ["brighten video", "video brightness", "contrast", "saturation", "color correct video"], accept: VID, label: "Videos", output: "files",
    options: [range("b", "Brightness", -0.5, 0.5, 0.08, "", 0.01), range("c", "Contrast", 0.5, 2, 1.1, "×", 0.05), range("s", "Saturation", 0, 3, 1.2, "×", 0.05)], ext: "mp4", suffix: "adjusted",
    args: (o) => ["-i", "{in0}", ...vf(`eq=brightness=${o.b}:contrast=${o.c}:saturation=${o.s}`), ...vcodec("mp4")],
  }),
  ff({
    id: "video-denoise", name: "Video Denoiser", category: "video", blurb: "Clean grainy low-light footage.",
    keywords: ["denoise video", "remove grain", "noise reduction video", "low light"], accept: VID, label: "Videos", output: "files",
    options: [sel("st", "Strength", "4", [["2", "Light"], ["4", "Medium"], ["8", "Strong"]])], ext: "mp4", suffix: "denoised",
    args: (o) => ["-i", "{in0}", ...vf(`hqdn3d=${o.st}:${o.st}:${Number(o.st) * 1.5}:${Number(o.st) * 1.5}`), ...vcodec("mp4")],
  }),
  ff({
    id: "video-timelapse", name: "Timelapse Maker", category: "video", blurb: "Speed a long clip up 5× to 50× into a timelapse.",
    keywords: ["timelapse", "hyperlapse", "speed up", "fast motion"], accept: VID, label: "Video", output: "files",
    options: [sel("x", "Speed-up", "10", ["5", "10", "20", "30", "50"])], ext: "mp4", suffix: "timelapse",
    args: (o) => ["-i", "{in0}", ...vf(`setpts=PTS/${o.x}`, "fps=30"), "-an", ...H264],
  }),
  ff({
    id: "video-fade", name: "Video Fade In / Out", category: "video", blurb: "Smooth fade from and to black, picture and sound.",
    keywords: ["fade video", "fade in", "fade out", "video transition"], accept: VID, label: "Videos", output: "files",
    options: [num("d", "Fade length", 1, "sec", 0.1, 0.1)], ext: "mp4", suffix: "fade",
    args: (o, m) => {
      const d = Number(o.d), end = Math.max(0, (m.duration ?? 10) - d);
      return ["-i", "{in0}", ...vf(`fade=t=in:st=0:d=${d}`, `fade=t=out:st=${end.toFixed(2)}:d=${d}`), "-af", `afade=t=in:d=${d},afade=t=out:st=${end.toFixed(2)}:d=${d}`, ...vcodec("mp4")];
    },
  }),
  ff({
    id: "video-blur", name: "Blur Video", category: "video", blurb: "Blur the whole frame, e.g. for a background loop.",
    keywords: ["blur video", "background video", "soft video"], accept: VID, label: "Videos", output: "files",
    options: [range("r", "Blur", 2, 30, 10)], ext: "mp4", suffix: "blur", args: (o) => ["-i", "{in0}", ...vf(`boxblur=${o.r}:2`), ...vcodec("mp4")],
  }),
  ff({
    id: "video-volume", name: "Video Volume Booster", category: "video", blurb: "Make a quiet video louder, or turn it down.",
    keywords: ["video volume", "louder video", "boost video sound", "increase volume video"], accept: VID, label: "Videos", output: "files",
    options: [range("v", "Volume", 0.1, 4, 2, "×", 0.1)], ext: "mp4", suffix: "volume", args: (o) => ["-i", "{in0}", "-c:v", "copy", "-af", `volume=${o.v}`, ...AAC],
  }),
];

/** Multi-file video tools need their own run. */
const thumbnail: Tool = {
  id: "video-thumbnail", name: "Video Thumbnail Grabber", category: "video", badge: "new",
  blurb: "Save one full-quality frame at any second as JPG or PNG.",
  keywords: ["video thumbnail", "frame grab", "screenshot from video", "still image"],
  input: { kind: "files", accept: VID, multiple: true, label: "Videos" },
  output: "image",
  options: [num("t", "At", 1, "sec", 0, 0.1), sel("to", "Format", "jpg", ["jpg", "png"])],
  async run(items, o) {
    const out: Item[] = [];
    for (const f of needFiles(items, "a video")) {
      const v = document.createElement("video");
      v.muted = true;
      v.preload = "auto";
      v.src = URL.createObjectURL(f.blob);
      try {
        await new Promise<void>((r, j) => ((v.onloadeddata = () => r()), (v.onerror = () => j(new Error(`Your browser can't open ${f.name}. Convert it to MP4 first.`)))));
        await new Promise<void>((r) => ((v.onseeked = () => r()), (v.currentTime = Math.min(Number(o.t), Math.max(0, v.duration - 0.05)))));
        const { canvas, ctx } = makeCanvas(v.videoWidth, v.videoHeight);
        ctx.drawImage(v, 0, 0);
        out.push(file(await canvasBlob(canvas, o.to === "png" ? "image/png" : "image/jpeg", 0.95), outName(f, String(o.to), "thumb")));
      } finally {
        URL.revokeObjectURL(v.src);
      }
    }
    return out;
  },
};

const mergeVideos: Tool = {
  id: "merge-videos", name: "Merge Videos", category: "video", badge: "new",
  blurb: "Join clips end to end in the order you add them, scaled to match.",
  keywords: ["merge videos", "join videos", "combine videos", "video joiner", "concat"],
  input: { kind: "files", accept: VID, multiple: true, label: "Videos (in order)" },
  output: "files",
  options: [tog("audio", "Keep audio (every clip needs sound)", true)],
  async run(items, o, ctx) {
    const fs = needFiles(items, "two or more videos");
    if (fs.length < 2) throw new Error("Add at least two videos.");
    const m = await probe(fs[0].blob);
    const W = (m.width ?? 1280) & ~1, H = (m.height ?? 720) & ~1;
    const chains = fs.map((_, i) => `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2,setsar=1,fps=30[v${i}]`);
    const a = o.audio ? fs.map((_, i) => `[${i}:a]aresample=44100[a${i}]`) : [];
    const cat = fs.map((_, i) => `[v${i}]${o.audio ? `[a${i}]` : ""}`).join("") + `concat=n=${fs.length}:v=1:a=${o.audio ? 1 : 0}[v]${o.audio ? "[a]" : ""}`;
    const args = [...fs.flatMap((_, i) => ["-i", `{in${i}}`]), "-filter_complex", [...chains, ...a, cat].join(";"), "-map", "[v]", ...(o.audio ? ["-map", "[a]"] : []), ...vcodec("mp4"), "{out}"];
    const data = await runFF(fs.map(inp), args, "x.mp4", ctx).catch((e) => {
      throw new Error(o.audio ? "Merging failed. If a clip has no sound, turn off ‘Keep audio’. " + e.message : e.message);
    });
    return [file(blobOf(data, "mp4"), "merged.mp4")];
  },
};

const pick = (fs: FileItem[], re: RegExp) => fs.find((f) => re.test(f.blob.type) || re.test(f.name));
const replaceAudio: Tool = {
  id: "add-audio-to-video", name: "Add / Replace Audio in Video", category: "video", badge: "new",
  blurb: "Put music or a voice-over on a video. Drop one video and one audio file.",
  keywords: ["add music to video", "replace audio", "background music", "voice over", "add song to video"],
  input: { kind: "files", accept: `${VID},${AUD}`, multiple: true, label: "A video + an audio file" },
  output: "files",
  options: [sel("mode", "Mode", "replace", [["replace", "Replace original sound"], ["mix", "Mix with original"]]), range("vol", "Music volume", 0.1, 2, 1, "×", 0.1)],
  async run(items, o, ctx) {
    const fs = needFiles(items, "a video and an audio file");
    const v = pick(fs, /video|\.(mp4|mov|webm|mkv|avi)$/i), a = fs.find((f) => f !== v && /audio|\.(mp3|wav|m4a|ogg|flac|aac)$/i.test(f.blob.type + f.name));
    if (!v || !a) throw new Error("Drop one video and one audio file.");
    const args =
      o.mode === "mix"
        ? ["-i", "{in0}", "-i", "{in1}", "-filter_complex", `[1:a]volume=${o.vol}[m];[0:a][m]amix=inputs=2:duration=first[a]`, "-map", "0:v", "-map", "[a]", "-c:v", "copy", ...AAC, "{out}"]
        : ["-i", "{in0}", "-i", "{in1}", "-map", "0:v", "-map", "1:a", "-c:v", "copy", "-af", `volume=${o.vol}`, ...AAC, "-shortest", "{out}"];
    const data = await runFF([inp(v), inp(a)], args, "x.mp4", ctx).catch((e) => {
      throw new Error(o.mode === "mix" ? "Mixing needs a video with sound. Try ‘Replace’. " + e.message : e.message);
    });
    return [file(blobOf(data, "mp4"), outName(v, "mp4", "with-audio"))];
  },
};

const watermarkVideo: Tool = {
  id: "watermark-video", name: "Watermark Video (Logo)", category: "video", badge: "new",
  blurb: "Stamp your logo on a video in any corner, with opacity.",
  keywords: ["watermark video", "logo on video", "brand video", "overlay image on video"],
  input: { kind: "files", accept: `${VID},image/*`, multiple: true, label: "A video + a logo image" },
  output: "files",
  options: [sel("pos", "Position", "br", [["br", "Bottom right"], ["bl", "Bottom left"], ["tr", "Top right"], ["tl", "Top left"], ["c", "Centre"]]), range("size", "Logo width", 5, 50, 18, "%"), range("op", "Opacity", 0.1, 1, 0.8, "", 0.05)],
  async run(items, o, ctx) {
    const fs = needFiles(items, "a video and a logo");
    const v = pick(fs, /video|\.(mp4|mov|webm|mkv|avi)$/i), img = pick(fs, /image|\.(png|jpe?g|webp)$/i);
    if (!v || !img) throw new Error("Drop one video and one logo image.");
    const m = await probe(v.blob);
    const lw = Math.round(((m.width ?? 1280) * Number(o.size)) / 100);
    const p = { br: "W-w-24:H-h-24", bl: "24:H-h-24", tr: "W-w-24:24", tl: "24:24", c: "(W-w)/2:(H-h)/2" }[String(o.pos)] ?? "W-w-24:H-h-24";
    const args = ["-i", "{in0}", "-i", "{in1}", "-filter_complex", `[1:v]scale=${lw}:-1,format=rgba,colorchannelmixer=aa=${o.op}[l];[0:v][l]overlay=${p},${EVEN}[v]`, "-map", "[v]", "-map", "0:a?", ...vcodec("mp4"), "{out}"];
    const data = await runFF([inp(v), inp(img)], args, "x.mp4", ctx, m.duration);
    return [file(blobOf(data, "mp4"), outName(v, "mp4", "watermarked"))];
  },
};

const splitVideo: Tool = {
  id: "split-video", name: "Split Video into Parts", category: "video", badge: "new",
  blurb: "Cut a long video into equal parts, e.g. 30-second WhatsApp Status clips.",
  keywords: ["split video", "whatsapp status", "cut into parts", "segment video", "divide video"],
  input: { kind: "files", accept: VID, label: "Video" },
  output: "files",
  options: [num("len", "Each part", 30, "sec", 1)],
  async run(items, o, ctx) {
    const [f] = needFiles(items, "a video");
    const m = await probe(f.blob);
    const parts = await runFFMulti([inp(f)], ["-i", "{in0}", ...vf(), ...vcodec("mp4"), "-force_key_frames", `expr:gte(t,n_forced*${o.len})`, "-f", "segment", "-segment_time", String(o.len), "-reset_timestamps", "1", "{out}"], "part%03d.mp4", ctx, m.duration);
    return parts.map((p, i) => file(blobOf(p.data, "mp4"), `${baseName(f.name)}-part${i + 1}.mp4`));
  },
};

/* ======================= AUDIO ======================= */

const audPairs: [string, string][] = [
  ["wav", "mp3"], ["m4a", "mp3"], ["ogg", "mp3"], ["flac", "mp3"], ["aac", "mp3"], ["opus", "mp3"], ["wma", "mp3"], ["webm", "mp3"],
  ["mp3", "wav"], ["mp3", "ogg"], ["mp3", "m4a"], ["wav", "flac"], ["flac", "wav"], ["m4a", "wav"], ["mp3", "flac"],
];
const AUDIO_CONVERTERS = audPairs.map(([a, z]) =>
  ff({
    id: `${a}-to-${z}`, name: `${a.toUpperCase()} to ${z.toUpperCase()}`, category: "audio",
    blurb: `Convert ${a.toUpperCase()} audio to ${z.toUpperCase()}${z === "mp3" ? " that plays anywhere" : z === "flac" ? ", lossless" : ""}.`,
    keywords: [`${a} to ${z}`, `convert ${a}`, `${z} converter`, "audio converter"],
    accept: `.${a},${AUD},video/webm`, label: `${a.toUpperCase()} files`, output: "audio", ext: z,
    args: (_, __, e) => ["-i", "{in0}", ...acodec(e)],
  }),
);

const af = (id: string, name: string, blurb: string, keywords: string[], options: OptionField[], filter: (o: Options, m: Probe) => string, suffix: string, extra: (o: Options) => string[] = () => []) =>
  ff({
    id, name, category: "audio", blurb, keywords, accept: AV, label: "Audio files", output: "audio", options, suffix,
    ext: (o) => String(o.to ?? "mp3"),
    args: (o, m, e) => ["-i", "{in0}", ...extra(o), "-af", filter(o, m), ...acodec(e)],
  });
const toFmt = sel("to", "Save as", "mp3", ["mp3", "wav", "m4a", "ogg"]);
const pitch = (semi: number) => {
  const r = Math.pow(2, semi / 12);
  return `aresample=44100,asetrate=${Math.round(44100 * r)},aresample=44100,${atempo(1 / r)}`;
};
const VOICES: Record<string, string> = {
  chipmunk: pitch(7),
  deep: pitch(-5),
  robot: "afftfilt=real='hypot(re,im)*sin(0)':imag='hypot(re,im)*cos(0)':win_size=512:overlap=0.75",
  telephone: "highpass=f=300,lowpass=f=3400,volume=1.5",
  radio: "highpass=f=200,lowpass=f=5000,acompressor=threshold=0.1:ratio=6,volume=1.4",
  cave: "aecho=0.8:0.9:500|1000:0.3|0.2",
  alien: `${pitch(4)},vibrato=f=8:d=0.6`,
  monster: `${pitch(-9)},aecho=0.8:0.8:40:0.3`,
};

const AUDIO_TOOLS: Tool[] = [
  ...AUDIO_CONVERTERS,
  ff({
    id: "audio-converter", name: "Audio Converter", category: "audio", blurb: "Any audio (or video) to MP3, WAV, M4A, OGG, FLAC or Opus.",
    keywords: ["audio converter", "convert audio", "change audio format", "music converter"], accept: AV, label: "Audio files", output: "audio",
    options: [sel("to", "Convert to", "mp3", ["mp3", "wav", "m4a", "ogg", "flac", "opus"]), sel("br", "Bitrate", "192", ["96", "128", "192", "256", "320"])],
    ext: (o) => String(o.to), args: (o, _, e) => ["-i", "{in0}", ...acodec(e, Number(o.br))],
  }),
  {
    id: "compress-audio", name: "Compress Audio", category: "audio", badge: "new", blurb: "Make MP3s any size you type, or choose a quality.",
    keywords: ["compress audio", "reduce mp3 size", "shrink audio", "smaller mp3"], input: { kind: "files", accept: AV, multiple: true, label: "Audio files" }, output: "audio",
    options: [...sizeFields({ quality: 40, max: 1000, min: 500 }), tog("mono", "Mono (best for voice)", true)],
    async run(items, o, ctx) {
      const out: Item[] = [];
      for (const f of needFiles(items, "an audio file")) out.push(await compressAudio(f, o, ctx));
      return out;
    },
  },
  af("audio-fade", "Audio Fade In / Out", "Smooth fade at the start and end of a track.", ["fade audio", "fade in", "fade out", "audio fade"], [num("in", "Fade in", 2, "sec", 0, 0.5), num("out", "Fade out", 3, "sec", 0, 0.5), toFmt],
    (o, m) => `afade=t=in:d=${o.in},afade=t=out:st=${Math.max(0, (m.duration ?? 30) - Number(o.out)).toFixed(2)}:d=${o.out}`, "fade"),
  af("remove-silence", "Remove Silence", "Cut long pauses and dead air from recordings.", ["remove silence", "cut pauses", "trim silence", "dead air", "podcast"], [range("db", "Silence below", -70, -20, -45, "dB"), num("min", "Pauses longer than", 0.6, "sec", 0.1, 0.1), toFmt],
    (o) => `silenceremove=start_periods=1:start_threshold=${o.db}dB:stop_periods=-1:stop_duration=${o.min}:stop_threshold=${o.db}dB`, "nosilence"),
  af("stereo-to-mono", "Stereo to Mono", "Mix both channels into one (half the size).", ["stereo to mono", "mono audio", "single channel"], [toFmt], () => "pan=mono|c0=0.5*c0+0.5*c1", "mono"),
  af("bass-boost", "Bass Booster", "Add punch to the low end of any song.", ["bass boost", "bass booster", "more bass", "low end"], [range("g", "Boost", 2, 20, 8, "dB"), toFmt], (o) => `bass=g=${o.g}:f=110:w=0.6,alimiter=limit=0.95`, "bass"),
  af("audio-equalizer", "Audio Equalizer", "Quick bass, mid and treble control.", ["equalizer", "eq", "treble", "bass", "tone control"], [range("b", "Bass", -15, 15, 3, "dB"), range("m", "Mid", -15, 15, 0, "dB"), range("t", "Treble", -15, 15, 2, "dB"), toFmt],
    (o) => `bass=g=${o.b},equalizer=f=1000:t=q:w=1:g=${o.m},treble=g=${o.t},alimiter=limit=0.95`, "eq"),
  af("audio-echo", "Echo & Reverb", "Add hall, room or canyon echo.", ["echo", "reverb", "hall", "room effect"], [sel("p", "Space", "hall", [["room", "Room"], ["hall", "Hall"], ["canyon", "Canyon"]]), toFmt],
    (o) => ({ room: "aecho=0.8:0.7:40|60:0.3|0.2", hall: "aecho=0.8:0.88:60|120:0.4|0.3", canyon: "aecho=0.8:0.9:700|1200:0.4|0.25" })[String(o.p)] ?? "aecho=0.8:0.88:60:0.4", "echo"),
  af("pitch-shifter", "Pitch Shifter", "Change key without changing speed (−12 to +12 semitones).", ["pitch shift", "change key", "transpose", "pitch changer"], [range("s", "Semitones", -12, 12, 3), toFmt], (o) => pitch(Number(o.s)), "pitch"),
  af("voice-changer", "Voice Changer", "Chipmunk, deep, robot, telephone, radio and more.", ["voice changer", "chipmunk", "robot voice", "deep voice", "funny voice"],
    [sel("v", "Voice", "chipmunk", Object.keys(VOICES).map((k) => [k, k[0].toUpperCase() + k.slice(1)] as [string, string])), toFmt], (o) => VOICES[String(o.v)], "voice"),
  af("audio-noise-reduction", "Audio Noise Reduction", "Reduce hiss, hum and background noise.", ["noise reduction", "remove noise", "denoise audio", "hiss", "clean audio"], [sel("nr", "Strength", "20", [["10", "Light"], ["20", "Medium"], ["35", "Strong"]]), toFmt],
    (o) => `highpass=f=70,afftdn=nr=${o.nr}:nf=-40`, "clean"),
  af("8d-audio", "8D Audio Maker", "Spin the sound around your head (use headphones).", ["8d audio", "3d audio", "spatial", "rotating sound", "headphones"], [range("hz", "Spin speed", 0.05, 0.5, 0.12, "Hz", 0.01), toFmt],
    (o) => `aformat=channel_layouts=stereo,apulsator=hz=${o.hz}:amount=0.9,aecho=0.8:0.6:30:0.15`, "8d"),
  af("vocal-remover", "Vocal Remover (Karaoke)", "Cancel centred vocals for a karaoke track. Works best on stereo studio songs.", ["vocal remover", "karaoke", "instrumental", "remove vocals"], [toFmt],
    () => "aformat=channel_layouts=stereo,pan=stereo|c0=c0-c1|c1=c1-c0,bass=g=3", "karaoke"),
  af("normalize-audio", "Normalize Loudness", "Even out volume to the streaming standard (−14 LUFS).", ["normalize audio", "loudness", "lufs", "volume level", "even volume"], [sel("i", "Target", "-14", [["-14", "−14 LUFS (Spotify/YouTube)"], ["-16", "−16 LUFS (podcasts)"], ["-23", "−23 LUFS (broadcast)"]]), toFmt],
    (o) => `loudnorm=I=${o.i}:TP=-1.5:LRA=11`, "normalized"),
  af("reverse-audio", "Reverse Audio", "Play any sound backwards.", ["reverse audio", "backwards", "reverse song"], [toFmt], () => "areverse", "reversed"),
  af("audio-compressor", "Dynamic Range Compressor", "Tame peaks so quiet and loud parts sit together.", ["compressor", "dynamics", "voice leveller"], [range("r", "Ratio", 2, 12, 4, ":1"), toFmt],
    (o) => `acompressor=threshold=0.08:ratio=${o.r}:attack=10:release=200:makeup=2`, "compressed"),
  af("add-silence", "Add Silence / Padding", "Add quiet time before or after a track.", ["add silence", "pad audio", "gap", "delay start"], [num("pre", "Before", 1, "sec", 0, 0.5), num("post", "After", 2, "sec", 0, 0.5), toFmt],
    (o) => `adelay=${Number(o.pre) * 1000}:all=1,apad=pad_dur=${o.post}`, "padded"),
  af("change-sample-rate", "Change Sample Rate", "Resample to 8, 16, 22, 44.1 or 48 kHz.", ["sample rate", "44100", "48000", "16khz", "resample"], [sel("sr", "Rate", "44100", ["8000", "16000", "22050", "44100", "48000"]), sel("to", "Save as", "wav", ["wav", "mp3", "flac"])],
    (o) => `aresample=${o.sr}`, "resampled"),
  ff({
    id: "ringtone-maker", name: "Ringtone Maker", category: "audio", blurb: "Cut the best 30 seconds of a song into a ringtone, with fades (MP3 or iPhone M4R).",
    keywords: ["ringtone", "ringtone maker", "m4r", "iphone ringtone", "cut song"], accept: AV, label: "A song", output: "audio", multiple: false,
    options: [num("start", "Start", 30, "sec", 0, 0.5), range("len", "Length", 5, 40, 30, "sec"), sel("to", "Phone", "mp3", [["mp3", "Android (MP3)"], ["m4r", "iPhone (M4R)"]])],
    ext: (o) => String(o.to), suffix: "ringtone",
    args: (o) => ["-ss", String(o.start), "-t", String(o.len), "-i", "{in0}", "-af", `afade=t=in:d=1,afade=t=out:st=${Number(o.len) - 2}:d=2`, ...(o.to === "m4r" ? ["-vn", "-c:a", "aac", "-b:a", "192k", "-f", "ipod"] : acodec("mp3", 192))],
  }),
  ff({
    id: "loop-audio", name: "Loop Audio", category: "audio", blurb: "Repeat a track or beat 2 to 20 times.",
    keywords: ["loop audio", "repeat song", "extend audio", "loop beat"], accept: AV, label: "Audio", output: "audio",
    options: [range("n", "Times", 2, 20, 4), toFmt], ext: (o) => String(o.to), suffix: "loop", args: (o, _, e) => ["-stream_loop", String(Number(o.n) - 1), "-i", "{in0}", ...acodec(e)],
  }),
];

const audioJoiner: Tool = {
  id: "audio-joiner", name: "Audio Joiner", category: "audio", badge: "new",
  blurb: "Join songs or voice clips into one file, with optional crossfade.",
  keywords: ["join audio", "merge mp3", "combine audio", "audio merger", "concatenate songs"],
  input: { kind: "files", accept: AV, multiple: true, label: "Audio files (in order)" },
  output: "audio",
  options: [num("xf", "Crossfade", 0, "sec", 0, 0.5), toFmt],
  async run(items, o, ctx) {
    const fs = needFiles(items, "two or more audio files");
    if (fs.length < 2) throw new Error("Add at least two audio files.");
    const xf = Number(o.xf), e = String(o.to);
    const pre = fs.map((_, i) => `[${i}:a]aresample=44100,aformat=channel_layouts=stereo[a${i}]`);
    let graph: string;
    if (xf > 0) {
      let last = "a0";
      const steps = fs.slice(1).map((_, i) => {
        const out = i === fs.length - 2 ? "out" : `x${i}`;
        const s = `[${last}][a${i + 1}]acrossfade=d=${xf}[${out}]`;
        last = out;
        return s;
      });
      graph = [...pre, ...steps].join(";");
    } else graph = [...pre, fs.map((_, i) => `[a${i}]`).join("") + `concat=n=${fs.length}:v=0:a=1[out]`].join(";");
    const data = await runFF(fs.map(inp), [...fs.flatMap((_, i) => ["-i", `{in${i}}`]), "-filter_complex", graph, "-map", "[out]", ...acodec(e), "{out}"], `x.${e}`, ctx);
    return [file(blobOf(data, e), `joined.${e}`)];
  },
};

const splitAudio: Tool = {
  id: "split-audio", name: "Split Audio into Parts", category: "audio", badge: "new",
  blurb: "Cut a long recording into equal chunks, e.g. 10-minute parts.",
  keywords: ["split audio", "cut mp3", "audio parts", "divide recording", "chunks"],
  input: { kind: "files", accept: AV, label: "Audio" },
  output: "audio",
  options: [num("len", "Each part", 600, "sec", 1)],
  async run(items, o, ctx) {
    const [f] = needFiles(items, "an audio file");
    const parts = await runFFMulti([inp(f)], ["-i", "{in0}", ...acodec("mp3"), "-f", "segment", "-segment_time", String(o.len), "{out}"], "part%03d.mp3", ctx);
    return parts.map((p, i) => file(blobOf(p.data, "mp3"), `${baseName(f.name)}-part${i + 1}.mp3`));
  },
};

/* ---------- Web Audio generators & analysers ---------- */
async function renderWav(seconds: number, rate: number, ch: number, build: (ctx: OfflineAudioContext) => void) {
  const off = new OfflineAudioContext(ch, Math.max(1, Math.round(seconds * rate)), rate);
  build(off);
  return encodeWav(await off.startRendering());
}
const genTool = (b: Base & { options: OptionField[]; make: (o: Options) => Promise<Blob>; fname: (o: Options) => string }): Tool => ({
  ...b, badge: b.badge ?? "new", input: { kind: "none" }, output: "audio", options: b.options,
  async run(_, o) {
    return [file(await b.make(o), b.fname(o))];
  },
});

const toneGen = genTool({
  id: "tone-generator", name: "Tone Generator", category: "audio", blurb: "Pure sine, square, saw or triangle tones from 20 Hz to 20 kHz.",
  keywords: ["tone generator", "frequency", "sine wave", "hz", "test tone", "hearing test"],
  options: [num("hz", "Frequency", 440, "Hz", 20), sel("wave", "Wave", "sine", ["sine", "square", "sawtooth", "triangle"]), num("sec", "Duration", 5, "sec", 0.5, 0.5), range("vol", "Volume", 0.05, 1, 0.5, "", 0.05)],
  fname: (o) => `tone-${o.hz}hz-${o.wave}.wav`,
  make: (o) =>
    renderWav(Number(o.sec), 44100, 1, (c) => {
      const os = c.createOscillator(), g = c.createGain();
      os.type = o.wave as OscillatorType;
      os.frequency.value = Number(o.hz);
      g.gain.setValueAtTime(0, 0);
      g.gain.linearRampToValueAtTime(Number(o.vol), 0.02);
      g.gain.setValueAtTime(Number(o.vol), Math.max(0.03, Number(o.sec) - 0.03));
      g.gain.linearRampToValueAtTime(0, Number(o.sec));
      os.connect(g).connect(c.destination);
      os.start();
    }),
});

function noiseBuffer(c: BaseAudioContext, seconds: number, color: string) {
  const n = Math.round(seconds * c.sampleRate), buf = c.createBuffer(2, n, c.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let b0 = 0, b1 = 0, b2 = 0, last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (color === "pink") (b0 = 0.99765 * b0 + w * 0.099046), (b1 = 0.963 * b1 + w * 0.2965164), (b2 = 0.57 * b2 + w * 1.0526913), (d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.11);
      else if (color === "brown") (last = (last + 0.02 * w) / 1.02), (d[i] = last * 3.5);
      else d[i] = w * 0.5;
    }
  }
  return buf;
}
const noiseGen = genTool({
  id: "white-noise-generator", name: "White / Pink / Brown Noise", category: "audio", blurb: "Sleep, focus and baby-calming noise, any length.",
  keywords: ["white noise", "pink noise", "brown noise", "sleep sound", "focus noise", "baby sleep"],
  options: [sel("c", "Colour", "brown", [["white", "White"], ["pink", "Pink"], ["brown", "Brown (deep)"]]), num("min", "Length", 1, "min", 0.1, 0.5), range("vol", "Volume", 0.1, 1, 0.6, "", 0.05)],
  fname: (o) => `${o.c}-noise.wav`,
  make: (o) =>
    renderWav(Number(o.min) * 60, 22050, 2, (c) => {
      const s = c.createBufferSource(), g = c.createGain();
      s.buffer = noiseBuffer(c, Number(o.min) * 60, String(o.c));
      g.gain.value = Number(o.vol);
      s.connect(g).connect(c.destination);
      s.start();
    }),
});
const binaural = genTool({
  id: "binaural-beats", name: "Binaural Beats Generator", category: "audio", blurb: "Delta, theta, alpha or beta beats for headphones.",
  keywords: ["binaural beats", "meditation", "focus music", "alpha waves", "theta"],
  options: [sel("b", "Beat", "10", [["2", "Delta 2 Hz (sleep)"], ["6", "Theta 6 Hz (meditate)"], ["10", "Alpha 10 Hz (relax)"], ["18", "Beta 18 Hz (focus)"]]), num("base", "Carrier", 200, "Hz", 50), num("min", "Length", 2, "min", 0.5, 0.5)],
  fname: (o) => `binaural-${o.b}hz.wav`,
  make: (o) =>
    renderWav(Number(o.min) * 60, 22050, 2, (c) => {
      const m = c.createChannelMerger(2);
      [0, 1].forEach((ch) => {
        const os = c.createOscillator(), g = c.createGain();
        os.frequency.value = Number(o.base) + (ch ? Number(o.b) : 0);
        g.gain.value = 0.3;
        os.connect(g).connect(m, 0, ch);
        os.start();
      });
      m.connect(c.destination);
    }),
});
const metronome = genTool({
  id: "metronome-track", name: "Metronome Track", category: "audio", blurb: "A click track at any BPM and time signature, to practise with.",
  keywords: ["metronome", "click track", "bpm", "practice", "tempo"],
  options: [num("bpm", "Tempo", 100, "BPM", 20), sel("sig", "Beats per bar", "4", ["2", "3", "4", "6"]), num("min", "Length", 1, "min", 0.25, 0.25)],
  fname: (o) => `metronome-${o.bpm}bpm.wav`,
  make: (o) =>
    renderWav(Number(o.min) * 60, 22050, 1, (c) => {
      const step = 60 / Number(o.bpm), n = Math.floor((Number(o.min) * 60) / step);
      for (let i = 0; i < n; i++) {
        const os = c.createOscillator(), g = c.createGain(), t = i * step;
        os.frequency.value = i % Number(o.sig) === 0 ? 1600 : 1000;
        g.gain.setValueAtTime(0.8, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
        os.connect(g).connect(c.destination);
        os.start(t);
        os.stop(t + 0.06);
      }
    }),
});
const DTMF: Record<string, [number, number]> = { "1": [697, 1209], "2": [697, 1336], "3": [697, 1477], "4": [770, 1209], "5": [770, 1336], "6": [770, 1477], "7": [852, 1209], "8": [852, 1336], "9": [852, 1477], "*": [941, 1209], "0": [941, 1336], "#": [941, 1477] };
const dtmf: Tool = {
  id: "dtmf-tones", name: "Phone Keypad Tones (DTMF)", category: "audio", badge: "new",
  blurb: "Turn a number into the beeps a phone keypad makes.",
  keywords: ["dtmf", "keypad tones", "dial tones", "phone beeps"],
  input: { kind: "text", placeholder: "Digits, * and #", sample: "9876543210" },
  output: "audio",
  async run(items) {
    const keys = [...needText(items)].filter((k) => DTMF[k]);
    if (!keys.length) throw new Error("Type digits 0–9, * or #.");
    const blob = await renderWav(keys.length * 0.3 + 0.2, 22050, 1, (c) => {
      keys.forEach((k, i) =>
        DTMF[k].forEach((hz) => {
          const os = c.createOscillator(), g = c.createGain();
          os.frequency.value = hz;
          g.gain.value = 0.3;
          os.connect(g).connect(c.destination);
          os.start(i * 0.3 + 0.1);
          os.stop(i * 0.3 + 0.3);
        }),
      );
    });
    return [file(blob, "dtmf.wav")];
  },
};

async function monoOf(f: FileItem, rate: number) {
  const buf = await decodeAudio(f.blob);
  const off = new OfflineAudioContext(1, Math.ceil(buf.duration * rate), rate);
  const s = off.createBufferSource();
  s.buffer = buf;
  s.connect(off.destination);
  s.start();
  return { data: (await off.startRendering()).getChannelData(0), duration: buf.duration };
}

const waveform: Tool = {
  id: "audio-waveform-image", name: "Waveform Image", category: "audio", badge: "new",
  blurb: "A clean PNG of a track's waveform, for covers, posts and thumbnails.",
  keywords: ["waveform", "sound wave image", "audio visual", "soundwave png"],
  input: { kind: "files", accept: AV, label: "Audio" },
  output: "image",
  options: [sel("style", "Style", "bars", [["bars", "Rounded bars"], ["line", "Mirrored wave"]]), txt("color", "Colour", "#4f8a5b"), tog("bg", "Transparent background", false)],
  async run(items, o) {
    const [f] = needFiles(items, "an audio file");
    const { data } = await monoOf(f, 8000);
    const W = 1600, H = 400, { canvas, ctx } = makeCanvas(W, H);
    if (!o.bg) (ctx.fillStyle = "#f2f4f0"), ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = ctx.strokeStyle = String(o.color);
    const bars = o.style === "bars" ? 120 : W, per = Math.max(1, Math.floor(data.length / bars));
    const peaks = Array.from({ length: bars }, (_, i) => {
      let m = 0;
      for (let j = i * per; j < (i + 1) * per && j < data.length; j++) m = Math.max(m, Math.abs(data[j]));
      return m;
    });
    const top = Math.max(...peaks, 0.01);
    if (o.style === "bars") {
      const bw = W / bars;
      peaks.forEach((p, i) => {
        const h = Math.max(6, (p / top) * (H - 60));
        ctx.beginPath();
        ctx.roundRect(i * bw + bw * 0.2, (H - h) / 2, bw * 0.6, h, bw * 0.3);
        ctx.fill();
      });
    } else {
      ctx.beginPath();
      peaks.forEach((p, i) => ctx.lineTo(i, H / 2 - (p / top) * (H / 2 - 20)));
      for (let i = peaks.length - 1; i >= 0; i--) ctx.lineTo(i, H / 2 + (peaks[i] / top) * (H / 2 - 20));
      ctx.fill();
    }
    return [file(await canvasBlob(canvas), `${baseName(f.name)}-waveform.png`)];
  },
};

function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) ([re[i], re[j]] = [re[j], re[i]]), ([im[i], im[j]] = [im[j], im[i]]);
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let j = 0; j < len / 2; j++) {
        const k = i + j + len / 2, tr = re[k] * cr - im[k] * ci, ti = re[k] * ci + im[k] * cr;
        re[k] = re[i + j] - tr; im[k] = im[i + j] - ti; re[i + j] += tr; im[i + j] += ti;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}
const spectrogram: Tool = {
  id: "audio-spectrogram", name: "Spectrogram", category: "audio", badge: "new",
  blurb: "See the frequencies in a recording over time.",
  keywords: ["spectrogram", "frequency analysis", "spectrum", "audio analysis", "fft"],
  input: { kind: "files", accept: AV, label: "Audio" },
  output: "image",
  async run(items, _, ctx) {
    const [f] = needFiles(items, "an audio file");
    ctx.progress(0.2, "Decoding");
    const { data, duration } = await monoOf(f, 22050);
    const N = 1024, cols = Math.min(1400, Math.max(200, Math.floor(data.length / 256))), hop = Math.max(1, Math.floor((data.length - N) / cols)), rows = 360;
    const { canvas, ctx: c } = makeCanvas(cols, rows + 24);
    const img = c.createImageData(cols, rows);
    const re = new Float32Array(N), im = new Float32Array(N);
    const ramp = (v: number): [number, number, number] => {
      const s: [number, number, number][] = [[10, 15, 12], [47, 90, 58], [143, 185, 150], [201, 215, 122], [255, 250, 230]];
      const x = Math.min(0.9999, Math.max(0, v)) * (s.length - 1), i = Math.floor(x), t = x - i;
      return [0, 1, 2].map((k) => s[i][k] + (s[i + 1][k] - s[i][k]) * t) as [number, number, number];
    };
    for (let x = 0; x < cols; x++) {
      for (let i = 0; i < N; i++) (re[i] = (data[x * hop + i] ?? 0) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N))), (im[i] = 0);
      fft(re, im);
      for (let y = 0; y < rows; y++) {
        const bin = Math.floor(Math.pow((rows - y) / rows, 2) * (N / 2 - 1)) + 1;
        const db = 20 * Math.log10(Math.hypot(re[bin], im[bin]) + 1e-6);
        const [r, g, b] = ramp((db + 20) / 70), p = (y * cols + x) * 4;
        img.data[p] = r; img.data[p + 1] = g; img.data[p + 2] = b; img.data[p + 3] = 255;
      }
      if (x % 100 === 0) ctx.progress(0.3 + (0.6 * x) / cols, "Analysing");
    }
    c.fillStyle = "#0a0f0c";
    c.fillRect(0, 0, cols, rows + 24);
    c.putImageData(img, 0, 0);
    c.fillStyle = "#c9d77a";
    c.font = "12px sans-serif";
    c.fillText(`0 s → ${duration.toFixed(1)} s · 0 – 11 kHz`, 8, rows + 16);
    return [file(await canvasBlob(canvas), `${baseName(f.name)}-spectrogram.png`)];
  },
};

const bpm: Tool = {
  id: "bpm-detector", name: "BPM Detector", category: "audio", badge: "new",
  blurb: "Find the tempo of a song in beats per minute.",
  keywords: ["bpm", "tempo", "beats per minute", "bpm finder", "song tempo"],
  input: { kind: "files", accept: AV, label: "A song" },
  output: "text",
  async run(items) {
    const [f] = needFiles(items, "a song");
    const rate = 11025, { data, duration } = await monoOf(f, rate);
    const hop = 256, len = Math.min(data.length, rate * 90), frames = Math.floor(len / hop) - 1, fps = rate / hop;
    const env = new Float32Array(frames);
    let prev = 0;
    for (let i = 0; i < frames; i++) {
      let e = 0;
      for (let j = 0; j < hop * 2 && i * hop + j < len; j++) e += data[i * hop + j] ** 2;
      env[i] = Math.max(0, e - prev);
      prev = e;
    }
    let best = 0, bestLag = 0, total = 0;
    const scores: [number, number][] = [];
    for (let b = 60; b <= 200; b += 0.5) {
      const lag = (60 / b) * fps;
      let s = 0;
      for (let i = 0; i + lag * 2 < frames; i++) s += env[i] * (env[Math.round(i + lag)] + 0.5 * env[Math.round(i + lag * 2)]);
      scores.push([b, s]);
      total += s;
      if (s > best) (best = s), (bestLag = b);
    }
    const conf = Math.min(99, Math.round((best / (total / scores.length) - 1) * 40));
    return [statsItem([
      { label: "Tempo", value: `${Math.round(bestLag)} BPM` },
      { label: "Half / double", value: `${Math.round(bestLag / 2)} / ${Math.round(bestLag * 2)} BPM` },
      { label: "Confidence", value: `${Math.max(5, conf)}%` },
      { label: "Analysed", value: `${Math.min(duration, 90).toFixed(0)} s of ${duration.toFixed(0)} s` },
    ])];
  },
};

/* ======================= MEDIA ======================= */

type Cue = { start: number; end: number; text: string };
const parseTime = (s: string) => {
  const m = /(?:(\d+):)?(\d+):(\d+)[.,](\d+)/.exec(s);
  return m ? (+(m[1] ?? 0)) * 3600 + +m[2] * 60 + +m[3] + +m[4].padEnd(3, "0").slice(0, 3) / 1000 : 0;
};
const fmtTime = (t: number, sep: "," | ".") => {
  t = Math.max(0, t);
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = Math.floor(t % 60), ms = Math.round((t % 1) * 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}${sep}${String(Math.min(ms, 999)).padStart(3, "0")}`;
};
export function parseSubs(src: string): Cue[] {
  return src
    .replace(/\r/g, "")
    .replace(/^WEBVTT.*\n/, "")
    .split(/\n\s*\n/)
    .map((block) => {
      const lines = block.trim().split("\n");
      const i = lines.findIndex((l) => l.includes("-->"));
      if (i < 0) return null;
      const [a, b] = lines[i].split("-->");
      return { start: parseTime(a), end: parseTime(b), text: lines.slice(i + 1).join("\n") };
    })
    .filter((c): c is Cue => !!c);
}
const toSrt = (cues: Cue[]) => cues.map((c, i) => `${i + 1}\n${fmtTime(c.start, ",")} --> ${fmtTime(c.end, ",")}\n${c.text}`).join("\n\n") + "\n";
const toVtt = (cues: Cue[]) => "WEBVTT\n\n" + cues.map((c) => `${fmtTime(c.start, ".")} --> ${fmtTime(c.end, ".")}\n${c.text}`).join("\n\n") + "\n";
const SUB_SAMPLE = "1\n00:00:01,000 --> 00:00:03,500\nHello and welcome!\n\n2\n00:00:04,000 --> 00:00:06,000\nLet's get started.";
const subTool = (id: string, name: string, blurb: string, keywords: string[], fn: (c: Cue[], o: Options, src: string) => string, options?: OptionField[]) =>
  textTool({ id, name, category: "media", blurb, keywords, options, badge: "new", sample: SUB_SAMPLE, placeholder: "Paste SRT or VTT subtitles, or drop the file…", fn: (t, o) => {
    const cues = parseSubs(t);
    if (!cues.length) throw new Error("No subtitle cues found. Paste SRT or VTT text.");
    return fn(cues, o, t);
  } });

const MEDIA_TOOLS: Tool[] = [
  subTool("srt-to-vtt", "SRT to VTT", "Convert SubRip subtitles to WebVTT for web players.", ["srt to vtt", "subtitle converter", "webvtt"], (c) => toVtt(c)),
  subTool("vtt-to-srt", "VTT to SRT", "Convert WebVTT captions to SRT for VLC and editors.", ["vtt to srt", "captions to srt", "youtube captions"], (c) => toSrt(c)),
  subTool("subtitle-shift", "Subtitle Sync / Shift", "Fix out-of-sync subtitles by shifting every line.", ["subtitle sync", "shift subtitles", "subtitle delay", "srt offset"],
    (c, o) => {
      const d = Number(o.ms) / 1000;
      const out = c.map((x) => ({ ...x, start: x.start + d, end: x.end + d }));
      return o.to === "vtt" ? toVtt(out) : toSrt(out);
    }, [{ key: "ms", label: "Shift by", type: "number", default: 500, step: 100, suffix: "ms (− = earlier)" }, sel("to", "Output", "srt", ["srt", "vtt"])]),
  subTool("subtitle-fps-converter", "Subtitle Speed / FPS Fix", "Stretch timings when subtitles drift (e.g. 25 → 23.976 fps).", ["subtitle fps", "subtitle drift", "framerate subtitles"],
    (c, o) => {
      const r = Number(o.from) / Number(o.to);
      return toSrt(c.map((x) => ({ ...x, start: x.start * r, end: x.end * r })));
    }, [sel("from", "From fps", "25", ["23.976", "24", "25", "29.97", "30"]), sel("to", "To fps", "23.976", ["23.976", "24", "25", "29.97", "30"])]),
  subTool("subtitle-to-text", "Subtitles to Transcript", "Strip timings to get a clean, readable transcript.", ["subtitle to text", "srt to txt", "transcript from captions"],
    (c, o) => (o.times ? c.map((x) => `[${fmtTime(x.start, ".").slice(0, 8)}] ${x.text.replace(/<[^>]+>/g, "")}`).join("\n") : c.map((x) => x.text.replace(/<[^>]+>/g, "").replace(/\n/g, " ")).join(" ").replace(/\s+/g, " ")),
    [tog("times", "Keep timestamps")]),
  textTool({
    id: "text-to-srt", name: "Text to SRT Subtitles", category: "media", badge: "new", blurb: "Turn a script into timed subtitles at a reading speed.",
    keywords: ["text to srt", "make subtitles", "script to captions", "srt maker"], sample: "Welcome to Kitnuvo. Every tool runs on your device. Nothing is uploaded.",
    options: [range("wps", "Words per second", 1.5, 4, 2.5, "", 0.1), range("max", "Words per caption", 4, 16, 8)],
    fn: (t, o) => {
      const words = t.split(/\s+/).filter(Boolean), cues: Cue[] = [];
      let at = 0;
      for (let i = 0; i < words.length; i += Number(o.max)) {
        const chunk = words.slice(i, i + Number(o.max)), d = Math.max(1, chunk.length / Number(o.wps));
        cues.push({ start: at, end: at + d, text: chunk.join(" ") });
        at += d;
      }
      return toSrt(cues);
    },
  }),
  textTool({
    id: "timecode-converter", name: "Timecode Converter", category: "media", badge: "new", blurb: "Seconds ⇄ HH:MM:SS ⇄ frames at any frame rate.",
    keywords: ["timecode", "smpte", "frames to seconds", "hh:mm:ss", "seconds to minutes"], sample: "01:02:03:12\n3723.5\n93600 frames",
    options: [sel("fps", "Frame rate", "25", ["23.976", "24", "25", "29.97", "30", "50", "60"])],
    fn: (t, o) => {
      const fps = Number(o.fps);
      return t.split("\n").filter((l) => l.trim()).map((l) => {
        let s: number;
        const tc = /^(\d+):(\d+):(\d+)(?:[:;](\d+))?(?:\.(\d+))?$/.exec(l.trim());
        if (tc) s = +tc[1] * 3600 + +tc[2] * 60 + +tc[3] + (tc[4] ? +tc[4] / fps : 0) + (tc[5] ? +`0.${tc[5]}` : 0);
        else if (/frames?/i.test(l)) s = parseFloat(l) / fps;
        else s = parseFloat(l);
        if (!isFinite(s)) return `${l} → ?`;
        const f = Math.round((s % 1) * fps);
        return `${l.trim()}\n  seconds: ${nf(s, 3)}\n  HH:MM:SS.mmm: ${fmtTime(s, ".")}\n  SMPTE @${fps}: ${fmtTime(s, ".").slice(0, 8)}:${String(f).padStart(2, "0")}\n  frames: ${Math.round(s * fps)}`;
      }).join("\n\n");
    },
  }),
  calcTool({
    id: "video-file-size-calculator", name: "Video File Size Calculator", category: "media", badge: "new", blurb: "Estimate file size from bitrate and length, or the bitrate to hit a size.",
    keywords: ["video size calculator", "bitrate calculator", "file size estimate", "mbps to gb"],
    fields: [["min", "Length", 10, "min"], ["vk", "Video bitrate", 5000, "kbps"], ["ak", "Audio bitrate", 128, "kbps"], ["target", "Target size (for bitrate)", 100, "MB"]],
    fn: (v) => {
      const s = v.min * 60, bytes = ((v.vk + v.ak) * 1000 * s) / 8, need = (v.target * 8 * 1e6) / s / 1000 - v.ak;
      return [
        { label: "Estimated size", value: formatBytes(bytes) },
        { label: "Per minute", value: formatBytes(bytes / v.min) },
        { label: `Video bitrate for ${v.target} MB`, value: need > 0 ? `${Math.round(need)} kbps` : "Too small for this length" },
      ];
    },
  }),
  calcTool({
    id: "audio-file-size-calculator", name: "Audio Bitrate & Size Calculator", category: "media", badge: "new", blurb: "MP3/WAV size for a length, or minutes that fit in a size.",
    keywords: ["audio size", "mp3 size", "wav size", "bitrate", "podcast size"],
    fields: [["min", "Length", 60, "min"], sel("br", "Format", "128", [["64", "MP3 64 kbps"], ["128", "MP3 128 kbps"], ["192", "MP3 192 kbps"], ["320", "MP3 320 kbps"], ["1411", "WAV CD (1411 kbps)"]])],
    fn: (v) => [
      { label: "Size", value: formatBytes((v.br * 1000 * v.min * 60) / 8) },
      { label: "Minutes per 100 MB", value: nf((100 * 8 * 1024 * 1024) / (v.br * 1000) / 60, 1) },
    ],
  }),
  {
    id: "media-duration-total", name: "Total Duration of Media Files", category: "media", badge: "new",
    blurb: "Add up the running time of many songs, lectures or clips.",
    keywords: ["total duration", "playlist length", "sum video length", "course length", "total time"],
    input: { kind: "files", accept: AV, multiple: true, label: "Audio or video files" },
    output: "text",
    async run(items) {
      const rows: (string | number)[][] = [];
      let sum = 0;
      for (const f of needFiles(items, "media files")) {
        const d = (await probe(f.blob)).duration ?? 0;
        sum += d;
        rows.push([f.name, d ? fmtTime(d, ".").slice(0, 8) : "unreadable", formatBytes(f.blob.size)]);
      }
      rows.push(["Total", fmtTime(sum, ".").slice(0, 8), `${rows.length} files`]);
      return [text(`Total: ${fmtTime(sum, ".").slice(0, 8)} (${nf(sum / 60, 1)} min) across ${rows.length - 1} files`, { view: { type: "table", head: ["File", "Duration", "Size"], rows } })];
    },
  },
  {
    id: "exif-viewer", name: "Photo EXIF Viewer", category: "media", badge: "new",
    blurb: "See camera, lens, settings, date and GPS hidden in a photo.",
    keywords: ["exif", "photo metadata", "camera info", "gps location photo", "image metadata viewer"],
    input: { kind: "files", accept: "image/jpeg,.jpg,.jpeg", multiple: true, label: "JPG photos" },
    output: "text",
    async run(items) {
      const out: Item[] = [];
      for (const f of needFiles(items, "a JPG photo")) {
        const tags = readExif(new DataView(await f.blob.arrayBuffer()));
        const rows = Object.entries(tags).map(([k, v]) => [k, v]);
        out.push(text(rows.length ? rows.map(([k, v]) => `${k}: ${v}`).join("\n") : `${f.name}: no EXIF data (it may have been stripped).`, { name: f.name, view: rows.length ? { type: "table", head: ["Tag", "Value"], rows } : undefined }));
      }
      return out;
    },
  },
];

const EXIF_TAGS: Record<number, string> = {
  0x010f: "Camera make", 0x0110: "Camera model", 0x0112: "Orientation", 0x0131: "Software", 0x0132: "Modified", 0x013b: "Artist", 0x8298: "Copyright",
  0x829a: "Exposure", 0x829d: "F-number", 0x8827: "ISO", 0x9003: "Taken", 0x920a: "Focal length", 0x9209: "Flash", 0xa002: "Width", 0xa003: "Height", 0xa434: "Lens", 0xa405: "Focal length (35mm)",
};
export function readExif(v: DataView): Record<string, string> {
  const out: Record<string, string> = {};
  if (v.getUint16(0) !== 0xffd8) return out;
  let p = 2;
  while (p < v.byteLength - 4) {
    const marker = v.getUint16(p), size = v.getUint16(p + 2);
    if (marker === 0xffe1 && v.getUint32(p + 4) === 0x45786966) {
      const t = p + 10, le = v.getUint16(t) === 0x4949;
      const u16 = (o: number) => v.getUint16(t + o, le), u32 = (o: number) => v.getUint32(t + o, le);
      const val = (e: number): string | number[] => {
        const type = u16(e + 2), n = u32(e + 4), off = n * ([0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8][type] ?? 1) > 4 ? u32(e + 8) : e + 8;
        if (type === 2) return Array.from({ length: Math.max(0, n - 1) }, (_, i) => String.fromCharCode(v.getUint8(t + off + i))).join("").trim();
        if (type === 3) return Array.from({ length: n }, (_, i) => u16(off + i * 2));
        if (type === 4) return Array.from({ length: n }, (_, i) => u32(off + i * 4));
        if (type === 5 || type === 10) return Array.from({ length: n }, (_, i) => u32(off + i * 8) / (u32(off + i * 8 + 4) || 1));
        return [];
      };
      const ifd = (o: number, gps = false) => {
        const n = u16(o);
        for (let i = 0; i < n; i++) {
          const e = o + 2 + i * 12, tag = u16(e), x = val(e);
          if (tag === 0x8769) ifd((x as number[])[0]);
          else if (tag === 0x8825) ifd((x as number[])[0], true);
          else if (gps) out[`GPS ${tag}`] = Array.isArray(x) ? x.map((y) => +y.toFixed(5)).join(", ") : x;
          else if (EXIF_TAGS[tag]) {
            const name = EXIF_TAGS[tag];
            let s = Array.isArray(x) ? x.map((y) => +y.toFixed(4)).join(", ") : x;
            if (tag === 0x829a && Array.isArray(x) && x[0] < 1) s = `1/${Math.round(1 / x[0])} s`;
            if (tag === 0x829d) s = `f/${s}`;
            if (tag === 0x920a || tag === 0xa405) s = `${s} mm`;
            out[name] = String(s);
          }
        }
      };
      ifd(u32(4));
      const g = (k: number) => out[`GPS ${k}`];
      if (g(2) && g(4)) {
        const dms = (s: string) => s.split(", ").map(Number).reduce((a, x, i) => a + x / [1, 60, 3600][i], 0);
        const lat = dms(g(2)) * (g(1) === "S" ? -1 : 1), lon = dms(g(4)) * (g(3) === "W" ? -1 : 1);
        out["GPS location"] = `${lat.toFixed(6)}, ${lon.toFixed(6)}`;
      }
      for (const k of Object.keys(out)) if (k.startsWith("GPS ") && k !== "GPS location") delete out[k];
      return out;
    }
    p += 2 + size;
  }
  return out;
}

/* ---------- GIF & slideshow (ffmpeg) ---------- */
const GIF = "image/gif,.gif";
const GIF_TOOLS: Tool[] = [
  ff({
    id: "gif-to-mp4", name: "GIF to MP4", category: "media", blurb: "Turn a heavy GIF into a tiny MP4 that plays everywhere.",
    keywords: ["gif to mp4", "gif to video", "convert gif"], accept: GIF, label: "GIFs", output: "files", ext: "mp4",
    args: () => ["-i", "{in0}", "-movflags", "+faststart", ...vf(), ...H264],
  }),
  ff({
    id: "gif-to-webm", name: "GIF to WebM", category: "media", blurb: "GIF to WebM video for websites.",
    keywords: ["gif to webm", "gif video"], accept: GIF, label: "GIFs", output: "files", ext: "webm", args: (_, __, e) => ["-i", "{in0}", ...vf(), ...vcodec(e), "-an"],
  }),
  {
    id: "compress-gif", name: "Compress GIF", category: "media", badge: "new", blurb: "Shrink a GIF to any size you type, or by quality.",
    keywords: ["compress gif", "reduce gif size", "gif optimizer", "smaller gif"], input: { kind: "files", accept: GIF, multiple: true, label: "GIFs" }, output: "image",
    options: sizeFields({ quality: 55, max: 1000, min: 200 }),
    async run(items, o, ctx) {
      const out: Item[] = [];
      for (const f of needFiles(items, "a GIF")) out.push(await compressGif(f, o, ctx));
      return out;
    },
  },
  ff({
    id: "gif-speed", name: "Change GIF Speed", category: "media", blurb: "Speed a GIF up or slow it down.",
    keywords: ["gif speed", "slow gif", "fast gif", "gif speed changer"], accept: GIF, label: "GIFs", output: "image",
    options: [sel("s", "Speed", "2", [["0.25", "0.25×"], ["0.5", "0.5×"], ["1.5", "1.5×"], ["2", "2×"], ["3", "3×"]])], ext: "gif", suffix: "speed",
    args: (o) => ["-i", "{in0}", "-vf", `setpts=PTS/${o.s},split[a][b];[a]palettegen[p];[b][p]paletteuse`, "-loop", "0"],
  }),
  ff({
    id: "reverse-gif", name: "Reverse GIF", category: "media", blurb: "Play a GIF backwards, or forward-and-back.",
    keywords: ["reverse gif", "backwards gif", "rewind gif", "ping pong gif"], accept: GIF, label: "GIFs", output: "image",
    options: [tog("pp", "Forward then backward (boomerang)")], ext: "gif", suffix: "reversed",
    args: (o) => ["-i", "{in0}", "-filter_complex", o.pp ? "[0:v]split[a][b];[b]reverse[r];[a][r]concat=n=2:v=1,split[c][d];[c]palettegen[p];[d][p]paletteuse" : "[0:v]reverse,split[c][d];[c]palettegen[p];[d][p]paletteuse", "-loop", "0"],
  }),
  ff({
    id: "resize-gif", name: "Resize / Crop GIF", category: "media", blurb: "Resize a GIF, or crop it square, keeping the animation.",
    keywords: ["resize gif", "crop gif", "gif dimensions", "square gif"], accept: GIF, label: "GIFs", output: "image",
    options: [sel("w", "Width", "320", ["128", "240", "320", "480", "640"]), tog("sq", "Crop to square")], ext: "gif", suffix: "resized",
    args: (o) => ["-i", "{in0}", "-vf", `${o.sq ? "crop='min(iw,ih)':'min(iw,ih)'," : ""}scale=${o.w}:-1:flags=lanczos,split[a][b];[a]palettegen[p];[b][p]paletteuse`, "-loop", "0"],
  }),
];

type Decoder = { tracks: { ready: Promise<void>; selectedTrack?: { frameCount: number } }; decode: (o: { frameIndex: number }) => Promise<{ image: VideoFrame & { duration: number | null } }>; close: () => void };
const webpToGif: Tool = {
  id: "webp-to-gif", name: "Animated WebP to GIF", category: "media", badge: "new",
  blurb: "Convert animated WebP stickers to GIF.",
  keywords: ["webp to gif", "animated webp", "sticker to gif"],
  input: { kind: "files", accept: "image/webp,.webp", multiple: true, label: "WebP files" },
  output: "image",
  async run(items, _, ctx) {
    const ID = (globalThis as unknown as { ImageDecoder?: new (o: { data: ReadableStream | ArrayBuffer; type: string }) => Decoder }).ImageDecoder;
    if (!ID) throw new Error("This needs a Chromium browser (Chrome, Edge, Brave) for animated WebP.");
    const out: Item[] = [];
    for (const f of needFiles(items, "WebP files")) {
      const d = new ID({ data: await f.blob.arrayBuffer(), type: "image/webp" });
      await d.tracks.ready;
      const n = Math.min(120, d.tracks.selectedTrack?.frameCount ?? 1), frames: FFInput[] = [];
      let total = 0;
      for (let i = 0; i < n; i++) {
        const { image } = await d.decode({ frameIndex: i });
        const { canvas, ctx: c } = makeCanvas(image.displayWidth, image.displayHeight);
        c.drawImage(image as unknown as CanvasImageSource, 0, 0);
        total += (image.duration ?? 100000) / 1e6;
        image.close();
        frames.push({ name: `f${i}.png`, data: await canvasBlob(canvas) });
      }
      d.close();
      const fps = Math.max(1, Math.min(50, Math.round(n / Math.max(0.1, total))));
      const list = frames.map((_, i) => `{in${i}}`);
      const data = n === 1
        ? await runFF(frames, ["-i", "{in0}", "{out}"], "x.gif", ctx)
        : await runFF(frames, [...list.flatMap((x) => ["-i", x]), "-filter_complex", list.map((_, i) => `[${i}:v]`).join("") + `concat=n=${n}:v=1:a=0,settb=1/${fps},setpts=N,fps=${fps},split[a][b];[a]palettegen[p];[b][p]paletteuse`, "-loop", "0", "{out}"], "x.gif", ctx);
      out.push(file(blobOf(data, "gif"), outName(f, "gif")));
    }
    return out;
  },
};

const gifFrames: Tool = {
  id: "gif-to-frames", name: "GIF to Frames (PNG)", category: "media", badge: "new",
  blurb: "Split a GIF into every frame as PNG images.",
  keywords: ["gif frames", "split gif", "extract frames from gif", "gif to png"],
  input: { kind: "files", accept: GIF, label: "GIF" },
  output: "image",
  options: [range("max", "Max frames", 5, 120, 40)],
  async run(items, o, ctx) {
    const [f] = needFiles(items, "a GIF");
    const parts = await runFFMulti([inp(f)], ["-i", "{in0}", "-frames:v", String(o.max), "-vsync", "0", "{out}"], "frame%03d.png", ctx);
    return parts.map((p, i) => file(blobOf(p.data, "png"), `${baseName(f.name)}-frame-${String(i + 1).padStart(3, "0")}.png`));
  },
};

async function slideshow(fs: FileItem[], o: Options, ctx: RunContext, gif: boolean) {
  const imgs = fs.filter((f) => /image/.test(f.blob.type) || /\.(png|jpe?g|webp|bmp)$/i.test(f.name));
  if (imgs.length < 2 && !gif) throw new Error("Add at least two images.");
  if (!imgs.length) throw new Error("Add some images.");
  const [W, H] = String(o.size).split("x").map(Number), d = Number(o.sec), fps = gif ? Number(o.fps ?? 10) : 25;
  const chains = imgs.map((_, i) => `[${i}:v]scale=${W}:${H}:force_original_aspect_ratio=decrease,pad=${W}:${H}:(ow-iw)/2:(oh-ih)/2:color=${o.bg ?? "black"},setsar=1,fps=${fps},format=yuv420p[v${i}]`);
  const cat = imgs.map((_, i) => `[v${i}]`).join("") + `concat=n=${imgs.length}:v=1:a=0${gif ? ",split[a][b];[a]palettegen[p];[b][p]paletteuse[v]" : "[v]"}`;
  const ins = imgs.flatMap((_, i) => ["-loop", "1", "-t", String(d), "-i", `{in${i}}`]);
  const audio = gif ? undefined : fs.find((f) => /audio/.test(f.blob.type) || /\.(mp3|wav|m4a|ogg)$/i.test(f.name));
  const e = gif ? "gif" : "mp4";
  const args = [...ins, ...(audio ? ["-i", `{in${imgs.length}}`] : []), "-filter_complex", [...chains, cat].join(";"), "-map", "[v]", ...(audio ? ["-map", `${imgs.length}:a`, "-shortest", ...AAC] : []), ...(gif ? ["-loop", "0"] : [...H264, "-movflags", "+faststart"]), "{out}"];
  const data = await runFF([...imgs.map(inp), ...(audio ? [inp(audio)] : [])], args, `x.${e}`, ctx, imgs.length * d);
  return file(blobOf(data, e), `slideshow.${e}`);
}
const imagesToVideo: Tool = {
  id: "images-to-video", name: "Photo Slideshow Maker", category: "media", badge: "new",
  blurb: "Turn photos (plus an optional song) into an MP4 slideshow.",
  keywords: ["slideshow", "images to video", "photos to video", "photo video maker", "pictures with music"],
  input: { kind: "files", accept: `image/*,${AUD}`, multiple: true, label: "Photos (+ optional song)" },
  output: "files",
  options: [num("sec", "Seconds per photo", 3, "sec", 0.5, 0.5), sel("size", "Size", "1280x720", [["1280x720", "16:9 (720p)"], ["720x1280", "9:16 (Reels)"], ["1080x1080", "1:1 square"], ["1920x1080", "16:9 (1080p, slower)"]]), sel("bg", "Fill", "black", ["black", "white"])],
  run: async (items, o, ctx) => [await slideshow(needFiles(items, "photos"), o, ctx, false)],
};
const imagesToGif: Tool = {
  id: "images-to-gif", name: "Images to GIF", category: "media", badge: "new",
  blurb: "Make an animated GIF from a set of images.",
  keywords: ["images to gif", "gif maker", "photos to gif", "animated gif from images"],
  input: { kind: "files", accept: "image/*", multiple: true, label: "Images (in order)" },
  output: "image",
  options: [num("sec", "Seconds per image", 0.5, "sec", 0.05, 0.05), sel("size", "Size", "480x480", [["480x480", "480 square"], ["640x360", "640×360"], ["360x640", "360×640"], ["320x320", "320 square"]]), sel("bg", "Fill", "white", ["white", "black"])],
  run: async (items, o, ctx) => [await slideshow(needFiles(items, "images"), { ...o, fps: Math.max(2, Math.min(20, Math.round(1 / Number(o.sec)) * 2)) }, ctx, true)],
};
const audioToVideo: Tool = {
  id: "audio-to-video", name: "Audio + Image to Video", category: "media", badge: "new",
  blurb: "Put a song or podcast over a cover image, ready for YouTube.",
  keywords: ["audio to video", "mp3 to mp4", "podcast video", "song with picture", "music video"],
  input: { kind: "files", accept: `image/*,${AUD}`, multiple: true, label: "An image + an audio file" },
  output: "files",
  async run(items, _, ctx) {
    const fs = needFiles(items, "an image and an audio file");
    const img = pick(fs, /image|\.(png|jpe?g|webp)$/i), a = fs.find((f) => f !== img && /audio|\.(mp3|wav|m4a|ogg|flac)$/i.test(f.blob.type + f.name));
    if (!img || !a) throw new Error("Drop one image and one audio file.");
    const m = await probe(a.blob);
    const data = await runFF([inp(img), inp(a)], ["-loop", "1", "-framerate", "2", "-i", "{in0}", "-i", "{in1}", "-vf", "scale='min(1280,iw)':-2,pad=ceil(iw/2)*2:ceil(ih/2)*2", ...H264, "-tune", "stillimage", ...AAC, "-shortest", "-movflags", "+faststart", "{out}"], "x.mp4", ctx, m.duration);
    return [file(blobOf(data, "mp4"), outName(a, "mp4", "video"))];
  },
};

/* ---------- Recorders (camera / screen) ---------- */
async function record(stream: MediaStream, seconds: number, ctx: RunContext, mime = "video/webm") {
  const rec = new MediaRecorder(stream, MediaRecorder.isTypeSupported(mime) ? { mimeType: mime } : undefined);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));
  rec.start(500);
  const t0 = Date.now();
  await new Promise<void>((r) => {
    const tick = setInterval(() => {
      const s = (Date.now() - t0) / 1000;
      ctx.progress(Math.min(1, s / seconds), `Recording… ${Math.floor(s)} / ${seconds} s (press Stop to end early)`);
      if (s >= seconds || ctx.signal.aborted || stream.getTracks().every((t) => t.readyState === "ended")) (clearInterval(tick), r());
    }, 250);
  });
  rec.stop();
  await done;
  stream.getTracks().forEach((t) => t.stop());
  return new Blob(chunks, { type: rec.mimeType || mime });
}
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[T:]/g, "-");
const RECORDERS: Tool[] = [
  {
    id: "screen-recorder", name: "Screen Recorder", category: "media", badge: "new",
    blurb: "Record your screen, a window or a tab, with sound. No install, no watermark.",
    keywords: ["screen recorder", "record screen", "screen capture", "tutorial recording", "capture tab"],
    input: { kind: "none" }, output: "files",
    options: [num("sec", "Max length", 60, "sec", 5, 5), tog("mic", "Include microphone", false)],
    async run(_, o, ctx) {
      const screen = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: true });
      if (o.mic) {
        const mic = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null);
        mic?.getAudioTracks().forEach((t) => screen.addTrack(t));
      }
      return [file(await record(screen, Number(o.sec), ctx), `screen-${stamp()}.webm`)];
    },
  },
  {
    id: "webcam-recorder", name: "Webcam Video Recorder", category: "media", badge: "new",
    blurb: "Record a video message from your camera and mic.",
    keywords: ["webcam recorder", "record video", "camera recorder", "video message", "selfie video"],
    input: { kind: "none" }, output: "files",
    options: [num("sec", "Length", 15, "sec", 3, 1), sel("q", "Quality", "720", [["480", "480p"], ["720", "720p"], ["1080", "1080p"]])],
    async run(_, o, ctx) {
      const s = await navigator.mediaDevices.getUserMedia({ video: { height: Number(o.q) }, audio: true });
      return [file(await record(s, Number(o.sec), ctx), `webcam-${stamp()}.webm`)];
    },
  },
  {
    id: "voice-recorder", name: "Voice Recorder", category: "media", badge: "new",
    blurb: "Record your voice for notes, demos or voice-overs.",
    keywords: ["voice recorder", "record audio", "dictaphone", "mic recorder", "voice memo"],
    input: { kind: "none" }, output: "audio",
    options: [num("sec", "Max length", 60, "sec", 3, 5), tog("clean", "Echo cancel & noise suppression", true)],
    async run(_, o, ctx) {
      const s = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: !!o.clean, noiseSuppression: !!o.clean } });
      return [file(await record(s, Number(o.sec), ctx, "audio/webm"), `voice-${stamp()}.webm`)];
    },
  },
  {
    id: "webcam-photo", name: "Camera Photo Booth", category: "media", badge: "new",
    blurb: "Snap a photo from your webcam after a countdown, mirrored or not.",
    keywords: ["webcam photo", "take picture", "camera", "selfie", "photo booth"],
    input: { kind: "none" }, output: "image",
    options: [range("delay", "Countdown", 0, 10, 3, "sec"), tog("mirror", "Mirror", true), sel("n", "Shots", "1", ["1", "3", "4"])],
    async run(_, o, ctx) {
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: 1280, height: 720 } });
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      v.srcObject = s;
      await v.play();
      const out: Item[] = [];
      try {
        for (let k = 0; k < Number(o.n); k++) {
          for (let i = Number(o.delay); i > 0; i--) (ctx.progress(k / Number(o.n), `Shot ${k + 1}: ${i}…`), await new Promise((r) => setTimeout(r, 1000)));
          const { canvas, ctx: c } = makeCanvas(v.videoWidth, v.videoHeight);
          if (o.mirror) (c.translate(canvas.width, 0), c.scale(-1, 1));
          c.drawImage(v, 0, 0);
          out.push(file(await canvasBlob(canvas, "image/jpeg", 0.92), `photo-${stamp()}-${k + 1}.jpg`));
        }
      } finally {
        s.getTracks().forEach((t) => t.stop());
      }
      return out;
    },
  },
];

export const AV_TOOLS: Tool[] = [
  ...VIDEO_TOOLS, thumbnail, mergeVideos, replaceAudio, watermarkVideo, splitVideo,
  ...AUDIO_TOOLS, audioJoiner, splitAudio, toneGen, noiseGen, binaural, metronome, dtmf, waveform, spectrogram, bpm,
  ...MEDIA_TOOLS, ...GIF_TOOLS, webpToGif, gifFrames, imagesToVideo, imagesToGif, audioToVideo, ...RECORDERS,
];
