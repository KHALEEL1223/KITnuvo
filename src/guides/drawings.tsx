// The icon drawings a page shows first, sent with the page itself. The rest follow in one file (see app/layout.tsx).
import { CATEGORIES } from "@/lib/categories";
import { PATHS } from "@/lib/glyph-paths";
import { GLYPHS } from "@/lib/glyphs";
import { TOOLKITS } from "@/tools/kits";

const MENU = new Set([...CATEGORIES.map((c) => c.glyph), ...TOOLKITS.map((k) => k.glyph)]);
export function Drawings({ tools, menu }: { tools?: string[]; /** The side menu's own icons, once for every page. */ menu?: boolean }) {
  const names = menu ? [...MENU] : [...new Set((tools ?? []).map((id) => GLYPHS[id] ?? "sparkle"))].filter((n) => !/^'|>/.test(n) && !MENU.has(n));
  const html = names.filter((n) => PATHS[n]).map((n) => (PATHS[n][0] ? `<path id="g-${n}-t" d="${PATHS[n][0]}"/>` : "") + `<path id="g-${n}" d="${PATHS[n][1]}"/>`).join("");
  return html ? <div hidden aria-hidden dangerouslySetInnerHTML={{ __html: `<svg>${html}</svg>` }} /> : null;
}
