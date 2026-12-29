// Saves a Studio video. Every frame is drawn with the same code as the preview, then packed into an MP4 or GIF on this device.
import { blobOf, runFF, type FFInput } from "@/lib/ffmpeg";
import { encodeWav } from "@/lib/helpers";
import { readyFonts } from "@/lib/paint";
import type { RunContext } from "@/lib/types";
import { plainCanvas, readyPage, toObj } from "./draw";
import { framesOf, type Frames } from "./frames";
import { audioOf, RATE } from "./media";
import { clipGain, cueLayer, drawMovie, isOn, layerGain, layerTime, lengthOf, place, soundGain, srcTime, type Movie } from "./movie";
import { page } from "./model";
import { loadPic } from "./store";

const stop = (ctx: RunContext) => {
  if (ctx.signal.aborted) throw new DOMException("Stopped", "AbortError");
};
/** Lets the page breathe. Unlike a timer, this isn't slowed down in a background tab. */
const breathe = () => new Promise<void>((r) => { const c = new MessageChannel(); c.port1.onmessage = () => (c.port1.close(), r()); c.port2.postMessage(0); });

/** Fonts and pictures a video needs before its first frame. */
export async function readyMovie(m: Movie) {
  const texts = m.layers.filter((l) => l.k === "text").map(toObj);
  if (m.cues.length) texts.push(toObj(cueLayer(m, m.cues[0], 0)));
  await Promise.all([readyFonts(texts), ...m.layers.filter((l) => l.src).map((l) => loadPic(l.src!)), ...m.clips.map((c) => (c.kind === "pic" ? loadPic(c.src!) : c.kind === "bg" && c.bg ? readyPage(page(c.bg)) : null))]);
}

/* ---------- sound ---------- */

/** Speed changes keep the pitch, as they do in the preview. */
async function stretched(b: AudioBuffer, a: number, z: number, speed: number, ctx: RunContext): Promise<AudioBuffer> {
  const chain: string[] = [];
  let s = speed;
  while (s < 0.5) (chain.push("atempo=0.5"), (s /= 0.5));
  while (s > 2) (chain.push("atempo=2"), (s /= 2));
  chain.push(`atempo=${s.toFixed(5)}`);
  const wav = encodeWav(b, Math.floor(a * b.sampleRate), Math.min(b.length, Math.ceil(z * b.sampleRate)));
  const out = await runFF([{ name: "s.wav", data: wav }], ["-i", "{in0}", "-af", chain.join(","), "{out}"], "out.wav", { signal: ctx.signal, progress: () => {} });
  return new OfflineAudioContext(2, 1, RATE).decodeAudioData(out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer);
}
/** Everything you hear, as one recording. Null when the video is silent. `only: "talk"` leaves music out. */
export async function mixdown(m: Movie, ctx: RunContext, only?: "talk"): Promise<AudioBuffer | null> {
  const secs = lengthOf(m), all = place(m.clips);
  if (!secs) return null;
  const ac = new OfflineAudioContext(2, Math.ceil(secs * RATE), RATE);
  let any = false;
  const put = async (src: string, t0: number, a: number, b: number, speed: number, gain: (t: number) => number) => {
    stop(ctx);
    const n = Math.min((b - a) / speed, secs - t0);
    if (n <= 0.01) return;
    const buf = await audioOf(src);
    if (!buf) return;
    const s = ac.createBufferSource(), g = ac.createGain(), pts = Math.max(2, Math.ceil(n * 60)), curve = new Float32Array(pts);
    for (let i = 0; i < pts; i++) curve[i] = gain(Math.min(t0 + n - 1e-4, t0 + (i / (pts - 1)) * n));
    g.gain.setValueCurveAtTime(curve, t0, n);
    s.buffer = speed === 1 ? buf : await stretched(buf, a, b, speed, ctx);
    s.connect(g).connect(ac.destination);
    s.start(t0, speed === 1 ? a : 0, n);
    any = true;
  };
  for (const [i, s] of all.entries()) if (s.c.kind === "video" && !s.c.mute && s.c.vol) await put(s.c.src!, s.t0, s.c.a, s.c.b, s.c.speed, (t) => clipGain(all, i, t));
  for (const l of m.layers) if (l.vid && !l.mute && !l.hide && l.vol !== 0) await put(l.vid, l.t0 ?? 0, l.va ?? 0, Math.min(l.vlen ?? 1e9, (l.va ?? 0) + Math.min(l.t1 ?? secs, secs) - (l.t0 ?? 0)), 1, (t) => layerGain(l, t));
  for (const s of m.sounds) if (!s.mute && s.vol && (only !== "talk" || s.voice)) await put(s.src, s.t0, s.a, s.b, 1, (t) => (only ? 1 : soundGain(m, s, t)));
  if (!any) return null;
  const out = await ac.startRendering();
  // Several loud sounds at once would crackle, so bring the whole mix down just enough.
  let top = 0;
  for (let c = 0; c < 2; c++) { const d = out.getChannelData(c); for (let i = 0; i < d.length; i++) if (Math.abs(d[i]) > top) top = Math.abs(d[i]); }
  if (top > 0.99) for (let c = 0; c < 2; c++) { const d = out.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] *= 0.98 / top; }
  return out;
}

/* ---------- pictures ---------- */

/** Draws moment after moment, fetching the exact clip frames first. */
class Roll {
  private open = new Map<string, Frames>();
  private now = new Map<string, HTMLCanvasElement>();
  how = new Set<string>();
  c: HTMLCanvasElement;
  private x: CanvasRenderingContext2D;
  constructor(private m: Movie, public w: number, public h: number) {
    ({ c: this.c, x: this.x } = plainCanvas(w, h));
  }
  async draw(t: number) {
    const { m } = this, need: [string, string, number][] = [];
    for (const s of place(m.clips)) if (s.c.kind === "video" && t >= s.t0 && t < s.t1) need.push([s.c.id, s.c.src!, srcTime(s, t)]);
    for (const l of m.layers) if (l.vid && !l.hide && isOn(l, t)) need.push([l.id, l.vid, Math.min(layerTime(l, t), (l.vlen ?? 1e9) - 0.03)]);
    for (const [k, f] of this.open) if (!need.some((n) => n[0] === k)) (f.close(), this.open.delete(k), this.now.delete(k));
    for (const [k, src, at] of need) {
      let f = this.open.get(k);
      if (!f) this.open.set(k, (f = await framesOf(src)));
      this.now.set(k, await f.at(at));
      this.how.add(f.how);
    }
    this.x.setTransform(this.w / m.w, 0, 0, this.h / m.h, 0, 0);
    drawMovie(this.x, m, t, (k) => this.now.get(k) ?? null, Math.max(this.w, this.h) * 1.3);
    return this.c;
  }
  close() {
    for (const f of this.open.values()) f.close();
  }
}

export type FilmOpts = { type: "mp4" | "gif" | "mp3" | "wav"; /** The shorter side, in pixels. */ side: number; fps: number; q: "small" | "good" | "best" };
export const filmSize = (m: Movie, side: number) => { const k = side / Math.min(m.w, m.h), e = (n: number) => Math.max(2, Math.round((n * k) / 2) * 2); return [e(m.w), e(m.h)] as const; };
export const bitrate = (w: number, h: number, fps: number, q: FilmOpts["q"]) => Math.round(Math.max(400_000, w * h * Math.min(fps, 30) * (fps > 30 ? 1.45 : 1) * { small: 0.055, good: 0.11, best: 0.21 }[q]));

type Packer = { add(c: HTMLCanvasElement, i: number): Promise<void>; end(): Promise<Blob>; how: string };
async function hardware(w: number, h: number, fps: number, rate: number): Promise<Packer | null> {
  if (typeof VideoEncoder === "undefined") return null;
  for (const codec of ["avc1.640028", "avc1.64002a", "avc1.640033", "avc1.640034", "avc1.4d0033", "avc1.42e033", "avc1.42e01f"]) {
    const cfg: VideoEncoderConfig = { codec, width: w, height: h, framerate: fps, bitrate: rate, bitrateMode: "variable", latencyMode: "quality", avc: { format: "annexb" } };
    if (!(await VideoEncoder.isConfigSupported(cfg).then((r) => r.supported, () => false))) continue;
    const parts: BlobPart[] = [];
    let bad: Error | null = null;
    const enc = new VideoEncoder({ output: (k) => { const d = new Uint8Array(k.byteLength); k.copyTo(d); parts.push(d); }, error: (e) => (bad = e) });
    enc.configure(cfg);
    return {
      how: "webcodecs",
      async add(c, i) {
        if (bad) throw bad;
        while (enc.encodeQueueSize > 6) await new Promise<void>((r) => { enc.addEventListener("dequeue", () => r(), { once: true }); setTimeout(r, 300); });
        const f = new VideoFrame(c, { timestamp: Math.round((i * 1e6) / fps), duration: Math.round(1e6 / fps) });
        enc.encode(f, { keyFrame: i % Math.round(fps * 2) === 0 });
        f.close();
      },
      async end() {
        await enc.flush();
        if (bad) throw bad;
        enc.close();
        return new Blob(parts);
      },
    };
  }
  return null;
}
/** For browsers without a video encoder: slower, a second or so of frames at a time. */
function software(w: number, h: number, fps: number, q: FilmOpts["q"], ctx: RunContext): Packer {
  const parts: BlobPart[] = [], per = Math.max(4, Math.min(60, Math.floor(110e6 / (w * h * 4)))), quiet: RunContext = { signal: ctx.signal, progress: () => {} };
  let raw: BlobPart[] = [];
  const go = async () => {
    if (!raw.length) return;
    const data = new Blob(raw);
    raw = [];
    parts.push((await runFF([{ name: "f.raw", data }], ["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${w}x${h}`, "-r", String(fps), "-i", "{in0}", "-vf", "scale=out_color_matrix=bt709:out_range=tv", "-c:v", "libx264", "-preset", "veryfast", "-crf", { small: "27", good: "21", best: "16" }[q], "-bf", "0", "-pix_fmt", "yuv420p", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-color_range", "tv", "{out}"], "o.h264", quiet)) as BlobPart);
  };
  return { how: "ffmpeg", async add(c) { raw.push(c.getContext("2d")!.getImageData(0, 0, w, h).data as unknown as BlobPart); if (raw.length >= per) await go(); }, async end() { await go(); return new Blob(parts); } };
}

export type Film = { blob: Blob; ext: string; w: number; h: number; secs: number; how: string };
export async function makeFilm(m: Movie, o: FilmOpts, ctx: RunContext): Promise<Film> {
  const secs = lengthOf(m);
  if (secs < 0.05) throw new Error("There's nothing on the timeline yet. Add a clip, a photo or some text first.");
  await readyMovie(m);
  stop(ctx);
  const quiet: RunContext = { signal: ctx.signal, progress: () => {} };
  if (o.type === "mp3" || o.type === "wav") {
    ctx.progress(0.1, "Mixing the sound");
    const b = await mixdown(m, ctx);
    if (!b) throw new Error("This video has no sound to save.");
    const wav = encodeWav(b);
    return { blob: o.type === "wav" ? wav : blobOf(await runFF([{ name: "a.wav", data: wav }], ["-i", "{in0}", "-b:a", "192k", "{out}"], "o.mp3", ctx), "mp3"), ext: o.type, w: 0, h: 0, secs, how: "sound" };
  }
  const [w, h] = filmSize(m, o.side), n = Math.max(1, Math.round(secs * o.fps)), roll = new Roll(m, w, h);
  let lock: { release(): Promise<void> } | undefined;
  try {
    lock = await (navigator as unknown as { wakeLock?: { request(t: string): Promise<{ release(): Promise<void> }> } }).wakeLock?.request("screen").catch(() => undefined);
    const began = performance.now();
    const step = (i: number, from: number, to: number) => {
      const left = i > 20 ? ((performance.now() - began) / i) * (n - i) / 1000 : 0;
      ctx.progress(from + (i / n) * (to - from), left > 3 ? `Making the video, about ${left > 90 ? `${Math.round(left / 60)} min` : `${Math.round(left)} s`} left` : "Making the video");
    };
    if (o.type === "gif") {
      if (w * h * 4 * n > 900e6) throw new Error("That's too big for a GIF. Pick a smaller size, or save an MP4 instead.");
      const raw: BlobPart[] = [];
      for (let i = 0; i < n; i++) {
        stop(ctx);
        const c = await roll.draw(i / o.fps);
        raw.push(c.getContext("2d")!.getImageData(0, 0, w, h).data as unknown as BlobPart);
        step(i, 0, 0.6);
        if (i % 3 === 0) await breathe();
      }
      ctx.progress(0.65, "Packing the GIF");
      const out = await runFF([{ name: "f.raw", data: new Blob(raw) }], ["-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${w}x${h}`, "-r", String(o.fps), "-i", "{in0}", "-filter_complex", "split[a][b];[a]palettegen=stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4", "-loop", "0", "{out}"], "o.gif", quiet);
      return { blob: blobOf(out, "gif"), ext: "gif", w, h, secs, how: [...roll.how, "gif"].join() };
    }
    ctx.progress(0.01, "Mixing the sound");
    const sound = await mixdown(m, ctx);
    let pack = (await hardware(w, h, o.fps, bitrate(w, h, o.fps, o.q))) ?? software(w, h, o.fps, o.q, ctx);
    const film = async () => {
      for (let i = 0; i < n; i++) {
        stop(ctx);
        await pack.add(await roll.draw(Math.min(i / o.fps, secs - 0.001)), i);
        step(i, 0.03, 0.9);
        if (i % 3 === 0) await breathe();
      }
      return pack.end();
    };
    const pics = await film().catch((e) => {
      // A graphics driver can refuse half-way: start again the slow way.
      if (ctx.signal.aborted || pack.how === "ffmpeg") throw e;
      pack = software(w, h, o.fps, o.q, ctx);
      return film();
    });
    stop(ctx);
    ctx.progress(0.92, "Joining picture and sound");
    const files: FFInput[] = [{ name: "v.h264", data: pics }];
    if (sound) files.push({ name: "a.wav", data: encodeWav(sound) });
    const out = await runFF(files, ["-r", String(o.fps), "-i", "{in0}", ...(sound ? ["-i", "{in1}", "-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", "192k"] : []), "-c:v", "copy", "-t", secs.toFixed(3), "-movflags", "+faststart", "{out}"], "o.mp4", quiet);
    return { blob: blobOf(out, "mp4"), ext: "mp4", w, h, secs, how: [...roll.how, pack.how].join() };
  } finally {
    roll.close();
    void lock?.release();
  }
}
/** One moment as a picture. */
export async function still(m: Movie, t: number): Promise<HTMLCanvasElement> {
  await readyMovie(m);
  const r = new Roll(m, m.w, m.h);
  try {
    return await r.draw(t);
  } finally {
    r.close();
  }
}
