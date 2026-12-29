import { BUILTIN_WORKFLOWS, TOOL, TOOLS } from "@/tools";
import type { Tool, Workflow } from "./types";

export type Kind = "image" | "pdf" | "audio" | "video" | "csv" | "json" | "sql" | "text" | "zip" | "other";

const KIND_LABEL: Record<Kind, string> = { image: "Image", pdf: "PDF document", audio: "Audio", video: "Video", csv: "CSV spreadsheet", json: "JSON data", sql: "SQL dump", text: "Text file", zip: "ZIP archive", other: "File" };
export const kindLabel = (k: Kind) => KIND_LABEL[k];

/** Detect from magic bytes first, then MIME type, then extension. */
export async function detectKind(f: File): Promise<Kind> {
  const head = new Uint8Array(await f.slice(0, 16).arrayBuffer());
  const hex = [...head].map((b) => b.toString(16).padStart(2, "0")).join("");
  const ascii = String.fromCharCode(...head);
  if (ascii.startsWith("%PDF")) return "pdf";
  if (hex.startsWith("89504e47") || hex.startsWith("ffd8ff") || ascii.startsWith("GIF8") || (ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WEBP") || ascii.slice(4, 12).includes("ftypavif") || ascii.slice(4, 12).includes("ftypheic")) return "image";
  if (hex.startsWith("504b0304")) return /\.(docx|xlsx|pptx)$/i.test(f.name) ? "other" : "zip";
  if (ascii.startsWith("ID3") || hex.startsWith("fffb") || hex.startsWith("fff3") || ascii.startsWith("OggS") || ascii.startsWith("fLaC") || (ascii.startsWith("RIFF") && ascii.slice(8, 12) === "WAVE")) return "audio";
  if (ascii.slice(4, 8) === "ftyp") return f.type.startsWith("audio/") || /\.m4a$/i.test(f.name) ? "audio" : "video";
  if (hex.startsWith("1a45dfa3")) return f.type.startsWith("audio") ? "audio" : "video";
  if (f.type.startsWith("image/") || /\.svg$/i.test(f.name)) return "image";
  if (f.type.startsWith("audio/")) return "audio";
  if (f.type.startsWith("video/")) return "video";
  if (/\.csv$/i.test(f.name)) return "csv";
  if (/\.json$/i.test(f.name)) return "json";
  if (/\.sql$/i.test(f.name)) return "sql";
  if (f.type.startsWith("text/") || /\.(txt|md|log|xml|html?|js|ts|py)$/i.test(f.name)) return "text";
  return "other";
}

export function accepts(tool: Tool, f: { type: string; name: string }) {
  if (tool.input?.kind !== "files") return false;
  return tool.input.accept.split(",").some((a) => {
    a = a.trim();
    if (a === "*/*") return true;
    if (a.startsWith(".")) return f.name.toLowerCase().endsWith(a);
    if (a.endsWith("/*")) return f.type.startsWith(a.slice(0, -1));
    return f.type === a;
  });
}

const TEXT_SUGGEST: Partial<Record<Kind, string[]>> = {
  csv: ["text-to-sql", "csv-to-json", "clean-lines"],
  json: ["json-formatter", "json-to-csv"],
  sql: ["text-to-sql", "sql-formatter"],
  text: ["summarize", "word-counter", "study-room", "flashcards", "text-to-pdf", "case-converter"],
};
const APP_SUGGEST: Partial<Record<Kind, string[]>> = { image: ["passport-photo"] };
const STAR: Partial<Record<Kind, string[]>> = {
  image: ["handwriting-ocr", "remove-background", "exam-photo-resizer", "compress-image", "image-to-text", "images-to-pdf", "upscale-image"],
  pdf: ["compress-pdf", "merge-pdf", "pdf-to-text", "split-pdf", "pdf-to-images"],
  audio: ["speech-to-text", "audio-trimmer", "audio-to-wav"],
  video: ["speech-to-text", "video-frames", "media-info"],
};

export function suggestFor(kind: Kind, files: File[]): { tools: Tool[]; workflows: Workflow[] } {
  const first = files[0];
  const starred = [...(STAR[kind] ?? []), ...(APP_SUGGEST[kind] ?? []), ...(TEXT_SUGGEST[kind] ?? [])].map((id) => TOOL[id]).filter(Boolean);
  const rest = TOOLS.filter((t) => !starred.includes(t) && accepts(t, first) && !(t.input?.kind === "files" && t.input.accept.startsWith("*/*")));
  const generic = TOOLS.filter((t) => t.input?.kind === "files" && t.input.accept === "*/*");
  const tools = [...starred, ...rest, ...generic].slice(0, 12);
  const workflows = BUILTIN_WORKFLOWS.filter((w) => {
    const t = TOOL[w.steps[0].toolId];
    return t && accepts(t, first);
  });
  return { tools, workflows };
}
