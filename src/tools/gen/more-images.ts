// Image tools added in v4: colour effects, cut-outs, icons, sprites and stitching.
import { baseName, canvasBlob, checkAbort, file, loadBitmap, makeCanvas, needFiles, text, withExt } from "@/lib/helpers";
import type { Item, OptionField, Options, Tool } from "@/lib/types";
import { hexToRgb } from "./design";
import { sel, tog, txt } from "./factory";
import { draw, effect, encodeIco, gray, loadAny } from "./image";

const rng = (key: string, label: string, def: number, min: number, max: number, suffix?: string, step?: number): OptionField => ({ key, label, type: "range", default: def, min, max, suffix, step });
const col = (key: string, label: string, def: string): OptionField => ({ key, label, type: "color", default: def });
type C = CanvasRenderingContext2D;
/** Run a browser colour filter over the picture. */
const filt = (css: (o: Options, b: ImageBitmap) => string) => (ctx: C, b: ImageBitmap, o: Options) => {
  ctx.filter = css(o, b);
  ctx.drawImage(b, 0, 0);
};
/** 256-step lookup, so each colour level is worked out once. */
const lut = (f: (v: number) => number) => Uint8ClampedArray.from({ length: 256 }, (_, v) => f(v));
const each = (d: Uint8ClampedArray, t: Uint8ClampedArray) => {
  for (let i = 0; i < d.length; i += 4) (d[i] = t[d[i]]), (d[i + 1] = t[d[i + 1]]), (d[i + 2] = t[d[i + 2]]);
};

/** Colour-blindness matrices (Machado 2009, full strength), applied in linear light. */
const CVD: Record<string, number[]> = {
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.3039],
};
const LIN = Float32Array.from({ length: 256 }, (_, v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
const gam = (v: number) => 255 * (v <= 0 ? 0 : v >= 1 ? 1 : v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);
function cvd(d: Uint8ClampedArray, kind: string) {
  const m = CVD[kind];
  for (let i = 0; i < d.length; i += 4) {
    const r = LIN[d[i]], g = LIN[d[i + 1]], b = LIN[d[i + 2]];
    if (!m) d[i] = d[i + 1] = d[i + 2] = gam(0.2126 * r + 0.7152 * g + 0.0722 * b);
    else (d[i] = gam(m[0] * r + m[1] * g + m[2] * b)), (d[i + 1] = gam(m[3] * r + m[4] * g + m[5] * b)), (d[i + 2] = gam(m[6] * r + m[7] * g + m[8] * b));
  }
}

const fx: Tool[] = [
  draw("sepia-image", "Sepia Photo", "Warm old-photograph brown tones, as light or strong as you like.", ["sepia", "vintage photo", "old photo", "brown tone"], filt((o) => `sepia(${o.v}%) contrast(${100 + Number(o.c)}%)`), [rng("v", "Strength", 85, 10, 100, "%"), rng("c", "Contrast", 5, -30, 40)]),
  draw("invert-image", "Invert Colours", "Turn a photo into its negative, or a white document into a dark one.", ["invert image", "negative", "reverse colours", "film negative", "dark document"], filt((o) => `invert(${o.v}%)${o.hue ? " hue-rotate(180deg)" : ""}`), [rng("v", "Strength", 100, 0, 100, "%"), tog("hue", "Keep hues (dark mode look)", false)]),
  draw("blur-image", "Blur Image", "Soften a whole photo, or only the background around the middle.", ["blur photo", "gaussian blur", "soft focus", "background blur"], (ctx, b, o) => {
    const r = (Math.max(b.width, b.height) * Number(o.r)) / 1000, p = r * 2.5;
    ctx.filter = `blur(${r}px)`;
    ctx.drawImage(b, -p, -p, b.width + 2 * p, b.height + 2 * p);
    ctx.filter = "none";
    if (o.mode === "all") return;
    // Sharp copy with a soft-edged window in the middle.
    const s = makeCanvas(b.width, b.height), R = (Math.min(b.width, b.height) * Number(o.size)) / 100;
    s.ctx.drawImage(b, 0, 0);
    s.ctx.globalCompositeOperation = "destination-in";
    if (o.mode === "round") {
      const g = s.ctx.createRadialGradient(b.width / 2, b.height / 2, R * 0.6, b.width / 2, b.height / 2, R);
      g.addColorStop(0, "#000"), g.addColorStop(1, "transparent");
      s.ctx.fillStyle = g;
    } else {
      const g = s.ctx.createLinearGradient(0, b.height / 2 - R, 0, b.height / 2 + R);
      g.addColorStop(0, "transparent"), g.addColorStop(0.3, "#000"), g.addColorStop(0.7, "#000"), g.addColorStop(1, "transparent");
      s.ctx.fillStyle = g;
    }
    s.ctx.fillRect(0, 0, b.width, b.height);
    ctx.drawImage(s.canvas, 0, 0);
  }, [sel("mode", "Blur", "all", [["all", "Whole picture"], ["round", "Around the middle"], ["band", "Top and bottom (tilt-shift)"]]), rng("r", "Strength", 10, 1, 60), { ...rng("size", "Sharp area", 45, 15, 90, "%"), when: ["mode", "round", "band"] }]),
  draw("hue-shift-image", "Hue Shift", "Spin every colour round the wheel to recolour a photo or logo.", ["change hue", "recolor", "hue rotate", "change colour of image"], filt((o) => `hue-rotate(${o.h}deg) saturate(${o.s}%)`), [rng("h", "Hue", 90, -180, 180, "°"), rng("s", "Saturation", 100, 0, 250, "%")]),
  effect("gamma-image", "Gamma & Levels", "Lift dark photos or tame bright ones without washing out the colours.", ["gamma", "levels", "brighten dark photo", "black point", "white point"], (d, _w, _h, o) => {
    const lo = Number(o.lo), hi = Math.max(lo + 1, Number(o.hi)), g = 1 / Number(o.g);
    each(d, lut((v) => 255 * Math.max(0, Math.min(1, (v - lo) / (hi - lo))) ** g));
  }, [rng("g", "Gamma (brightness)", 1.4, 0.2, 4, "", 0.05), rng("lo", "Black point", 0, 0, 200), rng("hi", "White point", 255, 55, 255)]),
  effect("solarize-image", "Solarize", "Darkroom effect that flips the bright parts of a photo.", ["solarize", "sabattier", "photo effect"], (d, _w, _h, o) => each(d, lut((v) => (o.soft ? (v < 128 ? v * 2 : (255 - v) * 2) : v > Number(o.t) ? 255 - v : v))), [rng("t", "Flip above", 128, 0, 255), tog("soft", "Smooth version")]),
  effect("threshold-image", "Black & White Threshold", "Pure black and white for scans, stamps and laser cutting, with automatic shadow handling.", ["threshold", "binarize", "1 bit", "scan cleanup", "bitmap", "laser cut"], (d, w, h, o) => {
    const g = new Float32Array(w * h);
    for (let i = 0; i < g.length; i++) g[i] = gray(d, i * 4);
    let t = Number(o.t), sum: Float64Array | null = null;
    if (o.mode === "auto") {
      // Otsu: the level that best separates ink from paper.
      const hist = new Float64Array(256);
      for (const v of g) hist[Math.round(v)]++;
      const total = g.length, all = hist.reduce((a, c, i) => a + c * i, 0);
      let wb = 0, sb = 0, best = -1;
      for (let i = 0; i < 256; i++) {
        (wb += hist[i]), (sb += i * hist[i]);
        if (!wb || wb === total) continue;
        const v = wb * (total - wb) * (sb / wb - (all - sb) / (total - wb)) ** 2;
        if (v > best) (best = v), (t = i);
      }
    } else if (o.mode === "local") {
      sum = new Float64Array((w + 1) * (h + 1));
      for (let y = 0; y < h; y++) for (let x = 0, r = 0; x < w; x++) (r += g[y * w + x]), (sum[(y + 1) * (w + 1) + x + 1] = sum[y * (w + 1) + x + 1] + r);
    }
    const R = Math.max(6, Math.round(Math.max(w, h) / 40)), W = w + 1;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        let lim = t;
        if (sum) {
          const a = Math.max(0, x - R), b = Math.min(w, x + R + 1), c = Math.max(0, y - R), e = Math.min(h, y + R + 1);
          lim = ((sum[e * W + b] - sum[c * W + b] - sum[e * W + a] + sum[c * W + a]) / ((b - a) * (e - c))) * 0.88;
        }
        const i = (y * w + x) * 4, on = g[y * w + x] > lim !== !!o.inv;
        d[i] = d[i + 1] = d[i + 2] = on ? 255 : 0;
      }
  }, [sel("mode", "Method", "auto", [["auto", "Automatic"], ["local", "Uneven light (page photos)"], ["manual", "Manual level"]]), { ...rng("t", "Level", 128, 1, 254), when: ["mode", "manual"] }, tog("inv", "Swap black and white")]),
  effect("edge-detection", "Edge Detection", "Find the outlines in a picture. Good for tracing and computer-vision homework.", ["edges", "sobel", "outline image", "canny", "line art", "opencv"], (d, w, h, o) => {
    const g = new Float32Array(w * h), k = Number(o.k) / 50;
    for (let i = 0; i < g.length; i++) g[i] = gray(d, i * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const P = (a: number, b: number) => g[Math.min(h - 1, Math.max(0, y + b)) * w + Math.min(w - 1, Math.max(0, x + a))];
        const gx = P(1, -1) + 2 * P(1, 0) + P(1, 1) - P(-1, -1) - 2 * P(-1, 0) - P(-1, 1), gy = P(-1, 1) + 2 * P(0, 1) + P(1, 1) - P(-1, -1) - 2 * P(0, -1) - P(1, -1);
        let v = Math.min(255, Math.hypot(gx, gy) * k);
        if (v < Number(o.cut)) v = 0;
        const i = (y * w + x) * 4;
        if (o.look === "colour") {
          const a = ((Math.atan2(gy, gx) / Math.PI + 1) * 180) / 60, c = v, z = c * (1 - Math.abs((a % 2) - 1)), q = [[c, z, 0], [z, c, 0], [0, c, z], [0, z, c], [z, 0, c], [c, 0, z]][Math.min(5, Math.floor(a))];
          (d[i] = q[0]), (d[i + 1] = q[1]), (d[i + 2] = q[2]);
        } else d[i] = d[i + 1] = d[i + 2] = o.look === "paper" ? 255 - v : v;
      }
  }, [sel("look", "Look", "paper", [["paper", "Dark lines on white"], ["night", "White lines on black"], ["colour", "Coloured by direction"]]), rng("k", "Strength", 40, 5, 150), rng("cut", "Ignore faint lines", 30, 0, 150)]),
  draw("halftone-image", "Halftone Dots", "Comic-book and newspaper dots, in one colour or print colours.", ["halftone", "comic effect", "pop art", "newspaper print", "dots"], (_c, b, o) => {
    const k = Math.min(3, 4000 / Math.max(b.width, b.height)) >= 2 && Math.max(b.width, b.height) < 1400 ? 2 : 1, W = b.width * k, H = b.height * k;
    const src = makeCanvas(W, H), { canvas, ctx } = makeCanvas(W, H);
    src.ctx.filter = `blur(${Math.max(0.5, Math.max(W, H) / 1200)}px)`;
    src.ctx.drawImage(b, 0, 0, W, H);
    const px = src.ctx.getImageData(0, 0, W, H).data, s = Math.max(3, (Math.max(W, H) * Number(o.s)) / 1000);
    ctx.fillStyle = o.mode === "cmyk" ? "#fff" : String(o.bg);
    ctx.fillRect(0, 0, W, H);
    const layer = (deg: number, colour: string, ink: (r: number, g: number, b: number) => number) => {
      const a = (deg * Math.PI) / 180, c = Math.cos(a), n = Math.sin(a), R = Math.hypot(W, H) / 2;
      ctx.fillStyle = colour;
      ctx.beginPath();
      for (let v = -R; v < R; v += s)
        for (let u = -R; u < R; u += s) {
          const x = W / 2 + u * c - v * n, y = H / 2 + u * n + v * c;
          if (x < -s || y < -s || x > W + s || y > H + s) continue;
          const i = (Math.min(H - 1, Math.max(0, Math.round(y))) * W + Math.min(W - 1, Math.max(0, Math.round(x)))) * 4;
          const k0 = Math.max(0, Math.min(1, ink(px[i] / 255, px[i + 1] / 255, px[i + 2] / 255))), r = s * (k0 < 0.7 ? Math.sqrt(k0 / Math.PI) : 0.472 + (k0 - 0.7) * 0.83); // dot area matches the shade
          if (r > 0.3) ctx.moveTo(x + r, y), ctx.arc(x, y, r, 0, 7);
        }
      ctx.fill();
    };
    if (o.mode === "cmyk") {
      ctx.globalCompositeOperation = "multiply";
      const K = (r: number, g: number, b2: number) => 1 - Math.max(r, g, b2), z = (v: number, q: number) => (q >= 1 ? 0 : (1 - v - q) / (1 - q));
      layer(15, "#00aeef", (r, g, l) => z(r, K(r, g, l)));
      layer(75, "#ec008c", (r, g, l) => z(g, K(r, g, l)));
      layer(0, "#fff200", (r, g, l) => z(l, K(r, g, l)));
      layer(45, "#1c1c1c", (r, g, l) => K(r, g, l) ** 1.3);
    } else layer(45, String(o.ink), (r, g, l) => 1 - (0.299 * r + 0.587 * g + 0.114 * l));
    return canvas;
  }, [sel("mode", "Style", "ink", [["ink", "One colour"], ["cmyk", "Print colours (CMYK)"]]), rng("s", "Dot size", 10, 4, 40), { ...col("ink", "Dot colour", "#16342a"), when: ["mode", "ink"] }, { ...col("bg", "Paper colour", "#f6f1e3"), when: ["mode", "ink"] }]),
  effect("colorize-image", "Tint with a Colour", "Wash a photo or icon in one brand colour, keeping light and shade.", ["colorize", "tint", "single colour", "monochrome colour", "recolour icon"], (d, _w, _h, o) => {
    const [r, g, b] = hexToRgb(String(o.c)), k = Number(o.k) / 100, base = 0.299 * r + 0.587 * g + 0.114 * b;
    const ramp = [r, g, b].map((c) => lut((v) => (o.flat ? c : v < base ? (c * v) / Math.max(1, base) : c + ((255 - c) * (v - base)) / Math.max(1, 255 - base))));
    for (let i = 0; i < d.length; i += 4) {
      const v = Math.round(gray(d, i));
      for (let j = 0; j < 3; j++) d[i + j] += (ramp[j][v] - d[i + j]) * k;
    }
  }, [col("c", "Colour", "#2f7d4f"), rng("k", "Strength", 100, 10, 100, "%"), tog("flat", "Flat fill (for icons)")]),
  effect("film-grain", "Film Grain", "Add natural-looking grain, like a photo shot on film.", ["film grain", "add noise", "analog", "grainy photo"], (d, w, h, o) => {
    const a = Number(o.a) * 0.9, s = Math.max(1, Math.round((Number(o.s) * Math.max(w, h)) / 1600)), gw = Math.ceil(w / s) + 1, n = new Float32Array(gw * (Math.ceil(h / s) + 1));
    for (let i = 0; i < n.length; i++) n[i] = Math.random() + Math.random() + Math.random() - 1.5;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4, L = gray(d, i) / 255, k = n[Math.floor(y / s) * gw + Math.floor(x / s)] * a * (0.35 + 2.6 * L * (1 - L)); // strongest in the mid-tones, as on film
        if (o.colour) for (let j = 0; j < 3; j++) d[i + j] += k + (Math.random() - 0.5) * a * 0.5;
        else (d[i] += k), (d[i + 1] += k), (d[i + 2] += k);
      }
  }, [rng("a", "Amount", 30, 5, 100), rng("s", "Grain size", 1, 1, 6), tog("colour", "Coloured grain")]),
];

const colourBlind: Tool = {
  id: "image-color-blindness", name: "Colour-Blind View of a Picture", category: "images", also: ["design"], live: true,
  blurb: "See your picture, chart or screen the way colour-blind people do.",
  keywords: ["color blind", "deuteranopia", "protanopia", "tritanopia", "accessibility", "simulate colour blindness"],
  input: { kind: "files", accept: "image/*", label: "A picture, chart or screenshot" }, output: "image",
  options: [sel("kind", "Show", "all", [["all", "All types side by side"], ["deutan", "Green-blind (deuteranopia)"], ["protan", "Red-blind (protanopia)"], ["tritan", "Blue-blind (tritanopia)"], ["mono", "No colour at all"]])],
  async run(items, o) {
    const f = needFiles(items, "a picture")[0], b = await loadBitmap(f.blob);
    const one = (k: string, w: number, h: number) => {
      const c = makeCanvas(w, h);
      c.ctx.drawImage(b, 0, 0, w, h);
      if (k !== "normal") { const im = c.ctx.getImageData(0, 0, c.canvas.width, c.canvas.height); cvd(im.data, k); c.ctx.putImageData(im, 0, 0); }
      return c.canvas;
    };
    if (o.kind !== "all") return [file(await canvasBlob(one(String(o.kind), b.width, b.height)), `${baseName(f.name)}-${o.kind}.png`)];
    const w = Math.min(760, b.width), h = Math.round((b.height * w) / b.width), g = 16, bar = 40, out = makeCanvas(w * 2 + g * 3, (h + bar) * 2 + g * 2);
    out.ctx.fillStyle = "#fff";
    out.ctx.fillRect(0, 0, out.canvas.width, out.canvas.height);
    [["normal", "Full colour vision"], ["deutan", "Green-blind (6 in 100 men)"], ["protan", "Red-blind (2 in 100 men)"], ["tritan", "Blue-blind (rare)"]].forEach(([k, n], i) => {
      const x = g + (i % 2) * (w + g), y = g + Math.floor(i / 2) * (h + bar);
      out.ctx.drawImage(one(k, w, h), x, y);
      out.ctx.fillStyle = "#1d2521";
      out.ctx.font = `600 ${Math.max(11, Math.min(17, w / 24))}px ${getComputedStyle(document.body).fontFamily}`;
      out.ctx.fillText(n, x, y + h + 24);
    });
    return [file(await canvasBlob(out.canvas), `${baseName(f.name)}-colour-blind.png`)];
  },
};

const heic = (to: "jpg" | "png"): Tool => ({
  id: `heic-to-${to}`, name: `HEIC to ${to.toUpperCase()}`, category: "images",
  blurb: to === "jpg" ? "Open iPhone photos anywhere. Convert as many as you like at full size." : "iPhone photos to PNG with nothing lost.",
  keywords: ["heic", "heif", "iphone photo", `heic to ${to}`, "convert heic"],
  input: { kind: "files", accept: ".heic,.heif,image/heic,image/heif", multiple: true, label: "HEIC photos" }, output: "image", works: "HEIC",
  options: to === "jpg" ? [rng("q", "Quality", 92, 40, 100, "%")] : [],
  async run(items, o, ctx) {
    const out: Item[] = [], list = needFiles(items, "a HEIC photo");
    for (const [i, f] of list.entries()) {
      checkAbort(ctx.signal);
      ctx.progress(i / list.length, `Photo ${i + 1} of ${list.length}`);
      const b = await loadBitmap(f.blob), c = makeCanvas(b.width, b.height);
      c.ctx.drawImage(b, 0, 0);
      out.push(file(await canvasBlob(c.canvas, to === "jpg" ? "image/jpeg" : "image/png", Number(o.q ?? 92) / 100), withExt(f.name, to)));
    }
    return out;
  },
});

const cutouts: Tool[] = [
  {
    id: "signature-extractor", name: "Signature Extractor", category: "images", also: ["business", "pdf"], live: true,
    blurb: "Photograph a signature on paper and get clean ink on a transparent background.",
    keywords: ["signature", "extract signature", "transparent signature", "sign png", "remove paper"],
    input: { kind: "files", accept: "image/*", label: "Photo of a signature", camera: true }, output: "image",
    options: [sel("ink", "Ink", "keep", [["keep", "Keep the pen colour"], ["#101418", "Black"], ["#1b3f94", "Blue"]]), rng("s", "Remove more paper", 50, 0, 100), rng("b", "Make it bolder", 0, 0, 4)],
    async run(items, o) {
      const f = needFiles(items, "a photo of a signature")[0], b = await loadBitmap(f.blob), k = Math.min(1, 2400 / Math.max(b.width, b.height));
      const { canvas, ctx } = makeCanvas(b.width * k, b.height * k), w = canvas.width, h = canvas.height;
      ctx.drawImage(b, 0, 0, w, h);
      // The paper's own brightness, read from a heavily blurred copy with the ink filled in.
      const sw = Math.max(1, Math.round(w / 24)), sh = Math.max(1, Math.round(h / 24)), small = makeCanvas(sw, sh);
      const im = ctx.getImageData(0, 0, w, h), d = im.data, paper = small.ctx.createImageData(sw, sh);
      for (let y = 0; y < sh; y++)
        for (let x = 0; x < sw; x++) {
          const v: number[] = [];
          for (let j = 0; j < 24; j += 3) for (let i = 0; i < 24; i += 3) { const p = (Math.min(h - 1, y * 24 + j) * w + Math.min(w - 1, x * 24 + i)) * 4; v.push(gray(d, p)); }
          v.sort((a, c) => a - c);
          const i = (y * sw + x) * 4;
          paper.data[i] = paper.data[i + 1] = paper.data[i + 2] = v[Math.floor(v.length * 0.88)];
          paper.data[i + 3] = 255;
        }
      small.ctx.putImageData(paper, 0, 0);
      const big = makeCanvas(w, h);
      big.ctx.filter = `blur(${Math.round(w / 60)}px)`;
      big.ctx.drawImage(small.canvas, -w * 0.03, -h * 0.03, w * 1.06, h * 1.06);
      const p = big.ctx.getImageData(0, 0, w, h).data, lo = 0.04 + Number(o.s) / 420, hi = lo + 0.2, ink = o.ink === "keep" ? null : hexToRgb(String(o.ink));
      let x0 = w, y0 = h, x1 = 0, y1 = 0;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const i = (y * w + x) * 4, dark = 1 - gray(d, i) / Math.max(30, gray(p, i)), a = Math.max(0, Math.min(1, (dark - lo) / (hi - lo)));
          if (ink) [d[i], d[i + 1], d[i + 2]] = ink;
          else for (let j = 0; j < 3; j++) d[i + j] = d[i + j] * 0.72;
          d[i + 3] = a * 255;
          if (a > 0.5) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
        }
      if (x1 <= x0) throw new Error("No ink was found. Try a darker pen, or lower “Remove more paper”.");
      ctx.putImageData(im, 0, 0);
      const m = Math.round(Math.max(x1 - x0, y1 - y0) * 0.04) + 4, out = makeCanvas(x1 - x0 + 2 * m, y1 - y0 + 2 * m), r = Number(o.b) * Math.max(0.5, w / 1600);
      for (const [dx, dy] of r ? [[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]] : [[0, 0]]) out.ctx.drawImage(canvas, m - x0 + dx, m - y0 + dy);
      return [file(await canvasBlob(out.canvas), `${baseName(f.name)}-signature.png`)];
    },
  },
  {
    id: "green-screen-remover", name: "Green Screen Remover", category: "images", also: ["video"], live: true,
    blurb: "Take out a green, blue or any plain backdrop and leave clean, natural edges.",
    keywords: ["green screen", "chroma key", "blue screen", "remove green background", "keying"],
    input: { kind: "files", accept: "image/*", multiple: true, label: "Pictures with a plain backdrop" }, output: "image",
    options: [sel("key", "Backdrop", "auto", [["auto", "Find it for me"], ["#00b140", "Green"], ["#0047bb", "Blue"], ["custom", "Another colour"]]), { ...col("c", "Backdrop colour", "#00b140"), when: ["key", "custom"] }, rng("t", "Remove", 40, 5, 100), rng("s", "Soft edge", 25, 1, 80), sel("bg", "Put behind", "none", [["none", "Nothing (transparent)"], ["#ffffff", "White"], ["#111827", "Black"], ["#dbe9d8", "Light green"]])],
    async run(items, o) {
      const out: Item[] = [];
      for (const f of needFiles(items, "a picture")) {
        const b = await loadBitmap(f.blob), { canvas, ctx } = makeCanvas(b.width, b.height), w = b.width, h = b.height;
        ctx.drawImage(b, 0, 0);
        const im = ctx.getImageData(0, 0, w, h), d = im.data;
        let key = hexToRgb(o.key === "custom" ? String(o.c) : o.key === "auto" ? "#00b140" : String(o.key));
        if (o.key === "auto") {
          const bins = new Map<number, number[]>(); // most common colour along the top and side edges
          const add = (x: number, y: number) => { const i = (y * w + x) * 4, q = ((d[i] >> 4) << 8) | ((d[i + 1] >> 4) << 4) | (d[i + 2] >> 4), v = bins.get(q) ?? [0, 0, 0, 0]; (v[0] += d[i]), (v[1] += d[i + 1]), (v[2] += d[i + 2]), v[3]++, bins.set(q, v); };
          for (let x = 0; x < w; x += 2) add(x, 1);
          for (let y = 0; y < h * 0.7; y += 2) add(1, y), add(w - 2, y);
          const m = [...bins.values()].sort((a, c) => c[3] - a[3])[0];
          key = [m[0] / m[3], m[1] / m[3], m[2] / m[3]];
        }
        const uv = (r: number, g: number, l: number): [number, number] => [-0.169 * r - 0.331 * g + 0.5 * l, 0.5 * r - 0.419 * g - 0.081 * l], [ku, kv] = uv(...key);
        const plain = Math.hypot(ku, kv) < 14, ky = 0.299 * key[0] + 0.587 * key[1] + 0.114 * key[2];
        const main = key.indexOf(Math.max(...key)), t0 = Number(o.t) * 0.9, t1 = t0 + Number(o.s);
        for (let i = 0; i < d.length; i += 4) {
          const [u, v] = uv(d[i], d[i + 1], d[i + 2]), dist = plain ? Math.hypot(u - ku, v - kv) * 2 + Math.abs(gray(d, i) - ky) : Math.hypot(u - ku, v - kv);
          const a = Math.max(0, Math.min(1, (dist - t0) / (t1 - t0)));
          d[i + 3] *= a;
          if (!plain && a > 0) { const other = Math.max(d[i + ((main + 1) % 3)], d[i + ((main + 2) % 3)]); if (d[i + main] > other) d[i + main] = other + (d[i + main] - other) * Math.min(1, Math.max(0, (dist - t1) / 60)) * 0.6; } // take the backdrop's glow off the edges
        }
        ctx.putImageData(im, 0, 0);
        if (o.bg !== "none") (ctx.globalCompositeOperation = "destination-over"), (ctx.fillStyle = String(o.bg)), ctx.fillRect(0, 0, w, h);
        out.push(file(await canvasBlob(canvas), `${baseName(f.name)}-cutout.png`));
      }
      return out;
    },
  },
];

/* ---------- icons ---------- */
const EMOJI = /\p{Extended_Pictographic}/u;
function letterIcon(o: Options, s: number): HTMLCanvasElement {
  const { canvas, ctx } = makeCanvas(s, s), t = String(o.text || "K").slice(0, 4), r = o.shape === "circle" ? s / 2 : o.shape === "square" ? 0 : s * 0.23;
  if (o.shape !== "none") {
    ctx.beginPath();
    ctx.roundRect(0, 0, s, s, r);
    const g = ctx.createLinearGradient(0, 0, s, s);
    g.addColorStop(0, String(o.bg)), g.addColorStop(1, o.two ? String(o.bg2) : String(o.bg));
    ctx.fillStyle = g;
    ctx.fill();
  }
  ctx.fillStyle = String(o.fg);
  const emo = EMOJI.test(t), fam = o.font === "mono" ? "ui-monospace, monospace" : o.font === "serif" ? "Georgia, serif" : getComputedStyle(document.body).fontFamily;
  let px = s * (emo ? 0.7 : 0.72);
  const set = () => (ctx.font = `700 ${px}px ${fam}, "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji"`);
  set();
  px *= Math.min(1, (s * (o.shape === "none" ? 0.98 : 0.78)) / ctx.measureText(t).width);
  set();
  const m = ctx.measureText(t);
  ctx.textAlign = "left";
  ctx.fillText(t, (s - (m.actualBoundingBoxRight + m.actualBoundingBoxLeft)) / 2 + m.actualBoundingBoxLeft, (s + m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2);
  return canvas;
}
const LETTER: OptionField[] = [txt("text", "Letters or emoji", "K", "K, Ab or 🌿"), sel("shape", "Shape", "round", [["round", "Soft square"], ["circle", "Circle"], ["square", "Square"], ["none", "No background"]]), sel("font", "Font", "sans", [["sans", "Clean"], ["serif", "Classic"], ["mono", "Code"]]), col("bg", "Background", "#2f7d4f"), tog("two", "Blend into a second colour"), { ...col("bg2", "Second colour", "#8fbf5a"), when: ["two", "true"] }, col("fg", "Letter colour", "#ffffff")];
const HTML_ICONS = `<link rel="icon" href="/favicon.ico" sizes="any">\n<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png">\n<link rel="apple-touch-icon" href="/apple-touch-icon.png">\n<link rel="manifest" href="/site.webmanifest">`;
const icons: Tool[] = [
  {
    id: "text-favicon", name: "Letter or Emoji Favicon", category: "images", also: ["design", "developer"], live: true,
    blurb: "Type a letter or emoji and get a favicon in every size a website needs.",
    keywords: ["favicon", "emoji favicon", "letter icon", "website icon", "ico"],
    input: { kind: "none" }, output: "image", options: LETTER,
    async run(_, o) {
      const png = (s: number) => canvasBlob(letterIcon(o, s));
      const name = "Website";
      return [file(await png(512), "icon-512.png"), file(await encodeIco(letterIcon(o, 512), [16, 32, 48]), "favicon.ico"), file(await png(32), "favicon-32.png"), file(await png(180), "apple-touch-icon.png"), file(await png(192), "icon-192.png"), file(new Blob([JSON.stringify({ name, icons: [192, 512].map((s) => ({ src: `/icon-${s}.png`, sizes: `${s}x${s}`, type: "image/png" })), theme_color: o.bg, background_color: "#ffffff", display: "standalone" }, null, 2)], { type: "application/manifest+json" }), "site.webmanifest"), text(HTML_ICONS, { format: "code", name: "head.html" })];
    },
  },
  {
    id: "app-icon-generator", name: "App Icon Generator", category: "images", also: ["design", "developer"],
    blurb: "One picture into every icon size for iPhone, Android, web and Windows, in ready-named folders.",
    keywords: ["app icon", "ios icon", "android icon", "launcher icon", "mipmap", "play store icon", "app store icon", "pwa icon"],
    input: { kind: "files", accept: "image/*", label: "A square picture, 1024 px or larger" }, output: "files",
    options: [tog("ios", "iPhone and iPad", true), tog("android", "Android", true), tog("web", "Web and PWA", true), tog("win", "Windows", false), rng("pad", "Space around the picture", 0, 0, 30, "%"), sel("bg", "Behind transparency", "#ffffff", [["#ffffff", "White"], ["#111827", "Black"], ["#2f7d4f", "Green"], ["none", "Keep transparent where allowed"]])],
    async run(items, o, ctx) {
      const f = needFiles(items, "a picture")[0], b = await loadAny(f), bw = "naturalWidth" in b ? b.naturalWidth || b.width : b.width, bh = "naturalHeight" in b ? b.naturalHeight || b.height : b.height;
      const make = async (s: number, solid: boolean, pad = Number(o.pad) / 100, round = 0) => {
        const { canvas, ctx: c } = makeCanvas(s, s), k = (s * (1 - 2 * pad)) / Math.min(bw, bh);
        if (round) c.beginPath(), c.roundRect(0, 0, s, s, round * s), c.clip();
        if (solid || o.bg !== "none") (c.fillStyle = o.bg === "none" ? "#ffffff" : String(o.bg)), c.fillRect(0, 0, s, s);
        const kk = pad ? (s * (1 - 2 * pad)) / Math.max(bw, bh) : k;
        c.drawImage(b, (s - bw * kk) / 2, (s - bh * kk) / 2, bw * kk, bh * kk);
        return new Uint8Array(await (await canvasBlob(canvas)).arrayBuffer());
      };
      const z: Record<string, Uint8Array> = {}, enc = (s: string) => new TextEncoder().encode(s);
      if (o.ios) {
        ctx.progress(0.1, "iPhone icons");
        const list: [number, number, string][] = [[20, 2, "iphone"], [20, 3, "iphone"], [29, 2, "iphone"], [29, 3, "iphone"], [40, 2, "iphone"], [40, 3, "iphone"], [60, 2, "iphone"], [60, 3, "iphone"], [20, 1, "ipad"], [29, 1, "ipad"], [40, 1, "ipad"], [76, 1, "ipad"], [76, 2, "ipad"], [83.5, 2, "ipad"], [1024, 1, "ios-marketing"]];
        for (const [s, k] of list) z[`ios/AppIcon.appiconset/icon-${s}@${k}x.png`] ??= await make(Math.round(s * k), true);
        z["ios/AppIcon.appiconset/Contents.json"] = enc(JSON.stringify({ images: list.map(([s, k, idiom]) => ({ size: `${s}x${s}`, idiom, filename: `icon-${s}@${k}x.png`, scale: `${k}x` })), info: { version: 1, author: "kitnuvo" } }, null, 2));
      }
      if (o.android) {
        ctx.progress(0.45, "Android icons");
        for (const [n, s] of [["mdpi", 48], ["hdpi", 72], ["xhdpi", 96], ["xxhdpi", 144], ["xxxhdpi", 192]] as const) {
          z[`android/res/mipmap-${n}/ic_launcher.png`] = await make(s, false, undefined, 0.2);
          z[`android/res/mipmap-${n}/ic_launcher_round.png`] = await make(s, false, undefined, 0.5);
          z[`android/res/mipmap-${n}/ic_launcher_foreground.png`] = await make(s * 2.25, false, 0.22);
        }
        z["android/play-store-512.png"] = await make(512, true);
      }
      if (o.web) {
        ctx.progress(0.75, "Web icons");
        for (const s of [16, 32, 192, 512]) z[`web/${s < 100 ? "favicon" : "icon"}-${s}.png`] = await make(s, false);
        z["web/apple-touch-icon.png"] = await make(180, true);
        z["web/icon-maskable-512.png"] = await make(512, true, 0.12);
        z["web/favicon.ico"] = new Uint8Array(await (await encodeIco(await createImageBitmap(new Blob([(await make(256, false)) as BlobPart], { type: "image/png" })), [16, 32, 48])).arrayBuffer());
        z["web/head.html"] = enc(HTML_ICONS);
        z["web/site.webmanifest"] = enc(JSON.stringify({ name: "My app", icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }, { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" }], display: "standalone" }, null, 2));
      }
      if (o.win) for (const [n, s] of [["Square44x44Logo", 44], ["Square71x71Logo", 71], ["Square150x150Logo", 150], ["Square310x310Logo", 310], ["StoreLogo", 50]] as const) z[`windows/${n}.png`] = await make(s, false);
      if (!Object.keys(z).length) throw new Error("Turn on at least one platform.");
      const { zipSync } = await import("fflate"), n = Object.keys(z).length;
      return [file(new Blob([(await make(512, false, undefined, 0.22)) as BlobPart], { type: "image/png" }), "preview.png"), file(new Blob([zipSync(z) as BlobPart], { type: "application/zip" }), `${baseName(f.name)}-icons.zip`), text(`${n} files are in the zip:\n\n${Object.keys(z).join("\n")}${Math.min(bw, bh) < 1024 ? `\n\nYour picture is ${bw} × ${bh}. Use 1024 px or larger for a sharp store icon.` : ""}`)];
    },
  },
  {
    id: "sprite-sheet-generator", name: "Sprite Sheet Maker", category: "images", also: ["design", "developer"], live: true,
    blurb: "Pack many small pictures into one sheet, with the CSS and JSON positions written for you.",
    keywords: ["sprite sheet", "css sprites", "texture atlas", "game sprites", "pack images"],
    input: { kind: "files", accept: "image/*", multiple: true, label: "Icons or animation frames" }, output: "image",
    options: [sel("lay", "Arrange", "pack", [["pack", "Pack tightly"], ["grid", "Even grid"], ["row", "One row"], ["col", "One column"]]), { key: "gap", label: "Gap", type: "number", default: 4, min: 0, max: 200, suffix: "px" }, { key: "size", label: "Fit each into (0 keeps size)", type: "number", default: 0, min: 0, max: 2048, suffix: "px" }],
    async run(items, o) {
      const list = [];
      for (const f of needFiles(items, "some pictures")) {
        const b = await loadAny(f), w = "naturalWidth" in b ? b.naturalWidth : b.width, h = "naturalHeight" in b ? b.naturalHeight : b.height, k = Number(o.size) ? Number(o.size) / Math.max(w, h) : 1;
        list.push({ n: baseName(f.name).toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "icon", b, w: Math.round(w * k), h: Math.round(h * k), x: 0, y: 0 });
      }
      const seen = new Map<string, number>();
      for (const s of list) { const c = (seen.get(s.n) ?? 0) + 1; seen.set(s.n, c); if (c > 1) s.n += `-${c}`; }
      const g = Number(o.gap), cw = Math.max(...list.map((s) => s.w)), ch = Math.max(...list.map((s) => s.h));
      if (o.lay === "pack") {
        const max = Math.max(cw, Math.ceil(Math.sqrt(list.reduce((a, s) => a + (s.w + g) * (s.h + g), 0)) * 1.12));
        let x = 0, y = 0, row = 0;
        for (const s of [...list].sort((a, b2) => b2.h - a.h || b2.w - a.w)) {
          if (x && x + s.w > max) (y += row + g), (x = 0), (row = 0);
          (s.x = x), (s.y = y), (x += s.w + g), (row = Math.max(row, s.h));
        }
      } else {
        const n = o.lay === "row" ? list.length : o.lay === "col" ? 1 : Math.ceil(Math.sqrt(list.length));
        list.forEach((s, i) => ((s.x = (i % n) * (cw + g) + (cw - s.w) / 2), (s.y = Math.floor(i / n) * (ch + g) + (ch - s.h) / 2)));
      }
      list.forEach((s) => ((s.x = Math.round(s.x)), (s.y = Math.round(s.y))));
      const W = Math.max(...list.map((s) => s.x + s.w)), H = Math.max(...list.map((s) => s.y + s.h)), { canvas, ctx } = makeCanvas(W, H);
      for (const s of list) ctx.drawImage(s.b, s.x, s.y, s.w, s.h);
      const css = `.sprite { background: url("sprite.png") no-repeat; display: inline-block; }\n` + list.map((s) => `.sprite-${s.n} { width: ${s.w}px; height: ${s.h}px; background-position: ${s.x ? -s.x + "px" : 0} ${s.y ? -s.y + "px" : 0}; }`).join("\n");
      return [file(await canvasBlob(canvas), "sprite.png"), text(css, { format: "code", name: "sprite.css" }), text(JSON.stringify({ frames: Object.fromEntries(list.map((s) => [s.n, { x: s.x, y: s.y, w: s.w, h: s.h }])), meta: { image: "sprite.png", size: { w: W, h: H } } }, null, 2), { format: "json", name: "sprite.json" })];
    },
  },
  {
    id: "batch-crop-ratio", name: "Batch Crop to a Shape", category: "images",
    blurb: "Crop every photo to the same shape, 1:1, 4:5, 16:9 or your own, in one go.",
    keywords: ["bulk crop", "crop ratio", "aspect ratio crop", "crop many photos", "square crop"],
    input: { kind: "files", accept: "image/*", multiple: true, label: "Photos" }, output: "image",
    options: [sel("r", "Shape", "1:1", ["1:1", "4:5", "3:4", "2:3", "4:3", "3:2", "16:9", "9:16", ["own", "My own"]]), { ...txt("own", "Your shape", "21:9", "21:9"), when: ["r", "own"] }, sel("pos", "Keep", "smart", [["smart", "The busiest part"], ["mid", "Middle"], ["start", "Top or left"], ["end", "Bottom or right"]])],
    async run(items, o, ctx) {
      const out: Item[] = [], list = needFiles(items, "a photo"), m = String(o.r === "own" ? o.own : o.r).match(/([\d.]+)\s*[:x/]\s*([\d.]+)/);
      if (!m || !+m[1] || !+m[2]) throw new Error("Write the shape like 21:9.");
      const r = +m[1] / +m[2];
      for (const [n, f] of list.entries()) {
        checkAbort(ctx.signal);
        ctx.progress(n / list.length, `Photo ${n + 1} of ${list.length}`);
        const b = await loadBitmap(f.blob), w = Math.min(b.width, b.height * r), h = w / r, wide = b.width - w > b.height - h;
        let p = o.pos === "start" ? 0 : o.pos === "end" ? 1 : 0.5;
        if (o.pos === "smart") p = busiest(b, wide, wide ? w / b.width : h / b.height);
        const { canvas, ctx: c } = makeCanvas(w, h);
        c.drawImage(b, -(b.width - w) * (wide ? p : 0.5), -(b.height - h) * (wide ? 0.5 : p));
        const png = /png|webp|gif/.test(f.blob.type);
        out.push(file(await canvasBlob(canvas, png ? "image/png" : "image/jpeg", 0.93), `${baseName(f.name)}-${m[1]}x${m[2]}.${png ? "png" : "jpg"}`));
      }
      return out;
    },
  },
  {
    id: "stitch-screenshots", name: "Stitch Screenshots", category: "images",
    blurb: "Join scrolling screenshots into one long picture. Overlapping parts are found and removed.",
    keywords: ["stitch", "long screenshot", "scrolling screenshot", "join screenshots", "merge chat screenshots"],
    input: { kind: "files", accept: "image/*", multiple: true, label: "Screenshots, in order from top to bottom" }, output: "image",
    options: [tog("auto", "Find overlaps", true), rng("head", "Cut from the top of each (status bar)", 0, 0, 25, "%"), rng("foot", "Cut from the bottom of each", 0, 0, 25, "%")],
    async run(items, o) {
      const pics = await Promise.all(needFiles(items, "at least two screenshots").map((f) => loadBitmap(f.blob)));
      if (pics.length < 2) throw new Error("Add at least two screenshots.");
      const W = pics[0].width, cut = pics.map((b, i) => {
        const k = W / b.width, h = Math.round(b.height * k), a = i ? Math.round((h * Number(o.head)) / 100) : 0, z = i < pics.length - 1 ? Math.round((h * Number(o.foot)) / 100) : 0, c = makeCanvas(W, h - a - z);
        c.ctx.drawImage(b, 0, -a, W, h);
        return c;
      });
      // Row fingerprints: 16 brightness samples across each line.
      const rows = cut.map(({ canvas: c, ctx }) => { const d = ctx.getImageData(0, 0, W, c.height).data, S = 16, r = new Float32Array(c.height * S); for (let y = 0; y < c.height; y++) for (let s = 0; s < S; s++) { let v = 0; const x0 = Math.floor((W * (s + 0.5)) / S) - 4; for (let x = 0; x < 8; x++) v += gray(d, (y * W + x0 + x) * 4); r[y * S + s] = v / 8; } return r; });
      const lap = (A: Float32Array, B: Float32Array) => {
        const S = 16, ha = A.length / S, hb = B.length / S, need = 40;
        let best = 0, score = 5;
        for (let n = Math.min(ha, hb) - 1; n >= need; n--) {
          let e = 0, busy = 0;
          const st = Math.max(1, Math.floor(n / 90)) * S;
          for (let y = 0; y < n * S; y += st) for (let s = 0; s < S; s++) { const i = (ha - n) * S + y + s; e += Math.abs(A[i] - B[y + s]); busy += Math.abs(B[y + s] - B[Math.max(0, y - S) + s]); }
          const c = Math.ceil((n * S) / st) * S;
          if (e / c < score && busy / c > 0.4) (score = e / c), (best = n);
        }
        return best;
      };
      const at = [0], note: string[] = [];
      for (let i = 1; i < cut.length; i++) { const n = o.auto ? lap(rows[i - 1], rows[i]) : 0; at.push(at[i - 1] + cut[i - 1].canvas.height - n); note.push(`${i} and ${i + 1}: ${n ? `${n} px overlap removed` : "no overlap, joined end to end"}`); }
      const H = at.at(-1)! + cut.at(-1)!.canvas.height;
      if (H > 32000) throw new Error("The joined picture is taller than a browser can save. Use fewer screenshots.");
      const out = makeCanvas(W, H);
      cut.forEach((c, i) => out.ctx.drawImage(c.canvas, 0, at[i]));
      return [file(await canvasBlob(out.canvas), "long-screenshot.png"), text(note.join("\n"))];
    },
  },
  {
    id: "image-caption", name: "Add a Caption", category: "images", also: ["social"], live: true,
    blurb: "Put a clean caption bar above, below or over your photo, with the text sized to fit.",
    keywords: ["caption", "text on photo", "photo title", "subtitle image", "quote photo"],
    input: { kind: "files", accept: "image/*", multiple: true, label: "Photos" }, output: "image",
    options: [{ key: "t", label: "Caption", type: "area", default: "Golden hour, first evening of the trip", rows: 2 }, sel("pos", "Place", "below", [["below", "Bar below"], ["above", "Bar above"], ["over", "Over the photo"]]), sel("font", "Font", "sans", [["sans", "Clean"], ["serif", "Classic"], ["hand", "Handwritten"]]), rng("s", "Text size", 5, 2, 14, "%", 0.5), sel("al", "Align", "center", [["left", "Left"], ["center", "Middle"], ["right", "Right"]]), col("fg", "Text colour", "#1d2521"), col("bg", "Bar colour", "#ffffff")],
    async run(items, o) {
      const out: Item[] = [], probe = getComputedStyle(document.documentElement), hand = probe.getPropertyValue("--font-caveat") || "cursive", serif = probe.getPropertyValue("--font-instrument") || "Georgia, serif";
      for (const f of needFiles(items, "a photo")) {
        const b = await loadBitmap(f.blob), px = (Math.min(b.width, b.height * 1.3) * Number(o.s)) / 100 * (o.font === "hand" ? 1.25 : 1), m = makeCanvas(1, 1).ctx, pad = px * 0.95;
        m.font = `${o.font === "sans" ? 600 : 500} ${px}px ${o.font === "serif" ? serif : o.font === "hand" ? hand : getComputedStyle(document.body).fontFamily}`;
        const lines: string[] = [];
        for (const p of String(o.t).split("\n")) { let l = ""; for (const w of p.split(/\s+/)) { const n = l ? `${l} ${w}` : w; if (l && m.measureText(n).width > b.width - 2 * pad) lines.push(l), (l = w); else l = n; } lines.push(l); }
        const th = lines.length * px * 1.28, bar = String(o.t).trim() ? Math.round(th + pad * 1.5) : 0, over = o.pos === "over", { canvas, ctx } = makeCanvas(b.width, b.height + (over ? 0 : bar)), y0 = o.pos === "above" ? 0 : over ? b.height - bar : b.height;
        ctx.fillStyle = String(o.bg);
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(b, 0, o.pos === "above" ? bar : 0);
        if (over) { const g = ctx.createLinearGradient(0, y0 - bar * 0.7, 0, b.height); g.addColorStop(0, "rgb(0 0 0 / 0)"), g.addColorStop(1, "rgb(0 0 0 / .72)"); ctx.fillStyle = g; ctx.fillRect(0, y0 - bar * 0.7, b.width, bar * 1.7); }
        ctx.font = m.font;
        ctx.fillStyle = over ? "#ffffff" : String(o.fg);
        ctx.textAlign = o.al as CanvasTextAlign;
        ctx.textBaseline = "middle";
        lines.forEach((l, i) => ctx.fillText(l, o.al === "left" ? pad : o.al === "right" ? b.width - pad : b.width / 2, y0 + (bar - th) / 2 + px * 1.28 * (i + 0.52)));
        out.push(file(await canvasBlob(canvas, "image/jpeg", 0.94), `${baseName(f.name)}-caption.jpg`));
      }
      return out;
    },
  },
];
/** Where faces and detail sit along one direction, 0 to 1. */
function busiest(b: ImageBitmap, wide: boolean, share: number): number {
  const s = 96, { ctx } = makeCanvas(s, s);
  ctx.drawImage(b, 0, 0, s, s);
  const d = ctx.getImageData(0, 0, s, s).data, e = new Float32Array(s + 1);
  for (let a = 0; a < s; a++) { let v = 0; for (let c = 1; c < s - 1; c++) { const [x, y] = wide ? [a, c] : [c, a], i = (y * s + x) * 4, mid = 1 - Math.abs(c / s - 0.5) * 0.5, R = d[i], G = d[i + 1], B = d[i + 2], skin = R > 95 && G > 40 && B > 20 && R > G + 12 && G > B - 5 && R - B > 25 && R < 250 ? 14 : 0; v += (skin + Math.abs(gray(d, i) - gray(d, i + (wide ? s * 4 : 4))) + Math.abs(d[i] - d[i + 2]) * 0.06) * mid; } e[a + 1] = e[a] + v; }
  const n = Math.max(1, Math.round(share * s));
  let best = -1, at = 0;
  for (let i = 0; i + n <= s; i++) { const v = (e[i + n] - e[i]) * (1 - Math.abs((i + n / 2) / s - (wide ? 0.5 : 0.4)) * 0.6); if (v > best) (best = v), (at = i); }
  return n >= s ? 0.5 : at / (s - n);
}

export const MORE_IMAGE_TOOLS: Tool[] = [heic("jpg"), heic("png"), ...fx, colourBlind, ...cutouts, ...icons];
