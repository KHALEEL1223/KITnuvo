import { TOOL } from "@/tools";
import { logRun } from "./store";
import type { Item, Options, RunContext, Tool } from "./types";
import { formatBytes } from "./helpers";

export const defaults = (t: Tool): Options => Object.fromEntries((t.options ?? []).map((o) => [o.key, o.default]));

export const describeItems = (items: Item[]) =>
  items.length === 0
    ? "–"
    : items
        .map((i) => (i.kind === "text" ? `text (${i.text.split(/\s+/).filter(Boolean).length} words)` : `${i.name} (${formatBytes(i.blob.size)})`))
        .slice(0, 3)
        .join(", ") + (items.length > 3 ? ` +${items.length - 3}` : "");

export async function runTool(t: Tool, items: Item[], options: Options, ctx: RunContext, label?: string, quiet = false): Promise<Item[]> {
  if (!t.run) throw new Error(`${t.name} is interactive and can't run inside a workflow.`);
  const t0 = performance.now();
  try {
    // Text tools also accept text files: read them in.
    let input = items;
    if (t.input?.kind === "text" && items.some((i) => i.kind === "file")) {
      input = await Promise.all(items.map(async (i) => (i.kind === "file" ? { kind: "text" as const, text: await i.blob.text(), name: i.name } : i)));
    }
    // File tools fed with text (e.g. inside a chain) get it as a .txt file.
    if (t.input?.kind === "files" && items.every((i) => i.kind === "text") && items.length) {
      input = items.map((i) => ({ kind: "file" as const, blob: new Blob([i.kind === "text" ? i.text : ""], { type: "text/plain" }), name: (i.kind === "text" && i.name) || "text.txt" }));
    }
    const out = await t.run(input, { ...defaults(t), ...options }, ctx);
    if (!quiet) logRun({ toolId: t.id, label: label ?? t.name, inputs: describeItems(items), outputs: describeItems(out), ms: Math.round(performance.now() - t0), ok: true });
    return out;
  } catch (e) {
    if (!quiet && (e as Error).name !== "AbortError") logRun({ toolId: t.id, label: label ?? t.name, inputs: describeItems(items), outputs: (e as Error).message, ms: Math.round(performance.now() - t0), ok: false });
    throw e;
  }
}

export type StepState = { status: "idle" | "running" | "done" | "error"; progress: number; note?: string; output?: Item[] };

export async function runChain(steps: { toolId: string; options?: Options }[], input: Item[], ctx: { signal: AbortSignal; onStep: (i: number, s: StepState) => void }) {
  let data = input;
  for (let i = 0; i < steps.length; i++) {
    const t = TOOL[steps[i].toolId];
    if (!t) throw new Error(`Unknown tool ${steps[i].toolId}`);
    ctx.onStep(i, { status: "running", progress: 0 });
    try {
      data = await runTool(t, data, steps[i].options ?? {}, { signal: ctx.signal, progress: (p, note) => ctx.onStep(i, { status: "running", progress: p, note }) }, `Workflow · ${t.name}`);
      // A text result that is only a "check" note shouldn't feed into the next file tool.
      if (i < steps.length - 1) {
        const next = TOOL[steps[i + 1].toolId];
        if (next?.input?.kind === "files" && data.some((d) => d.kind === "file")) data = data.filter((d) => d.kind === "file");
      }
      ctx.onStep(i, { status: "done", progress: 1, output: data });
    } catch (e) {
      ctx.onStep(i, { status: "error", progress: 0, note: (e as Error).message });
      throw e;
    }
  }
  return data;
}
