// React's own element maker, with the visitor's language applied to plain text (tsconfig.json points here).
// Text a visitor wrote is left alone: mark its element with translate="no".
import * as R from "react/jsx-runtime";
import { active, tr } from "./core";

export type { JSX } from "react";
export const Fragment = R.Fragment;
type P = Record<string, unknown>;
const SKIP = new Set(["script", "style", "pre", "code", "kbd", "textarea"]), ATTR = ["aria-label", "title", "placeholder", "alt", "label", "aria-description"];
const plain = (c: unknown) => typeof c === "string" || typeof c === "number" || c == null || typeof c === "boolean";
const text = (c: unknown) => (typeof c === "string" || typeof c === "number" ? String(c) : "");
function kids(c: unknown): unknown {
  if (typeof c === "string") return tr(c);
  if (!Array.isArray(c) || !c.some((x) => typeof x === "string")) return c;
  // "{n} tools" arrives in pieces. Read together, the words can change places.
  const out: unknown[] = [...c];
  for (let i = 0; i < c.length; ) {
    let end = i;
    while (end < c.length && plain(c[end])) end++;
    const run = c.slice(i, end), all = run.map(text).join(""), t = run.length > 1 ? tr(all) : all;
    if (t !== all) for (let k = i; k < end; k++) out[k] = k === i ? t : null;
    else for (let k = i; k < end; k++) if (typeof c[k] === "string") out[k] = tr(c[k] as string);
    i = end + 1;
  }
  return out;
}
export function fix(type: unknown, p: P): P {
  if (!p || p.translate === "no" || (typeof type === "string" && SKIP.has(type))) return p;
  let out = p;
  const put = (k: string, v: unknown) => { if (v !== p[k]) { if (out === p) out = { ...p }; out[k] = v; } };
  // A choice without its own value uses its words as the value, so the English is kept there.
  if (type === "option" && p.value === undefined && typeof p.children === "string") put("value", p.children);
  if (p.children !== undefined) put("children", kids(p.children));
  // Our own components pass these on to a real element, where they are translated.
  if (typeof type !== "function") for (const k of ATTR) if (typeof p[k] === "string") put(k, tr(p[k] as string));
  return out;
}
export const jsx: typeof R.jsx = (t, p, k) => R.jsx(t, active() ? fix(t, p as P) : p, k);
export const jsxs: typeof R.jsxs = (t, p, k) => R.jsxs(t, active() ? fix(t, p as P) : p, k);
