// The Kit Assistant's brain: turns a sentence plus the files at hand into real tool steps.
// Plain rules, so it is instant, works offline and does the same thing every time.
import { toEnglish } from "./i18n/core";
import { TOOL, TOOLS } from "@/tools";
import type { Item, Options, Tool } from "./types";

export type DT = "image" | "pdf" | "audio" | "video" | "text" | "csv" | "json" | "excel" | "word" | "ppt" | "zip" | "other" | "none";
export type PlanStep = { toolId: string; options: Options; say: string };
export type Ask = { question: string; chips?: string[]; /** Puts the answer back into the request. */ fill: (answer: string) => string; /** Waiting for more files, not words. */ more?: boolean };
export type Plan = {
  steps: PlanStep[];
  /** Parts of the request nothing here can do. */
  missing: string[];
  notes: string[];
  /** A studio does this better than an automatic step. */
  studio?: { toolId: string; say: string };
  ask?: Ask;
  /** Closest tools, when no step was found. */
  tools: Tool[];
  /** Nothing explicit matched, so check before running. */
  unsure: boolean;
  start: DT;
};
export type Ctx = { dt: DT; count: number; /** Pages, when one PDF is loaded. */ pages?: number; names?: string[]; mixed?: DT[] };

/* ---------- what kind of thing is it ---------- */

const EXT: [RegExp, DT][] = [
  [/\.(jpe?g|png|webp|gif|bmp|avif|svg|heic|heif|tiff?|ico)$/i, "image"],
  [/\.pdf$/i, "pdf"],
  [/\.(mp3|wav|m4a|ogg|opus|flac|aac|wma|amr)$/i, "audio"],
  [/\.(mp4|webm|mov|mkv|avi|m4v|wmv|flv|3gp|mpe?g)$/i, "video"],
  [/\.(csv|tsv)$/i, "csv"],
  [/\.json$/i, "json"],
  [/\.(xlsx|xls|ods)$/i, "excel"],
  [/\.(docx|doc|odt|rtf)$/i, "word"],
  [/\.(pptx|ppt|odp)$/i, "ppt"],
  [/\.zip$/i, "zip"],
  [/\.(txt|md|log|xml|html?|js|ts|py|sql|srt|vtt|css|ya?ml)$/i, "text"],
];
export function typeOf(i: Item): DT {
  if (i.kind === "text") return i.format === "json" ? "json" : /\.csv$/i.test(i.name ?? "") ? "csv" : "text";
  const by = EXT.find(([re]) => re.test(i.name))?.[1];
  if (by) return by;
  const m = i.blob.type;
  return m.startsWith("image/") ? "image" : m === "application/pdf" ? "pdf" : m.startsWith("audio/") ? "audio" : m.startsWith("video/") ? "video" : m === "text/csv" ? "csv" : m === "application/json" ? "json" : m.startsWith("text/") ? "text" : "other";
}
export const NOUN: Record<DT, [string, string]> = {
  image: ["picture", "pictures"], pdf: ["PDF", "PDFs"], audio: ["recording", "recordings"], video: ["video", "videos"], text: ["text", "texts"], csv: ["table", "tables"], json: ["JSON file", "JSON files"],
  excel: ["Excel sheet", "Excel sheets"], word: ["Word document", "Word documents"], ppt: ["presentation", "presentations"], zip: ["ZIP", "ZIPs"], other: ["file", "files"], none: ["file", "files"],
};

const OUT: Record<string, DT> = {
  "pdf-to-word": "word", "split-pdf": "pdf", "pdf-split-every": "pdf", "excel-to-csv": "csv", "pdf-to-excel": "csv", "merge-csv": "csv", "json-to-csv": "csv", "csv-to-excel": "excel", "json-to-excel": "excel", "csv-to-json": "json",
  "excel-to-json": "json", "zip-files": "zip", unzip: "other", "merge-text-files": "text", "encrypt-file": "other", "csv-dedupe": "csv", "csv-sort": "csv",
};
export function outOf(t: Tool, from: DT): DT {
  if (OUT[t.id]) return OUT[t.id];
  if (t.output === "files") return t.category === "video" || /video|-to-(mp4|webm|mov|mkv|avi)$/.test(t.id) ? "video" : ["bulk-rename", "compress-any"].includes(t.id) ? from : "other";
  return (t.output as DT) ?? "other";
}

/* ---------- reading the words ---------- */

const VOCAB: string[] = "compress reduce shrink smaller rotate resize convert remove background merge combine split extract crop summarise summarize translate transcribe watermark password protect unlock picture photo image video audio pages delete reverse handwriting flashcards subtitles grayscale sharpen upscale".split(" ");
/** One slip of the finger away: comprss, roatate, sumarize. */
function near(a: string, b: string) {
  if (Math.abs(a.length - b.length) > 1 || a[0] !== b[0]) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const x = a.slice(i), y = b.slice(i);
  return x.slice(1) === y || x === y.slice(1) || x.slice(1) === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
const KNOWN = new Set(["ages", "image", "images", "photos", "pictures", "videos", "rotated", "resized", "merged", "cropped", "combined", "converted", "removed", "reduced", "protected", "deleted", "extracted", "page", "smaller", "spilt"]);
const spell = (s: string) =>
  s.replace(/[a-z]{5,}/gi, (w) => {
    const l = w.toLowerCase();
    if ((VOCAB as string[]).includes(l) || KNOWN.has(l) || VOCAB.some((v) => l.startsWith(v.replace(/e$/, "")))) return w;
    return VOCAB.find((v) => v.length > 4 && near(l, v)) ?? w;
  });

const VERBS =
  "make|turn|convert|save|export|compress|summari[sz]e|create|remove|delete|resize|add|merge|combine|join|rotate|flip|translate|change|put|read|transcribe|extract|split|get|give|crop|cut|trim|shrink|reduce|zip|rename|protect|lock|unlock|encrypt|blur|sharpen|upscale|enlarge|mute|speed|slow|reverse|number|watermark|strip|invert|keep|take|write|count|to (?:pdf|word|jpg|png|mp3)|into|in(?:to)? (?:hindi|french)|under|black|send|mirror|then";

const time = (s: string) => s.split(":").reduce((n, x) => n * 60 + +x, 0);
const kb = (n: string, u: string) => Math.round(+n * (/^m/i.test(u) ? 1000 : /^g/i.test(u) ? 1e6 : 1) * 100) / 100;
const sizeText = (k: number) => (k >= 1000 ? `${+(k / 1000).toFixed(1)} MB` : `${k} KB`);
const UNIT = "(kb|mb|gb|kilobytes?|megabytes?|k(?=\\b))";

const small = /\b(compress\w*|smaller|reduce|shrink|lighter|optimi[sz]e|less space|file size|size down|too (?:big|large|heavy))\b/;
type Target = { options: Options; say: string };
function sizeTarget(c: string): Target | null {
  let m = c.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${UNIT}?-(\\d+(?:\\.\\d+)?)\\s*${UNIT}`));
  if (m) {
    const a = kb(m[1], m[2] ?? m[4]), b = kb(m[3], m[4]);
    return { options: { mode: "range", minKb: Math.min(a, b), maxKb: Math.max(a, b) }, say: `Fit it between ${sizeText(Math.min(a, b))} and ${sizeText(Math.max(a, b))}` };
  }
  m = c.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*${UNIT}`));
  if (m) return { options: { mode: "kb", kb: kb(m[1], m[2]) }, say: `Make it ${sizeText(kb(m[1], m[2]))} or less` };
  return null;
}

const FMT: Record<string, string> = { jpeg: "jpg", photo: "jpg", docx: "word", doc: "word", xlsx: "excel", spreadsheet: "excel", spreadsheets: "excel", powerpoint: "ppt", txt: "text", md: "markdown", document: "word", picture: "image", pictures: "image", images: "image", photos: "image", photograph: "image", sound: "audio" };
const FORMATS = "pdf|jpe?g|png|webp|avif|gif|bmp|ico|heic|mp3|wav|m4a|ogg|opus|flac|mp4|webm|mov|mkv|avi|word|docx?|excel|xlsx|spreadsheets?|csv|json|yaml|xml|sql|markdown|md|html|txt|text|powerpoint|images?|pictures?|photos?|audio|sound|video|typescript";
/** “to PDF”, “as a PNG”, “into Word”, “save as jpg”, “make it a pdf”, or “jpg please”. */
function wanted(c: string): string | null {
  const m = [...c.matchAll(new RegExp(`\\b(?:to|into|as|in|make (?:it|this|these|them)|want(?: it)?|need(?: it)?|create|get|give me|make)\\s+(?:an?\\s+|one\\s+|single\\s+|my\\s+|the\\s+|separate\\s+|editable\\s+|plain\\s+)*(${FORMATS})\\b(?!\\s*(?:file\\s+)?(?:smaller|lighter|under|below|less|black|gr[ae]y|page|pages|size))`, "g"))].at(-1) ?? c.match(new RegExp(`^\\s*(${FORMATS})(?:\\s+(?:please|format|version|file))?\\s*$`));
  return m ? (FMT[m[1]] ?? m[1]) : null;
}

const NUMS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const num = (s: string) => NUMS[s] ?? +s;
const N = "(\\d+|one|two|three|four|five|six|seven|eight|nine|ten)";
/** Page words → the ranges the PDF tools read. "" when it needs a page count we don't have. */
function pagesIn(c: string, total?: number): string | null {
  let m;
  if (/\b(all|every|each)\s+pages?\b/.test(c)) return "all";
  if ((m = c.match(/\bpages?\s+([\d,\s-]*\d-?)/))) return m[1].trim();
  if ((m = c.match(new RegExp(`\\bfirst\\s+${N}\\s+pages?\\b`)))) return `1-${num(m[1])}`;
  if (/\bfirst\s+(page|one)\b/.test(c)) return "1";
  if ((m = c.match(new RegExp(`\\blast\\s+${N}\\s+pages?\\b`)))) return total ? `${Math.max(1, total - num(m[1]) + 1)}-${total}` : "";
  if (/\blast\s+(page|one)\b/.test(c)) return total ? `${total}` : "";
  if ((m = c.match(/\b(\d+)(?:st|nd|rd|th)\s+page/))) return m[1];
  if ((m = c.match(new RegExp(`\\bpages?\\s+${N}\\b`)))) return `${num(m[1])}`;
  return null;
}
const angleOf = (c: string) => (/\bleft\b|anti|counter|270/.test(c) ? 270 : /180|upside|half turn/.test(c) ? 180 : 90);
const COLOURS: Record<string, string> = { white: "#ffffff", black: "#000000", blue: "#e8f0ff" };
const LANG: Record<string, string> = { hindi: "hi", french: "fr", german: "de", spanish: "es", arabic: "ar", chinese: "zh", russian: "ru", japanese: "ja" };
const ratioOf = (c: string) => c.match(/(?<![\d:-])([1-9]\d?)\s*[:x/]\s*([1-9]\d?)\b(?!\s*(?:px|cm|mm|in\b)|[-:])/)?.slice(1).join(":") ?? (/\bsquare\b/.test(c) ? "1:1" : /\bportrait\b/.test(c) ? "4:5" : /\blandscape|widescreen\b/.test(c) ? "16:9" : /\bvertical|reels?|story|stories|shorts\b/.test(c) ? "9:16" : null);

/* ---------- finding tools by name ---------- */

const STOP = new Set("a an the my me i it this that these those to of in on for and or with from into as is are be can you please do make want need how what which tool open show use using some any file files give get help would like there have add".split(" "));
const stem = (w: string) => w.replace(/(ing|ers?|ed|es|s)$/, "");
export function findTools(q: string, n = 4, only?: (t: Tool) => boolean): Tool[] {
  q = toEnglish(q);
  const list = ((q.toLowerCase().match(/[a-z0-9]+/g) ?? []) as string[]).filter((w) => !STOP.has(w));
  if (!list.length) return [];
  const all = ` ${q.toLowerCase()} `;
  return TOOLS.filter((t) => !only || only(t))
    .map((t) => {
      const name: string[] = t.name.toLowerCase().match(/[a-z0-9]+/g) ?? [];
      let s = 0;
      for (const w of list) {
        if (name.includes(w)) s += 3;
        else if (w.length > 3 && name.some((x) => stem(x) === stem(w))) s += 2.4;
        else if (t.keywords.some((k) => ` ${k} `.includes(` ${w} `))) s += 1.4;
      }
      for (const k of t.keywords) if (k.includes(" ") && all.includes(` ${k} `)) s += 3;
      return { t, s: s - name.length * 0.12, share: s / (3 * list.length) };
    })
    .filter((x) => x.s >= 1.8 && x.share > 0.3)
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.t);
}

/* ---------- planning ---------- */

export function guessType(q: string): DT {
  const s = q.toLowerCase();
  const pos: [DT, RegExp][] = [
    ["pdf", /\bpdfs?\b/], ["word", /\b(word|docx?)\b/], ["excel", /\b(excel|xlsx|spreadsheet)\b/], ["csv", /\bcsv\b/], ["json", /\bjson\b/], ["ppt", /\b(powerpoint|pptx?|slides)\b/],
    ["image", /\b(images?|photos?|pictures?|pics?|jpe?gs?|pngs?|heic|webp|screenshots?|selfie|scan|handwritten|handwriting|background|signature)\b/],
    ["audio", /\b(audio|mp3|wav|recordings?|voice note|lecture|podcast|song)\b/], ["video", /\b(videos?|mp4|mov|clip|movie)\b/],
  ];
  // “to pdf” names the result, not the start.
  const src = s.replace(new RegExp(`\\b(?:to|into|as)\\s+(?:an?\\s+|one\\s+)*(?:${FORMATS})\\b`, "g"), " ");
  const hit = pos.map(([t, re]) => [t, src.search(re)] as const).filter(([, p]) => p >= 0).sort((a, b) => a[1] - b[1])[0];
  return hit?.[0] ?? "none";
}

const LIMITS_TOOL: Partial<Record<DT, string>> = { pdf: "compress-pdf", image: "compress-image", audio: "compress-audio", video: "compress-video" };

export function plan(raw: string, ctx: Ctx): Plan {
  raw = toEnglish(raw);
  const quotes: string[] = [];
  const text = raw.replace(/["“”']([^"“”']{1,200})["“”](?!\w)|(?<!\w)'([^']{1,200})'(?!\w)/g, (_, a, b) => `⟦${quotes.push(a ?? b) - 1}⟧`);
  const quoted = (c: string) => quotes[+(c.match(/⟦(\d+)⟧/)?.[1] ?? -1)];
  const orig = text;
  let q = spell(text.toLowerCase().replace(/&/g, " and ").replace(/(\d),(\d{3})\b(?!,)/g, (m, a, b) => (/page/.test(text) ? m : a + b)));
  q = q
    .replace(/\bbetween\s+(\d[\d.]*\s*[a-z]*)\s+and\s+(\d)/g, "$1-$2")
    .replace(/(?<![a-z\d.:-])(\d[\d:.]*)\s*(kb|mb)?\s*(?:to|–|—|-|until|till)\s*(\d[\d:.]*)/g, "$1$2-$3")
    .replace(/(\d)\s*,\s*(?=\d)/g, "$1,");
  q = q.replace(/\bback\s?ground\s+and\s+(?:make|put|set|turn|change|replace)\s+(?:it|them|that|the background)?\s*(?:on|to|in|into|with)?\s*(?:an?\s+)?(plain\s+)?(white|black|blue|transparent)\b/g, "background $2");
  if (/\bpages?\b/.test(q)) q = q.replace(/(\d),?\s+and\s+(?=\d)/g, "$1,");
  const clauses = q
    .replace(/→|->|=>/g, " then ")
    .split(new RegExp(`\\b(?:and then|then|after that|afterwards|next,|finally|also)\\b|[;\\n]|,(?!\\d)|(?<=[a-z\\d⟧])\\.(?:\\s|$)|\\b(?:and|but)\\b(?=\\s+(?:also\\s+)?(?:${VERBS})\\b)`))
    .map((s) => s.replace(/^\s*(?:and|please|now|can you|could you|i (?:want|need) (?:you )?to|kindly)\b/g, "").trim())
    .filter((s) => s.length > 1 && !/^(please|thanks?( you)?|ok(ay)?|for me|now|it|this)$/.test(s));

  const p: Plan = { steps: [], missing: [], notes: [], tools: [], unsure: false, start: ctx.dt };
  let dt = ctx.dt === "none" ? guessType(q) : ctx.dt;
  p.start = dt;
  let many = ctx.count > 1;
  let pagesKnown = ctx.pages;
  let target: Target | null = null;
  let clause = "";
  const add = (toolId: string, say: string, options: Options = {}) => {
    const t = TOOL[toolId];
    if (!t) return;
    p.steps.push({ toolId, options, say });
    dt = outOf(t, dt);
    if (["split-pdf", "pdf-delete-pages", "merge-pdf", "pdf-split-every", "pdf-duplicate-pages", "pdf-insert-blank"].includes(toolId)) pagesKnown = undefined;
  };
  const ask = (question: string, fill: (a: string) => string, chips?: string[]) => (p.ask ??= { question, fill, chips });
  const studio = (toolId: string, say: string) => (p.studio ??= { toolId, say });

  /** Get to the kind of file a step needs, adding the step in between when there is one. */
  const reach = (want: DT[]): boolean => {
    if (want.includes(dt)) return true;
    if (dt === "none") return ((dt = want[0]), p.steps.length || (p.start = dt), true);
    if (want.includes("text")) {
      if (dt === "csv" || dt === "json") return true;
      if (dt === "pdf") return add("pdf-to-text", "Take the text out of the PDF"), true;
      if (dt === "image") return add(/hand\s?writ/.test(q) ? "handwriting-ocr" : "image-to-text", "Read the text in the picture"), true;
      if (dt === "audio" || dt === "video") return add("speech-to-text", "Write down what is said", langOf(q)), true;
      if (dt === "word" || dt === "ppt") return add(dt === "word" ? "word-to-pdf" : "powerpoint-to-pdf", "Open the document as pages"), add("pdf-to-text", "Take the text out"), true;
      if (dt === "excel") return add("excel-to-csv", "Read the sheet as a table"), true;
    }
    if (want.includes("pdf")) {
      if (dt === "image") return add("images-to-pdf", many ? "Put the pictures in one PDF" : "Put the picture in a PDF"), true;
      if (dt === "word") return add("word-to-pdf", "Turn the Word file into a PDF"), true;
      if (dt === "ppt") return add("powerpoint-to-pdf", "Turn the slides into a PDF"), true;
      if (dt === "excel") return add("excel-to-pdf", "Turn the sheet into a PDF"), true;
      if (dt === "csv") return add("csv-to-pdf", "Lay the table out as a PDF"), true;
      if (dt === "text") return add("text-to-pdf", "Lay the text out as a PDF"), true;
    }
    if (want.includes("csv")) {
      if (dt === "excel") return add("excel-to-csv", "Read the sheet as a table"), true;
      if (dt === "pdf") return add("pdf-to-excel", "Pull the tables out of the PDF"), true;
      if (dt === "json") return add("json-to-csv", "Turn the JSON into a table"), true;
    }
    if (want.includes("audio") && dt === "video") return add("video-to-mp3", "Take the sound out of the video"), true;
    if (want.includes("image") && dt === "pdf") return add("pdf-to-jpg", "Turn the pages into pictures", { pages: "all" }), true;
    return false;
  };
  const langOf = (c: string): Options => {
    const l = ["english", "hindi", "urdu", "tamil", "arabic", "french", "spanish"].find((x) => c.includes(x));
    return { ...(l && { language: l }), ...(/timestamp|with times/.test(c) && { stamps: true }) };
  };

  /** Convert to a named format. */
  const convert = (f: string): boolean => {
    if (f === dt || (f === "image" && dt === "image")) return p.notes.push(`It's already ${/^[aeiou]/.test(NOUN[dt][0]) ? "an" : "a"} ${NOUN[dt][0]}, so there is nothing to convert.`), true;
    const heic = ctx.names?.some((n) => /\.hei[cf]$/i.test(n)) && !p.steps.length;
    const F = f.toUpperCase();
    if (["jpg", "png", "webp", "avif", "image", "gif", "ico", "bmp"].includes(f)) {
      if (dt === "none") reach(["image"]);
      if (dt === "word" || dt === "ppt" || dt === "excel") reach(["pdf"]);
      if (dt === "pdf") {
        const o = pagesIn(clause, pagesKnown);
        if (!["jpg", "png", "webp", "image"].includes(f)) return false;
        return add(f === "png" ? "pdf-to-png" : f === "webp" ? "pdf-to-webp" : "pdf-to-jpg", `Save the pages as ${f === "image" ? "JPG" : F} pictures`, { pages: o || "all" }), true;
      }
      if (dt === "video" && f === "gif") return add("video-to-gif", "Make a GIF from the video", span(clause, "len")), true;
      if (dt !== "image") return false;
      if (f === "gif") return add("images-to-gif", "Make an animated GIF"), true;
      if (heic) add(f === "png" ? "heic-to-png" : "heic-to-jpg", `Open the iPhone photo as ${f === "png" ? "PNG" : "JPG"}`);
      if (heic && (f === "jpg" || f === "png")) return true;
      if (f === "ico") return add("convert-image", "Save it as PNG", { to: "image/png" }), add("png-to-ico", "Make the icon file"), true;
      if (f === "bmp") return add("convert-image", "Save it as PNG", { to: "image/png" }), add("png-to-bmp", "Save it as BMP"), true;
      return add("convert-image", `Save ${many ? "them" : "it"} as ${F}`, { to: f === "jpg" ? "image/jpeg" : `image/${f}` }), true;
    }
    if (["mp3", "wav", "m4a", "ogg", "opus", "flac", "audio"].includes(f)) {
      if (dt === "text" || dt === "pdf" || dt === "word") return speak(clause);
      if (dt === "none") reach([/video|mp4|mov/.test(q) ? "video" : "audio"]);
      if (dt === "video") return add(f === "mp3" || f === "audio" ? "video-to-mp3" : "extract-audio", `Save the sound as ${f === "audio" ? "MP3" : F}`, f === "mp3" || f === "audio" ? {} : { to: f === "opus" ? "ogg" : f }), true;
      if (dt !== "audio") return false;
      return add("audio-converter", `Save ${many ? "them" : "it"} as ${F}`, { to: f }), true;
    }
    if (["mp4", "webm", "mov", "mkv", "avi", "video"].includes(f)) {
      if (dt === "none") reach(["video"]);
      if (dt === "image") return ctx.names?.every((n) => /\.gif$/i.test(n)) && !p.steps.length ? (add(f === "webm" ? "gif-to-webm" : "gif-to-mp4", `Turn the GIF into ${F}`), true) : (add("images-to-video", "Make a video from the pictures"), true);
      if (dt === "audio") return add("audio-to-video", "Make a video with this sound"), true;
      if (dt !== "video") return false;
      return add("video-converter", `Save it as ${F}`, { to: f === "video" ? "mp4" : f }), true;
    }
    if (f === "pdf") return dt === "none" ? (reach(["image"]), reach(["pdf"])) : dt === "json" ? (add("json-to-csv", "Turn the JSON into a table"), reach(["pdf"])) : ctx.names?.some((n) => /\.md$/i.test(n)) && !p.steps.length ? (add("markdown-to-pdf", "Lay the page out as a PDF"), true) : ctx.names?.some((n) => /\.html?$/i.test(n)) && !p.steps.length ? (add("html-to-pdf", "Lay the page out as a PDF"), true) : reach(["pdf"]);
    if (f === "word") {
      if (dt === "none") reach(["pdf"]);
      if (dt === "image") return p.notes.push("A picture can't become an editable Word file here. I can read the text in it, or put it in a PDF."), false;
      if (!reach(["pdf"])) return false;
      return add("pdf-to-word", "Turn the PDF into a Word document"), true;
    }
    if (f === "text" || f === "ppt") return f === "text" && dt !== "none" && reach(["text"]);
    if (f === "excel") {
      if (dt === "json") return add("json-to-excel", "Save it as an Excel sheet"), true;
      if (!["pdf", "csv", "none"].includes(dt)) return false;
      return reach(["csv"]) && (add("csv-to-excel", "Save it as an Excel sheet"), true);
    }
    if (f === "csv") return dt !== "image" && dt !== "text" && reach(["csv"]);
    if (f === "json") return dt === "excel" ? (add("excel-to-json", "Turn the sheet into JSON"), true) : dt === "csv" || dt === "none" ? (reach(["csv"]), add("csv-to-json", "Turn the table into JSON"), true) : /ya?ml/.test(q) ? (add("yaml-to-json", "Turn the YAML into JSON"), true) : /xml/.test(q) ? (add("xml-to-json", "Turn the XML into JSON"), true) : false;
    if (f === "markdown" || f === "html") {
      if (dt === "pdf") return add(`pdf-to-${f}`, `Turn the PDF into ${f === "html" ? "a web page" : "Markdown"}`), true;
      if (dt === "csv" || dt === "excel") return reach(["csv"]), add(f === "html" ? "csv-to-html-table" : "csv-to-markdown", `Turn the table into ${f === "html" ? "HTML" : "Markdown"}`), true;
      if (dt === "text") return add(f === "html" ? "markdown-to-html" : "html-to-markdown", `Turn it into ${f === "html" ? "HTML" : "Markdown"}`), true;
      return false;
    }
    if (dt === "json" && ["yaml", "xml", "sql", "typescript"].includes(f)) return add(`json-to-${f}`, `Turn the JSON into ${f === "typescript" ? "TypeScript types" : F}`), true;
    if (f === "sql" && (dt === "csv" || dt === "excel")) return reach(["csv"]), add("csv-to-sql", "Write SQL inserts for the table"), true;
    return false;
  };

  const speak = (c: string): boolean => {
    if (/\b(hindi)\b/.test(c)) return reach(["text"]), add("hindi-text-to-speech", "Read it aloud in Hindi"), true;
    if (!reach(["text"])) return false;
    const uk = /british|uk\b|english accent/.test(c), man = /\b(man|male|guy|deep)\b/.test(c);
    add("ai-text-to-speech", "Read it aloud and save the sound", { voice: uk ? (man ? "bm_george" : "bf_emma") : man ? "am_michael" : "af_heart", ...(/\bwav\b/.test(c) && { fmt: "wav" }) });
    return true;
  };
  /** “from 0:10 to 0:45”, “first 30 seconds”, “from 1:20”. */
  const span = (c: string, len?: string): Options => {
    let m = c.match(/(\d+(?::\d{1,2}){1,2}|\d+(?:\.\d+)?)\s*(?:s|sec|seconds?|min|minutes?)?-(\d+(?::\d{1,2}){1,2}|\d+(?:\.\d+)?)\s*(min)?/);
    if (m) {
      const k = m[3] && !m[1].includes(":") ? 60 : 1, a = time(m[1]) * k, b = time(m[2]) * k;
      return len ? { start: a, [len]: b - a } : { start: a, end: b };
    }
    m = c.match(new RegExp(`first\\s+${N}\\s*(s|sec|seconds?|m|min|minutes?)\\b`));
    if (m) return { start: 0, [len ?? "end"]: num(m[1]) * (m[2][0] === "m" ? 60 : 1) };
    m = c.match(/(\d+)\s*(?:s|sec|seconds?)\b/);
    if (m && len) return { start: 0, [len]: +m[1] };
    return {};
  };

  const speedOf = (c: string, list: number[]): string => {
    const m = c.match(/(\d+(?:\.\d+)?)\s*(?:x|×|times)/);
    const v = m ? (/\bslow/.test(c) && +m[1] > 1 ? 1 / +m[1] : +m[1]) : /\bhalf\b/.test(c) ? 0.5 : /\bdouble|twice\b/.test(c) ? 2 : /\bslow/.test(c) ? 0.75 : list.includes(1.5) ? 1.5 : 2;
    return String(list.reduce((a, b) => (Math.abs(b - v) < Math.abs(a - v) ? b : a)));
  };

  /** Everything the assistant does by name. First match wins. */
  const act = (c: string): boolean => {
    const has = (re: RegExp) => re.test(c);
    const said = quoted(c);
    const media = dt === "audio" || dt === "video";
    const f = wanted(c);

    // Passwords first: “lock”, “protect” and “unlock” never mean anything else.
    if (has(/\b(unlock|remove (?:the |its )?password|decrypt)\b/) && !has(/decrypt.*file/)) {
      if (!reach(["pdf"])) return false;
      const pw = said ?? passwordIn(orig);
      if (!pw) return ask("What is the current password? It stays on this device.", (a) => `${raw} password "${a}"`), true;
      return add("unlock-pdf", "Remove the password", { pw }), true;
    }
    if (has(/\b(password|protect|lock|encrypt)\b/) && !has(/generat|strong|create a password|new password|make (?:me )?a password/)) {
      const pw = said ?? passwordIn(orig);
      if (dt === "none") reach(["pdf"]);
      if (dt !== "pdf" && dt !== "word" && dt !== "ppt" && dt !== "excel" && dt !== "image") {
        if (!pw) return ask("What password should lock it?", (a) => `${raw} password "${a}"`), true;
        return add("encrypt-file", "Lock the file with your password", { pass: pw }), true;
      }
      if (!pw) return ask("What password should open it? Keep it somewhere safe: nobody can recover it.", (a) => `${raw} password "${a}"`), true;
      return reach(["pdf"]), add("protect-pdf", "Lock the PDF with your password", { pw }), true;
    }

    // Things only a person can finish: open the right studio.
    if (has(/\b(sign|signature)\b/) && !has(/\bexam|neet|jee|upsc|ssc|ibps|extract|cut out\b/) && ["pdf", "word", "none"].includes(dt)) return studio("sign-pdf", "Signing needs your hand, so I'll open Sign PDF."), true;
    if (has(/\b(remove|erase|delete|take out|get rid of)\b.*\b(object|person|people|man|woman|text|logo|wire|spot|thing|watermark|stain)\b/) && dt === "image") return studio("object-remover", "Brush over what should go, and Object Remover fills it in."), true;
    if (["none", "csv", "excel"].includes(dt) && (has(/\b(spreadsheets?|pivot tables?|google sheets?|conditional format\w*|vlookup|xlookup|freeze (?:the )?(?:top )?(?:row|panes?)|budget (?:sheet|planner|template)|marks? sheet)\b/) || (has(/\b(open|edit|make|create|new|start)\b.*\b(excel|xlsx|sheet)\b/) && !has(/\b(pdf|csv|json|sql|word|contact|sprite|convert|from|time ?sheet|cheat ?sheet|worksheet)\b/)))) return studio("spreadsheet-studio", "I'll open the Spreadsheet Studio. It works with Excel and CSV files, formulas and charts."), true;
    if (["none", "image"].includes(dt) && has(/\b(white ?board|mind ?map|flow ?chart|sticky notes?|brainstorm(?:ing)?|kanban|org(?:anisation)? chart|excalidraw|miro)\b/) && !has(/\bideas? for\b/)) return studio("whiteboard", "I'll open the Whiteboard. It has layouts for mind maps, flowcharts and brainstorming."), true;
    if (["none", "text", "pdf", "image", "word"].includes(dt) && (has(/\b(study room|spaced repetition|anki|revision plan|study plan|exam plan|quiz(?:zes)?|test me|mcqs?)\b/) || has(/\b(study|revise|revision|prepare|learn)\b.*\b(exams?|tests?|notes|chapter)\b/)) && !has(/\b(photo|signature|resize|kb|summar\w*|translate)\b/)) return studio("study-room", "I'll open the Study Room. It makes cards and quizzes from your notes and plans the days before an exam."), true;
    if (has(/\b(highlight|annotate|comment|draw|scribble|fill (?:in|out)?|edit)\b/) && !has(/\btext from\b/)) {
      if (dt === "pdf") return studio("pdf-studio", "That's hands-on work, so I'll open the PDF Editor."), true;
      if (dt === "image") return studio("photo-editor", "That's hands-on work, so I'll open the Photo Editor."), true;
    }
    // Making something new to look at: a poster, a post, a card.
    if (["none", "video", "image", "audio"].includes(dt) && !has(/\b(compress|resize|convert|smaller|kb|mb|gif|mp3|extract|script|ideas?|titles? for|hashtags?|size)\b/) && (has(/\b(edit|make|create|build|cut)\b.*\b(videos?|reels?|shorts|vlog|movie|slideshow|clips?)\b/) && !has(/\bfrom \d|\bto \d+[:.]\d/) || dt === "video" && has(/\b(edit|transitions?|captions?|titles?|text|music|voice ?-?over)\b/) || has(/\bvideo edit(?:or|ing)\b/))) return studio("video-editor", "I'll open the Video Editor, with a timeline, titles, music and captions."), true;
    if (["none", "image"].includes(dt) && !has(/\b(compress|resize|convert|crop|shrink|smaller|bigger|kb|mb|background|qr|extract|rotate|palette|favicon|names?|ideas?|captions?|hashtags?|bio)\b/) && (has(/\b(poster|flyer|thumbnail|banner|invitation|business card|visiting card|logo|instagram (?:post|story)|greeting card|social (?:media )?post|collage|presentation slides?|certificate)\b/) && has(/\b(make|create|design|build|need|want)\b/) || has(/\b(add|put|write) (?:some )?(?:text|words|stickers?|shapes?)\b/) && dt === "image" || has(/\b(kitnuvo studio|the studio|adobe express|canva)\b/))) return studio("studio", "That's a design job, so I'll open Kitnuvo Studio, with templates, text and layers."), true;
    if (has(/\b(re-?order|re-?arrange|organi[sz]e)\b/) && dt === "pdf" && !has(/revers/)) return studio("pdf-organizer", "Drag the pages into order in PDF Organizer."), true;
    if (has(/\b(mock-?up|browser frame|window frame|nice frame|frame (?:this|my|the) screenshot)\b/)) return studio("screenshot-studio", "Pick a frame and a backdrop in Screenshot Studio."), true;
    if (has(/\b(chart|graph|plot)\b/) && ["csv", "excel", "none"].includes(dt)) return reach(["csv"]), studio("spreadsheet-studio", "Charts are made in the Spreadsheet Studio."), true;

    // Exam and passport photos.
    const exam = c.match(/\b(neet|jee|upsc|ssc|ibps|bank)\b/)?.[1] ?? (has(/us visa/) ? "us-visa" : has(/passport/) ? "passport" : null);
    if (exam && (dt === "image" || dt === "none")) {
      reach(["image"]);
      if (exam === "passport" && has(/sheet|print|background/)) return studio("passport-photo", "Passport Photo Maker cuts the background and makes the print sheet."), true;
      const sign = has(/sign/) ? "sign" : "photo", key = exam === "bank" ? "ibps" : exam;
      const preset = key === "passport" || key === "us-visa" ? key : key === "jee" && sign === "sign" ? "neet-sign" : `${key}-${sign}`;
      return add("exam-photo-resizer", `Size it for ${exam === "passport" ? "a passport" : exam === "us-visa" ? "a US visa" : `${exam.toUpperCase()} (${sign === "sign" ? "signature" : "photo"})`}`, { preset }), true;
    }

    // Joining and splitting.
    if (has(/\b(merge|combine|join|stitch|collage|side by side|into one|in one|together)\b/)) {
      if (f && f !== dt && !(f === "image" && dt === "image")) return convert(f);
      if (has(/collage/)) return reach(["image"]) && (add("image-collage", "Arrange the pictures in a collage"), true);
      if (dt === "none") reach(["pdf"]);
      const one = () => ctx.count < 2 && ctx.dt !== "none" && !p.steps.length;
      const tool = { pdf: "merge-pdf", image: "combine-images", audio: "audio-joiner", video: "merge-videos", csv: "merge-csv", text: "merge-text-files" }[dt as string];
      if (!tool) return false;
      if (one()) return ask(`Joining needs at least two ${NOUN[dt][1]}. Drop the others here too, then I'll join them.`, () => raw), (p.ask!.more = true);
      return add(tool, `Join the ${NOUN[dt][1]} into one`, dt === "image" ? { dir: has(/below|under|vertical|top|stack/) ? "v" : "h" } : {}), (many = false), true;
    }
    if (dt === "pdf" || (dt === "none" && has(/\bpages?\b|\bpdf\b/))) {
      const pg = pagesIn(c, pagesKnown);
      const needPages = () => pg === "" && (ask("Which page numbers? For example 8 or 7-9.", (a) => `${raw.replace(/\b(the )?last (\w+ )?pages?\b/i, `page ${a}`)}`), true);
      const odd = c.match(/\b(odd|even)\b/)?.[1];
      if (has(/\b(remove|delete|drop|take out|without)\b/) && (pg !== null || odd)) {
        reach(["pdf"]);
        if (odd) return add("pdf-extract-odd-even", `Keep only the ${odd === "odd" ? "even" : "odd"} pages`, { which: odd === "odd" ? "even" : "odd" }), true;
        return needPages() || (add("pdf-delete-pages", `Remove page${/[,-]/.test(pg!) ? "s" : ""} ${pg}`, { pages: pg! }), true);
      }
      if (has(/\b(extract|keep|only|take|get|pull|separate|split|save)\b/) && (pg !== null || odd) && !f && pg !== "all") {
        reach(["pdf"]);
        if (odd) return add("pdf-extract-odd-even", `Keep only the ${odd} pages`, { which: odd }), true;
        return needPages() || (add("split-pdf", `Take out page${/[,-]/.test(pg!) ? "s" : ""} ${pg}`, { pages: pg!, each: has(/separate|each|individual/) }), true);
      }
      if (has(/\b(split|separate|each page|every page)\b/) && !f) {
        reach(["pdf"]);
        const m = c.match(new RegExp(`every\\s+${N}|${N}\\s+pages?\\s+each`));
        if (m) return add("pdf-split-every", `Split it every ${num(m[1] ?? m[2])} pages`, { n: num(m[1] ?? m[2]) }), true;
        return add("split-pdf", "Make a separate PDF for each page", { pages: "all", each: true }), true;
      }
      if (has(/\bpage numbers?\b|\bnumber (?:the |its |all )?pages\b/)) return reach(["pdf"]), add("pdf-page-numbers", "Add page numbers", { pos: has(/top/) ? "tr" : has(/right/) ? "br" : "bc", fmt: has(/\bof\b|total/) ? "n/t" : "n" }), true;
      if (has(/\brevers/)) return reach(["pdf"]), add("pdf-reorder", "Put the pages in reverse order", { order: "reverse" }), true;
      if (has(/\b(dark mode|dark)\b/) && dt === "pdf") return add("pdf-dark-mode", "Make the pages dark"), true;
      if (has(/\bflatten\b/)) return add("flatten-pdf", "Flatten the form and notes"), true;
      if (has(/\b(images|pictures|photos)\b.*\b(from|out|inside|in)\b/) && has(/extract|get|take|pull|save/)) return reach(["pdf"]), add("extract-pdf-images", "Save the pictures inside the PDF"), true;
      if (has(/\blinks?\b/) && has(/extract|list|find|get/)) return add("extract-pdf-links", "List the links"), true;
      if (has(/watermark/) && has(/remove|delete/)) return add("remove-pdf-watermark", "Remove the watermark"), true;
      if (has(/watermark/)) {
        const w = said ?? afterWord(orig, "watermark");
        if (!w) return ask("What should the watermark say?", (a) => `${raw} "${a}"`, ["Confidential", "Draft", "Copy"]), true;
        reach(["pdf"]);
        p.notes.push("The PDF watermark tool also adds small page numbers.");
        return add("pdf-page-numbers", `Stamp “${w}” across the pages`, { watermark: w }), true;
      }
      if (dt === "pdf" && has(/\brotate|turn (?:it|them|the pages?)? ?(?:left|right|upside)/)) return pg === "" ? needPages() : (add("rotate-pdf", `Turn ${pg && pg !== "all" ? `page ${pg}` : "the pages"} ${angleOf(c) === 270 ? "left" : angleOf(c) === 180 ? "upside down" : "right"}`, { angle: String(angleOf(c)), pages: pg || "all" }), true);
      if (dt === "pdf" && has(/\b(crop|margins?)\b/)) return add(has(/\b(add|bigger|more|wider)\b/) ? "pdf-add-margins" : "crop-pdf", has(/\badd\b/) ? "Add margins" : "Trim the margins"), true;
      if (dt === "pdf" && has(/how many words|word count|count (?:the )?words/)) return add("pdf-word-count", "Count the words"), true;
      if (dt === "pdf" && has(/how many pages|page count|\binfo\b|details/)) return add("pdf-info", "Look at the PDF's details"), true;
      if (dt === "pdf" && has(/\b(a4|letter|a5|legal)\b/) && !f) return add("resize-pdf-pages", `Change the pages to ${c.match(/\b(a4|letter|a5|legal)\b/)![1].toUpperCase()}`, { size: c.match(/\b(a4|letter|a5|legal)\b/)![1] }), true;
    }

    const pct = c.match(/(\d{1,2})\s*(?:%|percent)/);
    if (has(small) && !has(/\b(dimensions|pixels|px|width|height|noise)\b/)) {
      if (dt === "none") reach([/photo|image|picture/.test(c) ? "image" : "pdf"]);
      const gif = dt === "image" && ctx.names?.length && ctx.names.every((n) => /\.gif$/i.test(n)) && !p.steps.length;
      const tool = gif ? "compress-gif" : LIMITS_TOOL[dt] ?? (dt === "word" || dt === "ppt" || dt === "excel" ? null : "compress-any");
      if (!tool) return p.notes.push("Word, Excel and PowerPoint files can't be compressed directly, so this makes a small PDF instead."), reach(["pdf"]), add("compress-pdf", "Make the PDF smaller", { mode: "quality" }), true;
      add(tool, pct ? `Make it ${pct[1]}% smaller` : "Make the file smaller", pct ? { mode: "percent", percent: +pct[1] } : { mode: "quality" });
      return f && f !== dt ? convert(f) : true;
    }

    // Words about words.
    if (has(/\b(summar\w*|tl;?dr|key points|main points|short version|shorten)\b/)) {
      if (!reach(["text"])) return false;
      add("summarize", "Pick out the main points", has(/short|brief|quick/) ? { length: "short" } : has(/long|detailed/) ? { length: "long" } : {});
      return f && f !== "text" ? convert(f) : true;
    }
    const lang = Object.keys(LANG).find((l) => new RegExp(`\\b(?:in|to|into)\\s+${l}\\b`).test(c));
    if (has(/\btranslat/) || (lang && !has(/transcri|speech|subtitle|read|speak|voice/) && (dt === "text" || dt === "pdf"))) {
      if (!lang && !has(/to english|into english|in english/)) return ask("Which language should I translate it into?", (a) => `${raw} to ${a}`, ["Hindi", "French", "Spanish", "Arabic", "English"]), true;
      if (!reach(["text"])) return false;
      return add("ai-translator", lang ? `Translate it from English to ${lang[0].toUpperCase() + lang.slice(1)}` : "Translate it to English", { pair: lang ? `en-${LANG[lang]}` : "mul-en" }), f && f !== "text" ? convert(f) : true;
    }
    if (has(/\bflash\s?cards?\b/)) {
      const n = c.match(new RegExp(`${N}\\s+(?:\\w+\\s+)?flash`));
      return reach(["text"]) && (add("flashcards", "Make flashcards", n ? { count: num(n[1]) } : {}), true);
    }
    if (has(/\bquiz|questions? from\b/)) return reach(["text"]) && (add("ai-quiz-generator", "Write a quiz about it"), true);
    if (has(/\b(subtitles?|captions?|srt)\b/) && (media || dt === "none")) return reach(["video", "audio"]), add("ai-subtitle-generator", "Write the subtitles", { ...langOf(c), ...(has(/vtt/) && { vtt: true }) }), true;
    if (has(/\btranscri\w*|speech to text|write down\b/) || (media && f === "text")) return (media || (dt === "none" && reach(["audio"]))) && (add("speech-to-text", "Write down what is said", langOf(c)), f && f !== "text" ? convert(f) : true);
    if (has(/\b(read (?:it|this|that|them)? ?(?:aloud|out)|speak|text to speech|voice-?over|say it|audiobook)\b/)) {
      if (has(/audiobook/) && dt === "pdf") return add("audiobook-maker", "Read the whole document as an audiobook"), true;
      return speak(c);
    }
    if (has(/\bhand\s?writ\w*/) && (dt === "image" || dt === "none")) return reach(["image"]), add("handwriting-ocr", "Read the handwriting"), f && f !== "text" ? convert(f) : true;
    if (has(/\b(ocr|read (?:the |my |this )?(?:text|words|notes|image|photo)|(?:extract|get|copy|take|pull)\s+(?:out\s+)?(?:the |all |all the )?(?:text|words))\b/)) {
      const o = reach([dt === "none" ? "image" : "text"]);
      if (dt === "image") reach(["text"]);
      return o && (f && f !== "text" ? convert(f) : true);
    }
    if (dt === "text" || dt === "csv" || dt === "json") {
      if (has(/how many words|word count|count (?:the )?words|count/)) return add("word-counter", "Count the words"), true;
      if (dt === "text" && has(/\b(upper|lower|title|sentence)\s?-?case\b|\bcapital/)) return add("case-converter", "Change the letter case", { to: has(/lower/) ? "lower" : has(/title/) ? "title" : has(/sentence/) ? "sentence" : "upper" }), true;
      if (dt === "text" && has(/\b(grammar|spelling|proofread|correct)\b/)) return add("ai-grammar-fixer", "Fix grammar and spelling"), true;
      if (dt === "text" && has(/\bkeywords?\b/)) return add("ai-keyword-extractor", "Find the key words"), true;
      if (dt === "text" && has(/\b(qr)\b/) && has(/\b(this|it|text)\b/)) return add("qr-generator", "Make a QR code"), true;
      if (dt === "csv" && has(/\bduplicates?\b/)) return add("csv-dedupe", "Remove repeated rows"), true;
      if (dt === "json" && has(/\b(format|pretty|tidy|beautify|clean)\b/)) return add("json-formatter", "Tidy the JSON"), true;
    }
    if (has(/\bqr\b/) && has(/\b(make|create|generate|for|get|qr code)\b/) && !has(/scan|read/)) {
      const url = orig.match(/https?:\/\/\S+|\b[\w-]+\.(?:com|org|net|in|io|dev|app)\S*/i)?.[0] ?? said;
      if (!url) return ask("What should the QR code open or say?", (a) => `QR code for "${a}"`), true;
      p.start = dt = "none";
      return add("qr-generator", "Make a QR code", { __text: url }), true;
    }
    if (has(/\b(password)\b/)) return (p.start = dt = "none"), add("password-generator", "Make strong passwords", c.match(/(\d+)\s*(?:char|letters|long)/) ? { len: +c.match(/(\d+)\s*(?:char|letters|long)/)![1] } : {}), true;
    if (has(/\blorem|dummy text|placeholder text\b/)) return (p.start = dt = "none"), add("lorem-ipsum", "Write placeholder text"), true;
    if (has(/\buuids?\b/)) return (p.start = dt = "none"), add("uuid-generator", "Make unique IDs"), true;

    // Pictures.
    if (dt === "image" || (dt === "none" && !media)) {
      const im = (id: string, say: string, o: Options = {}) => {
        reach(["image"]);
        add(id, say, o);
        const as = f ?? c.match(/\b(png|jpe?g|webp|pdf)$/)?.[1]?.replace("jpeg", "jpg");
        return as && as !== "image" ? convert(as) : true;
      };
      if (has(/\bback\s?ground\b/) && !has(/\bblur/)) {
        const col = Object.keys(COLOURS).find((k) => c.includes(k));
        return im("remove-background", col ? `Put it on a ${col} background` : "Cut out the background", col ? { bg: COLOURS[col] } : {});
      }
      if (has(/transparent/)) return im("remove-background", "Cut out the background");
      if (dt === "image") {
        const social: [RegExp, string, string][] = [[/insta\w*\s+(?:story|reel)|\bstory|status|\breel/, "ig-story", "an Instagram story"], [/insta\w*\s+portrait/, "ig-portrait", "an Instagram portrait"], [/\binsta/, "ig-post", "an Instagram post"], [/youtube|thumbnail|\byt\b/, /banner/.test(c) ? "yt-banner" : "yt-thumb", /banner/.test(c) ? "a YouTube banner" : "a YouTube thumbnail"], [/linkedin/, /banner|cover/.test(c) ? "li-banner" : "li-post", "LinkedIn"], [/\btwitter|\bx post\b/, "x-post", "X"], [/facebook|\bfb\b/, "fb-cover", "a Facebook cover"], [/whatsapp|\bdp\b/, "wa-dp", "a WhatsApp photo"]];
        const s = social.find(([re]) => has(re));
        if (s) return im("social-image-resizer", `Size it for ${s[2]}`, { size: s[1] });
        const px = c.match(/(\d{2,5})\s*(?:px|pixels)?\s*(?:x|×|by)\s*(\d{2,5})/), w = c.match(/(\d{2,5})\s*(?:px|pixels?)(?:\s*(wide|width|tall|high|height))?/) ?? c.match(/\b(width|height)\s*(?:of|to|:)?\s*(\d{2,5})/);
        if (px) return im("resize-image", `Resize to ${px[1]} × ${px[2]} pixels`, { by: "px", w: +px[1], h: +px[2] });
        if (w) {
          const v = +(isNaN(+w[1]) ? w[2] : w[1]);
          if (/tall|high|height/.test(w[0])) return p.notes.push("Resizing goes by width here. To set only the height, open Resize Image."), false;
          return im("resize-image", `Resize to ${v} pixels wide`, { by: "px", w: v, h: 0 });
        }
        if (has(/\b(upscale|enlarge|bigger|larger|higher (?:res|quality)|increase (?:the )?(?:res|quality|size)|hd|4k)\b/) && !pct) return im("upscale-image", "Enlarge it with sharper detail");
        if (has(/\bresize|scale|half|double|dimensions\b/) && (pct || has(/half|double/))) return im("resize-image", `Resize to ${pct ? pct[1] : has(/half/) ? 50 : 200}%`, { by: "percent", percent: pct ? +pct[1] : has(/half/) ? 50 : 200 });
        if (has(/\bresize\b/)) return ask("What size should it be?", (a) => `${raw} to ${a}`, ["1080 px wide", "50%", "Under 100 KB", "Instagram post"]), true;
        if (has(/\b(circle|round (?:photo|picture|crop))\b/)) return im("circle-crop", "Crop it to a circle");
        if (has(/\bround(?:ed)? corners?\b/)) return im("round-corners", "Round the corners");
        if (has(/\bcrop|\bsquare\b|\bportrait\b/)) {
          const r = ratioOf(c);
          if (!r) return studio("photo-editor", "I can't tell which part to keep, so I'll open the Photo Editor to crop it."), true;
          return im("batch-crop-ratio", `Crop to ${r === "1:1" ? "a square" : r}`, ["1:1", "4:5", "3:4", "2:3", "4:3", "3:2", "16:9", "9:16"].includes(r) ? { r } : { r: "own", own: r });
        }
        if (has(/\brotate|\bturn\b.*\b(left|right|upside|clockwise)\b/)) return im("rotate-image", `Turn it ${angleOf(c) === 270 ? "left" : angleOf(c) === 180 ? "upside down" : "right"}`, { angle: String(angleOf(c)) });
        if (has(/\b(flip|mirror)\b/)) return im("flip-image", has(/vertical|upside/) ? "Flip it top to bottom" : "Mirror it", { dir: has(/vertical|upside/) ? "v" : "h" });
        if (has(/\b(gr[ae]y ?scale|black (?:and|n|&) white|b ?& ?w|gr[ae]y|monochrome)\b/)) return im("black-and-white", "Make it black and white");
        if (has(/\bblur/) && has(/back\s?ground/)) return p.notes.push("This blurs everything outside a circle in the middle. It can't trace a person's outline."), im("blur-image", "Blur around the middle", { mode: "round" });
        const looks: [RegExp, string, string][] = [[/sepia|vintage|old photo/, "sepia-image", "Give it a sepia tone"], [/\binvert|negative/, "invert-image", "Invert the colours"], [/\bsharpen|sharper|clearer|blurry/, "sharpen-image", "Sharpen it"], [/\bpixelate/, "pixelate-image", "Pixelate it"], [/\bblur/, "blur-image", "Blur it"], [/\bsketch|pencil|drawing/, "image-to-sketch", "Turn it into a pencil sketch"], [/\bnoise|grainy|denoise/, "noise-reduction", "Clean up the grain"], [/\bborder/, "add-border", "Add a border"], [/\bascii/, "image-to-ascii", "Draw it with letters"], [/\bvignette/, "vignette-image", "Darken the edges"], [/\b(metadata|exif|location|gps)\b/, "strip-metadata", "Remove hidden details such as location"], [/\bcolou?rs?\b.*\b(palette|from|in)\b|palette/, "palette-from-image", "List its main colours"], [/\b(describe|what(?:'s| is) (?:in|this))\b/, "ai-image-caption", "Describe the picture"], [/\bfavicon/, "favicon-generator", "Make favicon files"], [/\b(info|dimensions|details|how big)\b/, "image-info", "Look at its details"], [/\bmeme/, "meme-generator", "Make a meme"]];
        const l = looks.find(([re]) => has(re));
        if (l) {
          if (l[1] === "meme-generator") return studio("meme-generator", "Type the two lines in the Meme Generator."), true;
          return im(l[1], l[2], l[1] === "add-border" ? { color: has(/black/) ? "#000000" : "#ffffff" } : {});
        }
        if (has(/\bwatermark\b/)) {
          const w = said ?? afterWord(orig, "watermark");
          if (!w) return ask("What should the watermark say?", (a) => `${raw} "${a}"`, ["© 2026", "Sample", "Do not copy"]), true;
          return im("watermark-image", `Add the watermark “${w}”`, { text: w });
        }
        if (has(/\b(add|write|put)\b.*\b(text|words|caption|title)\b/) || (said && has(/\b(add|write|put)\b/))) {
          if (!said) return ask("What should it say?", (a) => `add text "${a}"`), true;
          return im("add-text-to-image", `Write “${said}” on it`, { text: said, pos: has(/top/) ? "top" : has(/middle|cent/) ? "center" : "bottom" });
        }
        if (has(/\b(passport|visa)\b/)) return studio("passport-photo", "Passport Photo Maker sets the exact size."), true;
      }
    }

    // Sound and video.
    if (media || (dt === "none" && has(/\b(audio|video|song|sound|gif)\b/))) {
      if (dt === "none") reach([has(/audio|song|sound/) && !has(/video/) ? "audio" : "video"]);
      const v = dt === "video";
      if (v && has(/\bgif\b/)) return add("video-to-gif", "Make a GIF from the video", span(c, "len")), true;
      if (v && has(/\b(mute|(?:remove|without|no|delete)\s+(?:the\s+)?(?:sound|audio|music))\b/)) return add("mute-video", "Remove the sound"), true;
      if (v && has(/\b(extract|get|take|only)\b.*\b(audio|sound|music)\b/)) return add("video-to-mp3", "Take the sound out as MP3"), true;
      if (v && has(/\b(thumbnail|cover|frame at|screenshot)\b/)) return add("video-thumbnail", "Save a picture from the video"), true;
      if (v && has(/\bframes\b/)) return add("video-frames", "Save frames from the video", { sheet: false }), true;
      if (v && has(/\brotate/)) return add("rotate-video", "Turn the video", { r: angleOf(c) === 270 ? "ccw" : angleOf(c) === 180 ? "180" : "cw" }), true;
      if (v && has(/\b(2160|1080|720|480|360|240)p?\b|\b4k\b/)) return add("resize-video", `Make it ${c.match(/2160|1080|720|480|360|240/)?.[0] ?? 2160}p`, { h: c.match(/2160|1080|720|480|360|240/)?.[0] ?? "2160" }), true;
      if (v && ratioOf(c)) return has(/\bcrop/) ? add("crop-video", `Crop to ${ratioOf(c)}`, { ar: ratioOf(c)! }) : ratioOf(c) === "9:16" ? add("vertical-video", "Make it vertical with a blurred backdrop") : add("crop-video", `Crop to ${ratioOf(c)}`, { ar: ratioOf(c)! }), true;
      if (v && has(/black (?:and|n) white|gr[ae]y/)) return add("video-grayscale", "Make it black and white"), true;
      if (has(/\b(trim|cut|keep|first|clip|from)\b/) && !has(/silence/)) {
        const o = span(c);
        if (o.end === undefined) return ask("Which part should I keep?", (a) => `trim ${a}`, ["First 30 seconds", "0:10 to 0:45"]), true;
        if (Number(o.end) <= Number(o.start)) return ask("The end has to come after the start. Which part should I keep?", (a) => `trim ${a}`), true;
        return add(v ? "trim-video" : "audio-trimmer", `Keep ${clockOf(+o.start)} to ${clockOf(+o.end)}`, o), true;
      }
      if (has(/\b(speed|faster|slower|slow|fast|\d(?:\.\d+)?x)\b/)) {
        const s = speedOf(c, v ? [0.25, 0.5, 0.75, 1.25, 1.5, 2, 4] : [0.5, 0.75, 1.25, 1.5, 1.75, 2]);
        return add(v ? "video-speed" : "audio-speed", `Play it at ${s}× speed`, v ? { s } : { speed: s }), true;
      }
      if (has(/\brevers/)) return add(v ? "reverse-video" : "reverse-audio", "Play it backwards"), true;
      if (has(/\bsilence|pauses?|gaps\b/)) return reach(["audio"]), add("remove-silence", "Cut the silent parts"), true;
      if (has(/\b(noise|hiss|hum|clean)\b/)) return v ? (add("video-denoise", "Clean up the grain in the picture"), p.notes.push("This cleans the picture. To clean the sound, say “take the sound out, then remove noise”."), true) : (add("audio-noise-reduction", "Reduce the background noise"), true);
      if (has(/\b(enhance|clearer|improve)\b/)) return reach(["audio"]), add("voice-enhancer", "Make the voice clearer"), true;
      if (has(/\b(loud|louder|volume|quiet|quieter)\b/)) return add(v ? "video-volume" : "audio-volume", has(/quiet/) ? "Turn it down" : "Turn it up", v ? { v: has(/quiet/) ? 0.5 : 2 } : { mode: "gain", gain: has(/quiet/) ? -6 : 6 }), true;
      if (has(/\bnormali[sz]e|even/)) return reach(["audio"]), add("normalize-audio", "Even out the loudness"), true;
      if (has(/\bbass/)) return reach(["audio"]), add("bass-boost", "Boost the bass"), true;
      if (has(/\b(vocals?|karaoke|instrumental)\b/)) return reach(["audio"]), add("vocal-remover", "Turn the vocals down"), true;
      if (has(/\bringtone/)) return reach(["audio"]), add("ringtone-maker", "Make a ringtone"), true;
      if (has(/\bfade/)) return add(v ? "video-fade" : "audio-fade", "Fade in and out"), true;
      const voice = ["chipmunk", "robot", "telephone", "radio", "cave", "alien", "monster", "deep"].find((x) => c.includes(x));
      if (voice) return reach(["audio"]), add("voice-changer", `Give it a ${voice} voice`, { v: voice }), true;
    }

    // Any file.
    if (has(/\bunzip|extract (?:the )?(?:zip|archive|files)\b/)) return (dt === "zip" || dt === "none") && (reach(["zip"]), add("unzip", "Open the ZIP"), true);
    if (has(/\bzip\b/)) return dt === "none" && reach(["other"]), add("zip-files", "Pack everything into one ZIP"), true;
    if (has(/\brename/)) {
      const n = said ?? orig.match(/rename\b.*?\b(?:to|as)\s+(.+)$/i)?.[1]?.trim();
      if (!n) return ask("What should the new name be? Files are numbered when there are several.", (a) => `rename to "${a}"`), true;
      return add("bulk-rename", `Rename to “${n}”`, { pattern: many && !n.includes("{") ? `${n}-{n}` : n }), true;
    }
    if (has(/\bchecksum|hash|sha-?256|md5\b/)) return add("file-checksum", "Work out its checksum"), true;

    if (f) return convert(f);
    return false;
  };

  for (clause of clauses) {
    if (p.ask || p.studio) {
      if (p.studio) p.missing.push(clause);
      continue;
    }
    const n = p.steps.length, was = dt;
    if (/^(?:please )?(?:do not|don'?t|no need|never|without chang)/.test(clause)) continue;
    // Size limits apply to the finished file, so they are held until the end.
    if (/\b(increase|raise|at least|more than|over|bigger|larger)\b/.test(clause) && sizeTarget(clause)) {
      p.missing.push(restore(clause, quotes));
      p.notes.push("I can keep a file under a size, or between two sizes, but not pad it up to one.");
      continue;
    }
    const t0 = /\b(split|increase|bigger|larger|at least|more than|over|raise)\b/.test(clause) ? null : sizeTarget(clause);
    if (t0) {
      target = t0;
      clause = clause.replace(new RegExp(`(?:\\b(?:between|under|below|within|maximum|max|less than|smaller than|at most|up to|to|of|by|about|around|exactly|size)\\s*)*[\\d.]+\\s*${UNIT}?(?:-[\\d.]+\\s*${UNIT})?(?:\\s*(?:max|maximum|or less|or smaller))?`), " ").replace(small, " ").replace(/\s+/g, " ").trim();
      const left = (clause.match(/[a-z⟦\d]+/g) ?? []).filter((w) => !STOP.has(w) && !/^(be|file|files|size|pic|picture|image|photo|pdf|video|recording|document|each|all|pls|exam|upload|its|less|below|under)$/.test(w));
      const f0 = wanted(clause);
      if (!left.length && (!f0 || f0 === dt)) continue;
      if (!act(clause)) p.steps.length = n, dt = was;
      continue;
    }
    if (/^(?:the |my |its )?(?:pass(?:word)?|pin)\b/.test(clause) && /protect-pdf|unlock-pdf|encrypt-file/.test(p.steps.at(-1)?.toolId ?? "")) continue;
    if (act(clause)) continue;
    p.steps.length = n;
    dt = was;
    // Not one of the usual requests: look for a tool by name that takes this kind of file.
    const [t] = findTools(clause, 1, (t) => !!t.run && t.input?.kind !== "none" && fits(t, dt));
    if (t && dt !== "none") {
      add(t.id, t.name);
      p.unsure = true;
    } else p.missing.push(restore(clause, quotes));
  }

  if (target && !p.ask) {
    const g = target as Target;
    if (["word", "ppt", "excel"].includes(dt)) {
      p.notes.push("Office files can't be squeezed to a size, so this makes a PDF first.");
      reach(["pdf"]);
    }
    if (dt === "none") reach(["pdf"]);
    const gif = dt === "image" && !p.steps.length && ctx.names?.length && ctx.names.every((n) => /\.gif$/i.test(n));
    add(gif ? "compress-gif" : LIMITS_TOOL[dt] ?? "compress-any", g.say.replace("Make it", many && !p.steps.some((s) => /merge|to-pdf|collage/.test(s.toolId)) ? "Make each file" : "Make it"), g.options);
  }
  // “convert to PDF” twice in a row, or the same step repeated.
  p.steps = p.steps.filter((s, i) => i === 0 || s.toolId !== p.steps[i - 1].toolId || JSON.stringify(s.options) !== JSON.stringify(p.steps[i - 1].options));
  if (p.studio && p.steps.length) p.notes.push("I'll do the steps first, then open it there.");
  if (!p.steps.length || p.missing.length) p.tools = p.notes.length ? [] : findTools(p.missing.join(" ") || q);
  return p;
}

const restore = (c: string, quotes: string[]) => c.replace(/⟦(\d+)⟧/g, (_, i) => `“${quotes[+i]}”`);
const clockOf = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;
const passwordIn = (s: string) => s.match(/\b(?:password|pass|pin|code)\s*(?:is|=|:|as|to|of)?\s+(\S+)\s*$/i)?.[1]?.replace(/[.,]$/, "").replace(/^(?:on|it|this|protect|to|pdf|from|please|the)$/i, "") || undefined;
const afterWord = (s: string, w: string) => s.match(new RegExp(`${w}\\s*(?:it\\s+)?(?:with|saying|that says|:|of)\\s+(?:the text\\s+)?(.+)$`, "i"))?.[1]?.trim();
/** Can this tool start from this kind of thing? */
export function fits(t: Tool, dt: DT): boolean {
  const i = t.input;
  if (!i || !t.run) return false;
  if (i.kind === "text") return dt === "text" || dt === "csv" || dt === "json";
  if (i.kind === "none") return false;
  const a = i.accept;
  const re: Partial<Record<DT, RegExp>> = { image: /image/, pdf: /pdf/, audio: /audio/, video: /video/, csv: /csv/, excel: /xlsx/, word: /docx/, ppt: /pptx/, zip: /zip/, json: /json/, text: /text\/|\.txt/ };
  return a.includes("*/*") || !!re[dt]?.test(a);
}

/** Quick replies for whatever was just dropped or made. */
export const IDEAS: Record<DT, string[]> = {
  image: ["Make it under 100 KB", "Remove the background", "Turn it into a PDF", "Read the text in it", "Crop to a square"],
  pdf: ["Make it under 100 KB", "Turn it into Word", "Summarise it", "Add page numbers", "Split into single pages"],
  audio: ["Transcribe it", "Remove the silence", "Convert to MP3", "Make it louder"],
  video: ["Make it under 10 MB", "Take the sound out", "First 10 seconds as a GIF", "Make it 720p"],
  text: ["Summarise it", "Turn it into flashcards", "Turn it into a PDF", "Read it aloud"],
  csv: ["Turn it into Excel", "Turn it into JSON", "Make a chart", "Remove duplicate rows"],
  json: ["Tidy it", "Turn it into Excel", "Turn it into YAML"],
  excel: ["Turn it into CSV", "Turn it into a PDF", "Turn it into JSON"],
  word: ["Turn it into a PDF", "Summarise it", "Protect it with a password"],
  ppt: ["Turn it into a PDF", "Get the text out"],
  zip: ["Unzip it"],
  other: ["Zip it", "Protect it with a password"],
  none: ["Make this PDF under 100 KB", "Put my photos in one PDF", "Remove the background and make it white", "Transcribe this lecture and summarise it", "Make a QR code for my website"],
};

/** Things people say that aren't a job. */
export function smallTalk(q: string): string | null {
  q = toEnglish(q);
  const s = q.toLowerCase().trim().replace(/[!.?]+$/, "");
  if (/^(hi+|hey+|hello+|yo|salaam|assalamu? ?alaikum|namaste|good (morning|afternoon|evening))( there| kit| kitnuvo)?$/.test(s)) return "Hello! Drop a file here, or tell me what you want to do.";
  if (/^(thanks?( you| a lot)?|thx|ty|great|nice|perfect|awesome|cool|good|ok(ay)?|super)$/.test(s)) return "Happy to help. Tell me if you want anything else done with it.";
  if (/^(help|what can you do|what do you do|how does this work|how do i use (this|you))$/.test(s)) return "Drop a file and say what you want in your own words, several steps at once if you like. For example “make this under 100 KB and turn it into a PDF”. I run Kitnuvo's own tools in order and check the result. After that you can keep going: “now rotate it”, “make it 50 KB instead”, “undo”.";
  if (/\b(where|do|does|are|is)\b.*\b(files?|data|this|it)\b.*\b(go|upload|uploaded|sent|safe|private|stored)\b/.test(s)) return "Your files stay on this device. The tools run in your browser and nothing is uploaded. This chat isn't saved either: it's gone when you close or reload the page.";
  if (/^(who|what) are you/.test(s)) return "I'm the Kit Assistant. I turn plain sentences into Kitnuvo tool steps, using rules on your device rather than an online AI.";
  return null;
}
/** Follow-ups about the conversation itself. */
/** Asked for a tool or a sum rather than for something done to a file. */
export const wantsTool = (q0: string, q = toEnglish(q0)) => /\b(calculat\w*|tool|open|where|find|how (?:do|can) i|is there|convert \d|timer|calculator|generator|maker)\b/i.test(q);
export const isUndo = (q0: string, q = toEnglish(q0)) => /^\s*(?:please\s+)?(undo|go back|revert|take that back|previous (one|version))\b/i.test(q);
export const isRedo = (q0: string, q = toEnglish(q0)) => /\b(instead|rather|actually|i meant|not that|start over|from the original|original file)\b/i.test(q);
