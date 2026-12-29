"use client";

// Messages at the bottom of the screen, in the visitor's language.
import { toast as base, type ExternalToast } from "sonner";
import { tr } from "./i18n/core";

const say = <T,>(x: T): T => (typeof x === "string" ? (tr(x) as T) : x);
const more = (o?: ExternalToast): ExternalToast | undefined => {
  if (!o) return o;
  const n = { ...o, description: typeof o.description === "function" ? o.description : say(o.description) };
  for (const k of ["action", "cancel"] as const) { const a = n[k]; if (a && typeof a === "object" && "label" in a) (n as Record<string, unknown>)[k] = { ...a, label: say(a.label) }; }
  return n;
};
type F = typeof base;
const wrap = (f: (m: never, o?: ExternalToast) => string | number) => ((m: unknown, o?: ExternalToast) => f(say(m) as never, more(o))) as unknown as F["success"];
export const toast = Object.assign(wrap(base as never) as unknown as F, { success: wrap(base.success as never), error: wrap(base.error as never), info: wrap(base.info as never), warning: wrap(base.warning as never), message: wrap(base.message as never), loading: wrap(base.loading as never), dismiss: base.dismiss, custom: base.custom, promise: base.promise, getHistory: base.getHistory, getToasts: base.getToasts }) as F;
