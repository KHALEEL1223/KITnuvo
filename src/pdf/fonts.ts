// Real, selectable text in saved PDFs: the letters a PDF already has, the fonts every PDF reader has, or fonts that ship with Kitnuvo.
import type { PDFDict, PDFDocument, PDFRef } from "pdf-lib";
import type { FontInfo } from "./content";

type Lib = typeof import("pdf-lib");
/** Families Kitnuvo can write into a PDF. `file`: ships in /vendor/pdf-fonts; without it, one of the fonts every reader has. */
export const PDF_FONTS: { value: string; label: string; std?: "Helvetica" | "Times" | "Courier"; file?: string; italics?: boolean }[] = [
  { value: "Arial, sans-serif", label: "Arial / Helvetica", std: "Helvetica" },
  { value: "'Times New Roman', serif", label: "Times", std: "Times" },
  { value: "'Courier New', monospace", label: "Courier", std: "Courier" },
  { value: "'KN Source Sans 3', sans-serif", label: "Source Sans (like Calibri)", file: "source-sans-3", italics: true },
  { value: "'KN Open Sans', sans-serif", label: "Open Sans", file: "open-sans", italics: true },
  { value: "'KN Inter', sans-serif", label: "Inter (like Roboto)", file: "inter", italics: true },
  { value: "'KN Montserrat', sans-serif", label: "Montserrat", file: "montserrat", italics: true },
  { value: "'KN Poppins', sans-serif", label: "Poppins", file: "poppins", italics: true },
  { value: "'KN Lora', serif", label: "Lora", file: "lora", italics: true },
  { value: "'KN Merriweather', serif", label: "Merriweather (like Georgia)", file: "merriweather", italics: true },
  { value: "'KN Playfair Display', serif", label: "Playfair", file: "playfair-display", italics: true },
  { value: "'KN Cormorant Garamond', serif", label: "Garamond style", file: "cormorant-garamond", italics: true },
];
/** The closest of those fonts to one named in a PDF. */
export function similar(name: string, serif: boolean, mono: boolean): string {
  const n = name.toLowerCase().replace(/\s/g, "");
  const m: [RegExp, number][] = [[/arial|helvet|liberationsans|arimo|nimbussan/, 0], [/times|liberationserif|tinos|nimbusrom|cmr|cmbx|cmti|lmroman|minion/, 1], [/calibri|carlito|sourcesans|myriad|lato|candara|corbel/, 3], [/opensans|segoe|verdana|tahoma|noto/, 4], [/inter|roboto|sfpro|sfui|geist/, 5], [/montserrat|gotham/, 6], [/poppins|futura|avenir/, 7], [/lora|cambria|palatino|book/, 8], [/merriweather|georgia|charter/, 9], [/playfair|didot|bodoni/, 10], [/garamond|cormorant/, 11]];
  return PDF_FONTS[m.find(([r]) => r.test(n))?.[1] ?? (mono || /courier|mono|consol/.test(n) ? 2 : serif ? 1 : 0)].value;
}

/* ---------- font files ---------- */

type Ttf = { bytes: Uint8Array; upm: number; asc: number; desc: number; cap: number; box: number[]; gid: Map<number, number>; adv: number[]; name: string };
const loaded = new Map<string, Promise<Ttf>>();
const fileOf = (f: string, b: boolean, i: boolean) => `${f}-${b ? 700 : 400}${i ? "-italic" : ""}`;
export function loadTtf(name: string): Promise<Ttf> {
  let p = loaded.get(name);
  if (!p) {
    p = (async () => {
      const r = await fetch(`/vendor/pdf-fonts/${name}.woff`);
      if (!r.ok) throw new Error("A font couldn't be loaded. Check your connection and try again.");
      const { unzlibSync } = await import("fflate");
      return readWoff(new Uint8Array(await r.arrayBuffer()), unzlibSync, name);
    })();
    p.catch(() => loaded.delete(name));
    loaded.set(name, p);
  }
  return p;
}
export function readWoff(b: Uint8Array, inflate: (d: Uint8Array) => Uint8Array, name: string): Ttf {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), n = v.getUint16(12);
  const tabs: { tag: string; data: Uint8Array; sum: number }[] = [];
  for (let i = 0; i < n; i++) {
    const o = 44 + i * 20, off = v.getUint32(o + 4), cl = v.getUint32(o + 8), ol = v.getUint32(o + 12), raw = b.subarray(off, off + cl);
    tabs.push({ tag: String.fromCharCode(...b.subarray(o, o + 4)), data: cl < ol ? inflate(raw) : raw, sum: v.getUint32(o + 16) });
  }
  tabs.sort((x, y) => (x.tag < y.tag ? -1 : 1));
  const pad = (k: number) => (k + 3) & ~3, head = 12 + 16 * n, out = new Uint8Array(tabs.reduce((s, t) => s + pad(t.data.length), head)), w = new DataView(out.buffer);
  const e = Math.floor(Math.log2(n));
  w.setUint32(0, 0x00010000);
  w.setUint16(4, n);
  w.setUint16(6, 16 << e);
  w.setUint16(8, e);
  w.setUint16(10, n * 16 - (16 << e));
  let at = head;
  tabs.forEach((t, i) => {
    const o = 12 + i * 16;
    [...t.tag].forEach((c, k) => (out[o + k] = c.charCodeAt(0)));
    w.setUint32(o + 4, t.sum);
    w.setUint32(o + 8, at);
    w.setUint32(o + 12, t.data.length);
    out.set(t.data, at);
    at += pad(t.data.length);
  });
  const T = (tag: string) => {
    const d = tabs.find((t) => t.tag === tag)?.data;
    if (!d) throw new Error(`${name}: no ${tag}`);
    return new DataView(d.buffer, d.byteOffset, d.byteLength);
  };
  T("glyf");
  const hd = T("head"), hh = T("hhea"), hm = T("hmtx"), upm = hd.getUint16(18), k = 1000 / upm, count = hh.getUint16(34), glyphs = T("maxp").getUint16(4);
  const adv = Array.from({ length: glyphs }, (_, i) => hm.getUint16(Math.min(i, count - 1) * 4) * k);
  const cm = T("cmap"), gid = new Map<number, number>();
  for (let i = 0; i < cm.getUint16(2); i++) {
    const o = cm.getUint32(4 + i * 8 + 4), f = cm.getUint16(o);
    if (f === 12) for (let g = 0; g < cm.getUint32(o + 12); g++) {
      const q = o + 16 + g * 12, a = cm.getUint32(q), z = cm.getUint32(q + 4), s = cm.getUint32(q + 8);
      for (let c = a; c <= z; c++) gid.set(c, s + c - a);
    }
    if (f === 4) {
      const sc = cm.getUint16(o + 6) / 2, E = o + 14, S = E + sc * 2 + 2, D = S + sc * 2, R = D + sc * 2;
      for (let g = 0; g < sc; g++) for (let c = cm.getUint16(S + g * 2); c <= cm.getUint16(E + g * 2) && c < 0xffff; c++) {
        const r = cm.getUint16(R + g * 2), x = r ? cm.getUint16(R + g * 2 + r + (c - cm.getUint16(S + g * 2)) * 2) : c;
        if (x) gid.set(c, (x + cm.getInt16(D + g * 2)) & 0xffff);
      }
    }
  }
  const asc = hh.getInt16(4) * k;
  return { bytes: out, upm, asc, desc: hh.getInt16(6) * k, cap: asc * 0.72, box: [36, 38, 40, 42].map((o) => hd.getInt16(o) * k), gid, adv, name };
}

/* ---------- writing ---------- */

/** A font ready to write with: which letters it has, how wide they are, and their codes. */
export type Pen = { key: string; label: string; has: (ch: string) => boolean; width: (s: string) => number; hex: (s: string) => string; ref: () => PDFDict | PDFRef; /** Not the font that was there before. */ swapped?: boolean };

/** The PDF's own font, limited to letters that are certainly inside it. */
export function ownPen(f: FontInfo, codes: Map<string, number>): Pen {
  const c = (ch: string) => codes.get(ch) ?? (ch === "\u00a0" ? codes.get(" ") : undefined);
  const h = (n: number) => n.toString(16).padStart(f.bytes * 2, "0");
  return { key: f.sig, label: f.name, has: (ch) => c(ch) !== undefined, width: (s) => [...s].reduce((w, ch) => w + f.width(c(ch)!), 0) / 1000, hex: (s) => [...s].map((ch) => h(c(ch)!)).join(""), ref: () => f.ref ?? f.dict };
}

/** One of Kitnuvo's fonts, or a standard one. Added to the file only when it is used. */
export class Pens {
  private L: Lib;
  private doc: PDFDocument;
  private made = new Map<string, Promise<Pen>>();
  constructor(L: Lib, doc: PDFDocument) {
    this.L = L;
    this.doc = doc;
  }
  get(family: string, bold: boolean, italic: boolean): Promise<Pen> {
    const f = PDF_FONTS.find((x) => x.value === family) ?? PDF_FONTS[0], key = `${f.label}|${bold}|${italic}`;
    let p = this.made.get(key);
    if (!p) this.made.set(key, (p = f.file ? this.file(fileOf(f.file, bold, italic), f.label, key).catch(() => this.std(/serif$/.test(family) && !/sans-serif$/.test(family) ? "Times" : "Helvetica", bold, italic, f.label, key)) : this.std(f.std!, bold, italic, f.label, key)));
    return p;
  }
  /** For ₹, ₺, ž and other letters the main file leaves out. */
  more(family: string, bold: boolean, italic: boolean): Promise<Pen> {
    const f = PDF_FONTS.find((x) => x.value === family), file = f?.file ?? (f?.std === "Times" ? "lora" : "open-sans"), key = `${file}|ext|${bold}|${italic}`;
    let p = this.made.get(key);
    if (!p) this.made.set(key, (p = this.file(`${fileOf(file, bold, italic)}-ext`, f?.label ?? file, key)));
    return p;
  }
  private async std(s: string, b: boolean, i: boolean, label: string, key: string): Promise<Pen> {
    const n = s === "Times" ? `Times-${b ? (i ? "BoldItalic" : "Bold") : i ? "Italic" : "Roman"}` : `${s}${b || i ? "-" : ""}${b ? "Bold" : ""}${i ? "Oblique" : ""}`;
    const L = this.L, em = L.StandardFontEmbedder.for(n as never);
    let ref: PDFRef | null = null;
    const can = new Map<string, boolean>();
    return {
      key, label,
      has: (ch) => {
        if (!can.has(ch)) {
          try {
            em.encodeText(ch);
            can.set(ch, true);
          } catch {
            can.set(ch, false);
          }
        }
        return can.get(ch)!;
      },
      width: (t) => em.widthOfTextAtSize(t, 1),
      hex: (t) => em.encodeText(t).asString(),
      ref: () => (ref ??= this.doc.context.register(this.doc.context.obj({ Type: "Font", Subtype: "Type1", BaseFont: n, Encoding: "WinAnsiEncoding" }))),
    };
  }
  private async file(name: string, label: string, key: string): Promise<Pen> {
    const t = await loadTtf(name), ctx = this.doc.context, used = new Map<number, string>();
    const g = (ch: string) => t.gid.get(ch.codePointAt(0)!);
    let ref: PDFRef | null = null, uni: PDFRef | null = null;
    const h4 = (n: number) => n.toString(16).padStart(4, "0");
    const toUni = () => {
      const rows = [...used].map(([i, ch]) => `<${h4(i)}> <${[...Array(ch.length)].map((_, k) => h4(ch.charCodeAt(k))).join("")}>`);
      const parts: string[] = [];
      for (let i = 0; i < rows.length; i += 100) parts.push(`${Math.min(100, rows.length - i)} beginbfchar\n${rows.slice(i, i + 100).join("\n")}\nendbfchar`);
      return ctx.flateStream(`/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def /CMapName /Adobe-Identity-UCS def /CMapType 2 def\n1 begincodespacerange <0000> <ffff> endcodespacerange\n${parts.join("\n")}\nendcmap CMapName currentdict /CMap defineresource pop end end`);
    };
    return {
      key, label,
      has: (ch) => g(ch) !== undefined,
      width: (s) => [...s].reduce((w, ch) => w + t.adv[g(ch)!], 0) / 1000,
      hex: (s) => {
        for (const ch of s) used.set(g(ch)!, ch);
        if (uni) ctx.assign(uni, toUni());
        return [...s].map((ch) => h4(g(ch)!)).join("");
      },
      ref: () => {
        if (ref) return ref;
        const base = `KITNVO+${name.replace(/[^a-z0-9]/gi, "")}`, N = Math.round;
        const file = ctx.register(ctx.flateStream(t.bytes, { Length1: t.bytes.length }));
        const fd = ctx.register(ctx.obj({ Type: "FontDescriptor", FontName: base, Flags: 32 | (/italic/.test(name) ? 64 : 0) | (/lora|merri|playfair|garamond/.test(name) ? 2 : 0), FontBBox: t.box.map(N), ItalicAngle: /italic/.test(name) ? -12 : 0, Ascent: N(t.asc), Descent: N(t.desc), CapHeight: N(t.cap), StemV: /700/.test(name) ? 140 : 80, FontFile2: file }));
        const cid = ctx.register(ctx.obj({ Type: "Font", Subtype: "CIDFontType2", BaseFont: base, CIDSystemInfo: { Registry: this.L.PDFString.of("Adobe"), Ordering: this.L.PDFString.of("Identity"), Supplement: 0 }, FontDescriptor: fd, DW: 500, W: [0, t.adv.map(N)], CIDToGIDMap: "Identity" }));
        uni = ctx.register(toUni());
        return (ref = ctx.register(ctx.obj({ Type: "Font", Subtype: "Type0", BaseFont: base, Encoding: "Identity-H", DescendantFonts: [cid], ToUnicode: uni })));
      },
    };
  }
}

let faces = false;
/** Lets the screen draw with the same font files the PDF gets. Each loads only when it is first used. */
export function showFonts() {
  if (faces || typeof document === "undefined") return;
  faces = true;
  for (const f of PDF_FONTS) if (f.file) for (const b of [false, true]) for (const i of [false, true]) for (const x of ["", "-ext"]) {
    const face = new FontFace(f.value.split(",")[0].replace(/'/g, ""), `url(/vendor/pdf-fonts/${fileOf(f.file, b, i)}${x}.woff)`, { weight: b ? "700" : "400", style: i ? "italic" : "normal", unicodeRange: x ? "U+0100-02BA, U+1E00-1E9F, U+20A0-20AB, U+20AD-20C0, U+2C60-2C7F" : "U+0-FF, U+131, U+152-153, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD" });
    document.fonts.add(face);
  }
  // Fetch them once in the background, so changing text also works without a connection.
  setTimeout(async () => {
    for (const f of PDF_FONTS) if (f.file) for (const b of [false, true]) await fetch(`/vendor/pdf-fonts/${fileOf(f.file, b, false)}.woff`).then((r) => r.arrayBuffer()).catch(() => null);
  }, 4000);
}
