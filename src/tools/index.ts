import type { CategoryId, Tool, Workflow } from "@/lib/types";
export { TOOLKITS } from "./kits";
import { LIST } from "./list";
import { MODULES } from "./modules";

const loading: Record<string, Promise<Tool[]>> = {};
/** The real tool, with its code. Each family loads once, the first time it is needed. */
async function full(m: string, id: string) {
  const list = await (loading[m] ??= MODULES[m]().catch(() => {
    delete loading[m];
    throw new Error("This tool hasn't been saved for offline use yet. Go online once and open it again.");
  }));
  return list.find((t) => t.id === id)!;
}
type Listed = Omit<Tool, "run" | "app" | "keywords"> & { m: string; run?: 1; app?: 1 };
const listed = JSON.parse(LIST) as Listed[];
const from = new Map(listed.map((t) => [t.id, t.m]));
/** Every tool. Names, settings and search words are here; the code behind them comes when it is used. */
export const TOOLS: Tool[] = listed.map(({ m, run, app, ...t }) => ({
  ...t,
  keywords: [],
  ...(run && { run: async (...a: Parameters<NonNullable<Tool["run"]>>) => (await full(m, t.id)).run!(...a) }),
  ...(app && { app: async () => (await full(m, t.id)).app!() }),
}));
/** Fetch a tool's code ahead of the first press. */
export const warm = (id: string) => void full(from.get(id) ?? "apps", id).catch(() => {});
export const TOOL = Object.fromEntries(TOOLS.map((t) => [t.id, t])) as Record<string, Tool>;
/** Search words, settings and samples: heavy, so each page brings its own tool's, and the rest follow (lib/about.ts). */
export type About = { k?: string[]; o?: Tool["options"]; i?: { placeholder?: string; sample?: string } };
const told = new Set<string>();
export const isTold = (id: string) => told.has(id);
export function tell(id: string, a: About) {
  const t = TOOL[id];
  if (!t || told.has(id)) return;
  told.add(id);
  if (a.k) t.keywords = a.k;
  if (a.o) t.options = a.o;
  if (a.i && t.input) t.input = { ...t.input, ...a.i } as Tool["input"];
}
export const toolsIn = (c: CategoryId) => TOOLS.filter((t) => t.category === c || !!t.also?.includes(c));

export const BUILTIN_WORKFLOWS: Workflow[] = [
  { id: "wf-exam", name: "Exam photos", blurb: "Crops each photo to the exact size and KB the form asks for.", group: "each", naming: "{name}-photo", builtin: true, steps: [{ toolId: "exam-photo-resizer", options: { preset: "neet-photo" } }] },
  { id: "wf-web", name: "Pictures for a website", blurb: "At most 1,600 pixels on the long side, small WebP files, no location data.", group: "each", naming: "{name}", builtin: true, steps: [{ toolId: "compress-image", options: { mode: "quality", quality: 75, format: "image/webp", maxSide: 1600 } }] },
  { id: "wf-watermark", name: "Watermark my photos", blurb: "Puts your name on every photo. The originals stay as they are.", group: "each", naming: "{name}-marked", builtin: true, steps: [{ toolId: "watermark-image", options: { text: "© Your name", pos: "br", opacity: 55, size: 4 } }] },
  { id: "wf-invoices", name: "Word invoices to PDF", blurb: "One numbered PDF for each Word file, ready to send.", group: "each", naming: "Invoice-{n}-{name}", builtin: true, steps: [{ toolId: "word-to-pdf" }] },
  { id: "wf-bills", name: "Photos of bills to one PDF", blurb: "Joins a whole month of bills into one small PDF.", group: "all", naming: "Bills-{date}", builtin: true, steps: [{ toolId: "compress-image", options: { mode: "quality", quality: 65, maxSide: 1800 } }, { toolId: "images-to-pdf" }] },
  { id: "wf-notes-pdf", name: "Handwritten notes → summary PDF", group: "all", builtin: true, steps: [{ toolId: "handwriting-ocr" }, { toolId: "summarize" }, { toolId: "text-to-pdf", options: { title: "Notes summary" } }] },
  { id: "wf-notes-cards", name: "Notes photo → flashcards", builtin: true, steps: [{ toolId: "handwriting-ocr" }, { toolId: "flashcards" }] },
  { id: "wf-lecture", name: "Lecture recording → key points", builtin: true, steps: [{ toolId: "speech-to-text" }, { toolId: "summarize" }] },
  { id: "wf-pdf-ocr", name: "Scanned PDF → text", builtin: true, steps: [{ toolId: "pdf-to-images" }, { toolId: "image-to-text" }] },
  { id: "wf-product", name: "Product photo → clean listing image", builtin: true, steps: [{ toolId: "remove-background", options: { bg: "#ffffff" } }, { toolId: "social-image-resizer", options: { size: "ig-post", fit: "white" } }] },
];
