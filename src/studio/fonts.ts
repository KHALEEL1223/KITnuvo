// Fonts offered in the Studio. All are bundled with the site under the SIL Open Font License (see public/licences.txt).
import { FONTS } from "@/lib/paint";

const KN: [string, string, number[], string][] = [
  ["Montserrat", "montserrat", [400, 700], "sans-serif"], ["Poppins", "poppins", [400, 700], "sans-serif"], ["Inter", "inter", [400, 700], "sans-serif"], ["DM Sans", "dm-sans", [400, 700], "sans-serif"], ["Work Sans", "work-sans", [400, 700], "sans-serif"], ["Raleway", "raleway", [400, 700], "sans-serif"], ["Nunito", "nunito", [400, 700], "sans-serif"], ["Open Sans", "open-sans", [400, 700], "sans-serif"], ["Source Sans 3", "source-sans-3", [400, 700], "sans-serif"], ["Space Grotesk", "space-grotesk", [400, 700], "sans-serif"], ["Syne", "syne", [400, 700], "sans-serif"],
  ["Bebas Neue", "bebas-neue", [400], "sans-serif"], ["Oswald", "oswald", [400, 700], "sans-serif"], ["Archivo Black", "archivo-black", [400], "sans-serif"],
  ["Playfair Display", "playfair-display", [400, 700], "serif"], ["DM Serif Display", "dm-serif-display", [400], "serif"], ["Fraunces", "fraunces", [400, 700], "serif"], ["Lora", "lora", [400, 700], "serif"], ["Merriweather", "merriweather", [400, 700], "serif"], ["Libre Baskerville", "libre-baskerville", [400, 700], "serif"], ["Cormorant Garamond", "cormorant-garamond", [400, 700], "serif"],
];
export const F = Object.fromEntries(KN.map(([n, , , g]) => [n, `'KN ${n}', ${g}`])) as Record<string, string>;
export const STUDIO_FONTS: { value: string; label: string; file?: string; weights?: number[] }[] = [...FONTS.slice(0, 5), ...KN.map(([n, file, weights]) => ({ value: F[n], label: n, file, weights })), ...FONTS.slice(5)];
export const PAIRS: { name: string; head: string; body: string }[] = [
  { name: "Magazine", head: F["Playfair Display"], body: F["Source Sans 3"] }, { name: "Tech", head: F["Space Grotesk"], body: F.Inter }, { name: "Poster", head: F["Bebas Neue"], body: F.Montserrat }, { name: "Craft", head: F.Fraunces, body: F["Work Sans"] }, { name: "Studio", head: F["DM Serif Display"], body: F["DM Sans"] },
  { name: "Bold", head: F["Archivo Black"], body: F["Work Sans"] }, { name: "Art", head: F.Syne, body: F.Inter }, { name: "Elegant", head: F["Cormorant Garamond"], body: F.Raleway }, { name: "Friendly", head: F.Poppins, body: F.Lora }, { name: "News", head: F.Oswald, body: F["Open Sans"] },
];

let on = false;
/** Tell the browser where the font files are. Each one loads only when it is first used. */
export function studioFonts() {
  if (on || typeof document === "undefined") return;
  on = true;
  for (const [n, f, w] of KN) for (const k of w) document.fonts.add(new FontFace(`KN ${n}`, `url(/vendor/fonts/${f}-${k}.woff2)`, { weight: w.length === 1 ? "400 700" : String(k), display: "swap" }));
}
/** The font file behind a font, for putting it inside an SVG. */
export function fontFile(value: string, bold?: boolean): { url: string; name: string } | null {
  const k = KN.find(([n]) => F[n] === value);
  return k ? { name: `KN ${k[0]}`, url: `/vendor/fonts/${k[1]}-${bold && k[2].includes(700) ? 700 : 400}.woff2` } : null;
}
