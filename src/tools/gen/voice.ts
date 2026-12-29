// Voice section: everything built on the on-device Kokoro voices.
import { runAI } from "@/lib/ai";
import { blobOf, runFF } from "@/lib/ffmpeg";
import { baseName, file, needFiles, needText, openPdf, text, readText } from "@/lib/helpers";
import type { FileItem, Item, OptionField, Options, RunContext, Tool } from "@/lib/types";
import { fmtField, join, KOKORO, level, label, pieces, RATE, saveSpeech, silence, speak, speedField, toSrt, VOICES, voiceField, type Mark, type Speech } from "@/lib/voice";
import { probe } from "./av";
import { sel, tog, txt } from "./factory";

const ai = { ...KOKORO };
const v = String;
const n = Number;
const pauseField: OptionField = { key: "pause", label: "Pause between sentences", type: "range", min: 0, max: 1.5, step: 0.05, default: 0.28, suffix: " s" };
const app = (name: keyof typeof import("@/apps/voice")) => () => import("@/apps/voice").then((m) => ({ default: m[name] as React.ComponentType }));

function chime(kind: string): Float32Array {
  const notes: Record<string, number[]> = { airport: [659.3, 523.3, 392], station: [523.3, 659.3, 784, 1046.5], bell: [880], none: [] };
  const seq = notes[kind] ?? [];
  if (!seq.length) return silence(0);
  const step = kind === "station" ? 0.22 : 0.42;
  const out = new Float32Array(Math.round(RATE * (seq.length * step + 1.5)));
  seq.forEach((f, i) => {
    const s = Math.round(i * step * RATE);
    for (let k = 0; s + k < out.length; k++) {
      const t = k / RATE;
      out[s + k] += Math.exp(-t * 3) * (0.28 * Math.sin(2 * Math.PI * f * t) + 0.1 * Math.sin(2 * Math.PI * f * 2.01 * t) + 0.05 * Math.sin(2 * Math.PI * f * 3 * t)) * Math.min(1, t * 300);
    }
  });
  return out;
}

/** Soft background beds, made in code so there is nothing to license or download. */
function bed(kind: string, len: number): Float32Array {
  const out = new Float32Array(len);
  if (kind === "none") return out;
  let b = 0, c = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    const t = i / RATE;
    if (kind === "rain") (b = b * 0.86 + w * 0.14), (out[i] = b * 0.5 + (Math.random() < 0.0006 ? w * 0.4 : 0));
    else if (kind === "ocean") (b = b * 0.985 + w * 0.015), (c = b * 5 * (0.35 + 0.65 * Math.pow(Math.sin(t * 0.55) * 0.5 + 0.5, 2))), (out[i] = c * 0.7);
    else out[i] = (Math.sin(2 * Math.PI * 110 * t) + 0.6 * Math.sin(2 * Math.PI * 164.8 * t + Math.sin(t * 0.3)) + 0.5 * Math.sin(2 * Math.PI * 220.5 * t) * (0.5 + 0.5 * Math.sin(t * 0.21))) * 0.16;
  }
  return out;
}

/** "Name: line" script to turns. */
export function script(src: string): { who: string; line: string }[] {
  const out: { who: string; line: string }[] = [];
  for (const l of src.split("\n").map((x) => x.trim()).filter(Boolean)) {
    const m = /^\**([\p{L}][\p{L}\p{M}\d .'-]{0,24}?)\**\s*:\**\s*(.+)$/u.exec(l);
    if (m) out.push({ who: m[1].trim(), line: m[2] });
    else if (out.length) out.at(-1)!.line += " " + l;
    else out.push({ who: "Narrator", line: l });
  }
  return out;
}

export async function docText(f: FileItem): Promise<string> {
  if (!/\.pdf$/i.test(f.name) && f.blob.type !== "application/pdf") return readText(f.blob);
  const pdf = await openPdf(f.blob);
  let s = "";
  for (let i = 1; i <= pdf.numPages; i++) {
    const c = await (await pdf.getPage(i)).getTextContent();
    let y: number | null = null;
    for (const it of c.items as { str: string; transform: number[]; height: number }[]) {
      if (y !== null && Math.abs(it.transform[5] - y) > 2) s += Math.abs(it.transform[5] - y) > (it.height || 10) * 1.9 ? "\n\n" : " ";
      s += it.str;
      y = it.transform[5];
    }
    s += "\n\n";
  }
  const t = s.replace(/-\s(?=[a-z])/g, "").replace(/[ \t]+/g, " ").trim();
  if (!t) throw new Error("This PDF has no selectable text. Run it through Image to Text first.");
  return t;
}

function parseSrt(s: string): { start: number; end: number; text: string }[] {
  const t = (x: string) => {
    const p = x.trim().replace(",", ".").split(":").map(Number);
    return p.reduce((a, b) => a * 60 + b, 0);
  };
  return s.replace(/\r/g, "").split(/\n{2,}/).map((b) => {
    const m = /([\d:.,]+)\s*-->\s*([\d:.,]+)[^\n]*\n([\s\S]+)/.exec(b);
    return m && { start: t(m[1]), end: t(m[2]), text: m[3].replace(/<[^>]+>/g, "").replace(/\n/g, " ").trim() };
  }).filter((x): x is { start: number; end: number; text: string } => !!x && !!x.text);
}

/** Place each cue at its own time, talking a little faster when a line is long. */
async function timed(cues: { start: number; end: number; text: string }[], o: Options, ctx: RunContext): Promise<Float32Array> {
  const out: { at: number; pcm: Float32Array }[] = [];
  for (const [i, c] of cues.entries()) {
    const slot = Math.max(0.6, (cues[i + 1]?.start ?? c.end + 3) - c.start);
    let s = await speak(c.text, { voice: v(o.voice), speed: n(o.speed), pause: 0.12, from: i / cues.length, span: 1 / cues.length }, ctx);
    const need = s.pcm.length / RATE / slot;
    if (need > 1.02) s = await speak(c.text, { voice: v(o.voice), speed: Math.min(1.9, n(o.speed) * need * 1.03), pause: 0.05, from: i / cues.length, span: 1 / cues.length }, ctx);
    out.push({ at: Math.round(c.start * RATE), pcm: s.pcm });
  }
  const len = Math.max(...out.map((x) => x.at + x.pcm.length));
  const all = new Float32Array(len);
  for (const x of out) for (let i = 0; i < x.pcm.length; i++) all[x.at + i] += x.pcm[i];
  return all;
}

const langTool = (id: string, name: string, blurb: string, keywords: string[], langs: ("h" | "e" | "i")[], def: string, sample: string): Tool => ({
  id, name, category: "voice", blurb, keywords: ["text to speech", "tts", ...keywords], ai, badge: "new", works: "Text", input: { kind: "text", placeholder: "Type or paste text…", sample }, output: "audio",
  options: [voiceField("voice", "Voice", def, langs), speedField(1), pauseField, fmtField],
  async run(items, o, ctx) {
    const s = await speak(needText(items), { voice: v(o.voice), speed: n(o.speed), pause: n(o.pause) }, ctx);
    return [await saveSpeech(s.pcm, "speech", v(o.fmt), ctx)];
  },
});

export const VOICE_TOOLS: Tool[] = [
  { id: "voice-studio", name: "Voice Studio", category: "voice", badge: "star", ai, works: "Text", blurb: "28 natural English voices plus Hindi, Spanish and Italian. Give every line its own speaker, speed and pause, then export.", keywords: ["voice studio", "text to speech", "tts", "voice over", "voiceover", "narration", "ai voice", "natural voice", "voice generator"], app: app("VoiceStudio") },
  {
    id: "ai-text-to-speech", name: "Text to Speech", category: "voice", also: ["ai", "audio"], ai, works: "Text", blurb: "Paste text, pick a voice, get clear natural English as MP3, with optional subtitles.",
    keywords: ["text to speech", "tts", "read aloud", "voice over", "speech synthesis", "ai", "natural"],
    input: { kind: "text", sample: "Welcome to Kitnuvo. Every tool runs on your own device, so nothing you make is ever uploaded. Pick a voice, press run, and listen." }, output: "audio",
    options: [voiceField(), speedField(), pauseField, fmtField, tog("srt", "Also make matching subtitles (.srt)")],
    async run(items, o, ctx) {
      const s = await speak(needText(items), { voice: v(o.voice), speed: n(o.speed), pause: n(o.pause) }, ctx);
      const out: Item[] = [await saveSpeech(s.pcm, "speech", v(o.fmt), ctx)];
      if (o.srt) out.push(file(new Blob([toSrt(s.marks)], { type: "text/plain" }), "speech.srt"));
      return out;
    },
  },
  {
    id: "dialogue-maker", name: "Podcast & Dialogue Maker", category: "voice", badge: "new", ai, works: "Text", blurb: "Write “Asha: hello” style lines. Each name gets its own voice, mixed into one episode.",
    keywords: ["podcast maker", "dialogue", "conversation", "two voices", "multi speaker", "interview", "skit", "radio play"],
    input: { kind: "text", placeholder: "Asha: Welcome to the show!\nRahul: Thanks, great to be here.", sample: "Asha: Welcome back to Campus Talk! Today we're asking one question. Is coffee actually helping you study?\nRahul: I hope so. I'm on my third cup.\nAsha: Then this one's for you. Let's look at what the research says." }, output: "audio",
    options: [voiceField("v1", "First speaker", "af_heart"), voiceField("v2", "Second speaker", "am_michael"), voiceField("v3", "Third speaker", "bf_emma"), voiceField("v4", "Fourth speaker", "bm_george"), speedField(), { key: "gap", label: "Gap between speakers", type: "range", min: 0, max: 1.5, step: 0.05, default: 0.35, suffix: " s" }, tog("intro", "Opening chime"), fmtField],
    async run(items, o, ctx) {
      const turns = script(needText(items));
      const names = [...new Set(turns.map((t) => t.who))];
      const cast = [o.v1, o.v2, o.v3, o.v4].map(v);
      const parts: Float32Array[] = o.intro ? [chime("station")] : [];
      const marks: Mark[] = [];
      let at = parts[0]?.length ?? 0;
      for (const [i, t] of turns.entries()) {
        const s = await speak(t.line, { voice: cast[names.indexOf(t.who) % 4], speed: n(o.speed), pause: 0.22, from: i / turns.length, span: 1 / turns.length }, ctx);
        marks.push({ text: `${t.who}: ${t.line}`, start: at / RATE, end: (at + s.pcm.length) / RATE, at: 0 });
        const gap = silence(n(o.gap));
        parts.push(level(s.pcm, 0.9), gap);
        at += s.pcm.length + gap.length;
      }
      return [await saveSpeech(join(parts), "episode", v(o.fmt), ctx), file(new Blob([toSrt(marks)], { type: "text/plain" }), "episode.srt")];
    },
  },
  {
    id: "audiobook-maker", name: "Audiobook Maker", category: "voice", badge: "new", ai, works: "PDF", blurb: "Turn a PDF or text file into an audiobook, one MP3 per chapter.",
    keywords: ["audiobook", "pdf to audio", "pdf to mp3", "book reader", "ebook to audio", "listen to pdf"],
    input: { kind: "files", accept: "application/pdf,.pdf,.txt,.md,text/plain", label: "PDF or text file" }, output: "audio",
    options: [voiceField("voice", "Narrator", "bm_fable"), speedField(1), sel("split", "Make a new file", "chapter", [["chapter", "At each chapter heading"], ["10", "About every 10 minutes"], ["none", "Never, one long file"]]), txt("pages", "Skip text before", "", "e.g. Chapter 1")],
    async run(items, o, ctx) {
      const [f] = needFiles(items, "a PDF or text file");
      ctx.progress(0.01, "Reading the book");
      let t = await docText(f);
      const skip = v(o.pages).trim();
      if (skip && t.includes(skip)) t = t.slice(t.indexOf(skip));
      let chapters: string[] = [t];
      if (o.split === "chapter") chapters = t.split(/\n(?=\s*(?:chapter|part|section|lesson|unit)\s+(?:\d+|[ivxlc]+|one|two|three|four|five|six|seven|eight|nine|ten)\b)/i).filter((x) => x.trim());
      if (o.split === "10") {
        chapters = [""];
        for (const p of pieces(t)) {
          if (chapters.at(-1)!.length > 9000) chapters.push("");
          chapters[chapters.length - 1] += (p.para ? "\n" : " ") + p.text;
        }
      }
      const total = chapters.reduce((a, c) => a + c.length, 0);
      let done = 0;
      const out: Item[] = [];
      for (const [i, c] of chapters.entries()) {
        const s = await speak(c, { voice: v(o.voice), speed: n(o.speed), pause: 0.32, from: done / total, span: c.length / total }, ctx);
        done += c.length;
        out.push(await saveSpeech(s.pcm, `${baseName(f.name)}${chapters.length > 1 ? ` - ${String(i + 1).padStart(2, "0")}` : ""}`, "mp3", ctx));
      }
      return out;
    },
  },
  { id: "read-aloud", name: "Read Aloud", category: "voice", badge: "new", ai, works: "Text", blurb: "Listen to any text or PDF while each word lights up. Click a sentence to jump there.", keywords: ["read aloud", "reader", "listen", "karaoke", "dyslexia", "immersive reader"], app: app("ReadAloud") },
  {
    id: "video-voiceover", name: "Video Voice-over", category: "voice", also: ["video"], badge: "new", ai, blurb: "Add a spoken narration to a video. Paste a script, or timed subtitles to match each scene.",
    keywords: ["voice over", "voiceover", "narrate video", "add voice to video", "dub video"],
    input: { kind: "files", accept: "video/*", label: "Video" }, output: "files",
    options: [{ key: "script", label: "Script or SRT subtitles", type: "area", default: "", rows: 7, placeholder: "Here's how to set it up…" }, voiceField("voice", "Voice", "am_michael"), speedField(), { key: "start", label: "Start after", type: "number", min: 0, step: 0.5, default: 0, suffix: "sec" }, { key: "orig", label: "Original sound", type: "range", min: 0, max: 100, default: 20, suffix: "%" }],
    async run(items, o, ctx) {
      const [f] = needFiles(items, "a video");
      const s = v(o.script).trim();
      if (!s) throw new Error("Write what the voice should say in the script box.");
      const cues = parseSrt(s);
      const pcm = cues.length ? await timed(cues, o, ctx) : join([silence(n(o.start)), (await speak(s, { voice: v(o.voice), speed: n(o.speed), span: 0.8 }, ctx)).pcm]);
      const wav = await saveSpeech(pcm, "v", "wav");
      const m = await probe(f.blob);
      const mixed = ["-filter_complex", `[0:a]volume=${n(o.orig) / 100}[a];[a][1:a]amix=inputs=2:duration=longest:normalize=0[m]`, "-map", "0:v", "-map", "[m]"];
      const base = ["-i", "{in0}", "-i", "{in1}"];
      const enc = ["-c:v", "libx264", "-preset", "ultrafast", "-crf", "24", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", ...(m.duration ? ["-t", String(m.duration)] : []), "-movflags", "+faststart", "{out}"];
      const inputs = [{ name: f.name, data: f.blob }, { name: "v.wav", data: wav.blob }];
      let d: Uint8Array;
      try {
        d = await runFF(inputs, [...base, ...mixed, ...enc], "x.mp4", ctx, m.duration);
      } catch {
        d = await runFF(inputs, [...base, "-map", "0:v", "-map", "1:a", ...enc], "x.mp4", ctx, m.duration); // the clip had no sound
      }
      return [file(blobOf(d, "mp4"), `${baseName(f.name)}-voiceover.mp4`)];
    },
  },
  {
    id: "srt-to-speech", name: "Subtitles to Speech", category: "voice", also: ["media"], badge: "new", ai, works: "Subtitles", blurb: "Turn an SRT file into audio that keeps every line at its own time.",
    keywords: ["srt to speech", "srt to audio", "subtitle to voice", "dubbing", "timed narration"],
    input: { kind: "text", placeholder: "Paste SRT or VTT…", sample: "1\n00:00:00,500 --> 00:00:03,000\nWelcome to the tour.\n\n2\n00:00:04,000 --> 00:00:07,500\nOn your left is the oldest library in the city." }, output: "audio",
    options: [voiceField("voice", "Voice", "bf_emma"), speedField(1), fmtField],
    async run(items, o, ctx) {
      const cues = parseSrt(needText(items));
      if (!cues.length) throw new Error("That doesn't look like SRT or VTT subtitles. Each cue needs a time line such as 00:00:01,000 --> 00:00:03,000.");
      return [await saveSpeech(await timed(cues, o, ctx), "narration", v(o.fmt), ctx)];
    },
  },
  { id: "pronunciation-guide", name: "Pronunciation Guide", category: "voice", also: ["student"], badge: "new", ai, works: "Text", blurb: "Hear any English word in American and British, slowly or at full speed, with its phonetic spelling.", keywords: ["pronunciation", "how to pronounce", "ipa", "phonetic", "accent", "english speaking"], app: app("Pronounce") },
  {
    id: "voice-blender", name: "Voice Blender", category: "voice", badge: "new", ai, works: "Text", blurb: "Mix two voices into a brand-new one that nobody else has.", keywords: ["custom voice", "mix voices", "blend voices", "new voice", "voice design"],
    input: { kind: "text", sample: "This voice didn't exist a moment ago. I'm a mix of two speakers, made just for you." }, output: "audio",
    options: [voiceField("v1", "First voice", "af_bella"), voiceField("v2", "Second voice", "bf_emma"), { key: "mix", label: "How much of the second", type: "range", min: 0, max: 100, step: 5, default: 50, suffix: "%" }, speedField(), fmtField],
    async run(items, o, ctx) {
      const m = n(o.mix) / 100;
      const s = await speak(needText(items), { voice: [[v(o.v1), 1 - m], [v(o.v2), m]], speed: n(o.speed) }, ctx);
      return [await saveSpeech(s.pcm, "blended-voice", v(o.fmt), ctx)];
    },
  },
  {
    id: "announcement-maker", name: "Announcement Maker", category: "voice", badge: "new", ai, works: "Text", blurb: "Station-style announcements: chime, clear voice, hall echo and repeats.", keywords: ["announcement", "pa system", "airport announcement", "railway announcement", "school bell", "public address"],
    input: { kind: "text", sample: "May I have your attention please. The science fair will begin in ten minutes in the main hall. Thank you." }, output: "audio",
    options: [voiceField("voice", "Voice", "bf_emma"), sel("chime", "Chime", "airport", [["airport", "Airport"], ["station", "Railway station"], ["bell", "Single bell"], ["none", "None"]]), { key: "times", label: "Repeat", type: "number", min: 1, max: 20, default: 2, suffix: "times" }, tog("hall", "Hall echo", true), speedField(0.95), fmtField],
    async run(items, o, ctx) {
      const s = level((await speak(needText(items), { voice: v(o.voice), speed: n(o.speed), pause: 0.4 }, ctx)).pcm, 0.9);
      const one = join([chime(v(o.chime)), s, silence(1.2)]);
      const all = join(Array.from({ length: Math.max(1, Math.min(20, n(o.times))) }, () => one));
      if (!o.hall) return [await saveSpeech(all, "announcement", v(o.fmt), ctx)];
      const wav = await saveSpeech(all, "a", "wav");
      const e = v(o.fmt);
      const d = await runFF([{ name: "a.wav", data: wav.blob }], ["-i", "{in0}", "-af", "highpass=f=180,lowpass=f=6500,aecho=0.85:0.7:55|120|190:0.32|0.2|0.12,alimiter=limit=0.95", ...(e === "wav" ? [] : e === "m4a" ? ["-c:a", "aac"] : ["-c:a", "libmp3lame", "-b:a", "128k"]), "{out}"], `x.${e}`, ctx);
      return [file(blobOf(d, e), `announcement.${e}`)];
    },
  },
  { id: "spelling-dictation", name: "Spelling & Dictation Test", category: "voice", also: ["student"], badge: "new", ai, works: "Text", blurb: "The voice reads your word list, you type, and it marks every answer.", keywords: ["spelling test", "dictation", "spelling bee", "practice words", "listening test"], app: app("Dictation") },
  {
    id: "voicemail-greeting", name: "Voicemail & IVR Greetings", category: "voice", also: ["business"], badge: "new", ai, works: "No file", blurb: "Ready-made phone greetings for a shop, clinic or office, spoken by a professional voice.", keywords: ["voicemail", "ivr", "phone greeting", "business greeting", "call menu", "answering machine"],
    input: { kind: "none" }, output: "audio",
    options: [txt("name", "Business name", "Sunrise Clinic"), sel("kind", "Greeting", "closed", [["closed", "Closed right now"], ["busy", "All lines busy"], ["menu", "Phone menu"], ["holiday", "Holiday notice"], ["custom", "My own words"]]), txt("hours", "Opening hours", "nine a.m. to six p.m., Monday to Saturday"), { key: "menu", label: "Menu options (one per line)", type: "area", rows: 3, default: "For appointments, press 1\nFor reports, press 2\nTo speak to someone, press 0", when: ["kind", "menu"] }, { key: "own", label: "Your words", type: "area", rows: 4, default: "", when: ["kind", "custom"] }, voiceField("voice", "Voice", "af_sarah"), speedField(1), fmtField],
    async run(_, o, ctx) {
      const N = v(o.name).trim() || "us";
      const T: Record<string, string> = {
        closed: `Thank you for calling ${N}. We're closed right now. Our hours are ${o.hours}. Please leave your name, number and a short message after the tone, and we'll call you back as soon as we open.`,
        busy: `Thank you for calling ${N}. All our lines are busy at the moment. Please stay on the line, and your call will be answered in the order it was received.`,
        menu: `Welcome to ${N}. Please listen to the following options.\n${v(o.menu).split("\n").filter(Boolean).map((x) => x.replace(/[.\s]*$/, ".")).join("\n")}\nTo hear these options again, please stay on the line.`,
        holiday: `Thank you for calling ${N}. We're closed today for a holiday. We'll be back at our usual hours, ${o.hours}. If you leave a message, we'll get back to you on our next working day. Have a lovely day!`,
        custom: v(o.own),
      };
      const words = T[v(o.kind)];
      const s = await speak(words, { voice: v(o.voice), speed: n(o.speed), pause: 0.34 }, ctx);
      return [await saveSpeech(s.pcm, "greeting", v(o.fmt), ctx), text(words)];
    },
  },
  {
    id: "sleep-story", name: "Sleep Story & Meditation", category: "voice", badge: "new", ai, works: "Text", blurb: "A slow, soft voice over rain, ocean or a warm hum. Great for calm-down audio.", keywords: ["sleep story", "meditation", "relaxation", "bedtime story", "rain sounds", "guided meditation", "asmr"],
    input: { kind: "text", sample: "Find a comfortable place to rest.\nTake a slow breath in. And let it go.\nWith every breath, your shoulders grow a little heavier.\nThere is nowhere to be, and nothing to do." }, output: "audio",
    options: [voiceField("voice", "Voice", "af_nicole"), sel("bed", "Background", "rain", [["rain", "Rain"], ["ocean", "Ocean waves"], ["hum", "Warm hum"], ["none", "Silence"]]), { key: "vol", label: "Background level", type: "range", min: 0, max: 100, default: 35, suffix: "%" }, speedField(0.8), { ...pauseField, max: 6, default: 1.6 } as OptionField, { key: "tail", label: "Keep the background playing after", type: "number", min: 0, default: 20, suffix: "sec" }, fmtField],
    async run(items, o, ctx) {
      const s = level((await speak(needText(items), { voice: v(o.voice), speed: n(o.speed), pause: n(o.pause) }, ctx)).pcm, 0.8);
      const lead = o.bed === "none" ? 0 : 3 * RATE;
      const len = lead + s.length + Math.round(n(o.tail) * RATE);
      const b = bed(v(o.bed), len);
      const g = (n(o.vol) / 100) * 0.7;
      for (let i = 0; i < len; i++) b[i] = b[i] * g * Math.min(1, i / (RATE * 2.5), (len - i) / (RATE * 4)) + (i >= lead && i - lead < s.length ? s[i - lead] : 0);
      return [await saveSpeech(b, "sleep-story", v(o.fmt), ctx)];
    },
  },
  {
    id: "voice-comparison", name: "Compare Voices", category: "voice", badge: "new", ai, works: "Text", blurb: "Hear the same line in many voices, side by side, to find the right one.", keywords: ["voice samples", "compare voices", "voice audition", "choose voice"],
    input: { kind: "text", sample: "The quick brown fox jumps over the lazy dog, and then stops for tea." }, output: "audio",
    options: [sel("set", "Voices", "top", [["top", "Our favourites"], ["a", "All American"], ["b", "All British"], ["f", "All women"], ["m", "All men"]]), speedField()],
    async run(items, o, ctx) {
      const t = needText(items).slice(0, 400);
      const list = VOICES.filter((x) => "ab".includes(x.lang) && (o.set === "top" ? x.top : o.set === x.lang || o.set === x.sex));
      const out: Item[] = [];
      for (const [i, x] of list.entries()) {
        const s = await speak(t, { voice: x.id, speed: n(o.speed), from: i / list.length, span: 1 / list.length }, ctx);
        out.push(await saveSpeech(s.pcm, label(x).replace(" · ", " - "), "wav"));
      }
      return out;
    },
  },
  langTool("hindi-text-to-speech", "Hindi Text to Speech", "हिंदी में बोलने वाली आवाज़ें. Four natural Hindi voices for stories, notices and lessons.", ["hindi", "hindi voice", "hindi tts", "devanagari"], ["h"], "hf_alpha", "नमस्ते! किटनुवो में आपका स्वागत है। यहाँ सब कुछ आपके अपने कंप्यूटर पर चलता है।"),
  langTool("world-text-to-speech", "Spanish & Italian Voices", "Natural Spanish and Italian speech for lessons, travel phrases and videos.", ["spanish", "italian", "español", "italiano"], ["e", "i"], "ef_dora", "¡Hola! ¿Cómo estás? Me gusta mucho aprender español contigo."),
  {
    id: "speak-translation", name: "Translate & Speak", category: "voice", also: ["ai"], badge: "new", ai: { model: "Opus-MT + Kokoro voices", size: "≈ 275 MB" }, works: "Text", blurb: "Type English, hear it in Hindi, Spanish or Italian. Handy for travel and practice.", keywords: ["translate speech", "speak hindi", "voice translator", "translate and speak"],
    input: { kind: "text", sample: "Good morning. Where is the railway station?" }, output: "audio",
    options: [sel("to", "Say it in", "h", [["h", "Hindi"], ["e", "Spanish"], ["i", "Italian"]]), sel("sex", "Voice", "f", [["f", "Woman"], ["m", "Man"]]), speedField(1), fmtField],
    async run(items, o, ctx) {
      const code = ({ h: "hi", e: "es", i: "it" })[v(o.to)]!;
      const parts: string[] = [];
      for (const p of pieces(needText(items))) {
        const r = await runAI<{ out: { translation_text: string }[] }>("pipe", { task: "translation", model: `Xenova/opus-mt-en-${code}`, input: p.text.trim() }, ctx);
        parts.push(r.out[0].translation_text);
      }
      const t = parts.join(" ");
      const voice = VOICES.find((x) => x.lang === o.to && x.sex === o.sex)!;
      const s = await speak(t, { voice: voice.id, speed: n(o.speed) }, ctx);
      return [await saveSpeech(s.pcm, `speech-${code}`, v(o.fmt), ctx), text(t)];
    },
  },
  {
    id: "voice-enhancer", name: "Voice Enhancer", category: "voice", also: ["audio"], badge: "new", blurb: "Clean up a recording: less hiss and rumble, clearer words, even volume.", keywords: ["enhance voice", "clean audio", "podcast mastering", "remove noise", "studio sound"],
    input: { kind: "files", accept: "audio/*,video/*", multiple: true, label: "Recordings", record: true }, output: "audio",
    options: [sel("amount", "Clean-up", "medium", [["light", "Light"], ["medium", "Medium"], ["strong", "Strong"]]), tog("deess", "Soften harsh “s” sounds", true), tog("gaps", "Shorten long pauses"), fmtField],
    async run(items, o, ctx) {
      const out: Item[] = [];
      const nr = { light: 8, medium: 14, strong: 24 }[v(o.amount)] ?? 14;
      const e = v(o.fmt);
      for (const f of needFiles(items, "a recording")) {
        const af = ["highpass=f=80", `afftdn=nr=${nr}:nf=-32`, "equalizer=f=250:t=q:w=1.1:g=-2.5", "equalizer=f=3200:t=q:w=1:g=3", o.deess ? "deesser=i=0.35" : "", o.gaps ? "silenceremove=stop_periods=-1:stop_duration=0.7:stop_threshold=-42dB" : "", "acompressor=threshold=-20dB:ratio=3:attack=8:release=160:makeup=2", "loudnorm=I=-16:TP=-1.5:LRA=9"].filter(Boolean).join(",");
        const d = await runFF([{ name: f.name, data: f.blob }], ["-i", "{in0}", "-vn", "-af", af, "-ar", "44100", ...(e === "wav" ? [] : e === "m4a" ? ["-c:a", "aac", "-b:a", "160k"] : ["-c:a", "libmp3lame", "-b:a", "160k"]), "{out}"], `x.${e}`, ctx, (await probe(f.blob)).duration);
        out.push(file(blobOf(d, e), `${baseName(f.name)}-enhanced.${e}`));
      }
      return out;
    },
  },
  { id: "teleprompter", name: "Teleprompter", category: "voice", also: ["media"], badge: "new", works: "Text", blurb: "Scrolling script for filming, with speed control, mirror mode and remote-friendly keys.", keywords: ["teleprompter", "autocue", "script reader", "speech", "presentation"], app: app("Teleprompter") },
  { id: "dictation-pad", name: "Dictation Pad", category: "voice", also: ["ai", "text"], badge: "new", ai: { model: "Whisper tiny", size: "≈ 75 MB" }, works: "Microphone", blurb: "Talk and it types. Keep adding takes to one note, then copy or save it.", keywords: ["dictation", "voice typing", "speech to text", "voice notes", "transcribe"], app: app("DictationPad") },
  { id: "speaking-pace", name: "Speaking Pace Coach", category: "voice", also: ["student"], badge: "new", ai: { model: "Whisper tiny", size: "≈ 75 MB" }, works: "Microphone", blurb: "Record a practice talk and see your words per minute, long pauses and filler words.", keywords: ["speaking pace", "words per minute", "public speaking", "filler words", "presentation practice", "interview practice"], app: app("PaceCoach") },
];

