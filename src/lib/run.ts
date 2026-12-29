import { about } from "./about";
import { logRun } from "./store";
import type { Item, Options, RunContext, Tool } from "./types";
import { formatBytes, readText } from "./helpers";

export const defaults = (t: Tool): Options => Object.fromEntries((t.options ?? []).map((o) => [o.key, o.default]));

export const describeItems = (items: Item[]) =>
  items.length === 0
    ? "–"
    : items
        .map((i) => (i.kind === "text" ? `text (${i.text.split(/\s+/).filter(Boolean).length} words)` : `${i.name} (${formatBytes(i.blob.size)})`))
        .slice(0, 3)
        .join(", ") + (items.length > 3 ? ` +${items.length - 3}` : "");

export async function runTool(t: Tool, items: Item[], options: Options, ctx: RunContext, label?: string, quiet = false): Promise<Item[]> {
  if (!t.run) throw new Error(`${t.name} is interactive and can't run inside an automation.`);
  await about(t.id);
  const t0 = performance.now();
  try {
    // Text tools also accept text files: read them in.
    let input = items;
    if (t.input?.kind === "text" && items.some((i) => i.kind === "file")) {
      input = await Promise.all(items.map(async (i) => (i.kind === "file" ? { kind: "text" as const, text: await readText(i.blob), name: i.name } : i)));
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

/** One step of a chain. Tools that take a single file run once for each file. */
export async function runStep(t: Tool, items: Item[], options: Options, ctx: RunContext, label?: string, quiet = true): Promise<Item[]> {
  const files = items.filter((i) => i.kind === "file");
  if (t.input?.kind !== "files" || t.input.multiple || files.length < 2) return runTool(t, items, options, ctx, label, quiet);
  const out: Item[] = [];
  for (const [i, f] of files.entries()) out.push(...(await runTool(t, [f], options, { signal: ctx.signal, progress: (p, s) => ctx.progress((i + p) / files.length, `${i + 1} of ${files.length}${s ? ` · ${s}` : ""}`) }, label, quiet)));
  return out;
}

export type StepState = { status: "idle" | "running" | "done" | "error"; progress: number; note?: string; output?: Item[] };
