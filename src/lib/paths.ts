// Page addresses. A tool is /merge-pdf, a section is /pdf-tools, and both have a Hindi and a Tamil page: /hi/merge-pdf, /ta/merge-pdf.
import { CATEGORY } from "./categories";
import { getLang } from "./i18n";
import type { CategoryId } from "./types";
import { TOOL } from "@/tools";

const pre = () => (getLang() === "en" ? "" : `/${getLang()}`);
export const toolHref = (id: string) => `${pre()}/${id}`;
export const catHref = (id: string) => `${pre()}/${id}-tools`;

/** "/hi" is the home page and "/ta/tools" the tool list: the same page without the language. */
export const bare = (path: string) => { const m = /^\/(?:hi|ta)(\/tools|\/about|\/guide(?:\/[a-z0-9-]+)?)?\/?$/.exec(path); return m ? m[1] ?? "/" : path; };

/** The page about the maker, in the language now chosen. */
export const aboutHref = () => `${pre()}/about`;

/** The guide, or one tool's page in it. */
export const guideHref = (id?: string) => `${pre()}/guide${id ? `/${id}` : ""}`;

const last = (path: string) => /^\/(?:(?:hi|ta)\/)?([a-z0-9-]+)\/?$/.exec(path)?.[1];
/** The tool an address opens, in its new or its old form. */
export function toolAt(path: string, search = ""): string | null {
  const id = path === "/tool" ? new URLSearchParams(search).get("id") : last(path);
  return id && Object.hasOwn(TOOL, id) ? id : null;
}
export function catAt(path: string, search = ""): CategoryId | null {
  const id = path === "/tools" ? new URLSearchParams(search).get("c") : /^(.+)-tools$/.exec(last(path) ?? "")?.[1];
  return id && Object.hasOwn(CATEGORY, id) ? (id as CategoryId) : null;
}
/** The same page in the language now chosen, or null when the page has only one address. */
export function samePage(path: string): string | null {
  const id = toolAt(path), cat = catAt(path);
  if (bare(path) !== path) { const to = (pre() + (bare(path) === "/" ? "" : bare(path))) || "/"; return to === path ? null : to; }
  if (path === "/guide" || path.startsWith("/guide/")) return pre() ? pre() + path : null;
  if (path === "/tool" || path === "/tools") return null;
  const to = id ? toolHref(id) : cat ? catHref(cat) : null;
  return to === path ? null : to;
}
