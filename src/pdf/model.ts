"use client";

// The PDF being edited: its pages, what was changed on them, and how a page is drawn on screen.
import type { PDFDocumentProxy } from "pdfjs-dist";
import type { PDFDocument } from "pdf-lib";
import { baseName, canvasBlob, drawTo, loadBitmap, makeCanvas, ocrWorker, openPdfAsIs, pdfLib } from "@/lib/helpers";
import type { Obj } from "@/lib/paint";
import { PageReader, toLines, type Cut, type FontInfo, type Line, type Sty } from "./content";

export const uid = () => Math.random().toString(36).slice(2, 9);

/** Text of the file that was changed. `runs`: how many characters have which style. */
export type EditSty = Sty & { family?: string };
export type Edit = { id: string; cut: Cut[]; paper?: string; text: string; was: string; runs: [number, EditSty][]; x: number; y: number; ang: number; lead: number; wrap: number; align: "left" | "center" };
export type Note = { id: string; x: number; y: number; text: string };
/** Words marked with a real highlight, underline or strike-out. Boxes are in PDF units. */
export type Mark = { id: string; kind: "Highlight" | "Underline" | "StrikeOut"; color: string; cuts: Cut[]; text: string };
export type Field = { id: string; type: "text" | "lines" | "check" | "list" | "date"; name: string; x: number; y: number; w: number; h: number; options?: string[] };
/** One page: from a file (src, n) or blank. `r` is an extra turn the user added. w/h: size as seen before that turn. */
export type Pg = { id: string; src: number | null; n: number; r: number; w: number; h: number; objs: Obj[]; edits?: Edit[]; notes?: Note[]; marks?: Mark[]; fields?: Field[]; ocr?: Line[] };
export type Val = string | boolean | string[];
/** Answers typed into the form of each file. */
export type Doc = { pages: Pg[]; vals: Record<number, Record<string, Val>> };

/** A box to fill in, as seen on the unturned page. */
export type Widget = { name: string; type: "text" | "check" | "radio" | "choice" | "button" | "sign"; x: number; y: number; w: number; h: number; value: Val; on?: string; options?: { v: string; t: string }[]; lines?: boolean; max?: number; comb?: boolean; ro?: boolean; size?: number; multi?: boolean; pw?: boolean };
export type Src = { id: number; key: string; name: string; blob: Blob; doc: PDFDocumentProxy; /** It was locked, and this is the unlocked copy. */ wasLocked?: boolean; pristine?: Promise<PDFDocument>; reader?: PageReader; lines: Map<number, Promise<PageText>>; codes: Map<string, Map<string, number>>; fonts: Map<string, FontInfo>; learned: Set<number>; widgets: Map<number, Promise<Widget[]>> };
export type PageText = { lines: Line[]; /** Nothing but a picture. */ scan: boolean; odd: boolean; /** Some letters don't say what they are, so searching can miss words. */ blind?: boolean };

export const srcs = new Map<number, Src>();
let sid = 0;
export const seen = (p: Pg) => (p.r % 180 ? [p.h, p.w] : [p.w, p.h]) as [number, number];

export class Locked extends Error {
  file: File;
  wrong: boolean;
  constructor(f: File, wrong = false) {
    super(wrong ? "That password doesn't open this PDF." : `${f.name} needs its password.`);
    this.file = f;
    this.wrong = wrong;
  }
}
export async function addSrc(f: Blob, name: string, o: { password?: string; key?: string; wasLocked?: boolean } = {}): Promise<Src> {
  let blob = f, wasLocked = o.wasLocked;
  const head = new TextDecoder("latin1").decode(await f.slice(-Math.min(f.size, 4096)).arrayBuffer());
  let doc: PDFDocumentProxy | null = null;
  const unlock = async (pw: string) => {
    const { qpdf } = await import("@/lib/qpdf");
    const out = await qpdf(new Uint8Array(await f.arrayBuffer()), [`--password=${pw}`, "--decrypt", "IN", "OUT"]);
    blob = new Blob([out as BlobPart], { type: "application/pdf" });
    wasLocked = true;
  };
  try {
    if (o.password !== undefined) await unlock(o.password);
    doc = await openPdfAsIs(blob);
    // Opens without a password but is still encrypted inside: unlock a copy, so it can be changed.
    if (!wasLocked && (/\/Encrypt\b/.test(head) || (await doc.getPermissions()) !== null)) {
      await unlock("");
      doc = await openPdfAsIs(blob);
    }
  } catch (e) {
    const m = String((e as Error).message);
    if (/password/i.test(m)) throw new Locked(new File([f], name, { type: "application/pdf" }), o.password !== undefined);
    throw new Error(`${name} couldn't be opened as a PDF.`);
  }
  const s: Src = { id: ++sid, key: o.key ?? uid() + uid(), name, blob, doc, wasLocked, lines: new Map(), codes: new Map(), fonts: new Map(), learned: new Set(), widgets: new Map() };
  srcs.set(s.id, s);
  return s;
}
export type Ask = (name: string, wrong: boolean) => Promise<string | null>;
export async function openAny(files: File[], ask?: Ask): Promise<{ pages: Pg[]; name: string }> {
  const pages: Pg[] = [];
  for (const f of files) {
    if (f.type === "application/pdf" || /\.pdf$/i.test(f.name)) {
      let s: Src | undefined, password: string | undefined;
      while (!s) {
        try {
          s = await addSrc(f, f.name, { password });
        } catch (e) {
          if (!(e instanceof Locked) || !ask) throw e;
          const a = await ask(f.name, e.wrong);
          if (a === null) throw new DOMException("", "AbortError");
          password = a;
        }
      }
      for (let i = 1; i <= s.doc.numPages; i++) {
        const v = (await s.doc.getPage(i)).getViewport({ scale: 1 });
        pages.push({ id: uid(), src: s.id, n: i, r: 0, w: v.width, h: v.height, objs: [] });
      }
    } else if (f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name)) {
      // A picture becomes a one-page PDF first, so it can do everything other pages can.
      const L = await pdfLib(), b = await loadBitmap(f), k = Math.min(595 / b.width, 842 / b.height), d = await L.PDFDocument.create(), c = drawTo(b, b.width, b.height, true).canvas;
      const pg = d.addPage([b.width * k, b.height * k]);
      pg.drawImage(await d.embedJpg(await (await canvasBlob(c, "image/jpeg", 0.92)).arrayBuffer()), { x: 0, y: 0, width: b.width * k, height: b.height * k });
      const s = await addSrc(new Blob([(await d.save()) as BlobPart], { type: "application/pdf" }), `${baseName(f.name)}.pdf`);
      pages.push({ id: uid(), src: s.id, n: 1, r: 0, w: b.width * k, h: b.height * k, objs: [] });
    }
  }
  if (!pages.length) throw new Error("Choose a PDF or some pictures.");
  return { pages, name: baseName(files[0].name) };
}

/* ---------- places on the page ---------- */

/** What the PDF says about the page's frame, for turning "as seen" places into the file's own. */
export type Frame = { x: number; y: number; w: number; h: number; rot: number };
const frames = new Map<string, Frame>();
export async function frameOf(p: Pg): Promise<Frame> {
  if (p.src === null) return { x: 0, y: 0, w: p.w, h: p.h, rot: 0 };
  const k = `${p.src}|${p.n}`;
  if (!frames.has(k)) {
    const g = await srcs.get(p.src)!.doc.getPage(p.n), [a, b, c, d] = g.view;
    frames.set(k, { x: Math.min(a, c), y: Math.min(b, d), w: Math.abs(c - a), h: Math.abs(d - b), rot: ((g.rotate % 360) + 360) % 360 });
  }
  return frames.get(k)!;
}
type M = [number, number, number, number, number, number];
/** From "as seen" (top left, downwards) to the file's own places, for a page shown with `extra` more turns. */
export function seenToUser(f: Frame, extra: number): M {
  const R = (f.rot + extra + 360) % 360;
  if (R === 90) return [0, 1, 1, 0, f.x, f.y];
  if (R === 180) return [-1, 0, 0, 1, f.x + f.w, f.y];
  if (R === 270) return [0, -1, -1, 0, f.x + f.w, f.y + f.h];
  return [1, 0, 0, -1, f.x, f.y + f.h];
}
export const invert = ([a, b, c, d, e, f]: M): M => {
  const k = a * d - b * c;
  return [d / k, -b / k, -c / k, a / k, (c * f - d * e) / k, (b * e - a * f) / k];
};
export const put = (m: M, x: number, y: number): [number, number] => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
/** The four corners of a strip of text, as seen, and its angle on screen. */
export function stripBox(c: Cut & { asc?: number; desc?: number }, toSeen: M) {
  const k = Math.cos(c.ang), s = Math.sin(c.ang), up = (c.asc ?? 0.78) * c.size, dn = (c.desc ?? 0.22) * c.size;
  const P = (u: number, v: number) => put(toSeen, c.x + u * k - v * s, c.y + u * s + v * k);
  const a = P(0, up), b = P(c.len, up), d = P(0, -dn), o = P(0, 0);
  return { x: a[0], y: a[1], w: Math.hypot(b[0] - a[0], b[1] - a[1]), h: Math.hypot(d[0] - a[0], d[1] - a[1]), deg: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, base: Math.hypot(o[0] - a[0], o[1] - a[1]), quad: [a, b, P(c.len, -dn), d] as [number, number][] };
}

/* ---------- reading the text ---------- */

export async function pristine(s: Src): Promise<PDFDocument> {
  const L = await pdfLib();
  s.pristine ??= s.blob.arrayBuffer().then((b) => L.PDFDocument.load(b, { ignoreEncryption: true, updateMetadata: false }));
  s.pristine.catch(() => (s.pristine = undefined));
  const d = await s.pristine;
  s.reader ??= new PageReader(L, d);
  return d;
}
export function textOf(src: number, n: number): Promise<PageText> {
  const s = srcs.get(src)!;
  let p = s.lines.get(n);
  if (!p) {
    p = pristine(s).then((d) => {
      const page = d.getPage(n - 1), r = s.reader!.read(page), { x, y, width, height } = page.getCropBox();
      learn(s, r.fonts.values(), r.glyphs);
      s.learned.add(n);
      const g = r.glyphs.filter((q) => q.x > x - 5 && q.x < x + width + 5 && q.y > y - 5 && q.y < y + height + 5);
      const lines = toLines(g), big = r.shapes.some((q) => q.kind === "image" && (Math.min(q.x1, x + width) - Math.max(q.x0, x)) * (Math.min(q.y1, y + height) - Math.max(q.y0, y)) > width * height * 0.55);
      return { lines, scan: big && lines.every((l) => l.hidden), odd: r.odd, blind: g.some((q) => !q.uni && q.mode !== 3) };
    });
    p.catch(() => s.lines.delete(n));
    s.lines.set(n, p);
  }
  return p;
}
/** Pictures, boxes and rules on a page, in the file's own places. */
export async function shapesOf(src: number, n: number) {
  const s = srcs.get(src)!, d = await pristine(s);
  return s.reader!.read(d.getPage(n - 1)).shapes;
}
function learn(s: Src, fonts: Iterable<FontInfo>, glyphs: { font: FontInfo; uni: string; code: number; n: number }[]) {
  for (const f of fonts) if (!s.fonts.has(f.sig)) {
    s.fonts.set(f.sig, f);
    const m = new Map<string, number>();
    if (f.full && f.ok) for (let c = 32; c < 256; c++) {
      const u = f.uni(c);
      if (u && [...u].length === 1 && f.width(c) > 0 && !m.has(u)) m.set(u, c);
    }
    s.codes.set(f.sig, m);
  }
  for (const g of glyphs) {
    if (!g.font.ok || !g.uni || g.n !== g.font.bytes) continue;
    const m = s.codes.get(g.font.sig)!, u = g.uni === "\u00a0" ? " " : g.uni;
    if ([...u].length === 1 && !m.has(u)) m.set(u, g.code);
  }
}
/** Which letters each font of the file really has is known only after reading every page. */
export async function learnAll(s: Src, step?: (k: number) => void) {
  for (let i = 1; i <= s.doc.numPages && i <= 400; i++) {
    if (s.learned.has(i)) continue;
    await textOf(s.id, i).catch(() => null);
    step?.(i / s.doc.numPages);
    if (i % 4 === 0) await new Promise((r) => setTimeout(r));
  }
}
/** The lines on a page: from the file, or read from the picture of a scan. */
export async function linesOf(p: Pg): Promise<PageText> {
  if (p.ocr) return { lines: p.ocr, scan: true, odd: false };
  if (p.src === null) return { lines: [], scan: false, odd: false };
  return textOf(p.src, p.n);
}

/** Reads a scanned page. The lines come back in the file's own places, so turning the page later is fine. */
export async function ocrPage(p: Pg, step: (k: number, s: string) => void): Promise<Line[]> {
  const S = Math.min(3, 2600 / Math.max(...seen(p))), c = await raster({ ...p, edits: undefined }, S);
  const w = await ocrWorker((k, s) => step(k, s));
  const { data } = await w.recognize(await canvasBlob(c), {}, { blocks: true });
  const m = seenToUser(await frameOf(p), p.r), out: Line[] = [];
  for (const b of data.blocks ?? []) for (const q of b.paragraphs) for (const l of q.lines) {
    const words = l.words.filter((x) => x.confidence > 25 && x.text.trim());
    const text = words.map((x) => x.text).join(" ").trim();
    if (!text) continue;
    const x0 = Math.min(...words.map((x) => x.bbox.x0)) / S, x1 = Math.max(...words.map((x) => x.bbox.x1)) / S;
    // The height of the letters says how big the type is: with tails and tall letters it is most of the size.
    const sizes = words.filter((x) => /[\p{L}\d]/u.test(x.text)).map((x) => (x.bbox.y1 - x.bbox.y0) / S / ((/[A-Zbdfhklt\d]/.test(x.text) ? 0.72 : 0.5) + (/[gjpqy,;()]/.test(x.text) ? 0.21 : 0))).sort((a, b) => a - b), size = sizes[sizes.length >> 1] ?? (words[0].bbox.y1 - words[0].bbox.y0) / S;
    // The line on the paper may lean a little: follow the bottoms of its letters.
    const b0 = l.baseline, lean = b0 && b0.x1 - b0.x0 > 40 ? Math.max(-0.05, Math.min(0.05, (b0.y1 - b0.y0) / (b0.x1 - b0.x0))) : 0, low = Math.max(...words.map((x) => x.bbox.y1)) / S, base = (x: number) => (b0 ? Math.min(low, (b0.y0 + (x * S - b0.x0) * lean) / S) : low);
    const ax = put(m, x0, base(x0)), bx = put(m, x1, base(x1)), up = Math.max(...words.map((x) => base(x.bbox.x0 / S) - x.bbox.y0 / S)), down = Math.max(0, ...words.map((x) => x.bbox.y1 / S - base(x.bbox.x1 / S))), len = Math.hypot(bx[0] - ax[0], bx[1] - ax[1]);
    out.push({ id: uid(), x: ax[0], y: ax[1], ang: Math.atan2(bx[1] - ax[1], bx[0] - ax[0]), len, size, asc: up / size, desc: down / size, text, sty: [...Array(text.length)].fill(0), styles: [{ sig: "", name: "Scan", bold: false, italic: false, serif: false, mono: false, size, color: "#111111" }], ocr: true, sure: words.reduce((a, x) => a + x.confidence, 0) / words.length, pos: [...Array(text.length + 1)].map((_, i) => (len * i) / text.length) });
  }
  return out;
}

/* ---------- forms ---------- */

type Ann = { subtype: string; fieldType?: string; fieldName?: string; fieldValue?: unknown; rect: number[]; checkBox?: boolean; radioButton?: boolean; pushButton?: boolean; exportValue?: string; buttonValue?: string; options?: { exportValue: string; displayValue: string }[]; multiLine?: boolean; maxLen?: number; comb?: boolean; readOnly?: boolean; multiSelect?: boolean; password?: boolean; hidden?: boolean; defaultAppearanceData?: { fontSize: number } };
export function widgetsOf(p: Pg): Promise<Widget[]> {
  if (p.src === null) return Promise.resolve([]);
  const s = srcs.get(p.src)!;
  let w = s.widgets.get(p.n);
  if (!w) {
    w = (async () => {
      const g = await s.doc.getPage(p.n), m = invert(seenToUser(await frameOf(p), 0)), out: Widget[] = [];
      for (const a of (await g.getAnnotations()) as Ann[]) {
        if (a.subtype !== "Widget" || !a.fieldName || a.hidden) continue;
        const [q, r] = [put(m, a.rect[0], a.rect[1]), put(m, a.rect[2], a.rect[3])];
        const base = { name: a.fieldName, x: Math.min(q[0], r[0]), y: Math.min(q[1], r[1]), w: Math.abs(q[0] - r[0]), h: Math.abs(q[1] - r[1]), ro: a.readOnly, size: a.defaultAppearanceData?.fontSize };
        const v = a.fieldValue;
        if (a.fieldType === "Tx") out.push({ ...base, type: "text", value: String(v ?? ""), lines: a.multiLine, max: a.maxLen || undefined, comb: a.comb, pw: a.password });
        else if (a.fieldType === "Sig") out.push({ ...base, type: "sign", value: "" });
        else if (a.fieldType === "Ch") out.push({ ...base, type: "choice", multi: a.multiSelect, value: a.multiSelect ? (Array.isArray(v) ? (v as string[]) : []) : String((Array.isArray(v) ? v[0] : v) ?? ""), options: (a.options ?? []).map((o) => ({ v: o.exportValue, t: o.displayValue })) });
        else if (a.checkBox) out.push({ ...base, type: "check", on: a.exportValue ?? "Yes", value: v !== undefined && v !== null && v !== "Off" && v === (a.exportValue ?? "Yes") });
        else if (a.radioButton) out.push({ ...base, type: "radio", on: a.buttonValue ?? "", value: String(v ?? "Off") });
      }
      return out;
    })();
    w.catch(() => s.widgets.delete(p.n));
    s.widgets.set(p.n, w);
  }
  return w;
}
export const answer = (w: Widget, vals?: Record<string, Val>): Val => {
  const v = vals?.[w.name];
  if (v === undefined) return w.value;
  return w.type === "check" && typeof v === "string" ? v === w.on : v;
};
/** Draws the answers on a page picture, `turn` as shown. */
export function drawAnswers(c: CanvasRenderingContext2D, ws: Widget[], vals?: Record<string, Val>) {
  for (const w of ws) {
    const v = answer(w, vals);
    c.save();
    c.beginPath();
    c.rect(w.x, w.y, w.w, w.h);
    c.clip();
    c.fillStyle = c.strokeStyle = "#111";
    if ((w.type === "check" && v === true) || (w.type === "radio" && v === w.on)) {
      if (w.type === "radio") (c.beginPath(), c.arc(w.x + w.w / 2, w.y + w.h / 2, Math.min(w.w, w.h) * 0.25, 0, 7), c.fill());
      else ((c.lineWidth = Math.max(1, w.h * 0.12)), c.beginPath(), c.moveTo(w.x + w.w * 0.2, w.y + w.h * 0.52), c.lineTo(w.x + w.w * 0.42, w.y + w.h * 0.76), c.lineTo(w.x + w.w * 0.8, w.y + w.h * 0.24), c.stroke());
    } else if (w.type === "text" || w.type === "choice") {
      const t = Array.isArray(v) ? v.join(", ") : w.type === "choice" ? (w.options?.find((o) => o.v === v)?.t ?? String(v)) : String(v);
      const size = Math.min(w.size || (w.lines ? 11 : 12), w.lines ? 99 : w.h * 0.68);
      c.font = `${size}px Helvetica, Arial, sans-serif`;
      c.textBaseline = w.lines ? "top" : "middle";
      if (w.comb && w.max) [...t].forEach((ch, i) => ((c.textAlign = "center"), c.fillText(ch, w.x + (w.w / w.max!) * (i + 0.5), w.y + w.h / 2)));
      else (w.lines ? t.split("\n") : [t]).forEach((l, i) => c.fillText(l, w.x + 2, w.lines ? w.y + 3 + i * size * 1.16 : w.y + w.h / 2));
    }
    c.restore();
  }
}

/* ---------- pictures of pages ---------- */

const rasters = new Map<string, Promise<HTMLCanvasElement>>();
const changed = new Map<string, Promise<PDFDocumentProxy>>();
export const pageKey = (p: Pg) => `${p.src ?? p.id}|${p.n}|${p.r}${p.edits?.length ? `|${p.edits.map((e) => JSON.stringify([e.id, e.text, e.runs, e.x, e.y, e.wrap, e.align])).join()}` : ""}`;
/** The page as a picture, `scale` pixels per point. Recent ones are kept. `forms`: draw boxes to fill in and notes that are already in the file. */
export function raster(p: Pg, scale: number, extras = true): Promise<HTMLCanvasElement> {
  const key = `${pageKey(p)}|${scale.toFixed(2)}|${extras}`;
  const hit = rasters.get(key);
  if (hit) return hit;
  const job = (async () => {
    const [w, h] = seen(p);
    const { canvas, ctx } = makeCanvas(w * scale, h * scale);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    if (p.src !== null) {
      let doc = srcs.get(p.src)!.doc, n = p.n;
      if (p.edits?.length) {
        // Changed text is drawn by building the changed page for real, so what you see is what is saved.
        const k = pageKey({ ...p, r: 0 });
        if (!changed.has(k)) {
          const j = import("./build").then((m) => m.onePage(p)).then((b) => openPdfAsIs(new Blob([b as BlobPart])));
          j.catch(() => changed.delete(k));
          changed.set(k, j);
          if (changed.size > 24) {
            const [old] = changed.keys(), d = changed.get(old)!;
            changed.delete(old);
            void d.then((x) => x.loadingTask.destroy()).catch(() => {});
          }
        }
        doc = await changed.get(k)!;
        n = 1;
      }
      const page = await doc.getPage(n);
      await page.render({ canvas, canvasContext: ctx, viewport: page.getViewport({ scale, rotation: (page.rotate + p.r) % 360 }), annotationMode: extras ? 2 : 0 } as never).promise;
    }
    return canvas;
  })();
  rasters.set(key, job);
  job.catch(() => rasters.delete(key));
  if (rasters.size > 60) rasters.delete(rasters.keys().next().value!);
  return job;
}
/** Lets go of files that no open document uses any more. */
export function forget(ids: Iterable<number>) {
  for (const i of ids) {
    const s = srcs.get(i);
    if (!s) continue;
    void s.doc.loadingTask.destroy();
    srcs.delete(i);
    for (const k of [...rasters.keys()]) if (k.startsWith(`${i}|`)) rasters.delete(k);
    for (const k of [...changed.keys()]) if (k.startsWith(`${i}|`)) changed.delete(k);
    for (const k of [...frames.keys()]) if (k.startsWith(`${i}|`)) frames.delete(k);
  }
}

/* ---------- extras on the picture ---------- */

/** Turns the drawing so that places on the unturned page land where they are seen. */
export const turned = (p: Pg): M => (p.r === 90 ? [0, 1, -1, 0, p.h, 0] : p.r === 180 ? [-1, 0, 0, -1, p.w, p.h] : p.r === 270 ? [0, -1, 1, 0, 0, p.w] : [1, 0, 0, 1, 0, 0]);
export type Extras = { ws: Widget[]; frame: Frame };
export const extrasOf = async (p: Pg): Promise<Extras> => ({ ws: await widgetsOf(p).catch(() => []), frame: await frameOf(p) });
/** Answers, marks, notes and new form boxes, drawn over a page picture. */
export function decorate(c: CanvasRenderingContext2D, p: Pg, x: Extras, vals?: Record<string, Val>, o: { answers?: boolean; fields?: boolean } = {}) {
  if (o.answers !== false && x.ws.length) {
    c.save();
    c.transform(...turned(p));
    drawAnswers(c, x.ws, vals);
    c.restore();
  }
  const m = invert(seenToUser(x.frame, p.r));
  for (const k of p.marks ?? []) {
    c.save();
    c.fillStyle = c.strokeStyle = k.color;
    if (k.kind === "Highlight") c.globalCompositeOperation = "multiply";
    for (const cut of k.cuts) {
      const at = (u: number, v: number) => put(m, cut.x + u * Math.cos(cut.ang) - v * Math.sin(cut.ang), cut.y + u * Math.sin(cut.ang) + v * Math.cos(cut.ang)), S = cut.size;
      c.beginPath();
      if (k.kind === "Highlight") ([[0, 0.86], [cut.len, 0.86], [cut.len, -0.24], [0, -0.24]].forEach(([u, v], i) => c[i ? "lineTo" : "moveTo"](...at(u, v * S))), c.fill());
      else {
        const v = k.kind === "Underline" ? -0.12 * S : 0.28 * S;
        c.lineWidth = Math.max(0.6, S * 0.07);
        c.moveTo(...at(0, v));
        c.lineTo(...at(cut.len, v));
        c.stroke();
      }
    }
    c.restore();
  }
  if (o.fields !== false) for (const f of p.fields ?? []) {
    c.save();
    c.fillStyle = "#f6f9ff";
    c.strokeStyle = "#738090";
    c.lineWidth = 0.75;
    c.fillRect(f.x, f.y, f.w, f.h);
    c.strokeRect(f.x, f.y, f.w, f.h);
    c.restore();
  }
}
