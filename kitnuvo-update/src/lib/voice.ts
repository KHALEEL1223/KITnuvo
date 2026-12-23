// Natural speech on the device: voice list, chunking, stitching and export.
import { runAI } from "./ai";
import { runFF, blobOf } from "./ffmpeg";
import { encodeWav, file } from "./helpers";
import type { FileItem, OptionField, RunContext } from "./types";

export type Voice = { id: string; name: string; lang: "a" | "b" | "h" | "e" | "i"; sex: "f" | "m"; tone: string; top?: boolean };
const V = (id: string, name: string, tone: string, top = false): Voice => ({ id, name, tone, top, lang: id[0] as Voice["lang"], sex: id[1] as Voice["sex"] });
export const VOICES: Voice[] = [
  V("af_heart", "Heart", "warm and lively", true), V("af_bella", "Bella", "bright, energetic", true), V("af_nicole", "Nicole", "soft whisper", true), V("af_sarah", "Sarah", "calm and clear"), V("af_aoede", "Aoede", "smooth"), V("af_kore", "Kore", "confident"),
  V("af_nova", "Nova", "friendly"), V("af_sky", "Sky", "young"), V("af_alloy", "Alloy", "neutral"), V("af_jessica", "Jessica", "upbeat"), V("af_river", "River", "relaxed"),
  V("am_michael", "Michael", "steady narrator", true), V("am_fenrir", "Fenrir", "bold", true), V("am_puck", "Puck", "playful", true), V("am_echo", "Echo", "clear"), V("am_eric", "Eric", "businesslike"), V("am_liam", "Liam", "young"), V("am_onyx", "Onyx", "deep"), V("am_adam", "Adam", "low and plain"), V("am_santa", "Santa", "jolly"),
  V("bf_emma", "Emma", "polished", true), V("bf_isabella", "Isabella", "gentle"), V("bf_alice", "Alice", "crisp"), V("bf_lily", "Lily", "light"),
  V("bm_george", "George", "classic", true), V("bm_fable", "Fable", "storyteller", true), V("bm_lewis", "Lewis", "deep"), V("bm_daniel", "Daniel", "newsreader"),
  V("hf_alpha", "Aditi", "clear", true), V("hf_beta", "Bhavna", "soft"), V("hm_omega", "Om", "warm", true), V("hm_psi", "Pranav", "steady"),
  V("ef_dora", "Dora", "clear", true), V("em_alex", "Alex", "friendly"), V("if_sara", "Sara", "bright", true), V("im_nicola", "Nicola", "calm"),
];
export const VOICE = Object.fromEntries(VOICES.map((v) => [v.id, v])) as Record<string, Voice>;
export const ACCENT: Record<Voice["lang"], string> = { a: "American", b: "British", h: "Hindi", e: "Spanish", i: "Italian" };
export const PREVIEW: Record<Voice["lang"], string> = {
  a: "Hi there! This is how I sound. Pick me and I'll read anything you like.",
  b: "Hello! This is how I sound. Pick me and I'll read anything you like.",
  h: "नमस्ते! मेरी आवाज़ ऐसी है। मैं आपका लिखा हुआ पढ़ सकती हूँ।",
  e: "¡Hola! Así suena mi voz. Puedo leer todo lo que escribas.",
  i: "Ciao! Questa è la mia voce. Posso leggere tutto quello che scrivi.",
};
export const label = (v: Voice) => `${v.name} · ${ACCENT[v.lang]} ${v.sex === "f" ? "woman" : "man"}, ${v.tone}`;
export const voiceField = (key = "voice", name = "Voice", def = "af_heart", langs: Voice["lang"][] = ["a", "b"]): OptionField => ({ key, label: name, type: "select", default: def, choices: VOICES.filter((v) => langs.includes(v.lang)).map((v) => ({ value: v.id, label: label(v) })) });
export const speedField = (def = 1.05): OptionField => ({ key: "speed", label: "Speed", type: "range", min: 0.6, max: 1.8, step: 0.05, default: def, suffix: "×" });
export const fmtField: OptionField = { key: "fmt", label: "Save as", type: "select", default: "mp3", choices: [{ value: "mp3", label: "MP3" }, { value: "wav", label: "WAV (studio quality)" }, { value: "m4a", label: "M4A" }] };
export const KOKORO = { model: "Kokoro 82M voices", size: "≈ 163 MB" };

export const RATE = 24000;
export type Mark = { text: string; start: number; end: number; /** Index in the source text. */ at: number };
export type Speech = { pcm: Float32Array; marks: Mark[]; phonemes: string[] };

/** Sentence-sized pieces: big enough for natural melody, small enough for the model. */
export function pieces(src: string, max = 260): { text: string; at: number; para: boolean }[] {
  const out: { text: string; at: number; para: boolean }[] = [];
  for (const p of src.matchAll(/[^\n]+/g)) {
    const first = out.length;
    const parts: { t: string; at: number }[] = [];
    let from = 0;
    for (const m of p[0].matchAll(/([.!?…।]+["'”’)]*)(\s+|$)/g)) {
      const word = p[0].slice(from, m.index).split(/\s/).at(-1) ?? "";
      if (/^(Mr|Mrs|Ms|Dr|Prof|St|vs|No|Rs|e\.g|i\.e)$/i.test(word) && m[0].startsWith(".")) continue;
      parts.push({ t: p[0].slice(from, m.index + m[1].length), at: from });
      from = m.index + m[0].length;
    }
    if (from < p[0].length) parts.push({ t: p[0].slice(from), at: from });
    for (const x of parts) {
      // Very long sentences break at commas, then at spaces.
      let t = x.t, at = x.at;
      while (t.length > max) {
        const cut = Math.max(t.lastIndexOf(", ", max), t.lastIndexOf("; ", max), t.lastIndexOf(" – ", max));
        const k = cut > max * 0.4 ? cut + 1 : Math.max(t.lastIndexOf(" ", max), 1);
        out.push({ text: t.slice(0, k), at: p.index + at, para: false });
        t = t.slice(k);
        at += k;
      }
      if (/[\p{L}\p{N}]/u.test(t)) out.push({ text: t, at: p.index + at, para: false });
    }
    if (out.length > first) out[first].para = first > 0;
  }
  return out;
}

const trim = (a: Float32Array) => {
  let s = 0, e = a.length;
  while (s < e && Math.abs(a[s]) < 0.006) s++;
  while (e > s && Math.abs(a[e - 1]) < 0.006) e--;
  return a.subarray(Math.max(0, s - 480), Math.min(a.length, e + 960));
};

export type VoiceSpec = string | [string, number][];
const mix = (v: VoiceSpec): [string, number][] => (typeof v === "string" ? [[v, 1]] : v);

/** Speak a stretch of text in one voice. `onChunk` receives audio as soon as each sentence is ready. */
export async function speak(src: string, o: { voice: VoiceSpec; speed?: number; pause?: number; onChunk?: (pcm: Float32Array, m: Mark) => void; from?: number; span?: number }, ctx: RunContext): Promise<Speech> {
  const voices = mix(o.voice);
  const lang = voices[0][0][0];
  const list = pieces(src);
  if (!list.length) throw new Error("Type some words for the voice to say.");
  const gap = o.pause ?? 0.28;
  const parts: Float32Array[] = [];
  const marks: Mark[] = [];
  const phonemes: string[] = [];
  let t = 0;
  for (const [i, p] of list.entries()) {
    const say = `Speaking ${list.length > 1 ? `sentence ${i + 1} of ${list.length}` : "…"}`;
    const base = (o.from ?? 0) + ((o.span ?? 1) * i) / list.length;
    ctx.progress(base, say);
    const r = await runAI<{ audio: Float32Array; phonemes: string }>("speak", { text: p.text.trim(), lang, voices, speed: o.speed ?? 1.05 }, { ...ctx, progress: (x, s) => (s?.startsWith("Download") ? ctx.progress(x, s) : undefined) });
    const a = trim(r.audio);
    const wait = i ? new Float32Array(Math.round(RATE * (p.para ? gap * 2 + 0.12 : gap))) : null;
    if (wait) parts.push(wait), (t += wait.length);
    const m: Mark = { text: p.text.trim(), start: t / RATE, end: (t + a.length) / RATE, at: p.at };
    parts.push(a);
    t += a.length;
    marks.push(m);
    phonemes.push(r.phonemes);
    o.onChunk?.(wait ? join([wait, a]) : a, m);
  }
  return { pcm: join(parts), marks, phonemes };
}

export function join(parts: Float32Array[]): Float32Array {
  const all = new Float32Array(parts.reduce((a, p) => a + p.length, 0));
  let p = 0;
  for (const x of parts) all.set(x, p), (p += x.length);
  return all;
}
export const silence = (sec: number) => new Float32Array(Math.round(RATE * Math.max(0, sec)));

/** Even loudness without clipping. */
export function level(pcm: Float32Array, peak = 0.93): Float32Array {
  let m = 0;
  for (const x of pcm) m = Math.max(m, Math.abs(x));
  if (!m) return pcm;
  const g = Math.min(4, peak / m);
  return pcm.map((x) => x * g);
}

export function toBuffer(pcm: Float32Array): AudioBuffer {
  const b = new AudioBuffer({ length: Math.max(1, pcm.length), sampleRate: RATE, numberOfChannels: 1 });
  b.copyToChannel(pcm as Float32Array<ArrayBuffer>, 0);
  return b;
}

export async function saveSpeech(pcm: Float32Array, name: string, fmt: string, ctx?: RunContext): Promise<FileItem> {
  const wav = encodeWav(toBuffer(level(pcm)));
  if (fmt === "wav") return file(wav, `${name}.wav`);
  ctx?.progress(0.97, "Saving audio");
  const quiet = ctx && { ...ctx, progress: () => {} };
  const d = await runFF([{ name: "a.wav", data: wav }], ["-i", "{in0}", ...(fmt === "m4a" ? ["-c:a", "aac", "-b:a", "128k"] : ["-c:a", "libmp3lame", "-b:a", "128k", "-ar", "44100"]), "{out}"], `x.${fmt}`, quiet);
  return file(blobOf(d, fmt), `${name}.${fmt}`);
}

const ts = (s: number, sep: string) => new Date(Math.max(0, s) * 1000).toISOString().slice(11, 23).replace(".", sep);
export const toSrt = (marks: Mark[]) => marks.map((m, i) => `${i + 1}\n${ts(m.start, ",")} --> ${ts(m.end, ",")}\n${m.text}`).join("\n\n") + "\n";

/** Estimated time of every word, spread by length inside its sentence. */
export function wordTimes(src: string, marks: Mark[]): { start: number; end: number; at: number; len: number }[] {
  const out: { start: number; end: number; at: number; len: number }[] = [];
  for (const m of marks) {
    const at0 = src.indexOf(m.text, m.at) >= 0 ? src.indexOf(m.text, m.at) : m.at;
    const ws = [...m.text.matchAll(/\S+/g)];
    const weight = (w: string) => w.replace(/[^\p{L}\p{N}]/gu, "").length + 1.6 + (/[,;:]$/.test(w) ? 3 : 0);
    const total = ws.reduce((a, w) => a + weight(w[0]), 0) || 1;
    let t = m.start;
    for (const w of ws) {
      const d = ((m.end - m.start) * weight(w[0])) / total;
      out.push({ start: t, end: t + d, at: at0 + w.index, len: w[0].length });
      t += d;
    }
  }
  return out;
}
