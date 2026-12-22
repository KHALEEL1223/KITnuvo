// "Ask in plain English": an on-device intent engine that turns a sentence into a chain of tools.
// No server and no model download: it scores every tool against each part of the request,
// keeps the chain type-safe (text → text tools, PDF → PDF tools …) and pulls options out of the words.
import { TOOL, TOOLS } from "@/tools";
import type { Options, Tool } from "./types";

export type DataType = "text" | "image" | "pdf" | "audio" | "video" | "files" | "none";
export type PlanStep = { toolId: string; options: Options; why: string };
export type Plan = { steps: PlanStep[]; missing: string[]; start: DataType };

const SYN: Record<string, string[]> = {
  smaller: ["compress", "reduce", "shrink", "smaller", "lighter", "size", "kb", "mb"],
  text: ["text", "words", "type", "editable", "extract", "read"],
  pdf: ["pdf"],
  image: ["image", "photo", "picture", "jpg", "png", "jpeg", "pic", "img", "screenshot"],
  audio: ["audio", "recording", "voice", "mp3", "lecture", "podcast", "song"],
  video: ["video", "mp4", "clip", "movie"],
  summary: ["summary", "summarize", "summarise", "shorten", "tldr", "key points", "short"],
  handwriting: ["handwritten", "handwriting", "notes", "notebook", "written"],
  word: ["word", "docx", "doc"],
};

const has = (s: string, list: string[]) => list.some((w) => new RegExp(`\\b${w}`, "i").test(s));

export function outputType(t: Tool): DataType {
  return t.output === "text" ? "text" : t.output === "image" ? "image" : t.output === "pdf" ? "pdf" : t.output === "audio" ? "audio" : "files";
}

export function acceptsType(t: Tool, dt: DataType): boolean {
  const i = t.input;
  if (!i || !t.run) return false;
  if (i.kind === "none") return true;
  if (i.kind === "text") return dt === "text" || dt === "none";
  if (dt === "none") return true;
  const acc = i.accept;
  if (acc.includes("*/*")) return true;
  if (dt === "image") return acc.includes("image");
  if (dt === "pdf") return acc.includes("pdf");
  if (dt === "audio") return acc.includes("audio");
  if (dt === "video") return acc.includes("video");
  return false;
}

function guessStart(q: string): DataType {
  const s = q.toLowerCase();
  const first = (list: string[]) => {
    let best = Infinity;
    list.forEach((w) => {
      const i = s.search(new RegExp(`\\b${w}`));
      if (i >= 0 && i < best) best = i;
    });
    return best;
  };
  const pos: [DataType, number][] = [
    ["pdf", first(SYN.pdf)],
    ["image", first([...SYN.image, ...SYN.handwriting])],
    ["audio", first(SYN.audio)],
    ["video", first(SYN.video)],
  ];
  const hit = pos.filter(([, p]) => p < Infinity).sort((a, b) => a[1] - b[1])[0];
  return hit ? hit[0] : "text";
}

function score(t: Tool, clause: string, dt: DataType): number {
  const c = ` ${clause.toLowerCase()} `;
  let sc = 0;
  for (const k of t.keywords) {
    if (c.includes(` ${k} `) || c.includes(` ${k}`)) sc += k.includes(" ") ? 4 : 2.5;
  }
  for (const w of t.name.toLowerCase().split(/[^a-z0-9]+/)) if (w.length > 2 && c.includes(w)) sc += 1;
  // Intent hints
  if (has(c, SYN.smaller) && /compress/.test(t.id)) sc += 3;
  if (has(c, SYN.summary) && t.id === "summarize") sc += 3;
  if (has(c, SYN.handwriting) && t.id === "handwriting-ocr") sc += 3;
  if (has(c, SYN.word) && t.id === "pdf-to-word") sc += 4;
  if (/\b(pdf)\b/.test(c) && /(to|into|as|make|export|save|create)\b/.test(c) && t.output === "pdf") sc += 2;
  if (has(c, SYN.text) && t.output === "text" && dt !== "text") sc += 1.5;
  if (!acceptsType(t, dt)) sc *= 0.35;
  return sc;
}

function extractOptions(t: Tool, clause: string): Options {
  const o: Options = {};
  const c = clause.toLowerCase();
  const kb = c.match(/(\d+(?:\.\d+)?)\s*(kb|mb)\b/);
  if (kb) {
    const v = +kb[1] * (kb[2] === "mb" ? 1000 : 1);
    if (t.id === "compress-pdf") o.target = String([50, 100, 200, 300, 500, 1000, 2000].find((x) => x >= v) ?? 2000);
    if (t.id === "compress-image") (o.mode = "kb"), (o.kb = v);
  }
  if (t.id === "convert-image") {
    const m = c.match(/\b(png|jpe?g|webp|avif)\b/);
    if (m) o.to = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", avif: "image/avif" }[m[1]]!;
  }
  if (t.id === "summarize") {
    if (/\b(short|brief|tldr|quick)\b/.test(c)) o.length = "short";
    if (/\b(long|detailed)\b/.test(c)) o.length = "long";
  }
  if (t.id === "speech-to-text") {
    const lang = ["hindi", "tamil", "urdu", "arabic", "french", "spanish", "english"].find((l) => c.includes(l));
    if (lang) o.language = lang;
    if (/timestamp/.test(c)) o.stamps = true;
  }
  if (t.id === "rotate-image" || t.id === "rotate-pdf") {
    if (/\bleft\b|anti|counter/.test(c)) o.angle = "270";
    else if (/180|upside/.test(c)) o.angle = "180";
  }
  if (t.id === "remove-background") {
    if (/white/.test(c)) o.bg = "#ffffff";
    if (/black/.test(c)) o.bg = "#000000";
  }
  if (t.id === "exam-photo-resizer") {
    const key = ["neet", "jee", "upsc", "ssc", "ibps", "passport"].find((k) => c.includes(k));
    if (key) o.preset = key === "passport" ? "passport" : `${key}-${/sign/.test(c) ? "sign" : "photo"}`;
    if (o.preset === "jee-sign") o.preset = "neet-sign";
  }
  const n = c.match(/\b(\d{1,2})\s*(cards|flashcards|frames|passwords)\b/);
  if (n) o.count = +n[1];
  return o;
}

export function planFromText(q: string, startHint?: DataType): Plan {
  const clauses = q
    .replace(/[→>]+|->/g, " then ")
    .split(/\b(?:and then|then|after that|afterwards|next|finally)\b|[;,]|\band\b(?=\s+(?:make|turn|convert|save|export|compress|summari[sz]e|create|remove|resize|add|merge|rotate|translate|change|put|read|transcribe|extract|split|get|give))/i)
    .map((s) => s?.trim())
    .filter((s): s is string => !!s && s.length > 2);
  let dt: DataType = startHint ?? guessStart(q);
  const start = dt;
  const steps: PlanStep[] = [];
  const missing: string[] = [];
  for (const clause of clauses) {
    const ranked = TOOLS.filter((t) => t.run)
      .map((t) => ({ t, s: score(t, clause, dt) }))
      .sort((a, b) => b.s - a.s);
    const best = ranked[0];
    if (!best || best.s < 2) {
      missing.push(clause);
      continue;
    }
    const pick = acceptsType(best.t, dt) ? best : ranked.find((r) => acceptsType(r.t, dt) && r.s >= best.s * 0.5) ?? best;
    if (!acceptsType(pick.t, dt)) {
      // Insert a bridge step when one obviously exists (PDF → text, image → text …).
      const bridge = dt === "pdf" && pick.t.input?.kind === "text" ? "pdf-to-text" : dt === "image" && pick.t.input?.kind === "text" ? "image-to-text" : (dt === "audio" || dt === "video") && pick.t.input?.kind === "text" ? "speech-to-text" : dt === "text" && pick.t.input?.kind === "files" && pick.t.input.accept.includes("pdf") ? "text-to-pdf" : null;
      if (bridge && TOOL[bridge]) {
        steps.push({ toolId: bridge, options: {}, why: "needed so the next step gets the right input" });
        dt = outputType(TOOL[bridge]);
      }
    }
    if (steps[steps.length - 1]?.toolId === pick.t.id) continue;
    steps.push({ toolId: pick.t.id, options: extractOptions(pick.t, clause), why: `“${clause}”` });
    dt = outputType(pick.t);
  }
  return { steps, missing, start };
}

export const EXAMPLES = [
  "Read my handwritten notes, summarise them and save as PDF",
  "Make this PDF under 100 KB",
  "Remove the background and put it on white",
  "Transcribe this lecture in Hindi then summarise it",
  "Turn my notes into 10 flashcards",
  "Make this PDF smaller and turn it into Word",
];
