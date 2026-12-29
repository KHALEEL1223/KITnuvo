import type { CategoryId, Tool } from "./types";

const TEXT_KIND: [RegExp, string][] = [
  [/^(json|jsonl|fake-api)|-?json(-|$)|query-string/, "JSON"],
  [/csv|vcf|statistics|percentile/, "CSV"],
  [/yaml/, "YAML"],
  [/xml/, "XML"],
  [/sql/, "SQL"],
  [/html|meta-tag/, "HTML"],
  [/markdown/, "Markdown"],
  [/css|tailwind/, "CSS"],
  [/svg/, "SVG"],
  [/srt|vtt|subtitle/, "Subtitles"],
  [/url|utm|link|robots|sitemap/, "Link"],
  [/colou?r|hex-to|rgb|contrast|tints|gradient/, "Colour"],
];

/** Short label for what a tool takes in. Shown on cards and used by the "Works with" filters. */
export function worksWith(t: Tool): string {
  if (t.works) return t.works;
  const id = t.id;
  const from = /^(\w+)-to-/.exec(id)?.[1];
  if (t.input?.kind === "files") {
    const a = t.input.accept;
    if (/^\.svg|image\/svg/.test(a) && !/image\/(\*|png)/.test(a)) return "SVG";
    if (/^image\/gif/.test(a)) return "GIF";
    if (/^image|^\.hei/.test(a)) return "Image";
    if (/^application\/pdf/.test(a)) return "PDF";
    if (/^\.xls/.test(a)) return "Excel";
    if (/^\.doc/.test(a)) return "Word";
    if (/^\.ppt/.test(a)) return "PowerPoint";
    if (/^\.csv/.test(a)) return "CSV";
    if (/^\.vcf/.test(a)) return "Contacts";
    if (/^\.srt/.test(a)) return "Subtitles";
    if (/zip|tar|gz/.test(a)) return "ZIP";
    if (/^audio|^\.(mp3|wav|m4a|flac|ogg|aac|opus|wma)/.test(a)) return "Audio";
    if (/^video|^\.(webm|mov|avi|mkv|wmv|flv|3gp|mp4)/.test(a)) return t.category === "audio" ? "Audio" : "Video";
    return "Any file";
  }
  if (t.input?.kind === "text") {
    if (from === "csv") return "CSV";
    if (from === "json") return "JSON";
    for (const [re, k] of TEXT_KIND) if (re.test(id)) return k;
    return "Text";
  }
  if (t.category === "student" || t.category === "business" || /calculator|converter|-to-/.test(id)) return "Numbers";
  return "No file";
}

/** Most-reached-for tools first. Drives Popular rows and the Popular sort. */
export const POPULAR: string[] = `compress-image compress-pdf merge-pdf remove-background qr-generator voice-studio photo-editor image-to-text pdf-to-word json-formatter
pdf-studio spreadsheet-studio study-room whiteboard handwriting-ocr heic-to-jpg cgpa-calculator exam-photo-resizer word-counter split-pdf sign-pdf images-to-pdf jpg-to-png ai-text-to-speech speech-to-text screenshot-studio resize-image
invoice-generator password-generator compress-video video-to-mp3 ai-assistant ai-grammar-fixer emi-calculator attendance-planner csv-studio json-studio text-to-sql regex-tester unit-converter
summarize ai-translator passport-photo protect-pdf unlock-pdf word-to-pdf audio-trimmer trim-video video-to-gif palette-generator gradient-generator color-converter case-converter text-diff
csv-to-json json-to-csv excel-to-csv zip-files unzip file-checksum bulk-rename encrypt-file hash-generator totp-generator social-image-maker hashtag-generator fancy-text-generator social-image-resizer
audiobook-maker dialogue-maker read-aloud pronunciation-guide hindi-text-to-speech audio-converter merge-videos wav-to-mp3 m4a-to-mp3 screen-recorder voice-recorder images-to-gif gif-to-mp4 ai-subtitle-generator
jwt-decoder base64 api-tester playground uuid-generator timestamp-converter cron-explainer code-to-image markdown-editor latex-editor find-replace lorem-ipsum markdown-to-html
gst-calculator sip-calculator income-tax-calculator salary-calculator quotation-generator receipt-generator percentage-calculator scientific-calculator timetable-maker study-planner citation-generator flashcards
barcode-generator qr-scanner wifi-qr pomodoro-timer world-clock age-calculator bmi-calculator contrast-checker box-shadow-generator mesh-gradient svg-optimizer
strip-metadata data-redactor password-strength duplicate-file-finder file-inspector hex-viewer og-image profile-picture-maker media-info exif-viewer`
  .split(/\s+/);
const RANK = new Map(POPULAR.map((id, i) => [id, i]));
export const rank = (id: string) => RANK.get(id) ?? 9999;

/** Big cards at the top of each section: [tool id, preview scene]. */
export const FEATURED: Record<CategoryId, [string, string][]> = {
  ai: [["handwriting-ocr", "handwriting"], ["remove-background", "cutout"], ["ai-assistant", "chat"]],
  voice: [["voice-studio", "voice"], ["dialogue-maker", "dialogue"], ["audiobook-maker", "book"]],
  images: [["photo-editor", "photo"], ["screenshot-studio", "window"], ["compress-image", "compress"]],
  pdf: [["pdf-studio", "pdf"], ["sign-pdf", "sign"], ["compress-pdf", "compress"]],
  data: [["spreadsheet-studio", "table"], ["json-studio", "json"], ["text-to-sql", "sql"]],
  developer: [["playground", "code"], ["regex-tester", "regex"], ["code-to-image", "window"]],
  text: [["markdown-editor", "markdown"], ["latex-editor", "latex"], ["text-diff", "diff"]],
  design: [["palette-generator", "palette"], ["mesh-gradient", "mesh"], ["font-pairing", "type"]],
  files: [["file-inspector", "inspect"], ["zip-files", "zip"], ["bulk-rename", "rename"]],
  utilities: [["qr-generator", "qr"], ["pomodoro-timer", "timer"], ["unit-converter", "units"]],
  business: [["invoice-generator", "invoice"], ["sip-calculator", "chart"], ["quotation-generator", "invoice"]],
  social: [["social-image-maker", "post"], ["fancy-text-generator", "fancy"], ["ai-caption-writer", "chat"]],
  security: [["encrypt-file", "lock"], ["password-generator", "password"], ["totp-generator", "timer"]],
  media: [["screen-recorder", "record"], ["images-to-gif", "film"], ["ai-subtitle-generator", "subtitle"]],
  video: [["trim-video", "film"], ["compress-video", "compress"], ["merge-videos", "film"]],
  audio: [["audio-trimmer", "wave"], ["vocal-remover", "voice"], ["audio-equalizer", "eq"]],
  student: [["study-room", "cards"], ["cgpa-calculator", "chart"], ["timetable-maker", "timetable"]],
};

/** The scene shown inside each section's banner. */
export const BANNER: Record<CategoryId, string> = {
  ai: "chat", voice: "voice", images: "photo", pdf: "pdf", data: "table", developer: "code", text: "markdown", design: "palette", files: "zip",
  utilities: "units", business: "chart", social: "post", security: "lock", media: "record", video: "film", audio: "eq", student: "cards",
};
