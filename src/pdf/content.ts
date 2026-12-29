// Reads the drawing instructions of a PDF page: every letter with its place, font and colour, plus pictures and shapes.
// The same reader can take chosen letters out again, so an edit or a redaction changes the file itself.
import { Encodings, Font as StdFont, type FontNames } from "@pdf-lib/standard-fonts";
import type { PDFArray, PDFDict, PDFDocument, PDFObject, PDFPage, PDFRef, PDFStream } from "pdf-lib";

type Lib = typeof import("pdf-lib");
type M = [number, number, number, number, number, number];
export const mul = (a: M, b: M): M => [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3], a[4] * b[0] + a[5] * b[2] + b[4], a[4] * b[1] + a[5] * b[3] + b[5]];
const at = (m: M, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

export type FontInfo = {
  /** Same font, same text: how a font is found again in a copy of the page. */
  sig: string;
  name: string;
  subset: boolean;
  bold: boolean;
  italic: boolean;
  serif: boolean;
  mono: boolean;
  /** False when the codes can't be read safely (rare Asian encodings, vertical writing). */
  ok: boolean;
  /** The whole font is in the file (or every computer has it), so any letter it lists can be typed. */
  full: boolean;
  dict: PDFDict;
  ref?: PDFRef;
  bytes: 1 | 2;
  codes: (b: Uint8Array) => { code: number; n: number }[];
  /** Width of a code, in thousandths of the size. */
  width: (code: number) => number;
  uni: (code: number) => string;
  asc: number;
  desc: number;
};
export type Glyph = { path: string; op: number; i: number; code: number; n: number; uni: string; x: number; y: number; x1: number; y1: number; size: number; ang: number; font: FontInfo; color: string; mode: number };
export type Shape = { kind: "image" | "path" | "other"; x0: number; y0: number; x1: number; y1: number; complex: boolean };
export type Reading = { glyphs: Glyph[]; shapes: Shape[]; fonts: Map<string, FontInfo>; /** Something on the page couldn't be read, so text can't be changed safely. */ odd: boolean };

/* ---------- words of the drawing language ---------- */

type Tok = { t: "num"; v: number } | { t: "str"; v: Uint8Array } | { t: "name"; v: string } | { t: "arr"; v: Tok[] } | { t: "raw"; v: string };
type Op = { op: string; args: Tok[]; from: number; to: number };
const WS = new Uint8Array(256), DELIM = new Uint8Array(256);
for (const c of [0, 9, 10, 12, 13, 32]) WS[c] = 1;
for (const c of "()<>[]{}/%") DELIM[c.charCodeAt(0)] = 1;
const hexv = (c: number) => (c >= 48 && c <= 57 ? c - 48 : c >= 65 && c <= 70 ? c - 55 : c >= 97 && c <= 102 ? c - 87 : -1);

export function parseOps(b: Uint8Array): Op[] {
  const ops: Op[] = [];
  let p = 0;
  const skip = () => {
    for (; p < b.length; p++) {
      if (WS[b[p]]) continue;
      if (b[p] !== 37) break;
      while (p < b.length && b[p] !== 10 && b[p] !== 13) p++;
    }
  };
  const word = () => {
    const s = p;
    while (p < b.length && !WS[b[p]] && !DELIM[b[p]]) p++;
    let r = "";
    for (let i = s; i < p; i++) r += String.fromCharCode(b[i]);
    return r;
  };
  const str = () => {
    const out: number[] = [];
    let deep = 1;
    for (p++; p < b.length; p++) {
      let c = b[p];
      if (c === 92) {
        c = b[++p];
        if (c >= 48 && c <= 55) {
          let v = c - 48;
          for (let k = 0; k < 2 && b[p + 1] >= 48 && b[p + 1] <= 55; k++) v = v * 8 + b[++p] - 48;
          out.push(v & 255);
        } else if (c === 13) b[p + 1] === 10 && p++;
        else if (c !== 10) out.push(({ 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 } as Record<number, number>)[c] ?? c);
        continue;
      }
      if (c === 40) deep++;
      if (c === 41 && !--deep) break;
      out.push(c);
    }
    p++;
    return Uint8Array.from(out);
  };
  const hex = () => {
    const out: number[] = [];
    let hi = -1;
    for (p++; p < b.length && b[p] !== 62; p++) {
      const v = hexv(b[p]);
      if (v < 0) continue;
      if (hi < 0) hi = v;
      else (out.push(hi * 16 + v), (hi = -1));
    }
    if (hi >= 0) out.push(hi * 16);
    p++;
    return Uint8Array.from(out);
  };
  const dict = () => {
    const s = p;
    let deep = 0;
    while (p < b.length) {
      if (b[p] === 40) str();
      else if (b[p] === 60 && b[p + 1] === 60) (deep++, (p += 2));
      else if (b[p] === 62 && b[p + 1] === 62) {
        p += 2;
        if (!--deep) break;
      } else p++;
    }
    let r = "";
    for (let i = s; i < p; i++) r += String.fromCharCode(b[i]);
    return r;
  };
  const value = (): Tok | null => {
    const c = b[p];
    if (c === 40) return { t: "str", v: str() };
    if (c === 60) return b[p + 1] === 60 ? { t: "raw", v: dict() } : { t: "str", v: hex() };
    if (c === 47) {
      p++;
      return { t: "name", v: word().replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16))) };
    }
    if (c === 91) {
      const v: Tok[] = [];
      for (p++; ; ) {
        skip();
        if (p >= b.length) break;
        if (b[p] === 93) {
          p++;
          break;
        }
        const x = value();
        if (x) v.push(x);
        else if (!word()) p++;
      }
      return { t: "arr", v };
    }
    if ((c >= 48 && c <= 57) || c === 43 || c === 45 || c === 46) {
      const w = word(), n = parseFloat(w.replace(/^([+-])[+-]+/, "$1"));
      return { t: "num", v: Number.isFinite(n) ? n : 0 };
    }
    return null;
  };
  let args: Tok[] = [], from = -1;
  for (;;) {
    skip();
    if (p >= b.length) break;
    if (from < 0) from = p;
    const v = value();
    if (v) {
      args.push(v);
      continue;
    }
    const w = word();
    if (!w) {
      p++;
      continue;
    }
    if (w === "true" || w === "false" || w === "null") {
      args.push({ t: "raw", v: w });
      continue;
    }
    if (w === "BI") {
      // A small picture inside the instructions: jump to its end.
      for (; p < b.length; p++) if (WS[b[p]] && b[p + 1] === 73 && b[p + 2] === 68 && WS[b[p + 3]]) break;
      for (p += 4; p < b.length; p++) if (WS[b[p]] && b[p + 1] === 69 && b[p + 2] === 73 && (p + 3 >= b.length || WS[b[p + 3]] || DELIM[b[p + 3]])) break;
      p = Math.min(b.length, p + 3);
    }
    ops.push({ op: w, args, from, to: p });
    args = [];
    from = -1;
  }
  return ops;
}

/* ---------- fonts ---------- */

const td = (e: string) => {
  const d = new TextDecoder(e), b = new Uint8Array(1);
  return Array.from({ length: 256 }, (_, i) => ((b[0] = i), i < 32 ? "" : d.decode(b)));
};
let tables: { win: string[]; mac: string[]; std: string[]; names: Map<string, string> } | null = null;
function enc() {
  if (tables) return tables;
  const win = td("windows-1252"), mac = td("macintosh"), std = win.map((c, i) => (i > 126 ? "" : c));
  std[39] = "’";
  std[96] = "‘";
  const hi: [number, string][] = [[161, "¡¢£⁄¥ƒ§¤'“«‹›ﬁﬂ"], [177, "–†‡·"], [182, "¶•‚„”»…‰"], [191, "¿"], [193, "`´ˆ˜¯˘˙¨"], [202, "˚¸"], [205, "˝˛ˇ—"], [225, "Æ"], [227, "ª"], [232, "ŁØŒº"], [241, "æ"], [245, "ı"], [248, "łøœß"]];
  for (const [a, s] of hi) [...s].forEach((c, i) => (std[a + i] = c));
  const names = new Map<string, string>();
  for (const e of [Encodings.WinAnsi, Encodings.Symbol, Encodings.ZapfDingbats]) for (const cp of e.supportedCodePoints) {
    const n = e.encodeUnicodeCodePoint(cp).name;
    if (!names.has(n)) names.set(n, String.fromCodePoint(cp));
  }
  for (const [n, c] of Object.entries({ fi: "fi", fl: "fl", ff: "ff", ffi: "ffi", ffl: "ffl", f_i: "fi", f_l: "fl", f_f: "ff", f_f_i: "ffi", nbspace: " ", nonbreakingspace: " ", sfthyphen: "-", hyphenminus: "-", middot: "·", rupee: "₹", Rupee: "₹", indianrupee: "₹", Delta: "Δ", Omega: "Ω", mu: "µ", dotlessi: "ı", lslash: "ł", Lslash: "Ł", arrowright: "→", arrowleft: "←", checkmark: "✓" })) names.set(n, c);
  return (tables = { win, mac, std, names });
}
const nameToUni = (n: string): string => {
  const { names } = enc();
  const hit = names.get(n) ?? names.get(n.split(".")[0]);
  if (hit) return hit;
  const m = /^(?:uni|u)([0-9A-F]{4,6})/i.exec(n);
  if (m) return String.fromCodePoint(parseInt(m[1].slice(0, n.startsWith("uni") ? 4 : 6), 16));
  return n.length === 1 ? n : "";
};

type CMap = { spaces: { n: number; lo: number; hi: number }[]; uni: Map<number, string>; cid: Map<number, number>; ranges: [number, number, number][] };
function readCMap(b: Uint8Array): CMap {
  const s = new TextDecoder("latin1").decode(b), out: CMap = { spaces: [], uni: new Map(), cid: new Map(), ranges: [] };
  const u16 = (h: string) => {
    let r = "";
    for (let i = 0; i + 3 < h.length; i += 4) r += String.fromCharCode(parseInt(h.slice(i, i + 4), 16));
    return h.length < 4 ? String.fromCharCode(parseInt(h || "0", 16)) : r;
  };
  const clean = (h: string) => h.replace(/\s+/g, "");
  for (const m of s.matchAll(/begin(codespacerange|bfchar|bfrange|cidchar|cidrange)([\s\S]*?)end\1/g)) {
    const [, k, body] = m;
    if (k === "codespacerange") for (const r of body.matchAll(/<([^>]*)>\s*<([^>]*)>/g)) out.spaces.push({ n: clean(r[1]).length / 2, lo: parseInt(clean(r[1]), 16), hi: parseInt(clean(r[2]), 16) });
    else if (k === "bfchar") for (const r of body.matchAll(/<([^>]*)>\s*<([^>]*)>/g)) out.uni.set(parseInt(clean(r[1]), 16), u16(clean(r[2])));
    else if (k === "cidchar") for (const r of body.matchAll(/<([^>]*)>\s*(\d+)/g)) out.cid.set(parseInt(clean(r[1]), 16), +r[2]);
    else if (k === "cidrange") for (const r of body.matchAll(/<([^>]*)>\s*<([^>]*)>\s*(\d+)/g)) out.ranges.push([parseInt(clean(r[1]), 16), parseInt(clean(r[2]), 16), +r[3]]);
    else
      for (const r of body.matchAll(/<([^>]*)>\s*<([^>]*)>\s*(?:<([^>]*)>|\[([^\]]*)\])/g)) {
        const a = parseInt(clean(r[1]), 16), z = Math.min(parseInt(clean(r[2]), 16), a + 65535);
        if (r[4] !== undefined) [...r[4].matchAll(/<([^>]*)>/g)].forEach((x, i) => a + i <= z && out.uni.set(a + i, u16(clean(x[1]))));
        else {
          const h = u16(clean(r[3])), last = h.charCodeAt(h.length - 1);
          for (let c = a; c <= z; c++) out.uni.set(c, h.slice(0, -1) + String.fromCharCode(last + c - a));
        }
      }
  }
  return out;
}

const STD: [RegExp, string][] = [[/^(arial|helvetica)/i, "Helvetica"], [/^times/i, "Times"], [/^courier/i, "Courier"]];
function stdName(n: string): FontNames | null {
  if (/^symbol/i.test(n)) return "Symbol" as FontNames;
  if (/^zapf ?dingbats/i.test(n)) return "ZapfDingbats" as FontNames;
  const f = STD.find(([r]) => r.test(n))?.[1];
  if (!f) return null;
  const b = /bold/i.test(n), i = /ital|obli/i.test(n);
  return (f === "Times" ? `Times-${b ? (i ? "BoldItalic" : "Bold") : i ? "Italic" : "Roman"}` : `${f}${b || i ? "-" : ""}${b ? "Bold" : ""}${i ? "Oblique" : ""}`) as FontNames;
}

/** Which letter each code of a font means, from the font file itself. Old and scientific PDFs often say it nowhere else. */
function builtIn(b: Uint8Array): string[] | null {
  const t = (a: number, z: number) => String.fromCharCode(...b.subarray(a, z)), out: string[] = [];
  if (b[0] === 0x25 || (b[0] === 0x80 && b[6] === 0x25)) {
    let head = "";
    for (let i = 0; i < Math.min(b.length, 60000); i += 4096) head += t(i, i + 4096);
    head = head.split("eexec")[0];
    if (/\/Encoding\s+StandardEncoding/.test(head)) return null;
    for (const m of head.matchAll(/dup\s+(\d+)\s*\/([^\s/]+)\s+put/g)) out[+m[1]] = m[2];
    return out.length ? out : null;
  }
  if (b[0] !== 1) return null;
  // Compact fonts (CFF)
  const num = (o: number, n: number) => { let v = 0; for (let i = 0; i < n; i++) v = v * 256 + b[o + i]; return v; };
  const index = (o: number) => {
    const n = num(o, 2), items: [number, number][] = [];
    if (!n) return { items, end: o + 2 };
    const z = b[o + 2], base = o + 3 + (n + 1) * z - 1;
    for (let i = 0; i < n; i++) items.push([base + num(o + 3 + i * z, z), base + num(o + 3 + (i + 1) * z, z)]);
    return { items, end: items[n - 1][1] };
  };
  const top = index(index(b[2]).end), str = index(top.end), D = new Map<number, number[]>();
  let st: number[] = [];
  for (let [o, z] = top.items[0]; o < z; ) {
    const c = b[o++];
    if (c <= 21) (D.set(c === 12 ? 1200 + b[o++] : c, st), (st = []));
    else if (c === 28) (st.push((num(o, 2) << 16) >> 16), (o += 2));
    else if (c === 29) (st.push(num(o, 4) | 0), (o += 4));
    else if (c === 30) { while ((b[o] & 15) !== 15 && b[o] >> 4 !== 15) o++; o++; st.push(0); }
    else if (c <= 246) st.push(c - 139);
    else if (c <= 250) st.push((c - 247) * 256 + b[o++] + 108);
    else st.push(-(c - 251) * 256 - b[o++] - 108);
  }
  if (D.has(1230)) return null;
  const at = D.get(16)?.[0] ?? 0, cs = D.get(15)?.[0] ?? 0, count = index(D.get(17)![0]).items.length;
  if (at < 2) return null;
  const sids = [0];
  if (cs > 2) {
    const f = b[cs];
    for (let o = cs + 1; sids.length < count; ) {
      const s = num(o, 2);
      o += 2;
      sids.push(s);
      if (f) for (let left = num(o, f), i = 1; ; i++) { if (i > left) { o += f; break; } sids.push(s + i); }
    }
  } else for (let i = 1; i < count; i++) sids.push(i);
  const nameOf = (sid: number) => (sid < 391 ? CFF_STD[sid] : (([a, z]) => t(a, z))(str.items[sid - 391] ?? [0, 0]));
  const f = b[at] & 127, n = b[at + 1];
  let g = 1;
  for (let i = 0; i < n; i++) {
    if (f === 0) out[b[at + 2 + i]] = nameOf(sids[g++]);
    else for (let k = 0, c = b[at + 2 + i * 2]; k <= b[at + 3 + i * 2]; k++) out[c + k] = nameOf(sids[g++]);
  }
  return out;
}
const CFF_STD = ".notdef space exclam quotedbl numbersign dollar percent ampersand quoteright parenleft parenright asterisk plus comma hyphen period slash zero one two three four five six seven eight nine colon semicolon less equal greater question at A B C D E F G H I J K L M N O P Q R S T U V W X Y Z bracketleft backslash bracketright asciicircum underscore quoteleft a b c d e f g h i j k l m n o p q r s t u v w x y z braceleft bar braceright asciitilde exclamdown cent sterling fraction yen florin section currency quotesingle quotedblleft guillemotleft guilsinglleft guilsinglright fi fl endash dagger daggerdbl periodcentered paragraph bullet quotesinglbase quotedblbase quotedblright guillemotright ellipsis perthousand questiondown grave acute circumflex tilde macron breve dotaccent dieresis ring cedilla hungarumlaut ogonek caron emdash AE ordfeminine Lslash Oslash OE ordmasculine ae dotlessi lslash oslash oe germandbls onesuperior logicalnot mu trademark Eth onehalf plusminus Thorn onequarter divide brokenbar degree thorn threequarters twosuperior registered minus eth multiply threesuperior copyright Aacute Acircumflex Adieresis Agrave Aring Atilde Ccedilla Eacute Ecircumflex Edieresis Egrave Iacute Icircumflex Idieresis Igrave Ntilde Oacute Ocircumflex Odieresis Ograve Otilde Scaron Uacute Ucircumflex Udieresis Ugrave Yacute Ydieresis Zcaron aacute acircumflex adieresis agrave aring atilde ccedilla eacute ecircumflex edieresis egrave iacute icircumflex idieresis igrave ntilde oacute ocircumflex odieresis ograve otilde scaron uacute ucircumflex udieresis ugrave yacute ydieresis zcaron".split(" ");

/* ---------- the reader ---------- */

export class PageReader {
  private L: Lib;
  private doc: PDFDocument;
  private fonts = new Map<PDFDict, FontInfo>();
  constructor(L: Lib, doc: PDFDocument) {
    this.L = L;
    this.doc = doc;
  }
  private get(d: PDFDict | undefined, k: string): PDFObject | undefined {
    const v = d?.get(this.L.PDFName.of(k));
    return v ? this.doc.context.lookup(v) : undefined;
  }
  private dict(d: PDFDict | undefined, k: string): PDFDict | undefined {
    const v = this.get(d, k);
    return v instanceof this.L.PDFDict ? v : v instanceof this.L.PDFStream ? v.dict : undefined;
  }
  private num(d: PDFDict | undefined, k: string): number | undefined {
    const v = this.get(d, k);
    return v instanceof this.L.PDFNumber ? v.asNumber() : undefined;
  }
  private name(d: PDFDict | undefined, k: string): string | undefined {
    const v = this.get(d, k);
    return v instanceof this.L.PDFName ? v.decodeText() : undefined;
  }
  bytes(s: PDFObject | undefined): Uint8Array {
    const { PDFRawStream, PDFStream, decodePDFRawStream } = this.L;
    if (s instanceof PDFRawStream) return decodePDFRawStream(s).decode();
    if (s instanceof PDFStream) return (s as unknown as { getUnencodedContents?: () => Uint8Array }).getUnencodedContents?.() ?? s.getContents();
    return new Uint8Array();
  }
  content(page: PDFPage): Uint8Array {
    const c = this.get(page.node, "Contents");
    const parts = c instanceof this.L.PDFArray ? c.asArray().map((x) => this.bytes(this.doc.context.lookup(x))) : [this.bytes(c)];
    const all = new Uint8Array(parts.reduce((n, p) => n + p.length + 1, 0));
    let o = 0;
    for (const p of parts) (all.set(p, o), (o += p.length), (all[o++] = 10));
    return all;
  }

  font(d: PDFDict, ref?: PDFRef): FontInfo {
    const old = this.fonts.get(d);
    if (old) return old;
    const L = this.L, sub = this.name(d, "Subtype") ?? "Type1", base = this.name(d, "BaseFont") ?? this.name(d, "Name") ?? "Font";
    const plain = base.replace(/^[A-Z]{6}\+/, ""), subset = plain !== base;
    const { win, mac, std } = enc();
    const uniObj = this.get(d, "ToUnicode"), toUni = uniObj instanceof L.PDFStream ? readCMap(this.bytes(uniObj)) : null;
    let ok = true, bytes: 1 | 2 = 1, width: FontInfo["width"], codes: FontInfo["codes"], uni: FontInfo["uni"], full = false, desc = this.dict(d, "FontDescriptor");
    if (sub === "Type0") {
      bytes = 2;
      const kids = this.get(d, "DescendantFonts"), kid = kids instanceof L.PDFArray ? (this.doc.context.lookup(kids.get(0)) as PDFDict) : undefined;
      desc = this.dict(kid, "FontDescriptor");
      const dw = this.num(kid, "DW") ?? 1000, W = new Map<number, number>(), w = this.get(kid, "W");
      if (w instanceof L.PDFArray) {
        const a = w.asArray().map((x) => this.doc.context.lookup(x)), n = (x: unknown) => (x instanceof L.PDFNumber ? x.asNumber() : 0);
        for (let i = 0; i < a.length; ) {
          const c = n(a[i]), b = a[i + 1];
          if (b instanceof L.PDFArray) (b.asArray().forEach((x, k) => W.set(c + k, n(this.doc.context.lookup(x)))), (i += 2));
          else {
            for (let k = c; k <= Math.min(n(b), c + 70000); k++) W.set(k, n(a[i + 2]));
            i += 3;
          }
        }
      }
      const e = this.get(d, "Encoding");
      let map: CMap | null = null;
      if (e instanceof L.PDFStream) map = readCMap(this.bytes(e));
      else if (!(e instanceof L.PDFName) || e.decodeText() !== "Identity-H") ok = false;
      if (map && (map.spaces.some((s) => s.n > 2 || s.n < 1) || /\/WMode\s+1/.test(new TextDecoder("latin1").decode(this.bytes(e))))) ok = false;
      const cid = (c: number) => (map ? (map.cid.get(c) ?? (() => { const r = map!.ranges.find((x) => c >= x[0] && c <= x[1]); return r ? r[2] + c - r[0] : 0; })()) : c);
      const one = map?.spaces.filter((s) => s.n === 1) ?? [];
      codes = (b) => {
        const r: { code: number; n: number }[] = [];
        for (let i = 0; i < b.length; ) {
          if (one.some((s) => b[i] >= s.lo && b[i] <= s.hi)) r.push({ code: b[i++], n: 1 });
          else (r.push({ code: (b[i] << 8) | (b[i + 1] ?? 0), n: 2 }), (i += 2));
        }
        return r;
      };
      width = (c) => W.get(cid(c)) ?? dw;
      uni = (c) => toUni?.uni.get(c) ?? "";
    } else {
      const first = this.num(d, "FirstChar") ?? 0, wa = this.get(d, "Widths"), miss = this.num(desc, "MissingWidth") ?? 0;
      const e = this.get(d, "Encoding"), ed = e instanceof L.PDFDict ? e : undefined, bn = e instanceof L.PDFName ? e.decodeText() : this.name(ed, "BaseEncoding");
      const symbolic = ((this.num(desc, "Flags") ?? 0) & 4) > 0, sn = stdName(plain);
      const table = [...(bn === "MacRomanEncoding" ? mac : bn === "WinAnsiEncoding" ? win : sub === "TrueType" && !symbolic ? win : std)], glyphNames: string[] = [];
      if (!bn && !toUni && !sn) {
        const file = this.get(desc, "FontFile") ?? this.get(desc, "FontFile3");
        try {
          builtIn(this.bytes(file))?.forEach((g, c) => ((glyphNames[c] = g), (table[c] = nameToUni(g))));
        } catch {}
      }
      const diff = this.get(ed, "Differences");
      if (diff instanceof L.PDFArray) {
        let c = 0;
        for (const x of diff.asArray().map((v) => this.doc.context.lookup(v))) {
          if (x instanceof L.PDFNumber) c = x.asNumber();
          else if (x instanceof L.PDFName) ((glyphNames[c] = x.decodeText()), (table[c] = nameToUni(glyphNames[c])), c++);
        }
      }
      const fm = this.get(d, "FontMatrix"), k = sub === "Type3" && fm instanceof L.PDFArray ? (this.doc.context.lookup(fm.get(0)) as unknown as { asNumber(): number }).asNumber() * 1000 : 1;
      const widths = wa instanceof L.PDFArray ? wa.asArray().map((x) => { const v = this.doc.context.lookup(x); return v instanceof L.PDFNumber ? v.asNumber() * k : 0; }) : null;
      let metric: ((c: number) => number) | null = null;
      if (!widths) {
        const F = StdFont.load(sn ?? ("Helvetica" as FontNames)), E = sn === ("Symbol" as FontNames) ? Encodings.Symbol : sn === ("ZapfDingbats" as FontNames) ? Encodings.ZapfDingbats : Encodings.WinAnsi;
        metric = (c) => {
          const g = glyphNames[c], u = table[c];
          try {
            return F.getWidthOfGlyph(g ?? E.encodeUnicodeCodePoint((u || " ").codePointAt(0)!).name) ?? 600;
          } catch {
            return 600;
          }
        };
        if (!sn) ok = sub !== "Type3";
      }
      codes = (b) => Array.from(b, (code) => ({ code, n: 1 }));
      width = (c) => (metric ? metric(c) : (widths![c - first] ?? miss));
      uni = (c) => toUni?.uni.get(c) ?? table[c] ?? "";
      const inFile = !!desc && ["FontFile", "FontFile2", "FontFile3"].some((f) => this.get(desc, f));
      full = !subset && sub !== "Type3" && (inFile ? !!widths : !!sn);
    }
    const flags = this.num(desc, "Flags") ?? 0;
    const f: FontInfo = {
      sig: `${base}|${sub}|${this.num(d, "FirstChar") ?? ""}|${uniObj ? "u" : ""}`,
      name: plain.replace(/[,-]?(PS)?(MT)?$/, "").replace(/([a-z])([A-Z])/g, "$1 $2"),
      subset, ok, full, dict: d, ref, bytes, codes, width, uni,
      bold: /bold|black|heavy|semibold|demi/i.test(plain) || (this.num(desc, "FontWeight") ?? 400) >= 600 || (flags & (1 << 18)) > 0,
      italic: /ital|obli/i.test(plain) || (flags & 64) > 0,
      serif: (flags & 2) > 0 || /times|serif|roman|garamond|georgia|cambria|minion|palatino|bookman|century|cmr|lmroman/i.test(plain) && !/sans/i.test(plain),
      mono: (flags & 1) > 0 || /courier|mono|consol/i.test(plain),
      asc: Math.min(1.1, Math.max(0.6, (this.num(desc, "Ascent") ?? 750) / 1000)) || 0.75,
      desc: Math.min(0.45, Math.max(0.15, Math.abs(this.num(desc, "Descent") ?? 220) / 1000)) || 0.22,
    };
    this.fonts.set(d, f);
    return f;
  }

  read(page: PDFPage): Reading {
    const out: Reading = { glyphs: [], shapes: [], fonts: new Map(), odd: false };
    try {
      this.walk(this.content(page), page.node.Resources(), [1, 0, 0, 1, 0, 0], "#000000", "", out, 0);
    } catch {
      out.odd = true;
    }
    return out;
  }

  private walk(b: Uint8Array, res: PDFDict | undefined, ctm0: M, color0: string, path: string, out: Reading, deep: number) {
    const L = this.L, ops = parseOps(b);
    type S = { ctm: M; font: FontInfo | null; size: number; tc: number; tw: number; th: number; tl: number; ts: number; tr: number; color: string; space: number };
    let s: S = { ctm: ctm0, font: null, size: 0, tc: 0, tw: 0, th: 1, tl: 0, ts: 0, tr: 0, color: color0, space: 1 };
    const stack: S[] = [];
    let tm: M = [1, 0, 0, 1, 0, 0], tlm = tm;
    let pts: [number, number][] = [], segs = 0, curve = false;
    const n = (o: Op, i: number) => (o.args[i]?.t === "num" ? (o.args[i] as { v: number }).v : 0);
    const nums = (o: Op) => o.args.filter((a): a is { t: "num"; v: number } => a.t === "num").map((a) => a.v);
    const hexc = (c: number[]) => `#${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("")}`;
    const paint = (v: number[]) => (v.length === 1 ? hexc([v[0], v[0], v[0]]) : v.length === 3 ? hexc(v) : v.length === 4 ? hexc([0, 1, 2].map((i) => (1 - v[i]) * (1 - v[3]))) : null);
    const line = (x: number, y: number) => ((tlm = mul([1, 0, 0, 1, x, y], tlm)), (tm = tlm));
    const box = (kind: Shape["kind"], p: [number, number][], complex: boolean) => {
      if (!p.length) return;
      const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
      out.shapes.push({ kind, x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys), complex });
    };
    const unit = (m: M) => [at(m, 0, 0), at(m, 1, 0), at(m, 0, 1), at(m, 1, 1)];
    const show = (oi: number, items: Tok[]) => {
      const f = s.font;
      if (!f) return;
      if (!f.ok) out.odd = true;
      let i = 0;
      for (const it of items) {
        if (it.t === "num") tm = mul([1, 0, 0, 1, (-it.v / 1000) * s.size * s.th, 0], tm);
        if (it.t !== "str") continue;
        for (const { code, n: len } of f.codes(it.v)) {
          const w = f.width(code) / 1000, adv = (w * s.size + s.tc + (len === 1 && code === 32 ? s.tw : 0)) * s.th;
          const T = mul([1, 0, 0, 1, 0, s.ts], mul(tm, s.ctm)), [x, y] = at(T, 0, 0), [x1, y1] = at(T, w * s.size * s.th, 0);
          const up = Math.hypot(T[2], T[3]) * Math.abs(s.size);
          out.glyphs.push({ path, op: oi, i: i++, code, n: len, uni: f.uni(code), x, y, x1, y1, size: up, ang: Math.atan2(T[1] * Math.sign(s.size || 1), T[0] * Math.sign(s.size || 1)), font: f, color: s.color, mode: s.tr });
          tm = mul([1, 0, 0, 1, adv, 0], tm);
        }
      }
    };
    ops.forEach((o, oi) => {
      switch (o.op) {
        case "q": stack.push({ ...s }); break;
        case "Q": if (stack.length) s = stack.pop()!; break;
        case "cm": s.ctm = mul(nums(o) as M, s.ctm); break;
        case "BT": tm = tlm = [1, 0, 0, 1, 0, 0]; break;
        case "Tf": {
          const fr = this.dict(res, "Font"), k = o.args[0]?.t === "name" ? L.PDFName.of(o.args[0].v) : null, raw = k && fr?.get(k), d = raw ? this.doc.context.lookup(raw) : null;
          s.size = n(o, 1);
          s.font = d instanceof L.PDFDict ? this.font(d, raw instanceof L.PDFRef ? raw : undefined) : null;
          if (s.font) out.fonts.set(s.font.sig, s.font);
          break;
        }
        case "Tc": s.tc = n(o, 0); break;
        case "Tw": s.tw = n(o, 0); break;
        case "Tz": s.th = n(o, 0) / 100; break;
        case "TL": s.tl = n(o, 0); break;
        case "Ts": s.ts = n(o, 0); break;
        case "Tr": s.tr = n(o, 0); break;
        case "Td": line(n(o, 0), n(o, 1)); break;
        case "TD": s.tl = -n(o, 1); line(n(o, 0), n(o, 1)); break;
        case "Tm": tm = tlm = nums(o) as M; break;
        case "T*": line(0, -s.tl); break;
        case "Tj": show(oi, o.args); break;
        case "TJ": show(oi, o.args[0]?.t === "arr" ? o.args[0].v : []); break;
        case "'": line(0, -s.tl); show(oi, o.args); break;
        case '"': s.tw = n(o, 0); s.tc = n(o, 1); line(0, -s.tl); show(oi, o.args.slice(2)); break;
        case "g": case "rg": case "k": s.color = paint(nums(o)) ?? s.color; break;
        case "cs": s.color = "#000000"; break;
        case "sc": case "scn": s.color = paint(nums(o)) ?? s.color; break;
        case "gs": {
          const g = this.dict(this.dict(res, "ExtGState"), o.args[0]?.t === "name" ? o.args[0].v : ""), f = this.get(g, "Font");
          if (f instanceof L.PDFArray) {
            const r = (f as PDFArray).get(0), d = this.doc.context.lookup(r);
            if (d instanceof L.PDFDict) (s.font = this.font(d, r instanceof L.PDFRef ? r : undefined)), (s.size = (this.doc.context.lookup((f as PDFArray).get(1)) as unknown as { asNumber(): number }).asNumber());
          }
          break;
        }
        case "m": case "l": pts.push(at(s.ctm, n(o, 0), n(o, 1))); if (o.op === "l") segs++; break;
        case "c": case "v": case "y": { const v = nums(o); for (let i = 0; i + 1 < v.length; i += 2) pts.push(at(s.ctm, v[i], v[i + 1])); curve = true; break; }
        case "re": { const [x, y, w, h] = nums(o); pts.push(at(s.ctm, x, y), at(s.ctm, x + w, y + h), at(s.ctm, x + w, y), at(s.ctm, x, y + h)); break; }
        case "f": case "F": case "f*": case "B": case "B*": case "b": case "b*": case "S": case "s": box("path", pts, curve || segs > 5); pts = []; segs = 0; curve = false; break;
        case "n": pts = []; segs = 0; curve = false; break;
        case "sh": box("other", [[-1e6, -1e6], [1e6, 1e6]], false); break;
        case "BI": box("image", unit(s.ctm), true); break;
        case "Do": {
          const xo = this.dict(res, "XObject"), nm = o.args[0]?.t === "name" ? o.args[0].v : "", x = this.get(xo, nm);
          if (!(x instanceof L.PDFStream)) break;
          if (this.name(x.dict, "Subtype") === "Image") box("image", unit(s.ctm), true);
          else if (this.name(x.dict, "Subtype") === "Form") {
            if (deep > 8) return void (out.odd = true);
            const mx = this.get(x.dict, "Matrix"), m = mx instanceof L.PDFArray ? (mx.asArray().map((v) => (this.doc.context.lookup(v) as unknown as { asNumber(): number }).asNumber()) as M) : ([1, 0, 0, 1, 0, 0] as M);
            this.walk(this.bytes(x), this.dict(x.dict, "Resources") ?? res, mul(m, s.ctm), s.color, `${path}/${oi}`, out, deep + 1);
          }
          break;
        }
      }
    });
  }

  /**
   * Takes letters out of the page's own instructions. The space they took stays, so nothing else moves.
   * Alternative text stored next to the letters goes too, or it could still be copied out.
   */
  strip(page: PDFPage, r: Reading, gone: (g: Glyph) => boolean): number {
    const L = this.L, by = new Map<string, Map<number, Set<number>>>();
    let count = 0;
    for (const g of r.glyphs) {
      if (!gone(g)) continue;
      count++;
      const p = by.get(g.path) ?? by.set(g.path, new Map()).get(g.path)!;
      (p.get(g.op) ?? p.set(g.op, new Set()).get(g.op)!).add(g.i);
    }
    if (!count) return 0;
    // Every form (a reusable piece of a page) on the way to a removed letter gets its own changed copy.
    const touched = new Set<string>();
    for (const p of by.keys()) for (let q = p; ; q = q.slice(0, q.lastIndexOf("/"))) {
      touched.add(q);
      if (!q) break;
    }
    const N = L.PDFName;
    const redo = (b: Uint8Array, res: PDFDict | undefined, path: string): { bytes: Uint8Array; res?: PDFDict } => {
      const ops = parseOps(b), del = by.get(path), out: (Uint8Array | string)[] = [];
      let last = 0, font: FontInfo | null = null, size = 0, tc = 0, tw = 0, th = 1, own: PDFDict | undefined;
      const stack: [FontInfo | null, number, number, number, number][] = [];
      const n = (o: Op, i: number) => (o.args[i]?.t === "num" ? (o.args[i] as { v: number }).v : 0);
      const swap = (o: Op, s: string) => (out.push(b.subarray(last, o.from), s), (last = o.to));
      ops.forEach((o, oi) => {
        if (o.op === "q") stack.push([font, size, tc, tw, th]);
        else if (o.op === "Q" && stack.length) [font, size, tc, tw, th] = stack.pop()!;
        else if (o.op === "Tf") {
          const raw = o.args[0]?.t === "name" ? this.dict(res, "Font")?.get(N.of(o.args[0].v)) : undefined, d = raw ? this.doc.context.lookup(raw) : null;
          font = d instanceof L.PDFDict ? this.font(d) : null;
          size = n(o, 1);
        } else if (o.op === "Tc") tc = n(o, 0);
        else if (o.op === "Tw") tw = n(o, 0);
        else if (o.op === "Tz") th = n(o, 0) / 100;
        else if ((o.op === "BDC" || o.op === "DP") && o.args[1]?.t === "raw" && /\/(ActualText|Alt|E)\b/.test(o.args[1].v)) swap(o, `/${o.args[0]?.t === "name" ? o.args[0].v : "Span"} ${o.op === "BDC" ? "BMC" : "MP"}`);
        else if (o.op === "Do" && touched.has(`${path}/${oi}`)) {
          const nm = (o.args[0] as { v: string }).v, x = this.get(this.dict(res, "XObject"), nm) as PDFStream;
          const inner = redo(this.bytes(x), this.dict(x.dict, "Resources") ?? res, `${path}/${oi}`);
          const s = this.doc.context.flateStream(inner.bytes);
          for (const [k, v] of x.dict.entries()) if (!["Length", "Filter", "DecodeParms", "PieceInfo"].includes(k.decodeText())) s.dict.set(k, v);
          if (inner.res) s.dict.set(N.of("Resources"), inner.res);
          own ??= (() => {
            const r2 = (res ?? this.doc.context.obj({})).clone(this.doc.context), xo = this.dict(r2, "XObject")!.clone(this.doc.context);
            r2.set(N.of("XObject"), xo);
            return r2;
          })();
          const key = `Kn${oi}x${Math.random().toString(36).slice(2, 7)}`;
          this.dict(own, "XObject")!.set(N.of(key), this.doc.context.register(s));
          swap(o, `/${key} Do`);
        }
        if (o.op === '"') ((tw = n(o, 0)), (tc = n(o, 1)));
        const d = del?.get(oi);
        if (!d || !font) return;
        const items = o.op === "TJ" ? (o.args[0] as { v: Tok[] }).v : o.op === '"' ? o.args.slice(2) : o.args;
        let i = 0, s = "", run = "", gap = 0;
        const flush = () => {
          if (run) (s += `<${run}>`), (run = "");
          if (gap) (s += `${+gap.toFixed(3)} `), (gap = 0);
        };
        for (const it of items) {
          if (it.t === "num") {
            if (run) flush();
            gap += it.v;
          }
          if (it.t !== "str") continue;
          let k = 0;
          for (const { code, n: len } of font.codes(it.v)) {
            if (d.has(i++)) {
              if (run) flush();
              gap -= font.width(code) + ((tc + (len === 1 && code === 32 ? tw : 0)) * 1000) / (size || 1);
            } else {
              if (gap) flush();
              for (let z = 0; z < len; z++) run += (it.v[k + z] ?? 0).toString(16).padStart(2, "0");
            }
            k += len;
          }
        }
        flush();
        swap(o, `${o.op === "'" ? "T* " : o.op === '"' ? `${n(o, 0)} Tw ${n(o, 1)} Tc T* ` : ""}[${s}] TJ`);
      });
      out.push(b.subarray(last));
      return { bytes: join(out), res: own };
    };
    const r2 = redo(this.content(page), page.node.Resources(), "");
    page.node.set(N.of("Contents"), this.doc.context.register(this.doc.context.flateStream(r2.bytes)));
    if (r2.res) page.node.set(N.of("Resources"), r2.res);
    for (const k of ["Thumb", "PieceInfo", "Metadata"]) page.node.delete(N.of(k));
    return count;
  }

  /** Puts new instructions on top of the page, whatever state the old ones left behind. */
  append(page: PDFPage, extra: string) {
    const b = this.content(page);
    let d = 0;
    for (const o of parseOps(b)) d = Math.max(0, d + (o.op === "q" ? 1 : o.op === "Q" ? -1 : 0));
    page.node.set(this.L.PDFName.of("Contents"), this.doc.context.register(this.doc.context.flateStream(join(["q\n", b, `\n${"Q ".repeat(d)}Q\n`, extra]))));
  }
  /** The page's own copy of its resources, safe to add to. */
  resources(page: PDFPage, kind: string): PDFDict {
    const N = this.L.PDFName, ctx = this.doc.context;
    const r = (page.node.Resources() ?? ctx.obj({})).clone(ctx), d = (this.dict(r, kind) ?? ctx.obj({})).clone(ctx) as PDFDict;
    r.set(N.of(kind), d);
    page.node.set(N.of("Resources"), r);
    return d;
  }
}
export function join(parts: (Uint8Array | string)[]): Uint8Array {
  const e = new TextEncoder(), all = parts.map((p) => (typeof p === "string" ? e.encode(p) : p)), r = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
  let o = 0;
  for (const p of all) (r.set(p, o), (o += p.length));
  return r;
}

/* ---------- letters to lines ---------- */

export type Sty = { sig: string; name: string; bold: boolean; italic: boolean; serif: boolean; mono: boolean; size: number; color: string };
/** One line of writing. x, y: where its first letter stands (PDF units, from the bottom left); ang: its direction in radians. */
export type Line = { id: string; x: number; y: number; ang: number; len: number; size: number; asc: number; desc: number; text: string; /** Style of each character, as an index into `styles`. */ sty: number[]; styles: Sty[]; ocr?: boolean; /** How sure the reader was, 0 to 100. */ sure?: number; hidden?: boolean; pos: number[] };

export function toLines(gl: Glyph[]): Line[] {
  type W = { ang: number; v: number; u0: number; u1: number; size: number; g: (Glyph & { u: number; u2: number; v: number })[] };
  const open: W[] = [];
  const near = new Map<string, W[]>();
  for (const g0 of gl) {
    if (!(g0.size > 0.5) || !Number.isFinite(g0.x + g0.y)) continue;
    const a = Math.round(g0.ang * 200) / 200, c = Math.cos(a), s = Math.sin(a);
    const g = { ...g0, u: g0.x * c + g0.y * s, u2: g0.x1 * c + g0.y1 * s, v: -g0.x * s + g0.y * c };
    const row = Math.round(g.v / 4);
    let w: W | undefined;
    for (const r of [row, row - 1, row + 1]) {
      w = near.get(`${a}|${r}`)?.findLast((l) => Math.abs(l.v - g.v) < 0.22 * l.size && g.u - l.u1 < 1.05 * Math.max(l.size, g.size) && g.u - l.u1 > -0.6 * l.size - (l.u1 - l.u0 < l.size * 2 ? l.size : 0) && g.u >= l.u0 - 0.2 * l.size && g.size / l.size < 1.9 && l.size / g.size < 1.9);
      if (w) break;
    }
    if (!w) {
      if (!g.uni.trim()) continue;
      w = { ang: a, v: g.v, u0: g.u, u1: g.u2, size: g.size, g: [] };
      open.push(w);
      const k = `${a}|${row}`;
      (near.get(k) ?? near.set(k, []).get(k)!).push(w);
    }
    w.g.push(g);
    w.u1 = Math.max(w.u1, g.u2);
    w.size = Math.max(w.size, g.size);
  }
  // Pieces of one line that were drawn out of order.
  open.sort((a, b) => a.ang - b.ang || b.v - a.v || a.u0 - b.u0);
  const lines: W[] = [];
  for (const w of open) {
    const l = lines.findLast((q) => q.ang === w.ang && Math.abs(q.v - w.v) < 0.22 * Math.min(q.size, w.size) && w.u0 - q.u1 < 0.9 * Math.max(q.size, w.size) && w.u0 - q.u1 > -0.15 * q.size && w.size / q.size < 1.9 && q.size / w.size < 1.9);
    if (l) ((l.u1 = Math.max(l.u1, w.u1)), l.g.push(...w.g));
    else lines.push(w);
  }
  return lines.flatMap((w) => {
    const g = w.g.sort((a, b) => a.u - b.u);
    let text = "", prev: (typeof g)[0] | null = null;
    const sty: number[] = [], pos: number[] = [], styles: Sty[] = [], keys: string[] = [];
    for (const x of g) {
      // Drawn twice to look bold: read it once.
      if (prev && prev.uni === x.uni && Math.abs(prev.u - x.u) < 0.12 * x.size) continue;
      if (!x.uni) continue;
      const k = `${x.font.sig}|${x.size.toFixed(1)}|${x.color}`;
      let i = keys.indexOf(k);
      if (i < 0) ((i = keys.push(k) - 1), styles.push({ sig: x.font.sig, name: x.font.name, bold: x.font.bold, italic: x.font.italic, serif: x.font.serif, mono: x.font.mono, size: x.size, color: x.color }));
      if (prev && x.u - prev.u2 > 0.17 * x.size && !text.endsWith(" ") && x.uni.trim()) ((text += " "), sty.push(sty.at(-1) ?? i), pos.push(prev.u2 - g[0].u));
      const u = x.uni === "\u00a0" ? " " : x.uni.normalize("NFKC") || x.uni;
      if (!u.trim() && (!text || text.endsWith(" "))) {
        prev = x;
        continue;
      }
      for (let q = 0; q < u.length; q++) (sty.push(i), pos.push(x.u - g[0].u + ((x.u2 - x.u) * q) / u.length));
      text += u;
      prev = x;
    }
    const cut = text.length - text.trimEnd().length;
    if (cut) ((text = text.slice(0, -cut)), sty.splice(-cut), pos.splice(-cut));
    if (!text.trim()) return [];
    const first = g[0], z = g.reduce((m, x) => (x.uni.trim() ? Math.max(m, x.u2) : m), first.u2);
    pos.push(z - first.u);
    return [{ id: `${first.x.toFixed(1)}_${first.y.toFixed(1)}_${w.ang}`, x: first.x, y: first.y, ang: w.ang, len: z - first.u, size: w.size, asc: Math.max(...g.map((q) => q.font.asc)), desc: Math.max(...g.map((q) => q.font.desc)), text, sty, styles, pos, hidden: g.every((q) => q.mode === 3) || undefined }];
  });
}

/** The strip of page a line stands on. */
/** `asc`, `desc`: how far a scanned line reaches above and below, in points. */
export type Cut = { x: number; y: number; ang: number; len: number; size: number; asc?: number; desc?: number };
export const cutOf = (l: Line): Cut => ({ x: l.x, y: l.y, ang: l.ang, len: l.len, size: l.size, ...(l.ocr ? { asc: l.asc * l.size, desc: l.desc * l.size } : {}) });
export function inCut(g: Glyph, c: Cut): boolean {
  const k = Math.cos(c.ang), s = Math.sin(c.ang), mx = (g.x + g.x1) / 2 - c.x, my = (g.y + g.y1) / 2 - c.y, u = mx * k + my * s, v = -mx * s + my * k;
  return Math.abs(v) < 0.24 * c.size && u > -0.12 * c.size && u < c.len + 0.12 * c.size && Math.cos(g.ang - c.ang) > 0.98;
}
export type Rect = { x0: number; y0: number; x1: number; y1: number };
/** Does any real part of this letter lie in the box? */
export function inRect(g: Glyph, r: Rect): boolean {
  const c = Math.cos(g.ang), s = Math.sin(g.ang), w = Math.hypot(g.x1 - g.x, g.y1 - g.y);
  const P = [[0.12 * w, -0.1 * g.size], [0.88 * w, -0.1 * g.size], [0.12 * w, 0.6 * g.size], [0.88 * w, 0.6 * g.size]].map(([u, v]) => [g.x + u * c - v * s, g.y + u * s + v * c]);
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]);
  return Math.max(...xs) > r.x0 && Math.min(...xs) < r.x1 && Math.max(...ys) > r.y0 && Math.min(...ys) < r.y1;
}
