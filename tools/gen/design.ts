// Design family: CSS generators, colour utilities, shapes and patterns.
import { baseName, canvasBlob, file, loadBitmap, makeCanvas, needFiles, text } from "@/lib/helpers";
import type { Item, Options, OptionField, Tool } from "@/lib/types";
import { nf, sel, statsItem, textStats, textTool, tog, txt } from "./factory";

/* ---------- colour maths ---------- */
type RGB = [number, number, number];
export function hexToRgb(h: string): RGB {
  let s = h.trim().replace(/^#/, "");
  if (s.length === 3) s = [...s].map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(s)) throw new Error(`“${h}” isn't a hex colour like #4f8a5b.`);
  return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)) as RGB;
}
export const rgbToHex = (r: number, g: number, b: number) => "#" + [r, g, b].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("");
export function rgbToHsl([r, g, b]: RGB): RGB {
  (r /= 255), (g /= 255), (b /= 255);
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2;
  let h = 0, s = 0;
  if (mx !== mn) {
    const d = mx - mn;
    s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = (mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60;
  }
  return [h, s * 100, l * 100];
}
export function hslToRgb(h: number, s: number, l: number): RGB {
  (s /= 100), (l /= 100);
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [f(0) * 255, f(8) * 255, f(4) * 255];
}
const hsl = (h: number, s: number, l: number) => rgbToHex(...hslToRgb(((h % 360) + 360) % 360, s, l));
const anyColor = (s: string): RGB => {
  const t = s.trim();
  if (/^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(t)) return hexToRgb(t);
  const m = t.match(/[\d.]+/g);
  if (/^rgb/i.test(t) && m) return [+m[0], +m[1], +m[2]];
  if (/^hsl/i.test(t) && m) return hslToRgb(+m[0], +m[1], +m[2]);
  const c = makeCanvas(1, 1).ctx;
  c.fillStyle = "#000001";
  c.fillStyle = t;
  if (c.fillStyle === "#000001") throw new Error(`Unknown colour “${s}”.`);
  return hexToRgb(String(c.fillStyle));
};
const NAMED: Record<string, string> = { black: "#000000", white: "#ffffff", red: "#ff0000", lime: "#00ff00", blue: "#0000ff", yellow: "#ffff00", cyan: "#00ffff", magenta: "#ff00ff", silver: "#c0c0c0", gray: "#808080", maroon: "#800000", olive: "#808000", green: "#008000", purple: "#800080", teal: "#008080", navy: "#000080", orange: "#ffa500", pink: "#ffc0cb", brown: "#a52a2a", gold: "#ffd700", coral: "#ff7f50", salmon: "#fa8072", khaki: "#f0e68c", indigo: "#4b0082", violet: "#ee82ee", turquoise: "#40e0d0", beige: "#f5f5dc", ivory: "#fffff0", lavender: "#e6e6fa", mint: "#98ff98", sage: "#9caf88", "forest green": "#228b22", "dark green": "#006400", "sea green": "#2e8b57", "olive drab": "#6b8e23", "moss green": "#8a9a5b", emerald: "#50c878", jade: "#00a86b", "hunter green": "#355e3b", "sky blue": "#87ceeb", "royal blue": "#4169e1", "steel blue": "#4682b4", crimson: "#dc143c", tomato: "#ff6347", chocolate: "#d2691e", tan: "#d2b48c", peach: "#ffe5b4", mustard: "#ffdb58", terracotta: "#e2725b", rust: "#b7410e", charcoal: "#36454f", slate: "#708090", plum: "#dda0dd", orchid: "#da70d6", "rose": "#ff007f", burgundy: "#800020", cream: "#fffdd0", sand: "#c2b280", mauve: "#e0b0ff", aqua: "#00ffff", "baby blue": "#89cff0", "dusty rose": "#dcae96", eucalyptus: "#44d7a8", "pine green": "#01796f", "lime green": "#32cd32" };
const contrast = (a: RGB, b: RGB) => {
  const L = (c: RGB) => {
    const [r, g, bl] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [x, y] = [L(a), L(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const palette = (colors: string[], body: string): Item => text(body, { view: { type: "palette", colors } });
const svgFile = (svg: string, name: string) => file(new Blob([svg], { type: "image/svg+xml" }), name);
const D = (id: string, name: string, blurb: string, keywords: string[], fn: (t: string, o: Options) => string | Item, extra: Partial<Parameters<typeof textTool>[0]> = {}) => textTool({ id, name, category: "design", blurb, keywords, fn: fn as never, ...extra });

/** Generator with no text input: options in, CSS + optional preview file out. */
function gen(id: string, name: string, blurb: string, keywords: string[], options: OptionField[], fn: (o: Options) => Promise<Item[]> | Item[]): Tool {
  return { id, name, category: "design", blurb, keywords, input: { kind: "none" }, output: "files", options, run: async (_i, o) => fn(o) };
}
async function previewPng(w: number, h: number, paint: (ctx: CanvasRenderingContext2D) => void, name: string) {
  const { canvas, ctx } = makeCanvas(w, h);
  paint(ctx);
  return file(await canvasBlob(canvas), name);
}

export const DESIGN_GEN_TOOLS: Tool[] = [
  gen("box-shadow-generator", "CSS Box Shadow Generator", "Soft, layered shadows (like modern apps) with copy-ready CSS.", ["box shadow", "css shadow", "drop shadow", "elevation"], [{ key: "y", label: "Offset Y", type: "range", min: 0, max: 60, default: 16, suffix: "px" }, { key: "blur", label: "Blur", type: "range", min: 0, max: 120, default: 40, suffix: "px" }, { key: "spread", label: "Spread", type: "range", min: -30, max: 30, default: -12, suffix: "px" }, { key: "op", label: "Opacity", type: "range", min: 2, max: 60, default: 22, suffix: "%" }, txt("color", "Shadow colour", "#1c3925"), tog("layered", "Layered (smoother)", true)], (o) => {
    const [r, g, b] = hexToRgb(String(o.color)), a = Number(o.op) / 100, y = Number(o.y), bl = Number(o.blur), sp = Number(o.spread);
    const css = o.layered ? [0.25, 0.5, 1].map((k, i) => `0 ${Math.round(y * k)}px ${Math.round(bl * k)}px ${i === 2 ? sp : Math.round(sp / 2)}px rgb(${r} ${g} ${b} / ${(a * (i === 2 ? 1 : 0.6)).toFixed(2)})`).join(",\n    ") : `0 ${y}px ${bl}px ${sp}px rgb(${r} ${g} ${b} / ${a.toFixed(2)})`;
    return [text(`box-shadow:\n    ${css};`, { format: "code" })];
  }),
  gen("squircle-generator", "Squircle Shape Generator", "Apple-style continuous-corner squircle as SVG path and CSS (corner-shape) for icons and cards.", ["squircle", "superellipse", "ios icon shape", "smooth corners", "continuous corners"], [{ key: "size", label: "Size", type: "number", min: 16, max: 2048, default: 512, suffix: "px" }, { key: "n", label: "Smoothness (n)", type: "range", min: 2, max: 10, step: 0.5, default: 5 }, txt("fill", "Fill", "#4f8a5b")], (o) => {
    const s = Number(o.size), n = Number(o.n), a = s / 2, pts: string[] = [];
    for (let i = 0; i < 96; i++) {
      const t = (i / 96) * Math.PI * 2, c = Math.cos(t), si = Math.sin(t);
      pts.push(`${(a + a * Math.sign(c) * Math.abs(c) ** (2 / n)).toFixed(2)} ${(a + a * Math.sign(si) * Math.abs(si) ** (2 / n)).toFixed(2)}`);
    }
    const d = `M${pts.join("L")}Z`, svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s} ${s}" width="${s}" height="${s}"><path d="${d}" fill="${o.fill}"/></svg>`;
    return [text(`/* Modern CSS (Chrome 139+) */\n.squircle {\n  border-radius: ${Math.round(s * 0.28)}px;\n  corner-shape: squircle;\n}\n\n/* SVG path (works everywhere, also as clip-path) */\n${d}`, { format: "code" }), svgFile(svg, "squircle.svg")];
  }),
  gen("glassmorphism-generator", "Glassmorphism CSS Generator", "Frosted-glass cards: blur, tint, border and shadow in one snippet.", ["glassmorphism", "frosted glass", "backdrop filter", "glass effect"], [{ key: "blur", label: "Blur", type: "range", min: 2, max: 40, default: 16, suffix: "px" }, { key: "alpha", label: "Transparency", type: "range", min: 5, max: 90, default: 55, suffix: "%" }, txt("tint", "Tint", "#ffffff"), { key: "radius", label: "Radius", type: "range", min: 0, max: 48, default: 24, suffix: "px" }], (o) => {
    const [r, g, b] = hexToRgb(String(o.tint));
    return [text(`.glass {\n  background: rgb(${r} ${g} ${b} / ${Number(o.alpha) / 100});\n  backdrop-filter: blur(${o.blur}px) saturate(160%);\n  -webkit-backdrop-filter: blur(${o.blur}px) saturate(160%);\n  border: 1px solid rgb(255 255 255 / 0.35);\n  border-radius: ${o.radius}px;\n  corner-shape: squircle;\n  box-shadow: 0 8px 32px rgb(0 0 0 / 0.12);\n}`, { format: "code" })];
  }),
  gen("neumorphism-generator", "Neumorphism CSS Generator", "Soft UI raised or pressed surfaces from one base colour.", ["neumorphism", "soft ui", "neumorphic", "inset shadow"], [txt("bg", "Base colour", "#e0e5ec"), { key: "d", label: "Distance", type: "range", min: 2, max: 40, default: 12, suffix: "px" }, { key: "k", label: "Intensity", type: "range", min: 5, max: 40, default: 15, suffix: "%" }, sel("shape", "Shape", "flat", [["flat", "Raised"], ["pressed", "Pressed"]])], (o) => {
    const [h, s, l] = rgbToHsl(hexToRgb(String(o.bg))), k = Number(o.k), d = Number(o.d);
    const dark = hsl(h, s, Math.max(0, l - k)), light = hsl(h, s, Math.min(100, l + k)), ins = o.shape === "pressed" ? "inset " : "";
    return [palette([String(o.bg), dark, light], `.neu {\n  background: ${o.bg};\n  border-radius: 20px;\n  box-shadow: ${ins}${d}px ${d}px ${d * 2}px ${dark},\n              ${ins}-${d}px -${d}px ${d * 2}px ${light};\n}`)];
  }),
  textStats({ id: "color-name-finder", name: "Colour Name Finder", category: "design", blurb: "The closest named colour (sage, terracotta, forest green…) to any hex code.", keywords: ["color name", "what color is this", "hex to name", "colour name"], sample: "#4f8a5b", placeholder: "Hex, rgb() or hsl()", fn: (t) => {
    const c = anyColor(t), d = (h: string) => { const x = hexToRgb(h); return Math.hypot((x[0] - c[0]) * 0.3, (x[1] - c[1]) * 0.59, (x[2] - c[2]) * 0.11); };
    const best = Object.entries(NAMED).sort((a, b) => d(a[1]) - d(b[1])).slice(0, 4);
    return best.map(([n, h], i) => ({ label: i ? `Also close` : "Closest name", value: `${n} (${h})` }));
  } }),
  D("tints-shades-generator", "Tints & Shades Generator", "10 lighter tints and 10 darker shades of any colour.", ["tints", "shades", "lighter darker", "colour variations"], (t) => {
    const [r, g, b] = anyColor(t);
    const mix = (k: number, to: number) => rgbToHex(r + (to - r) * k, g + (to - g) * k, b + (to - b) * k);
    const tints = Array.from({ length: 10 }, (_, i) => mix((10 - i) / 11, 255)), shades = Array.from({ length: 10 }, (_, i) => mix((i + 1) / 11, 0));
    const all = [...tints, rgbToHex(r, g, b), ...shades];
    return palette(all, `Tints:  ${tints.join(" ")}\nBase:   ${rgbToHex(r, g, b)}\nShades: ${shades.join(" ")}`);
  }, { sample: "#4f8a5b", placeholder: "A colour" }),
  D("color-harmony", "Colour Harmony (Complementary, Triadic…)", "Complementary, analogous, triadic, split and tetradic schemes from one colour.", ["complementary color", "triadic", "analogous", "color wheel", "color scheme"], (t) => {
    const [h, s, l] = rgbToHsl(anyColor(t));
    const sets: [string, number[]][] = [["Complementary", [0, 180]], ["Analogous", [-30, 0, 30]], ["Triadic", [0, 120, 240]], ["Split-complementary", [0, 150, 210]], ["Tetradic", [0, 90, 180, 270]]];
    const all = sets.flatMap(([, d]) => d.map((x) => hsl(h + x, s, l)));
    return palette(all, sets.map(([n, d]) => `${n}: ${d.map((x) => hsl(h + x, s, l)).join(", ")}`).join("\n"));
  }, { sample: "#4f8a5b", placeholder: "A colour" }),
  gen("random-color-generator", "Random Colour Generator", "Random pleasant colours (pastel, vivid, earthy or any) with hex codes.", ["random color", "random colour", "color picker", "inspiration"], [sel("mood", "Style", "earthy", ["any", "pastel", "vivid", "earthy", "dark"]), { key: "n", label: "How many", type: "number", min: 1, max: 30, default: 8 }], (o) => {
    const r = () => Math.random();
    const cs = Array.from({ length: Number(o.n) }, () => {
      const h = r() * 360;
      return o.mood === "pastel" ? hsl(h, 60 + r() * 25, 82 + r() * 8) : o.mood === "vivid" ? hsl(h, 80 + r() * 20, 50 + r() * 8) : o.mood === "earthy" ? hsl(20 + r() * 130, 20 + r() * 30, 32 + r() * 30) : o.mood === "dark" ? hsl(h, 30 + r() * 40, 12 + r() * 14) : hsl(h, r() * 100, 15 + r() * 75);
    });
    return [palette(cs, cs.join("\n"))];
  }),
  D("hex-to-rgb", "HEX to RGB Converter", "#4f8a5b → rgb(79, 138, 91), plus the CSS rgb() with alpha.", ["hex to rgb", "hex rgb", "convert hex"], (t) => t.split(/[\s,]+/).filter(Boolean).map((h) => { const [r, g, b] = hexToRgb(h); return `${h} → rgb(${r}, ${g}, ${b})   ·   rgb(${r} ${g} ${b} / 100%)`; }).join("\n"), { sample: "#4f8a5b #c27a3a", placeholder: "One or more hex codes" }),
  D("rgb-to-hex", "RGB to HEX Converter", "rgb(79, 138, 91) → #4f8a5b, one or many at a time.", ["rgb to hex", "rgb hex", "convert rgb"], (t) => t.split("\n").filter((l) => l.trim()).map((l) => { const m = l.match(/\d+(\.\d+)?/g); if (!m || m.length < 3) throw new Error(`Can't read “${l}”.`); return `${l.trim()} → ${rgbToHex(+m[0], +m[1], +m[2])}`; }).join("\n"), { sample: "rgb(79, 138, 91)\n194 122 58", placeholder: "rgb(…) or three numbers per line" }),
  D("color-mixer", "Colour Mixer / Blender", "Blend two colours in any ratio and get every step between them.", ["mix colors", "blend colours", "color between", "interpolate"], (t, o) => {
    const [a, b] = t.split(/[\n,]+|\s+(?=#)/).map((s) => s.trim()).filter(Boolean).map(anyColor);
    if (!b) throw new Error("Enter two colours.");
    const n = Number(o.steps), cs = Array.from({ length: n }, (_, i) => { const k = i / (n - 1); return rgbToHex(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k); });
    return palette(cs, `50/50 mix: ${cs[Math.floor(n / 2)]}\nSteps: ${cs.join(" ")}`);
  }, { options: [{ key: "steps", label: "Steps", type: "number", min: 3, max: 21, default: 7 }], sample: "#4f8a5b\n#c9d77a", placeholder: "Two colours" }),
  D("tailwind-color-scale", "Tailwind / Material Colour Scale", "Generate a 50–950 scale from one brand colour, as Tailwind config and CSS variables.", ["tailwind colors", "color scale", "design tokens", "brand palette", "50-950"], (t, o) => {
    const [h, s] = rgbToHsl(anyColor(t)), L = [97, 94, 86, 76, 64, 52, 42, 34, 27, 21, 13], keys = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
    const cs = L.map((l, i) => hsl(h, Math.max(10, s * (i < 2 ? 0.6 : i > 8 ? 0.7 : 1)), l));
    const name = String(o.name) || "brand";
    return palette(cs, `/* Tailwind v4 */\n@theme {\n${keys.map((k, i) => `  --color-${name}-${k}: ${cs[i]};`).join("\n")}\n}\n\n/* Tailwind v3 config */\n${name}: {\n${keys.map((k, i) => `  ${k}: "${cs[i]}",`).join("\n")}\n}`);
  }, { options: [txt("name", "Name", "brand")], sample: "#4f8a5b", placeholder: "Your brand colour" }),
  {
    id: "color-blindness-simulator", name: "Colour Blindness Simulator", category: "design", blurb: "See your design or chart as people with protanopia, deuteranopia or tritanopia do.", keywords: ["color blind", "colour blindness", "accessibility", "deuteranopia", "protanopia"],
    input: { kind: "files", accept: "image/*", label: "Screenshot or image" }, output: "image",
    options: [sel("type", "Type", "deut", [["prot", "Protanopia (no red)"], ["deut", "Deuteranopia (no green, most common)"], ["trit", "Tritanopia (no blue)"], ["achro", "Achromatopsia (no colour)"]])],
    async run(items, o) {
      const [f] = needFiles(items, "an image"), b = await loadBitmap(f.blob), { canvas, ctx } = makeCanvas(b.width, b.height);
      ctx.drawImage(b, 0, 0);
      const im = ctx.getImageData(0, 0, b.width, b.height), d = im.data;
      const M: Record<string, number[]> = { prot: [0.567, 0.433, 0, 0.558, 0.442, 0, 0, 0.242, 0.758], deut: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7], trit: [0.95, 0.05, 0, 0, 0.433, 0.567, 0, 0.475, 0.525], achro: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114] };
      const m = M[String(o.type)];
      for (let i = 0; i < d.length; i += 4) {
        const [r, g, bl] = [d[i], d[i + 1], d[i + 2]];
        d[i] = m[0] * r + m[1] * g + m[2] * bl;
        d[i + 1] = m[3] * r + m[4] * g + m[5] * bl;
        d[i + 2] = m[6] * r + m[7] * g + m[8] * bl;
      }
      ctx.putImageData(im, 0, 0);
      return [file(await canvasBlob(canvas), `${baseName(f.name)}-${o.type}.png`)];
    },
  },
  gen("fluid-type-generator", "Fluid Typography (CSS clamp)", "Font sizes that scale smoothly between mobile and desktop using clamp().", ["clamp", "fluid typography", "responsive font", "css clamp"], [{ key: "minF", label: "Min font", type: "number", default: 16, suffix: "px" }, { key: "maxF", label: "Max font", type: "number", default: 24, suffix: "px" }, { key: "minW", label: "Min viewport", type: "number", default: 360, suffix: "px" }, { key: "maxW", label: "Max viewport", type: "number", default: 1280, suffix: "px" }], (o) => {
    const [a, b, c, d] = [o.minF, o.maxF, o.minW, o.maxW].map(Number), slope = (b - a) / (d - c), inter = a - slope * c;
    return [text(`font-size: clamp(${a / 16}rem, ${nf(inter / 16, 4)}rem + ${nf(slope * 100, 4)}vw, ${b / 16}rem);`, { format: "code" })];
  }),
  gen("type-scale-generator", "Type Scale Generator", "Harmonious heading sizes (h1–h6) from a base size and ratio, as CSS.", ["type scale", "modular scale", "font sizes", "typography", "golden ratio"], [{ key: "base", label: "Base size", type: "number", default: 16, suffix: "px" }, sel("ratio", "Ratio", "1.25", [["1.125", "Major second 1.125"], ["1.2", "Minor third 1.2"], ["1.25", "Major third 1.25"], ["1.333", "Perfect fourth 1.333"], ["1.5", "Perfect fifth 1.5"], ["1.618", "Golden ratio 1.618"]])], (o) => {
    const b = Number(o.base), r = Number(o.ratio), names = ["small", "body", "h6", "h5", "h4", "h3", "h2", "h1"];
    const sizes = names.map((n, i) => [n, b * Math.pow(r, i - 1)] as const);
    return [text(`:root {\n${sizes.map(([n, s]) => `  --text-${n}: ${nf(s / 16, 3)}rem; /* ${nf(s, 1)}px */`).join("\n")}\n}`, { format: "code" })];
  }),
  textStats({ id: "aspect-ratio-calculator", name: "Aspect Ratio Calculator", category: "design", blurb: "Simplify a size to its ratio, or find the missing width/height (e.g. 16:9 at 1440 wide).", keywords: ["aspect ratio", "16:9", "resize proportionally", "ratio calculator"], sample: "1920x1080", placeholder: "1920x1080, or 16:9 1440", fn: (t) => {
    const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
    const m = t.match(/(\d+(?:\.\d+)?)\s*[x×:]\s*(\d+(?:\.\d+)?)(?:\s+(\d+(?:\.\d+)?))?/i);
    if (!m) throw new Error("Use 1920x1080 or 16:9 1440.");
    const [w, h] = [+m[1], +m[2]], k = g(Math.round(w), Math.round(h));
    const out = [{ label: "Ratio", value: `${Math.round(w) / k}:${Math.round(h) / k}` }, { label: "Decimal", value: nf(w / h, 4) }];
    if (m[3]) out.push({ label: `Width ${m[3]} →`, value: `height ${nf((+m[3] * h) / w, 2)}` }, { label: `Height ${m[3]} →`, value: `width ${nf((+m[3] * w) / h, 2)}` });
    for (const W of [640, 1080, 1280, 1920]) out.push({ label: `At ${W} wide`, value: `${W} × ${Math.round((W * h) / w)}` });
    return out;
  } }),
  textStats({ id: "px-to-rem", name: "PX ↔ REM / EM Converter", category: "design", blurb: "Convert pixel sizes to rem (and back) for any root font size.", keywords: ["px to rem", "rem to px", "em", "css units"], sample: "12 14 16 24 32 48", placeholder: "Values, e.g. 24 or 1.5rem", options: [{ key: "root", label: "Root font size", type: "number", default: 16, suffix: "px" }], fn: (t, o) => (t.match(/[\d.]+\s*(rem|em|px)?/gi) ?? []).map((v) => {
    const n = parseFloat(v), r = Number(o.root);
    return /r?em/i.test(v) ? { label: `${n}rem`, value: `${nf(n * r, 3)}px` } : { label: `${n}px`, value: `${nf(n / r, 4)}rem` };
  }) }),
  D("svg-optimizer", "SVG Optimizer", "Shrink SVG files: strip editor metadata, comments and extra precision.", ["optimize svg", "minify svg", "svgo", "compress svg"], (t, o) => {
    const p = Number(o.prec);
    const out = t
      .replace(/<\?xml[\s\S]*?\?>|<!--[\s\S]*?-->|<!DOCTYPE[\s\S]*?>/g, "")
      .replace(/<metadata[\s\S]*?<\/metadata>|<sodipodi:[\s\S]*?\/>|<title>[\s\S]*?<\/title>|<desc>[\s\S]*?<\/desc>/g, "")
      .replace(/\s(inkscape|sodipodi|xmlns:(inkscape|sodipodi|dc|cc|rdf)|data-name|id)="[^"]*"/g, "")
      .replace(/(\d+\.\d+)/g, (m) => String(Number(Number(m).toFixed(p))))
      .replace(/>\s+</g, "><")
      .replace(/\s{2,}/g, " ")
      .trim();
    return text(out, { format: "code", name: `${Math.round((1 - out.length / t.length) * 100)}% smaller` });
  }, { options: [{ key: "prec", label: "Decimal places", type: "number", min: 0, max: 5, default: 2 }], placeholder: "Paste SVG code (or drop an .svg file)…" }),
  D("svg-to-css", "SVG to CSS Data URI", "Use an SVG as a CSS background without a separate file (URL-encoded, smaller than Base64).", ["svg data uri", "svg css background", "inline svg", "url encode svg"], (t) => {
    const enc = t.trim().replace(/"/g, "'").replace(/\s+/g, " ").replace(/[\r\n%#{}<>]/g, (c) => encodeURIComponent(c));
    return `background-image: url("data:image/svg+xml,${enc}");`;
  }, { placeholder: "Paste SVG code…", sample: "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'><circle cx='5' cy='5' r='4' fill='#4f8a5b'/></svg>", format: "code" }),
  gen("placeholder-image", "Placeholder Image Generator", "Dummy images of any size with dimensions printed on them, for mock-ups.", ["placeholder image", "dummy image", "mockup", "placehold"], [{ key: "w", label: "Width", type: "number", min: 10, max: 4000, default: 1200, suffix: "px" }, { key: "h", label: "Height", type: "number", min: 10, max: 4000, default: 630, suffix: "px" }, txt("bg", "Background", "#e1ece2"), txt("fg", "Text colour", "#2f5a3a"), txt("label", "Label (blank = size)", "")], async (o) => {
    const w = Number(o.w), h = Number(o.h);
    return [await previewPng(w, h, (ctx) => {
      ctx.fillStyle = String(o.bg);
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = String(o.fg);
      ctx.font = `600 ${Math.max(10, Math.min(w, h) / 8)}px system-ui, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(o.label) || `${w} × ${h}`, w / 2, h / 2);
    }, `placeholder-${w}x${h}.png`)];
  }),
  gen("pattern-generator", "Background Pattern Generator", "Dots, grid, stripes and checks as pure CSS plus a tileable PNG.", ["css pattern", "background pattern", "dots", "stripes", "grid background"], [sel("p", "Pattern", "dots", ["dots", "grid", "stripes", "checks", "zigzag"]), { key: "s", label: "Size", type: "number", min: 4, max: 200, default: 24, suffix: "px" }, txt("fg", "Pattern colour", "#9fc0a5"), txt("bg", "Background", "#f2f4f0")], async (o) => {
    const s = Number(o.s), fg = String(o.fg), bg = String(o.bg);
    const css: Record<string, string> = {
      dots: `background-color: ${bg};\nbackground-image: radial-gradient(${fg} ${Math.max(1, s / 10)}px, transparent ${Math.max(1, s / 10)}px);\nbackground-size: ${s}px ${s}px;`,
      grid: `background-color: ${bg};\nbackground-image: linear-gradient(${fg} 1px, transparent 1px), linear-gradient(90deg, ${fg} 1px, transparent 1px);\nbackground-size: ${s}px ${s}px;`,
      stripes: `background: repeating-linear-gradient(45deg, ${bg}, ${bg} ${s / 2}px, ${fg} ${s / 2}px, ${fg} ${s}px);`,
      checks: `background-color: ${bg};\nbackground-image: conic-gradient(${fg} 25%, transparent 0 50%, ${fg} 0 75%, transparent 0);\nbackground-size: ${s}px ${s}px;`,
      zigzag: `background: linear-gradient(135deg, ${fg} 25%, transparent 25%) -${s / 2}px 0, linear-gradient(225deg, ${fg} 25%, transparent 25%) -${s / 2}px 0, linear-gradient(315deg, ${fg} 25%, transparent 25%), linear-gradient(45deg, ${fg} 25%, transparent 25%);\nbackground-size: ${s}px ${s}px;\nbackground-color: ${bg};`,
    };
    const tile = await previewPng(s * 8, s * 8, (ctx) => {
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, s * 8, s * 8);
      ctx.fillStyle = fg;
      ctx.strokeStyle = fg;
      for (let y = 0; y < 8; y++)
        for (let x = 0; x < 8; x++) {
          if (o.p === "dots") (ctx.beginPath(), ctx.arc(x * s + s / 2, y * s + s / 2, Math.max(1, s / 10), 0, 7), ctx.fill());
          else if (o.p === "grid") ctx.strokeRect(x * s + 0.5, y * s + 0.5, s, s);
          else if (o.p === "checks" && (x + y) % 2 === 0) ctx.fillRect(x * s, y * s, s, s);
        }
      if (o.p === "stripes" || o.p === "zigzag") {
        ctx.lineWidth = s / 2.8;
        for (let k = -8; k < 16; k++) (ctx.beginPath(), ctx.moveTo(k * s, 0), ctx.lineTo(k * s + s * 8, s * 8), ctx.stroke());
      }
    }, `pattern-${o.p}.png`);
    return [text(css[String(o.p)], { format: "code" }), tile];
  }),
  gen("wave-generator", "SVG Wave Generator", "Smooth wave dividers for website sections, as SVG.", ["svg wave", "wave divider", "section separator", "curve"], [{ key: "waves", label: "Waves", type: "range", min: 1, max: 8, default: 3 }, { key: "amp", label: "Height", type: "range", min: 10, max: 160, default: 60, suffix: "px" }, txt("fill", "Colour", "#4f8a5b"), tog("layers", "Layered", true)], (o) => {
    const W = 1440, H = 320, n = Number(o.waves), a = Number(o.amp);
    const path = (off: number, amp: number) => {
      let d = `M0 ${H / 2}`;
      for (let i = 0; i < n; i++) {
        const x0 = (W / n) * i, x1 = x0 + W / n;
        d += ` C ${x0 + W / n / 3} ${H / 2 - amp + off} ${x0 + (2 * W) / n / 3} ${H / 2 + amp + off} ${x1} ${H / 2 + off}`;
      }
      return d + ` L ${W} ${H} L 0 ${H} Z`;
    };
    const layers = o.layers ? [[0.3, 0, a * 1.2], [0.55, 30, a], [1, 60, a * 0.8]] : [[1, 0, a]];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${layers.map(([op, off, amp]) => `<path fill="${o.fill}" fill-opacity="${op}" d="${path(off, amp)}"/>`).join("")}</svg>`;
    return [text(svg, { format: "code" }), svgFile(svg, "wave.svg")];
  }),
  gen("blob-generator", "Blob Shape Generator", "Random organic blob shapes for backgrounds and avatars, as SVG.", ["blob", "organic shape", "svg blob", "random shape"], [{ key: "points", label: "Complexity", type: "range", min: 3, max: 12, default: 6 }, { key: "rand", label: "Randomness", type: "range", min: 0, max: 60, default: 30, suffix: "%" }, txt("fill", "Colour", "#9fc0a5")], (o) => {
    const n = Number(o.points), R = 200, c = 250, pts = Array.from({ length: n }, (_, i) => {
      const t = (i / n) * Math.PI * 2, r = R * (1 - Number(o.rand) / 100 + (Math.random() * Number(o.rand) * 2) / 100);
      return [c + r * Math.cos(t), c + r * Math.sin(t)];
    });
    let d = `M${pts[0][0].toFixed(1)},${pts[0][1].toFixed(1)}`;
    for (let i = 0; i < n; i++) {
      const p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      d += ` C${(p1[0] + (p2[0] - p0[0]) / 6).toFixed(1)},${(p1[1] + (p2[1] - p0[1]) / 6).toFixed(1)} ${(p2[0] - (p3[0] - p1[0]) / 6).toFixed(1)},${(p2[1] - (p3[1] - p1[1]) / 6).toFixed(1)} ${p2[0].toFixed(1)},${p2[1].toFixed(1)}`;
    }
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500"><path fill="${o.fill}" d="${d}Z"/></svg>`;
    return [text(svg, { format: "code" }), svgFile(svg, "blob.svg")];
  }),
  gen("text-icon-generator", "Letter / Emoji Icon Maker", "Make an app icon or avatar from initials or an emoji on a squircle background.", ["avatar", "initials icon", "emoji icon", "app icon", "letter logo", "favicon"], [txt("t", "Letters or emoji", "KV"), txt("bg", "Background", "#2f5a3a"), txt("fg", "Text colour", "#f1f6f1"), { key: "size", label: "Size", type: "number", min: 32, max: 2048, default: 512, suffix: "px" }, sel("shape", "Shape", "squircle", ["squircle", "circle", "square"])], async (o) => {
    const s = Number(o.size);
    return [await previewPng(s, s, (ctx) => {
      ctx.fillStyle = String(o.bg);
      if (o.shape === "circle") (ctx.beginPath(), ctx.arc(s / 2, s / 2, s / 2, 0, 7), ctx.fill());
      else if (o.shape === "square") ctx.fillRect(0, 0, s, s);
      else {
        ctx.beginPath();
        for (let i = 0; i < 96; i++) {
          const t = (i / 96) * Math.PI * 2, c = Math.cos(t), si = Math.sin(t);
          ctx.lineTo(s / 2 + (s / 2) * Math.sign(c) * Math.abs(c) ** 0.4, s / 2 + (s / 2) * Math.sign(si) * Math.abs(si) ** 0.4);
        }
        ctx.fill();
      }
      ctx.fillStyle = String(o.fg);
      ctx.font = `700 ${s * (String(o.t).length > 2 ? 0.32 : 0.42)}px system-ui, "Segoe UI Emoji", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(o.t), s / 2, s / 2 + s * 0.03);
    }, "icon.png")];
  }),
  gen("css-button-generator", "CSS Button Generator", "Good-looking buttons (solid, soft, outline, gradient) with hover states.", ["css button", "button style", "button generator", "ui button"], [txt("color", "Colour", "#4f8a5b"), sel("style", "Style", "solid", ["solid", "soft", "outline", "gradient"]), { key: "r", label: "Radius", type: "range", min: 0, max: 30, default: 12, suffix: "px" }], (o) => {
    const c = String(o.color), [h, s, l] = rgbToHsl(hexToRgb(c)), dark = hsl(h, s, l - 10), light = hsl(h, s, Math.min(96, l + 42));
    const fg = contrast(hexToRgb(c), [255, 255, 255]) > 3 ? "#fff" : "#111";
    const body: Record<string, string> = { solid: `background: ${c};\n  color: ${fg};\n  border: 0;`, soft: `background: ${light};\n  color: ${dark};\n  border: 0;`, outline: `background: transparent;\n  color: ${c};\n  border: 2px solid ${c};`, gradient: `background: linear-gradient(135deg, ${hsl(h + 20, s, l + 6)}, ${dark});\n  color: ${fg};\n  border: 0;` };
    return [palette([c, dark, light], `.btn {\n  ${body[String(o.style)]}\n  padding: 0.7rem 1.3rem;\n  border-radius: ${o.r}px;\n  corner-shape: squircle;\n  font-weight: 600;\n  cursor: pointer;\n  transition: transform 0.15s, filter 0.15s, box-shadow 0.15s;\n}\n.btn:hover { filter: brightness(1.06); box-shadow: 0 8px 20px -8px ${c}; }\n.btn:active { transform: scale(0.97); }`)];
  }),
  gen("gradient-text-generator", "Gradient Text CSS", "Colourful gradient headings with background-clip: text.", ["gradient text", "text gradient", "colorful heading", "css text effect"], [txt("a", "From", "#2f5a3a"), txt("b", "Via", "#4f8a5b"), txt("c", "To", "#c9d77a"), { key: "angle", label: "Angle", type: "range", min: 0, max: 360, default: 90, suffix: "°" }], (o) => [palette([String(o.a), String(o.b), String(o.c)], `.gradient-text {\n  background: linear-gradient(${o.angle}deg, ${o.a}, ${o.b}, ${o.c});\n  -webkit-background-clip: text;\n  background-clip: text;\n  color: transparent;\n}`)]),
  gen("css-triangle-generator", "CSS Triangle & Arrow", "Pure CSS triangles for tooltips and arrows, in any direction.", ["css triangle", "arrow css", "tooltip arrow", "caret"], [sel("dir", "Points", "down", ["up", "down", "left", "right"]), { key: "w", label: "Width", type: "number", default: 20, suffix: "px" }, { key: "h", label: "Height", type: "number", default: 12, suffix: "px" }, txt("c", "Colour", "#4f8a5b")], (o) => {
    const w = Number(o.w), h = Number(o.h), c = String(o.c);
    const m: Record<string, string> = { down: `border-left: ${w / 2}px solid transparent;\n  border-right: ${w / 2}px solid transparent;\n  border-top: ${h}px solid ${c};`, up: `border-left: ${w / 2}px solid transparent;\n  border-right: ${w / 2}px solid transparent;\n  border-bottom: ${h}px solid ${c};`, left: `border-top: ${w / 2}px solid transparent;\n  border-bottom: ${w / 2}px solid transparent;\n  border-right: ${h}px solid ${c};`, right: `border-top: ${w / 2}px solid transparent;\n  border-bottom: ${w / 2}px solid transparent;\n  border-left: ${h}px solid ${c};` };
    return [text(`.triangle {\n  width: 0;\n  height: 0;\n  ${m[String(o.dir)]}\n}`, { format: "code" })];
  }),
];
export { statsItem };
