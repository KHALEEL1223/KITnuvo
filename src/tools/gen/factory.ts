// Small factories so families of related tools stay short and consistent.
import { needText, text } from "@/lib/helpers";
import type { CategoryId, OptionField, Options, TextItem, Tool } from "@/lib/types";

type Base = { id: string; name: string; category: CategoryId; blurb: string; keywords: string[]; badge?: Tool["badge"] };
export type Stat = { label: string; value: string };

export const statsItem = (stats: Stat[], extra = ""): TextItem =>
  text(stats.map((s) => `${s.label}: ${s.value}`).join("\n") + (extra ? `\n\n${extra}` : ""), { view: { type: "stats", stats } });

/** Text in, text out. */
export function textTool(b: Base & { fn: (t: string, o: Options) => string | TextItem; options?: OptionField[]; placeholder?: string; sample?: string; format?: TextItem["format"] }): Tool {
  return {
    ...b,
    input: { kind: "text", placeholder: b.placeholder ?? "Type or paste text…", sample: b.sample },
    output: "text",
    options: b.options,
    async run(items, o) {
      const r = b.fn(needText(items), o);
      return [typeof r === "string" ? text(r, b.format ? { format: b.format } : {}) : r];
    },
  };
}

/** Text in, a table of stats out. */
export function textStats(b: Base & { fn: (t: string, o: Options) => Stat[]; options?: OptionField[]; placeholder?: string; sample?: string }): Tool {
  return textTool({ ...b, fn: (t, o) => statsItem(b.fn(t, o)) });
}

export type Field = [key: string, label: string, def: number, suffix?: string, step?: number] | OptionField;

/** Numbers in (as options), stats out. Used by most calculators. */
export function calcTool(b: Base & { fields: Field[]; fn: (v: Record<string, number> & { _o: Options }) => Stat[] | string }): Tool {
  return {
    ...b,
    input: { kind: "none" },
    output: "text",
    options: b.fields.map((f) => (Array.isArray(f) ? { key: f[0], label: f[1], type: "number", default: f[2], suffix: f[3], step: f[4] ?? (Number.isInteger(f[2]) ? 1 : 0.01) } : f)),
    async run(_, o) {
      const v = Object.fromEntries(Object.entries(o).map(([k, x]) => [k, Number(x)])) as Record<string, number> & { _o: Options };
      v._o = o;
      const r = b.fn(v);
      return [typeof r === "string" ? text(r) : statsItem(r)];
    },
  };
}

export const nf = (x: number, d = 2) => (isFinite(x) ? Number(x.toFixed(d)).toLocaleString("en-IN", { maximumFractionDigits: d }) : "–");
export const inr = (x: number) => (isFinite(x) ? "₹" + Math.round(x).toLocaleString("en-IN") : "–");
export const sel = (key: string, label: string, def: string, choices: (string | [string, string])[]): OptionField => ({
  key,
  label,
  type: "select",
  default: def,
  choices: choices.map((c) => (Array.isArray(c) ? { value: c[0], label: c[1] } : { value: c, label: c })),
});
export const txt = (key: string, label: string, def = "", placeholder?: string): OptionField => ({ key, label, type: "text", default: def, placeholder });
export const tog = (key: string, label: string, def = false): OptionField => ({ key, label, type: "toggle", default: def });
