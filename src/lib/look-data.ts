/* Themes, looks and their colours: plain data, so the server can write the default look into the page. */

export type Theme = { id: string; name: string; dark: boolean; bg: string; card: string; side: string; fg: string; muted: string; accent: string };

const T = (id: string, name: string, dark: boolean, bg: string, card: string, side: string, fg: string, muted: string, accent: string): Theme => ({ id, name, dark, bg, card, side, fg, muted, accent });

/** The sidebar is always a step darker than the page in dark themes. */
export const THEMES: Theme[] = [
  T("sage", "Sage", false, "#f4f6f1", "#ffffff", "#fbfcf9", "#121b15", "#53625a", "#4f8a5b"),
  T("white", "Pure white", false, "#ffffff", "#ffffff", "#fafafa", "#111111", "#5c5c5c", "#2f7a4a"),
  T("paper", "Paper", false, "#f5eedf", "#fffaf0", "#efe6d3", "#2b2318", "#5e503d", "#9a5b1f"),
  T("mint", "Mint", false, "#e6f5ee", "#fbfffd", "#d9eee4", "#0c2a20", "#476a5d", "#0f7f5f"),
  T("sky", "Sky", false, "#eaf3fa", "#ffffff", "#deebf5", "#10222f", "#4d6474", "#1f6fa8"),
  T("lavender", "Lavender", false, "#f2eefb", "#ffffff", "#e8e1f6", "#211736", "#62567c", "#7048b6"),
  T("blush", "Blush", false, "#fceff1", "#fffdfd", "#f8e2e6", "#35141d", "#7b5560", "#bd3a5f"),
  T("citrus", "Citrus", false, "#fdf6dc", "#fffef8", "#f8edc1", "#2c2506", "#6c6233", "#94690a"),
  T("forest", "Forest", true, "#1c2520", "#26322b", "#131a16", "#f3f7f3", "#afbdb3", "#4f8a5b"),
  T("black", "Pitch black", true, "#060606", "#121212", "#000000", "#f5f5f5", "#a3a3a3", "#5da06b"),
  T("graphite", "Graphite", true, "#202124", "#2b2d31", "#17181a", "#f2f3f5", "#b0b4bb", "#8fb996"),
  T("midnight", "Midnight", true, "#131b2e", "#1d2740", "#0b1120", "#eef3ff", "#a5b2cf", "#5f9ae8"),
  T("ocean", "Deep sea", true, "#0e2529", "#17343a", "#07181b", "#e9fbfa", "#9cbfc2", "#2faea8"),
  T("mocha", "Mocha", true, "#271e19", "#352a24", "#1a130f", "#fbf2ea", "#c6b2a4", "#cf8a52"),
  T("plum", "Plum", true, "#251a2c", "#33253c", "#180f1d", "#fbf1ff", "#c3aecd", "#b77bd6"),
  T("ember", "Ember", true, "#241616", "#332121", "#170c0c", "#fff1ef", "#ceaeaa", "#e3694f"),
  T("neon", "Neon", true, "#0c0a18", "#171330", "#05040d", "#f4f0ff", "#aea6d0", "#e14fc0"),
  T("contrast", "High contrast", true, "#000000", "#0c0c0c", "#000000", "#ffffff", "#e2e2e2", "#ffd60a"),
];
export const THEME = Object.fromEntries(THEMES.map((t) => [t.id, t])) as Record<string, Theme>;

export const ACCENTS = ["#4f8a5b", "#0f7f5f", "#1f8f8a", "#1f6fa8", "#4a5fc1", "#7048b6", "#b13a93", "#bd3a5f", "#c8402f", "#cc6a14", "#a8790b", "#6b7a22", "#7a5a3c", "#5b6470"];

export type Opt = { id: string; name: string };
const o = (id: string, name: string): Opt => ({ id, name });
export const ICON_STYLES = [o("block", "Colour block"), o("flat", "Flat"), o("sticker", "Sticker"), o("pastel", "Pastel"), o("night", "Night"), o("line", "Outline"), o("mono", "One colour")];
export const ICON_SHAPES = [o("squircle", "Soft square"), o("circle", "Circle"), o("square", "Square"), o("leaf", "Leaf"), o("drop", "Petal")];
export const CORNERS = [o("sharp", "Sharp"), o("slight", "Slight"), o("soft", "Soft"), o("round", "Round")];
export const BACKDROPS = [o("grid", "Grid"), o("dots", "Dots"), o("lines", "Lines"), o("glow", "Glow"), o("waves", "Waves"), o("plain", "Plain")];

const vendor = (f: string) => `"KN ${f}", var(--font-geist), sans-serif`;
/** Fonts that ship with Kitnuvo, so they work offline. */
export const HEAD_FONTS: (Opt & { css: string })[] = [
  { id: "default", name: "Kitnuvo", css: "" },
  { id: "clean", name: "Clean", css: "var(--font-geist), sans-serif" },
  { id: "poster", name: "Poster", css: vendor("Archivo Black") },
  { id: "space", name: "Space", css: vendor("Space Grotesk") },
  { id: "syne", name: "Studio", css: vendor("Syne") },
  { id: "classic", name: "Classic", css: vendor("Playfair Display") },
  { id: "book", name: "Storybook", css: vendor("Fraunces") },
  { id: "round", name: "Friendly", css: vendor("Nunito") },
  { id: "future", name: "Future", css: "var(--font-audiowide), sans-serif" },
  { id: "hand", name: "Handwritten", css: "var(--font-caveat), cursive" },
];
export const BODY_FONTS: (Opt & { css: string })[] = [
  { id: "default", name: "Kitnuvo", css: "" },
  { id: "inter", name: "Inter", css: vendor("Inter") },
  { id: "nunito", name: "Nunito", css: vendor("Nunito") },
  { id: "poppins", name: "Poppins", css: vendor("Poppins") },
  { id: "source", name: "Source Sans", css: vendor("Source Sans 3") },
  { id: "lora", name: "Lora (serif)", css: vendor("Lora") },
  { id: "mono", name: "Mono", css: "var(--font-geist-mono), monospace" },
];

export const HOME_PARTS = [o("note", "Handwritten note"), o("drop", "Smart Drop card"), o("recent", "Favourites and recent"), o("ask", "Ask in plain English"), o("stars", "Star features"), o("kits", "Toolkits"), o("cats", "Browse the kit"), o("stats", "Quick facts"), o("privacy", "Privacy band")];

export type Look = {
  mode: "auto" | "light" | "dark";
  light: string;
  dark: string;
  /** Empty means the theme's own accent. */
  accent: string;
  custom: { bg: string; dark: boolean };
  icons: string;
  iconShape: string;
  iconColour: "section" | "accent";
  corners: string;
  backdrop: string;
  head: string;
  body: string;
  zoom: number;
  density: "compact" | "normal" | "roomy";
  width: "normal" | "full";
  side: "left" | "right";
  sideKits: boolean;
  sideCats: boolean;
  motion: "full" | "calm";
  /** Kitnuvo's own mouse pointer, or the computer's. */
  cursor: "kit" | "system";
  intro: "full" | "quick" | "off";
  introWhen: "session" | "always";
  hide: string[];
  name: string;
  start: "/" | "/tools" | "/assistant" | "/workspace" | "/workflows";
  sound: boolean;
  /** The round button that opens the Kit Assistant. */
  kitButton: boolean;
  /** What “/” shows: Kitnuvo's page or the visitor's own board. */
  home: "site" | "board";
  /** 2 = saved since Notebook became the default, 3 = since its corners are round. */
  v: number;
};

type Style = Pick<Look, "mode" | "light" | "dark" | "accent" | "icons" | "iconShape" | "iconColour" | "corners" | "backdrop" | "head" | "body">;
/** How Kitnuvo ships: warm paper by day, the matching warm brown when it is switched to dark. */
export const NOTEBOOK: Style = { mode: "light", light: "paper", dark: "mocha", accent: "", icons: "sticker", iconShape: "squircle", iconColour: "section", corners: "round", backdrop: "lines", head: "book", body: "default" };
/** How it shipped before, and the base of the other ready-made looks. */
const SAGE: Style = { mode: "auto", light: "sage", dark: "forest", accent: "", icons: "block", iconShape: "squircle", iconColour: "section", corners: "soft", backdrop: "grid", head: "default", body: "default" };

export const DEFAULTS: Look = {
  ...NOTEBOOK, custom: { bg: "#e8e2f4", dark: false },
  zoom: 100, density: "normal", width: "normal",
  side: "left", sideKits: true, sideCats: true, motion: "full", cursor: "kit", intro: "full", introWhen: "session",
  hide: [], name: "", start: "/", sound: false, kitButton: true, home: "site", v: 3,
};

/** One-click combinations. */
export const LOOKS: { name: string; blurb: string; set: Partial<Look> }[] = [
  { name: "Notebook", blurb: "Warm paper and stickers", set: NOTEBOOK },
  { name: "Garden", blurb: "Soft green, colour blocks", set: SAGE },
  { name: "Night owl", blurb: "Pitch black, outline icons", set: { ...SAGE, mode: "dark", dark: "black", icons: "line", backdrop: "dots", head: "space" } },
  { name: "Arcade", blurb: "Neon with a glow", set: { ...SAGE, mode: "dark", dark: "neon", icons: "night", iconShape: "square", backdrop: "glow", head: "future", corners: "sharp" } },
  { name: "Candy", blurb: "Blush, round and pastel", set: { ...SAGE, mode: "light", light: "blush", icons: "pastel", iconShape: "circle", corners: "round", head: "round", backdrop: "waves" } },
  { name: "Gallery", blurb: "White, quiet, one colour", set: { ...SAGE, mode: "light", light: "white", icons: "mono", backdrop: "plain", head: "classic", corners: "sharp", accent: "#5b6470" } },
];

/* ---------- colour helpers ---------- */
const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (h: string) => {
  const [r, g, b] = rgb(h).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const mix = (a: string, b: string, k: number) => `#${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * k).toString(16).padStart(2, "0")).join("")}`;

/** Builds a full theme from one background colour. */
export function customTheme(c: Look["custom"]): Theme {
  const dark = lum(c.bg) < 0.2;
  // Mid-tones can't carry readable text either way, so nudge them towards white or black.
  let bg = c.bg;
  for (let i = 0; i < 30 && contrast(bg, dark ? "#ffffff" : "#000000") < 11; i++) bg = mix(bg, dark ? "#000000" : "#ffffff", 0.08);
  return { id: "custom", name: "My colour", dark, bg, card: mix(bg, "#ffffff", dark ? 0.07 : 0.75), side: mix(bg, "#000000", dark ? 0.38 : 0.045), fg: mix(bg, dark ? "#ffffff" : "#000000", dark ? 0.94 : 0.88), muted: mix(bg, dark ? "#ffffff" : "#000000", dark ? 0.66 : 0.62), accent: mix(bg, dark ? "#ffffff" : "#000000", 0.5) };
}
export const themeOf = (l: Look, id: string) => (id === "custom" ? customTheme(l.custom) : THEME[id]) ?? THEME[l.mode === "dark" ? "mocha" : "paper"];

export function themeVars(t: Theme, accent = ""): Record<string, string> {
  const a = accent || t.accent;
  const strong = t.id === "contrast";
  const tone = (k: number, to: string) => `color-mix(in oklab, ${a} ${k}%, ${to})`;
  // Button colour: the accent, darkened until white text is readable, or dark text on bright accents.
  const bright = lum(a) > 0.42;
  let btn = a;
  if (!bright) for (let i = 0; i < 20 && contrast(btn, "#ffffff") < 4.6; i++) btn = mix(btn, "#000000", 0.07);
  const v: Record<string, string> = {
    "--bg": t.bg, "--card": t.card, "--side": t.side, "--fg": t.fg, "--muted": t.muted,
    "--raise": t.dark ? mix(t.card, "#ffffff", 0.1) : t.card,
    "--glass-strong": t.dark ? mix(t.card, "#ffffff", 0.1) : "#ffffff",
    "--line": `color-mix(in srgb, ${t.fg} ${strong ? 34 : 10}%, transparent)`,
    "--line-strong": `color-mix(in srgb, ${t.fg} ${strong ? 60 : 16}%, transparent)`,
    "--surface": `color-mix(in srgb, ${t.fg} ${t.dark ? 6 : 4.5}%, transparent)`,
    "--color-brand-50": tone(8, "white"), "--color-brand-100": tone(18, "white"), "--color-brand-200": tone(35, "white"), "--color-brand-300": tone(58, "white"), "--color-brand-400": tone(80, "white"),
    "--color-brand-500": a, "--color-brand-600": tone(82, "black"), "--color-brand-700": tone(66, "black"), "--color-brand-800": tone(52, "black"), "--color-brand-900": tone(40, "black"),
    "--color-cyan-glow": tone(60, "white"),
    "--btn": btn, "--on-btn": bright ? "#141414" : "#ffffff",
  };
  if (a.toLowerCase() !== "#4f8a5b" && a.toLowerCase() !== "#5da06b") v["--color-lime-spark"] = `oklch(from ${a} max(l, 0.8) 0.13 calc(h + 48))`;
  return v;
}

/** Fill and outline of Kitnuvo's cursor: the theme's colour, always readable against its own outline. */
export function cursorColours(t: Theme, accent = ""): [string, string] {
  const a = accent || t.accent;
  if (lum(a) > 0.42) return [a, "#141414"];
  let fill = mix(a, "#000000", 0.11);
  for (let i = 0; i < 20 && contrast(fill, "#fffaf0") < 4; i++) fill = mix(fill, "#000000", 0.07);
  return [fill, "#fffaf0"];
}

const attrs = (l: Look): Record<string, string> => ({
  icons: l.icons, "icon-shape": l.iconShape, "icon-colour": l.iconColour, corners: l.corners, backdrop: l.backdrop,
  density: l.density, width: l.width, side: l.side, motion: l.motion, home: l.home, cursor: l.cursor,
});
const fontVars = (l: Look) => {
  const h = HEAD_FONTS.find((f) => f.id === l.head)?.css;
  const b = BODY_FONTS.find((f) => f.id === l.body)?.css;
  return { ...(h ? { "--font-display": h, "--font-grotesk": h } : {}), ...(b ? { "--font-sans": b } : {}), ...(l.zoom !== 100 ? { "--zoom": String(l.zoom / 100) } : {}) };
};

/** Everything the page needs before its first paint: the light side, the dark side and the settings on <html>. */
export function bootOf(l: Look) {
  const [lt, dt] = [themeOf(l, l.light), themeOf(l, l.dark)];
  const f = fontVars(l);
  return { v: 3, mode: l.mode, l: { dark: lt.dark, v: { ...themeVars(lt, l.accent), ...f } as Record<string, string> }, d: { dark: dt.dark, v: { ...themeVars(dt, l.accent), ...f } as Record<string, string> }, a: attrs(l), intro: l.intro, when: l.introWhen };
}

/** True for a look saved before Notebook whose style is still the old default. */
export const untouched = (l: Partial<Look>) => l.mode !== "dark" && (Object.keys(SAGE) as (keyof Style)[]).every((k) => k === "mode" || (l[k] ?? SAGE[k]) === SAGE[k]);
/** True for the Notebook look as it was with slight corners, whether by day or in the dark. */
export const slightNotebook = (l: Partial<Look>) => l.corners === "slight" && (Object.keys(NOTEBOOK) as (keyof Style)[]).every((k) => k === "mode" || k === "corners" || (l[k] ?? NOTEBOOK[k]) === NOTEBOOK[k]);
