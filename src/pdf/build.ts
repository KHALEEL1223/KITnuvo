"use client";

// Writes the finished PDF. Changes go into the file itself: words are replaced, hidden parts are deleted, forms stay forms.
import type { PDFArray, PDFDict, PDFDocument, PDFObject, PDFPage, PDFRef } from "pdf-lib";
import { canvasBlob, makeCanvas, openPdf, pdfLib } from "@/lib/helpers";
import { drawObj, lines as wrapLines, readyFonts, type Obj } from "@/lib/paint";
import type { RunContext } from "@/lib/types";
import { inCut, inRect, PageReader, toLines, type Cut, type FontInfo, type Glyph, type Line, type Reading, type Rect } from "./content";
import { ownPen, PDF_FONTS, Pens, similar, type Pen } from "./fonts";
import { answer, frameOf, learnAll, pristine, put, raster, seen, seenToUser, srcs, uid, widgetsOf, type Doc, type Edit, type EditSty, type Frame, type Pg, type Src } from "./model";

type Lib = typeof import("pdf-lib");
type M = [number, number, number, number, number, number];
const f3 = (n: number) => (Number.isFinite(n) ? +n.toFixed(3) : 0);
const rgb = (hex: string) => [1, 3, 5].map((i) => f3(parseInt(hex.slice(i, i + 2), 16) / 255 || 0)).join(" ");
export const hides = (o: Obj) => o.k === "cover" || o.k === "blur" || o.k === "pixel";

/* ---------- text ---------- */

/** Splits text between the fonts that have its letters. `null`: no font here can write it. */
function share(s: string, pens: Pen[]): [string, Pen | null][] {
  const out: [string, Pen | null][] = [];
  for (const ch of s) {
    const p = pens.find((q) => q.has(ch)) ?? null, l = out.at(-1);
    if (l && l[1] === p) l[0] += ch;
    else out.push([ch, p]);
  }
  return out;
}
type Word = { s: string; pen: Pen | null; sty: EditSty; w: number };
const styleKey = (s: EditSty) => `${s.sig}|${s.family ?? ""}|${s.bold}|${s.italic}`;

/** Which fonts can write a style: the file's own first (all of a word in one font), then the closest that ships with Kitnuvo. */
async function pensFor(sty: EditSty, text: string, own: Map<string, FontInfo>, src: Src | undefined, pens: Pens): Promise<{ list: Pen[]; note?: string }> {
  const f = own.get(sty.sig), was = src?.fonts.get(sty.sig), codes = src?.codes.get(sty.sig);
  const same = !sty.family && was && was.bold === sty.bold && was.italic === sty.italic;
  const chars = new Set([...text].filter((c) => c.trim()));
  if (same && f?.ok && codes) {
    const p = ownPen(f, codes), miss = [...chars].filter((c) => !p.has(c));
    if (!miss.length) return { list: [p] };
  }
  const fam = sty.family ?? similar(sty.name, sty.serif, sty.mono), list = [await pens.get(fam, sty.bold, sty.italic)];
  if ([...chars].some((c) => !list[0].has(c))) list.push(await pens.more(fam, sty.bold, sty.italic));
  return { list, note: sty.family || sty.sig === "" || !same ? undefined : sty.name };
}

export type Laid = { ops: string; fonts: Map<string, Pen>; /** Fonts that lacked a letter, so a similar one was used. */ swapped: string[]; missing: string; width: number; rows: number };
/** Sets the text of an edit in lines, as PDF instructions in the file's own places. */
async function layEdit(e: Edit, own: Map<string, FontInfo>, src: Src | undefined, pens: Pens, tag: string): Promise<Laid> {
  const out: Laid = { ops: "", fonts: new Map(), swapped: [], missing: "", width: 0, rows: 0 }, words: (Word | "br")[] = [];
  const byStyle = new Map<string, { list: Pen[]; note?: string }>(), textOf = new Map<string, string>();
  let at = 0;
  for (const [n, s] of e.runs) (textOf.set(styleKey(s), (textOf.get(styleKey(s)) ?? "") + e.text.slice(at, at + n)), (at += n));
  for (const [, s] of e.runs) {
    const k = styleKey(s);
    if (!byStyle.has(k)) {
      const r = await pensFor(s, textOf.get(k)!, own, src, pens);
      byStyle.set(k, r);
      if (r.note && textOf.get(k)!.trim() && !out.swapped.includes(r.note)) out.swapped.push(r.note);
    }
  }
  at = 0;
  const width = (s: string, pen: Pen | null, z: EditSty) => (pen ? pen.width(s) * z.size : s.trim() ? 0 : s.length * 0.26 * z.size);
  for (const [n, sty] of e.runs) {
    const { list } = byStyle.get(styleKey(sty))!;
    for (const part of e.text.slice(at, at + n).split(/(\n|\s+)/)) {
      if (!part) continue;
      if (part === "\n") {
        words.push("br");
        continue;
      }
      for (const [s, pen] of share(part.replace(/\s/g, " "), list)) {
        if (!pen && s.trim()) {
          out.missing += s;
          continue;
        }
        words.push({ s, pen, sty, w: width(s, pen, sty) });
      }
    }
    at += n;
  }
  const rows: Word[][] = [[]];
  let w = 0;
  for (let i = 0; i < words.length; i++) {
    const q = words[i];
    if (q === "br") {
      rows.push([]);
      w = 0;
      continue;
    }
    // A word may be in several pieces (styles): keep them together.
    let whole = q.w;
    if (q.s.trim()) for (let j = i + 1; j < words.length; j++) {
      const z = words[j];
      if (z === "br" || !z.s.trim()) break;
      whole += z.w;
    }
    const start = !q.s.trim() || i === 0 || words[i - 1] === "br" || !(words[i - 1] as Word).s.trim();
    if (e.wrap && start && q.s.trim() && w && w + whole > e.wrap * 1.012) {
      while (rows.at(-1)!.length && !rows.at(-1)!.at(-1)!.s.trim()) rows.at(-1)!.pop();
      rows.push([]);
      w = 0;
    }
    if (!q.s.trim() && !rows.at(-1)!.length && rows.length > 1) continue;
    rows.at(-1)!.push(q);
    w += q.w;
  }
  const c = Math.cos(e.ang), s = Math.sin(e.ang);
  rows.forEach((r, i) => {
    const full = r.reduce((n, q) => n + q.w, 0);
    let u = e.align === "center" ? ((e.wrap || full) - full) / 2 : 0;
    out.width = Math.max(out.width, full);
    for (const q of r) {
      if (q.pen) {
        const k = `${tag}${[...out.fonts.keys()].indexOf(q.pen.key)}`;
        let name = [...out.fonts].find(([, p]) => p === q.pen)?.[0];
        if (!name) out.fonts.set((name = `${tag}${out.fonts.size}`), q.pen);
        void k;
        const v = -e.lead * i, x = e.x + u * c - v * s, y = e.y + u * s + v * c;
        out.ops += `BT 0 Tr 0 Tc 0 Tw 100 Tz 0 Ts /${name} ${f3(q.sty.size)} Tf ${rgb(q.sty.color)} rg ${f3(c)} ${f3(s)} ${f3(-s)} ${f3(c)} ${f3(x)} ${f3(y)} Tm <${q.pen.hex(q.s)}> Tj ET\n`;
      }
      u += q.w;
    }
  });
  out.rows = rows.length;
  return out;
}

const strip4 = (c: Cut, grow = 0): string => {
  const k = Math.cos(c.ang), s = Math.sin(c.ang), P = (u: number, v: number) => `${f3(c.x + u * k - v * s)} ${f3(c.y + u * s + v * k)}`, a = Math.max(0.92 * c.size, (c.asc ?? 0) + 0.06 * c.size) + grow, d = -Math.max(0.28 * c.size, (c.desc ?? 0) + 0.06 * c.size) - grow;
  return `${P(-0.1 * c.size, a)} m ${P(c.len + 0.1 * c.size, a)} l ${P(c.len + 0.1 * c.size, d)} l ${P(-0.1 * c.size, d)} l h f\n`;
};

/** Applies text changes to one page. */
async function applyEdits(page: PDFPage, p: Pg, r: Reading, rd: PageReader, pens: Pens, L: Lib, report?: Report) {
  const src = p.src !== null ? srcs.get(p.src) : undefined, edits = p.edits ?? [];
  const cuts = edits.flatMap((e) => e.cut);
  rd.strip(page, r, (g) => cuts.some((c) => inCut(g, c)));
  let ops = "";
  const fonts = new Map<string, Pen>(), tag = `KnE${uid().slice(0, 4)}`;
  for (const [i, e] of edits.entries()) {
    if (e.paper) ops += `${rgb(e.paper)} rg\n${e.cut.map((c) => strip4(c)).join("")}`;
    const l = await layEdit(e, r.fonts, src, pens, `${tag}x${i}x`);
    ops += l.ops;
    l.fonts.forEach((v, k) => fonts.set(k, v));
    report?.swapped.push(...l.swapped);
    if (l.missing) report?.missing.push(...l.missing);
  }
  finish(page, rd, L, ops, fonts);
}
function finish(page: PDFPage, rd: PageReader, L: Lib, ops: string, fonts: Map<string, Pen>, gs?: Map<string, PDFDict>) {
  if (!ops) return;
  if (fonts.size) {
    const d = rd.resources(page, "Font");
    fonts.forEach((v, k) => d.set(L.PDFName.of(k), v.ref()));
  }
  if (gs?.size) {
    const d = rd.resources(page, "ExtGState");
    gs.forEach((v, k) => d.set(L.PDFName.of(k), v));
  }
  rd.append(page, `q\n${ops}Q\n`);
}

/** Words that can be searched and copied but not seen: for scans that were read, and pages saved as pictures. */
async function ghost(ls: Line[], pens: Pens, tag: string): Promise<{ ops: string; fonts: Map<string, Pen> }> {
  const fonts = new Map<string, Pen>();
  let ops = "";
  if (!ls.length) return { ops, fonts };
  const a = await pens.get(PDF_FONTS[0].value, false, false), b = ls.some((l) => [...l.text].some((c) => c.trim() && !a.has(c))) ? [a, await pens.get(PDF_FONTS[4].value, false, false), await pens.more(PDF_FONTS[4].value, false, false)] : [a];
  for (const l of ls) {
    const parts = share(l.text, b).filter((x) => x[1]) as [string, Pen][], w = parts.reduce((n, [s, q]) => n + q.width(s), 0) * l.size;
    if (!w) continue;
    const z = l.len / w, c = Math.cos(l.ang), s = Math.sin(l.ang);
    let u = 0;
    for (const [t, q] of parts) {
      const k = `${tag}${b.indexOf(q)}`;
      fonts.set(k, q);
      ops += `BT 3 Tr 0 Tc 0 Tw 0 Ts ${f3(z * 100)} Tz /${k} ${f3(l.size)} Tf ${f3(c)} ${f3(s)} ${f3(-s)} ${f3(c)} ${f3(l.x + u * c)} ${f3(l.y + u * s)} Tm <${q.hex(t)}> Tj ET\n`;
      u += q.width(t) * l.size * z;
    }
  }
  return { ops, fonts };
}

/** One page with its text changes, as a small PDF for the screen. */
export async function onePage(p: Pg, report?: Report): Promise<Uint8Array> {
  const L = await pdfLib(), s = srcs.get(p.src!)!, from = await pristine(s);
  await learnAll(s);
  const out = await L.PDFDocument.create({ updateMetadata: false }), [page] = await out.copyPages(from, [p.n - 1]);
  out.addPage(page);
  const rd = new PageReader(L, out);
  await applyEdits(page, p, rd.read(page), rd, new Pens(L, out), L, report);
  return out.save({ useObjectStreams: false, addDefaultPage: false, updateFieldAppearances: false });
}
/** What would happen to the look of this change: which fonts can't be matched, which letters can't be written. */
export async function checkEdit(p: Pg, e: Edit): Promise<Report> {
  const r: Report = { swapped: [], missing: [], pictures: 0 };
  await onePage({ ...p, edits: [e] }, r);
  return { ...r, swapped: [...new Set(r.swapped)], missing: [...new Set(r.missing)] };
}
export type Report = { swapped: string[]; missing: string[]; pictures: number };

/* ---------- things on top ---------- */

const K = 0.5523;
/** The item as sharp lines and real text, or null when it has to be a picture. Places are "as seen". */
async function vector(o: Obj, pens: Pens, tag: string, fonts: Map<string, Pen>): Promise<string | null> {
  if (o.shadow || o.outline) return null;
  const P = (o.pts ?? []).map(([x, y]) => [o.x + x * o.w, o.y + y * o.h] as const), sw = o.sw ?? 6, col = o.color ?? "#e5484d";
  const S = (s: string) => `${rgb(col)} RG ${f3(sw)} w 1 J 1 j ${s} S\n`, q = ([x, y]: readonly [number, number]) => `${f3(x)} ${f3(y)}`;
  switch (o.k) {
    case "cover": return o.radius ? null : `${rgb(o.color ?? "#000000")} rg ${f3(o.x)} ${f3(o.y)} ${f3(o.w)} ${f3(o.h)} re f\n`;
    case "rect": case "ellipse": {
      if (o.radius) return null;
      const line = sw > 0 && o.color !== "none", fill = !!o.fill && o.fill !== "none", i = line ? sw / 2 : 0, x = o.x + i, y = o.y + i, w = o.w - 2 * i, h = o.h - 2 * i;
      if (!line && !fill) return "";
      const a = w / 2, b = h / 2, cx = x + a, cy = y + b;
      const path = o.k === "rect" ? `${f3(x)} ${f3(y)} ${f3(w)} ${f3(h)} re` : `${f3(cx + a)} ${f3(cy)} m ${[[a, K * b, K * a, b, 0, b], [-K * a, b, -a, K * b, -a, 0], [-a, -K * b, -K * a, -b, 0, -b], [K * a, -b, a, -K * b, a, 0]].map((v) => `${v.map((n, j) => f3(n + (j % 2 ? cy : cx))).join(" ")} c`).join(" ")} h`;
      return `${fill ? `${rgb(o.fill!)} rg ` : ""}${line ? `${rgb(o.color ?? "#e5484d")} RG ${f3(sw)} w 1 j ` : ""}${path} ${fill && line ? "B" : fill ? "f" : "S"}\n`;
    }
    case "line": case "arrow": {
      const [a, b] = P;
      if (!a || !b) return "";
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), hs = Math.min(Math.max(sw * 4, 14), Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.8), cut = o.k === "arrow" ? hs * 0.7 : 0;
      const body = S(`${q(a)} m ${f3(b[0] - Math.cos(ang) * cut)} ${f3(b[1] - Math.sin(ang) * cut)} l`);
      if (o.k === "line") return body;
      const h = (d: number, l: number): [number, number] => [b[0] - l * Math.cos(ang + d), b[1] - l * Math.sin(ang + d)];
      return `${body}${rgb(col)} rg ${q(b)} m ${q(h(-0.45, hs))} l ${q(h(0, hs * 0.72))} l ${q(h(0.45, hs))} l h f\n`;
    }
    case "draw": case "mark": {
      if (P.length < 2) return null;
      let s = `${q(P[0])} m `, last: readonly [number, number] = P[0];
      P.slice(1).forEach((p, i) => {
        const n = P[i + 2];
        if (!n) return void (s += `${q(p)} l `);
        const e = [(p[0] + n[0]) / 2, (p[1] + n[1]) / 2] as const;
        s += `${f3(last[0] + (2 / 3) * (p[0] - last[0]))} ${f3(last[1] + (2 / 3) * (p[1] - last[1]))} ${f3(e[0] + (2 / 3) * (p[0] - e[0]))} ${f3(e[1] + (2 / 3) * (p[1] - e[1]))} ${q(e)} c `;
        last = e;
      });
      return o.k === "mark" ? S(s).replace("1 J", "0 J") : S(s);
    }
    case "check": return S(`${f3(o.x + o.w * 0.12)} ${f3(o.y + o.h * 0.55)} m ${f3(o.x + o.w * 0.4)} ${f3(o.y + o.h * 0.84)} l ${f3(o.x + o.w * 0.9)} ${f3(o.y + o.h * 0.16)} l`);
    case "cross": return S(`${f3(o.x + o.w * 0.15)} ${f3(o.y + o.h * 0.15)} m ${f3(o.x + o.w * 0.85)} ${f3(o.y + o.h * 0.85)} l ${f3(o.x + o.w * 0.85)} ${f3(o.y + o.h * 0.15)} m ${f3(o.x + o.w * 0.15)} ${f3(o.y + o.h * 0.85)} l`);
    case "text": {
      const f = PDF_FONTS.find((x) => x.value === o.font);
      if (!f || !o.text) return f ? "" : null;
      const list = [await pens.get(f.value, !!o.bold, !!o.italic)];
      if ([...o.text].some((c) => c.trim() && !list[0].has(c))) list.push(await pens.more(f.value, !!o.bold, !!o.italic));
      if ([...o.text].some((c) => c.trim() && !list.some((p) => p.has(c)))) return null;
      const s = o.size ?? 40, lh = s * (o.lh ?? 1.2), pad = o.bg ? s * 0.35 : 0, ls = (o.ls ?? 0) * s;
      let r = o.bg ? `${rgb(o.bg)} rg ${f3(o.x)} ${f3(o.y)} ${f3(o.w)} ${f3(o.h)} re f\n` : "";
      wrapLines(o).forEach((t, i) => {
        const parts = share(t, list), w = parts.reduce((n, [x, p]) => n + (p ? p.width(x) * s : x.length * 0.26 * s) + [...x].length * ls, 0);
        let x = o.align === "center" ? o.x + o.w / 2 - w / 2 : o.align === "right" ? o.x + o.w - pad - w : o.x + pad;
        const y = o.y + (o.bg ? s * 0.18 : 0) + lh * i + lh / 2 + s * 0.35;
        for (const [z, p] of parts) {
          if (p) {
            let k = [...fonts].find(([, v]) => v === p)?.[0];
            if (!k) fonts.set((k = `${tag}${fonts.size}`), p);
            r += `BT 0 Tr 0 Tw 100 Tz 0 Ts ${f3(ls)} Tc /${k} ${f3(s)} Tf ${rgb(o.color ?? "#111111")} rg 1 0 0 -1 ${f3(x)} ${f3(y)} Tm <${p.hex(z)}> Tj ET\n`;
          }
          x += (p ? p.width(z) * s : z.length * 0.26 * s) + [...z].length * ls;
        }
      });
      return r;
    }
  }
  return null;
}

/* ---------- the whole document ---------- */

export type SaveOptions = { /** Turn answers into ordinary text, so they can't be changed. */ flat?: boolean; report?: Report };

export async function buildPdf(d: Doc, ctx: RunContext, o: SaveOptions = {}): Promise<Uint8Array> {
  let forced = new Set<string>();
  for (let round = 0; ; round++) {
    const { bytes, watch } = await write(d, ctx, o, forced);
    // Hidden words must be gone. Read the finished file again to be sure; a page that still has some becomes a picture.
    const bad = new Set<string>();
    if (watch.length) {
      ctx.progress(0.97, "Checking that hidden words are gone");
      const L = await pdfLib(), back = await L.PDFDocument.load(bytes.slice(), { updateMetadata: false }), rd = new PageReader(L, back);
      const js = await openPdf(new Blob([bytes as BlobPart]));
      for (const w of watch) {
        const g = rd.read(back.getPage(w.at)).glyphs, t = await (await js.getPage(w.at + 1)).getTextContent();
        const left = g.some((x) => (!x.uni || x.uni.trim()) && x.x1 - x.x + x.y1 - x.y && w.rects.some((r) => inRect(x, r))) || (t.items as { str: string; transform: number[]; width: number }[]).some((x) => {
          if (!x.str.trim()) return false;
          const size = Math.hypot(x.transform[2], x.transform[3]), a = Math.atan2(x.transform[1], x.transform[0]);
          // A whole run counts only when most of it lies inside: single letters were checked above.
          return w.rects.some((r) => [0.25, 0.5, 0.75].every((k) => { const px = x.transform[4] + Math.cos(a) * x.width * k, py = x.transform[5] + Math.sin(a) * x.width * k + size * 0.3; return px > r.x0 && px < r.x1 && py > r.y0 && py < r.y1; }));
        });
        if (left) bad.add(w.id);
      }
      void js.loadingTask.destroy();
    }
    if (!bad.size) {
      ctx.progress(1, "Done");
      return bytes;
    }
    if (round) throw new Error("Some hidden words couldn't be removed safely, so nothing was saved. Try a larger block over them.");
    forced = bad;
  }
}

type Watch = { id: string; at: number; rects: Rect[] };
async function write(d: Doc, ctx: RunContext, o: SaveOptions, forced: Set<string>): Promise<{ bytes: Uint8Array; watch: Watch[] }> {
  const L = await pdfLib(), N = (s: string) => L.PDFName.of(s), pages = d.pages;
  const stop = () => {
    if (ctx.signal.aborted) throw new DOMException("", "AbortError");
  };
  await readyFonts(pages.flatMap((p) => p.objs));
  const ids = [...new Set(pages.map((p) => p.src).filter((x): x is number => x !== null))];
  for (const s of ids) if (pages.some((p) => p.src === s && p.edits?.length)) await learnAll(srcs.get(s)!, (k) => (stop(), ctx.progress(k * 0.1, "Reading the fonts")));
  // The first file is changed in place, so its form, bookmarks and details stay. Pages of other files are copied into it.
  const base = ids[0] ?? null, out = base !== null ? await L.PDFDocument.load(await srcs.get(base)!.blob.arrayBuffer(), { ignoreEncryption: true }) : await L.PDFDocument.create();
  const old = base !== null ? out.getPages() : [], taken = new Set<number>();
  if (base !== null) await fillForm(L, out, d.vals[base], base);
  const others = new Map<number, PDFDocument>();
  const other = async (s: number) => {
    if (!others.has(s)) {
      const x = await L.PDFDocument.load(await srcs.get(s)!.blob.arrayBuffer(), { ignoreEncryption: true });
      await fillForm(L, x, d.vals[s], s);
      try {
        // A form can only belong to the first file, so answers in the others become plain text.
        if (x.getForm().getFields().length) x.getForm().flatten({ updateFieldAppearances: false });
      } catch {}
      others.set(s, x);
    }
    return others.get(s)!;
  };
  const list: PDFPage[] = [];
  for (const [i, p] of pages.entries()) {
    stop();
    ctx.progress(0.1 + (i / pages.length) * 0.1, "Putting pages together");
    if (p.src !== null && p.src === base && !taken.has(p.n)) {
      taken.add(p.n);
      const page = old[p.n - 1];
      // Settings a page takes from its parent must stay with it when it moves.
      for (const k of ["Resources", "MediaBox", "CropBox", "Rotate"]) {
        const v = page.node.getInheritableAttribute(N(k));
        if (v) page.node.set(N(k), v);
      }
      list.push(page);
    } else if (p.src !== null) {
      const [page] = await out.copyPages(await other(p.src), [p.n - 1]);
      list.push(page);
    } else list.push(L.PDFPage.create(out));
  }
  const same = base !== null && list.length === old.length && list.every((p, i) => p === old[i]);
  if (!same) {
    for (let i = out.getPageCount() - 1; i >= 0; i--) out.removePage(i);
    list.forEach((p) => out.addPage(p));
    old.forEach((p, i) => {
      if (!taken.has(i + 1)) out.context.delete(p.ref);
    });
  }
  const rd = new PageReader(L, out), pens = new Pens(L, out), watch: Watch[] = [], gone: string[] = [];
  let clean = !same;
  for (const [i, p] of pages.entries()) {
    stop();
    ctx.progress(0.2 + (i / pages.length) * 0.75, `Page ${i + 1} of ${pages.length}`);
    if (i % 8 === 7) await new Promise((r) => setTimeout(r));
    const page = list[i], [w, h] = seen(p);
    if (p.src === null) (page.setMediaBox(0, 0, p.w, p.h), page.setRotation(L.degrees(p.r)));
    else if (p.r) page.setRotation(L.degrees((page.getRotation().angle + p.r + 360) % 360));
    const fr: Frame = await frameOf(p), toUser = seenToUser(fr, p.r) as M;
    const rects: Rect[] = p.objs.filter(hides).map((x) => {
      const a = ((x.r ?? 0) * Math.PI) / 180, bw = Math.abs(x.w * Math.cos(a)) + Math.abs(x.h * Math.sin(a)), bh = Math.abs(x.w * Math.sin(a)) + Math.abs(x.h * Math.cos(a)), mx = x.x + x.w / 2, my = x.y + x.h / 2;
      const [q, z] = [put(toUser, mx - bw / 2, my - bh / 2), put(toUser, mx + bw / 2, my + bh / 2)];
      return { x0: Math.min(q[0], z[0]), y0: Math.min(q[1], z[1]), x1: Math.max(q[0], z[0]), y1: Math.max(q[1], z[1]) };
    });
    let objs = p.objs, ops = "", ghosts: Line[] = p.ocr ? p.ocr.filter((l) => !(p.edits ?? []).some((e) => e.cut.some((c) => c.x === l.x && c.y === l.y))) : [];
    const fonts = new Map<string, Pen>(), gs = new Map<string, PDFDict>(), tag = `KnT${uid().slice(0, 4)}`;
    let r: Reading | null = null;
    if (p.edits?.length && p.src !== null) {
      await applyEdits(page, p, rd.read(page), rd, pens, L, o.report);
      clean = true;
    }
    if (rects.length) {
      r = rd.read(page);
      clean = true;
      const inside = (g: Glyph) => rects.some((q) => inRect(g, q));
      const lines = toLines(r.glyphs.filter(inside));
      gone.push(...lines.map((l) => l.text), ...ghosts.filter((l) => rects.some((q) => lineIn(l, q))).map((l) => l.text));
      const hit = r.shapes.some((s) => (s.kind === "image" || (s.kind === "path" && s.complex)) && rects.some((q) => s.x1 > q.x0 && s.x0 < q.x1 && s.y1 > q.y0 && s.y0 < q.y1));
      // Pictures and drawings can't lose just one part, and blur needs the picture underneath: then the page is saved as a picture.
      const flat = forced.has(p.id) || r.odd || hit || p.objs.some((x) => x.k === "blur" || x.k === "pixel");
      ghosts = ghosts.filter((l) => !rects.some((q) => lineIn(l, q)));
      if (flat) {
        const S = Math.min(200 / 72, 5000 / Math.max(w, h)), pic = await raster(p, S, false), { canvas, ctx: c } = makeCanvas(pic.width, pic.height);
        c.drawImage(pic, 0, 0);
        c.scale(pic.width / w, pic.height / h);
        for (const x of objs) drawObj(c, x);
        ghosts = [...ghosts, ...toLines(r.glyphs.filter((g) => !inside(g) && !nearRect(g, rects)))];
        objs = [];
        const im = await out.embedJpg(await (await canvasBlob(canvas, "image/jpeg", 0.9)).arrayBuffer());
        await im.embed();
        page.node.set(N("Resources"), out.context.obj({ XObject: { KnPage: im.ref } }));
        page.node.set(N("Contents"), out.context.register(out.context.flateStream(`q ${toUser.map(f3).join(" ")} cm ${f3(w)} 0 0 ${f3(-h)} 0 ${f3(h)} cm /KnPage Do Q\n`)));
        for (const k of ["Thumb", "PieceInfo", "Metadata"]) page.node.delete(N(k));
        if (o.report) o.report.pictures++;
      } else rd.strip(page, r, inside);
      dropNotes(L, out, page, rects);
      watch.push({ id: p.id, at: i, rects });
    }
    if (ghosts.length) {
      const g = await ghost(ghosts, pens, `${tag}g`);
      ops += g.ops;
      g.fonts.forEach((v, k) => fonts.set(k, v));
    }
    ops += objs.length ? `q ${toUser.map(f3).join(" ")} cm\n` : "";
    const xo = new Map<string, PDFRef>();
    for (const x of objs) {
      const a = ((x.r ?? 0) * Math.PI) / 180, v = await vector(x, pens, tag, fonts);
      let g = "";
      if ((x.o ?? 1) < 1 || x.k === "mark") {
        const k = `KnG${gs.size}${tag}`;
        gs.set(k, out.context.obj({ Type: "ExtGState", ca: f3(x.o ?? 1), CA: f3(x.o ?? 1), ...(x.k === "mark" ? { BM: "Multiply" } : {}) }) as PDFDict);
        g = `/${k} gs `;
      }
      if (v !== null) {
        const mx = x.x + x.w / 2, my = x.y + x.h / 2, C = Math.cos(a), s = Math.sin(a);
        if (v) ops += `q ${g}${a ? `${f3(C)} ${f3(s)} ${f3(-s)} ${f3(C)} ${f3(mx - mx * C + my * s)} ${f3(my - mx * s - my * C)} cm ` : ""}${v}Q\n`;
        continue;
      }
      // Everything else becomes a sharp picture just big enough to hold it.
      const m = (x.sw ?? 0) * 3 + (x.size ?? 0) * 0.3 + (x.shadow ? Math.min(x.w, x.h) * 0.4 : 0) + 6;
      const bw = Math.abs(x.w * Math.cos(a)) + Math.abs(x.h * Math.sin(a)) + m * 2, bh = Math.abs(x.w * Math.sin(a)) + Math.abs(x.h * Math.cos(a)) + m * 2, X = x.x + x.w / 2 - bw / 2, Y = x.y + x.h / 2 - bh / 2, S = Math.min(4, 4000 / Math.max(bw, bh));
      const { canvas, ctx: c } = makeCanvas(bw * S, bh * S);
      c.scale(S, S);
      c.translate(-X, -Y);
      drawObj(c, { ...x, o: 1 });
      const im = await out.embedPng(await (await canvasBlob(canvas)).arrayBuffer()), k = `KnI${xo.size}${tag}`;
      await im.embed();
      xo.set(k, im.ref);
      ops += `q ${g}${f3(bw)} 0 0 ${f3(-bh)} ${f3(X)} ${f3(Y + bh)} cm /${k} Do Q\n`;
      // Words that had to be a picture can still be searched and copied.
      if (x.k === "text" && !x.r && x.text) {
        const lh = (x.size ?? 40) * (x.lh ?? 1.2), g2 = await ghost(wrapLines(x).map((t, q) => { const [ux, uy] = put(toUser, x.x, x.y + lh * q + lh / 2 + (x.size ?? 40) * 0.35), [vx, vy] = put(toUser, x.x + x.w, x.y + lh * q + lh / 2 + (x.size ?? 40) * 0.35); return { text: t, x: ux, y: uy, len: Math.min(x.w, t.length * (x.size ?? 40) * 0.5), size: x.size ?? 40, ang: Math.atan2(vy - uy, vx - ux) } as Line; }), pens, `${tag}h`);
        ops = `${g2.ops}${ops}`;
        g2.fonts.forEach((v2, k2) => fonts.set(k2, v2));
      }
    }
    if (objs.length) ops += "Q\n";
    if (xo.size) {
      const dct = rd.resources(page, "XObject");
      xo.forEach((v, k) => dct.set(N(k), v));
    }
    finish(page, rd, L, ops, fonts, gs);
    for (const m of p.marks ?? []) markNote(L, out, page, m);
    for (const n of p.notes ?? []) {
      if (!n.text.trim()) continue;
      const [x, y] = put(toUser, n.x, n.y), a = out.context.obj({ Type: "Annot", Subtype: "Text", Rect: [f3(x - 9), f3(y - 9), f3(x + 9), f3(y + 9)], Contents: L.PDFHexString.fromText(n.text), Name: "Comment", C: [1, 0.82, 0.25], F: 28, M: L.PDFString.fromDate(new Date()) });
      page.node.addAnnot(out.context.register(a));
    }
  }
  await addFields(L, out, pages, list);
  if (clean) tidyForm(L, out, list);
  if (o.flat) {
    try {
      const f = out.getForm();
      f.flatten({ updateFieldAppearances: false });
    } catch {}
  }
  if (gone.length) dropTraces(L, out, gone);
  else if (!same) out.catalog.delete(N("StructTreeRoot"));
  out.setProducer("Kitnuvo");
  sweep(L, out);
  return { bytes: await out.save({ updateFieldAppearances: false, addDefaultPage: false }), watch };
}

const lineIn = (l: Cut, q: Rect) => {
  const c = Math.cos(l.ang), s = Math.sin(l.ang);
  const P = [[0, 0], [l.len, 0], [0, 0.7 * l.size], [l.len, 0.7 * l.size]].map(([u, v]) => [l.x + u * c - v * s, l.y + u * s + v * c]);
  return Math.max(...P.map((p) => p[0])) > q.x0 && Math.min(...P.map((p) => p[0])) < q.x1 && Math.max(...P.map((p) => p[1])) > q.y0 && Math.min(...P.map((p) => p[1])) < q.y1;
};
const nearRect = (g: Glyph, rs: Rect[]) => rs.some((r) => inRect(g, { x0: r.x0 - 1, y0: r.y0 - 1, x1: r.x1 + 1, y1: r.y1 + 1 }));

/* ---------- notes, forms and leftovers ---------- */

function markNote(L: Lib, out: PDFDocument, page: PDFPage, m: NonNullable<Pg["marks"]>[0]) {
  const quads = m.cuts.map((c) => {
    const k = Math.cos(c.ang), s = Math.sin(c.ang), P = (u: number, v: number) => [c.x + u * k - v * s, c.y + u * s + v * k];
    return [P(0, 0.86 * c.size), P(c.len, 0.86 * c.size), P(0, -0.24 * c.size), P(c.len, -0.24 * c.size), P(0, -0.12 * c.size), P(c.len, -0.12 * c.size), P(0, 0.28 * c.size), P(c.len, 0.28 * c.size)];
  });
  const xs = quads.flatMap((q) => q.map((p) => p[0])), ys = quads.flatMap((q) => q.map((p) => p[1])), box = [Math.min(...xs) - 1, Math.min(...ys) - 1, Math.max(...xs) + 1, Math.max(...ys) + 1].map(f3);
  const c = rgb(m.color), t = (p: number[]) => `${f3(p[0])} ${f3(p[1])}`;
  const draw = quads.map((q, i) => m.kind === "Highlight" ? `${t(q[0])} m ${t(q[1])} l ${t(q[3])} l ${t(q[2])} l h f` : `${f3(Math.max(0.6, m.cuts[i].size * 0.07))} w ${m.kind === "Underline" ? `${t(q[4])} m ${t(q[5])} l S` : `${t(q[6])} m ${t(q[7])} l S`}`).join("\n");
  const ap = out.context.register(out.context.flateStream(`/G gs ${c} rg ${c} RG\n${draw}`, { Type: "XObject", Subtype: "Form", BBox: box, Resources: { ExtGState: { G: { Type: "ExtGState", BM: m.kind === "Highlight" ? "Multiply" : "Normal" } } } }));
  page.node.addAnnot(out.context.register(out.context.obj({ Type: "Annot", Subtype: m.kind, Rect: box, QuadPoints: quads.flatMap((q) => q.slice(0, 4).flat().map(f3)), C: c.split(" ").map(Number), F: 4, Contents: L.PDFHexString.fromText(m.text), AP: { N: ap } })));
}

/** Links, comments and form boxes under a hidden area go too. */
function dropNotes(L: Lib, out: PDFDocument, page: PDFPage, rects: Rect[]) {
  const a = page.node.Annots();
  if (!a) return;
  const keep = a.asArray().filter((x) => {
    const d = out.context.lookup(x), r = d instanceof L.PDFDict ? out.context.lookup(d.get(L.PDFName.of("Rect"))) : null;
    if (!(r instanceof L.PDFArray)) return true;
    const [p, q, s, t] = r.asArray().map((v) => (out.context.lookup(v) as unknown as { asNumber(): number }).asNumber()), hit = rects.some((k) => Math.max(p, s) > k.x0 + 1 && Math.min(p, s) < k.x1 - 1 && Math.max(q, t) > k.y0 + 1 && Math.min(q, t) < k.y1 - 1);
    if (hit && x instanceof L.PDFRef) out.context.delete(x);
    return !hit;
  });
  page.node.set(L.PDFName.of("Annots"), out.context.obj(keep) as PDFArray);
}

async function fillForm(L: Lib, doc: PDFDocument, vals: Record<string, string | boolean | string[]> | undefined, id: number) {
  if (!vals || !Object.keys(vals).length) return;
  const N = (s: string) => L.PDFName.of(s), form = doc.getForm();
  form.deleteXFA();
  let font: Awaited<ReturnType<PDFDocument["embedFont"]>> | null = null, raw = false;
  for (const [name, v] of Object.entries(vals)) {
    const f = form.getFieldMaybe(name);
    if (!f) continue;
    try {
      if (f instanceof L.PDFTextField) {
        const t = String(v), max = f.getMaxLength();
        f.setText(max ? t.slice(0, max) : t);
        font ??= await doc.embedFont(L.StandardFonts.Helvetica);
        f.updateAppearances(font);
      } else if (f instanceof L.PDFDropdown || f instanceof L.PDFOptionList) {
        const pick = (Array.isArray(v) ? v : [String(v)]).filter(Boolean), opts = (await widgetNames(id, name)) ?? [];
        const shown = pick.map((x) => opts.find((q) => q.v === x)?.t ?? x);
        if (!shown.length) f.clear();
        else f.select(shown);
        font ??= await doc.embedFont(L.StandardFonts.Helvetica);
        f.updateAppearances(font);
      } else {
        // Ticks and round buttons: switch on the look the file itself has for this answer.
        const on = v === false || v === "" ? "Off" : String(v);
        let set = "Off";
        for (const w of f.acroField.getWidgets()) {
          const states = w.getAppearances()?.normal, keys = states instanceof L.PDFDict ? states.keys().map((k) => k.decodeText()) : [], hit = v === true ? keys.find((k) => k !== "Off") : keys.find((k) => k === on);
          w.setAppearanceState(N(hit ?? "Off"));
          if (hit && hit !== "Off") set = hit;
        }
        f.acroField.dict.set(N("V"), N(set));
      }
    } catch {
      // Letters the form's font doesn't have: store them, and let the PDF reader draw them.
      f.acroField.dict.set(N("V"), L.PDFHexString.fromText(String(v)));
      for (const w of f.acroField.getWidgets()) w.dict.delete(N("AP"));
      raw = true;
    }
  }
  if (raw) form.acroForm.dict.set(N("NeedAppearances"), L.PDFBool.True);
}
async function widgetNames(id: number, name: string) {
  const s = srcs.get(id)!;
  for (let n = 1; n <= s.doc.numPages; n++) {
    const w = (await widgetsOf({ id: "", src: id, n, r: 0, w: 1, h: 1, objs: [] })).find((x) => x.name === name);
    if (w) return w.options;
  }
}

async function addFields(L: Lib, out: PDFDocument, pages: Pg[], list: PDFPage[]) {
  if (!pages.some((p) => p.fields?.length)) return;
  const form = out.getForm(), font = await out.embedFont(L.StandardFonts.Helvetica);
  const free = (n: string) => {
    let k = n.trim().replace(/\./g, " ") || "Field";
    for (let i = 2; form.getFieldMaybe(k); i++) k = `${n.trim() || "Field"} ${i}`;
    return k;
  };
  for (const [i, p] of pages.entries()) for (const f of p.fields ?? []) {
    const fr = await frameOf(p), m = seenToUser(fr, p.r) as M, a = put(m, f.x, f.y), b = put(m, f.x + f.w, f.y + f.h), R = (fr.rot + p.r) % 360;
    // On a turned page the box is described upright, then turned around its corner.
    const c = put(m, f.x, f.y + f.h), at = R ? { x: c[0], y: c[1], width: f.w, height: f.h, rotate: L.degrees(R) } : { x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), width: f.w, height: f.h };
    const look = { ...at, borderWidth: 0.75, borderColor: L.rgb(0.45, 0.5, 0.55), backgroundColor: L.rgb(0.965, 0.975, 1), textColor: L.rgb(0.07, 0.09, 0.15) };
    if (f.type === "check") form.createCheckBox(free(f.name)).addToPage(list[i], look);
    else if (f.type === "list") {
      const q = form.createDropdown(free(f.name));
      q.setOptions(f.options?.length ? f.options : ["Yes", "No"]);
      q.addToPage(list[i], { ...look, font });
      q.setFontSize(Math.min(12, f.h * 0.6));
    } else {
      const q = form.createTextField(free(f.name));
      if (f.type === "lines") q.enableMultiline();
      q.addToPage(list[i], { ...look, font });
      q.setFontSize(f.type === "lines" ? 11 : Math.min(12, Math.max(6, f.h * 0.6)));
    }
  }
  form.updateFieldAppearances(font);
}

/** Removes form boxes that no longer stand on any page, with the answers in them. */
function tidyForm(L: Lib, out: PDFDocument, list: PDFPage[]) {
  const af = out.catalog.getAcroForm();
  if (!af) return;
  const N = (s: string) => L.PDFName.of(s), on = new Set<PDFObject>();
  for (const p of list) for (const a of p.node.Annots()?.asArray() ?? []) {
    const d = out.context.lookup(a);
    if (d) on.add(d);
  }
  const prune = (refs: PDFObject[]): PDFObject[] =>
    refs.filter((r) => {
      const d = out.context.lookup(r);
      if (!(d instanceof L.PDFDict)) return false;
      const kids = out.context.lookup(d.get(N("Kids")));
      if (kids instanceof L.PDFArray) {
        const left = prune(kids.asArray());
        d.set(N("Kids"), out.context.obj(left) as PDFArray);
        return left.length > 0;
      }
      return on.has(d);
    });
  const top = out.context.lookup(af.dict.get(N("Fields")));
  if (top instanceof L.PDFArray) af.dict.set(N("Fields"), out.context.obj(prune(top.asArray())) as PDFArray);
  af.dict.delete(N("XFA"));
}

/** Copies of hidden words can sit in bookmarks, the reading order for screen readers and the file's details. */
function dropTraces(L: Lib, out: PDFDocument, gone: string[]) {
  const N = (s: string) => L.PDFName.of(s), cat = out.catalog, words = gone.map((t) => t.toLowerCase().replace(/\s+/g, " ").trim()).filter((t) => t.length > 2);
  const has = (t: string) => {
    const s = t.toLowerCase().replace(/\s+/g, " ").trim();
    return s.length > 2 && words.some((w) => s.includes(w) || w.includes(s));
  };
  const str = (o: PDFObject | undefined) => (o instanceof L.PDFString || o instanceof L.PDFHexString ? o.decodeText() : "");
  cat.delete(N("StructTreeRoot"));
  cat.delete(N("MarkInfo"));
  const seenO = new Set<PDFObject>(), dirty = (d: PDFObject | undefined): boolean => {
    for (let x = out.context.lookup(d); x instanceof L.PDFDict && !seenO.has(x); x = out.context.lookup(x.get(N("Next")))) {
      seenO.add(x);
      if (has(str(out.context.lookup(x.get(N("Title"))))) || dirty(x.get(N("First")))) return true;
    }
    return false;
  };
  const ol = out.context.lookup(cat.get(N("Outlines")));
  if (ol instanceof L.PDFDict && dirty(ol.get(N("First")))) cat.delete(N("Outlines"));
  const info = out.context.lookup(out.context.trailerInfo.Info);
  let touched = false;
  if (info instanceof L.PDFDict) for (const k of ["Title", "Subject", "Keywords", "Author"]) if (has(str(out.context.lookup(info.get(N(k)))))) (info.delete(N(k)), (touched = true));
  if (touched || cat.get(N("Metadata"))) cat.delete(N("Metadata"));
}

/** Leaves out everything nothing points to any more: removed pages, old page text, unused pictures. */
function sweep(L: Lib, out: PDFDocument) {
  const ctx = out.context, live = new Set<PDFRef>(), todo: (PDFObject | undefined)[] = [ctx.trailerInfo.Root, ctx.trailerInfo.Info];
  while (todo.length) {
    const o = todo.pop();
    if (!o) continue;
    if (o instanceof L.PDFRef) {
      if (live.has(o)) continue;
      live.add(o);
      todo.push(ctx.lookup(o));
    } else if (o instanceof L.PDFArray) todo.push(...o.asArray());
    else if (o instanceof L.PDFDict) todo.push(...o.values());
    else if (o instanceof L.PDFStream) todo.push(...o.dict.values());
  }
  for (const [r] of ctx.enumerateIndirectObjects()) if (!live.has(r)) ctx.delete(r);
}
export { answer };
