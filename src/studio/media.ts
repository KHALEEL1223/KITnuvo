// Clips and sounds: opening them, their thumbnails, their waveform, and their decoded sound.
import { runFF, blobOf } from "@/lib/ffmpeg";
import { baseName, encodeWav } from "@/lib/helpers";
import type { RunContext } from "@/lib/types";
import { plainCanvas } from "./draw";
import { addAsset, getAsset } from "./store";

const urls = new Map<string, Promise<string>>();
export const fileUrl = (id: string) => {
  let u = urls.get(id);
  if (!u) urls.set(id, (u = getAsset(id).then((a) => { if (!a) throw new Error("A file in this project is missing."); return URL.createObjectURL(a.blob); })));
  return u;
};

const waitFor = (el: HTMLMediaElement, ok: string, ms = 12000) =>
  new Promise<void>((res, rej) => {
    const end = (f: () => void) => () => (clearTimeout(t), el.removeEventListener(ok, good), el.removeEventListener("error", bad), f());
    const good = end(res), bad = end(() => rej(new Error("unreadable"))), t = setTimeout(end(() => rej(new Error("too slow"))), ms);
    el.addEventListener(ok, good);
    el.addEventListener("error", bad);
  });
export const seekTo = async (v: HTMLMediaElement, t: number) => {
  if (Math.abs(v.currentTime - t) < 1e-4 && v.readyState >= 2 && !v.seeking) return;
  const p = waitFor(v, "seeked");
  v.currentTime = t;
  await p;
};
async function open(kind: "video" | "audio", url: string) {
  const v = document.createElement(kind);
  v.preload = "auto";
  v.muted = true;
  if (kind === "video") (v as HTMLVideoElement).playsInline = true;
  const p = waitFor(v, kind === "video" ? "loadeddata" : "loadedmetadata");
  v.src = url;
  await p;
  if (!Number.isFinite(v.duration)) {
    // Browser recordings don't say how long they are until you jump to the end.
    const q = waitFor(v, "durationchange");
    v.currentTime = 1e7;
    await q;
    await seekTo(v, 0).catch(() => {});
  }
  return v;
}

export type Opened = { id: string; name: string; len: number; w: number; h: number };
/** Store a clip. Formats this browser can't play are converted first. */
export async function addVideo(f: File, ctx: RunContext): Promise<Opened> {
  const read = async (b: Blob) => {
    const u = URL.createObjectURL(b);
    try {
      const v = (await open("video", u)) as HTMLVideoElement;
      if (!v.videoWidth) throw new Error("no picture");
      return { len: v.duration, w: v.videoWidth, h: v.videoHeight };
    } finally {
      URL.revokeObjectURL(u);
    }
  };
  let blob: Blob = f, info: { len: number; w: number; h: number };
  try {
    info = await read(f);
  } catch {
    if (f.size > 700e6) throw new Error(`${f.name} is in a format this browser can't play, and it's too big to convert here.`);
    ctx.progress(0, `Converting ${f.name} so it can play here`);
    try {
      const out = await runFF([{ name: f.name, data: f }], ["-i", "{in0}", "-map", "0:v:0", "-map", "0:a:0?", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "20", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", "{out}"], "out.mp4", ctx);
      blob = blobOf(out, "mp4");
      info = await read(blob);
    } catch (e) {
      if (ctx.signal.aborted) throw e;
      throw new Error(`${f.name} couldn't be opened as a video.`);
    }
  }
  return { id: await addAsset(blob, f.name), name: baseName(f.name), ...info };
}
export async function addSound(f: Blob, name: string): Promise<Opened> {
  let blob = f, b: AudioBuffer | null = await decode(f).catch(() => null);
  if (!b) {
    try {
      blob = blobOf(await runFF([{ name, data: f }], ["-i", "{in0}", "-vn", "-ar", "48000", "-ac", "2", "{out}"], "out.wav"), "wav");
      b = await decode(blob);
    } catch {
      throw new Error(`${name} couldn't be opened as a sound.`);
    }
  } else if (/webm|ogg/.test(f.type)) blob = encodeWav(b); // recordings: a WAV can be skipped through exactly
  const id = await addAsset(blob, name);
  heard.set(id, Promise.resolve(b));
  return { id, name: baseName(name), len: b.duration, w: 0, h: 0 };
}

/* ---------- decoded sound ---------- */

export const RATE = 48000;
const decode = async (b: Blob) => new OfflineAudioContext(2, 1, RATE).decodeAudioData(await b.arrayBuffer());
const heard = new Map<string, Promise<AudioBuffer | null>>();
/** The sound in a file, or null when it has none. Only the last few are kept, as they are large. */
export function audioOf(id: string): Promise<AudioBuffer | null> {
  let p = heard.get(id);
  if (p) heard.delete(id);
  else
    p = (async () => {
      const a = await getAsset(id);
      if (!a) return null;
      try {
        return await decode(a.blob);
      } catch {
        // No sound in it, or a sound format the browser doesn't know: the converter can tell.
        try {
          return await decode(blobOf(await runFF([{ name: a.name, data: a.blob }], ["-i", "{in0}", "-vn", "-ar", String(RATE), "-ac", "2", "{out}"], "out.wav"), "wav"));
        } catch {
          return null;
        }
      }
    })();
  heard.set(id, p);
  for (const k of heard.keys()) {
    if (heard.size <= 6) break;
    heard.delete(k);
  }
  return p;
}

/* ---------- thumbnails and waveforms ---------- */

export const PER = 50; // waveform points per second
const waves = new Map<string, Promise<Float32Array | null>>();
export function waveOf(id: string): Promise<Float32Array | null> {
  let w = waves.get(id);
  if (!w)
    waves.set(id, (w = (async () => {
      const a = await getAsset(id);
      if (!a || (a.type.startsWith("video") && a.blob.size > 250e6)) return null;
      const b = await audioOf(id);
      if (!b) return null;
      const d = b.getChannelData(0), n = Math.ceil(b.duration * PER), step = b.sampleRate / PER, out = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        let m = 0;
        for (let j = Math.floor(i * step), e = Math.min(d.length, Math.floor((i + 1) * step)); j < e; j += 8) m = Math.max(m, Math.abs(d[j]));
        out[i] = m;
      }
      return out;
    })()));
  return w;
}
export type Strip = { shots: (HTMLCanvasElement | undefined)[]; every: number };
const watch = new Set<() => void>();
/** Runs whenever another thumbnail is ready. */
export const onStrips = (f: () => void) => (watch.add(f), () => void watch.delete(f));
const strips = new Map<string, Strip>();
const queue: (() => Promise<void>)[] = [];
let going = false;
async function work() {
  if (going) return;
  going = true;
  for (let f = queue.shift(); f; f = queue.shift()) await f().catch(() => {});
  going = false;
}
/** Little pictures from along a clip, filled in one by one. */
export function stripOf(id: string, len: number): Strip {
  let s = strips.get(id);
  if (s) return s;
  const every = Math.max(0.5, len / 40), n = Math.max(1, Math.ceil(len / every));
  strips.set(id, (s = { shots: Array(n), every }));
  const { shots } = s;
  queue.push(async () => {
    const v = (await open("video", await fileUrl(id))) as HTMLVideoElement;
    for (let i = 0; i < n; i++) {
      await seekTo(v, Math.min(len - 0.05, (i + 0.5) * every)).catch(() => {});
      const { c, x } = plainCanvas((72 * v.videoWidth) / v.videoHeight, 72);
      x.drawImage(v, 0, 0, c.width, c.height);
      shots[i] = c;
      if (i % 4 === 0 || i === n - 1) watch.forEach((f) => f());
    }
    v.removeAttribute("src");
    v.load();
  });
  void work();
  return s;
}
