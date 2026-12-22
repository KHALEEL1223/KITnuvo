// PDF family (pdf-lib for editing, pdf.js for reading and rendering).
import { strToU8, zipSync } from "fflate";
import { baseName, canvasBlob, checkAbort, file, files, loadBitmap, makeCanvas, needFiles, openPdf, parseRanges, pdfLib, text } from "@/lib/helpers";
import type { FileItem, Item, OptionField, Options, RunContext, Tool } from "@/lib/types";
import { parseCsv } from "../basic";
import { nf, sel, statsItem, tog, txt } from "./factory";

const PDF = "application/pdf,.pdf";
const pdfOut = (b: Uint8Array, name: string) => file(new Blob([b as BlobPart], { type: "application/pdf" }), name);
const A4: [number, number] = [595.28, 841.89], LETTER: [number, number] = [612, 792];
type PdfJsDoc = Awaited<ReturnType<typeof openPdf>>;

async function render(pdf: PdfJsDoc, i: number, scale: number, bg = "#fff") {
  const page = await pdf.getPage(i), vp = page.getViewport({ scale });
  const { canvas, ctx } = makeCanvas(vp.width, vp.height);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, vp.width, vp.height);
  await page.render({ canvas, canvasContext: ctx, viewport: vp } as never).promise;
  return { canvas, ctx, vp, page };
}
/** Text of each page, grouped into lines by y position. */
async function pageLines(pdf: PdfJsDoc, i: number) {
  const page = await pdf.getPage(i), tc = await page.getTextContent();
  const rows = new Map<number, { x: number; s: string; w: number }[]>();
  for (const it of tc.items as { str: string; transform: number[]; width: number }[]) {
    if (!it.str) continue;
    const y = Math.round(it.transform[5] / 2) * 2;
    rows.set(y, [...(rows.get(y) ?? []), { x: it.transform[4], s: it.str, w: it.width }]);
  }
  return [...rows].sort((a, b) => b[0] - a[0]).map(([y, parts]) => ({ y, parts: parts.sort((a, b) => a.x - b.x) }));
}
const lineText = (parts: { x: number; s: string; w: number }[]) => parts.reduce((acc, p, i) => acc + (i && p.x - (parts[i - 1].x + parts[i - 1].w) > 3 ? " " : "") + p.s, "").replace(/\s+/g, " ").trim();
async function allText(f: FileItem, ctx?: RunContext) {
  const pdf = await openPdf(f.blob), pages: string[][] = [];
  for (let i = 1; i <= pdf.numPages; i++) {
    ctx?.progress((i - 1) / pdf.numPages, `Reading page ${i}`);
    pages.push((await pageLines(pdf, i)).map((l) => lineText(l.parts)));
  }
  return pages;
}

/** Load → modify with pdf-lib → save. */
function edit(id: string, name: string, blurb: string, keywords: string[], options: OptionField[], fn: (doc: import("pdf-lib").PDFDocument, lib: typeof import("pdf-lib"), o: Options) => Promise<void> | void, suffix = id.replace(/^pdf-|-pdf$/g, "")): Tool {
  return {
    id, name, category: "pdf", blurb, keywords, input: { kind: "files", accept: PDF, label: "PDF" }, output: "pdf", options,
    async run(items, o) {
      const [f] = needFiles(items, "a PDF"), lib = await pdfLib();
      const doc = await lib.PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true });
      await fn(doc, lib, o);
      return [pdfOut(await doc.save(), `${baseName(f.name)}-${suffix}.pdf`)];
    },
  };
}
/** Rebuild a PDF from rendered (and optionally processed) page images. */
function raster(id: string, name: string, blurb: string, keywords: string[], options: OptionField[], process: (c: HTMLCanvasElement, cx: CanvasRenderingContext2D, o: Options, pageText: Awaited<ReturnType<typeof pageLines>>, vpScale: number) => void, bg = "#fff"): Tool {
  return {
    id, name, category: "pdf", blurb, keywords, input: { kind: "files", accept: PDF, label: "PDF" }, output: "pdf", options,
    async run(items, o, ctx) {
      const [f] = needFiles(items, "a PDF"), pdf = await openPdf(f.blob), { PDFDocument } = await pdfLib(), out = await PDFDocument.create();
      for (let i = 1; i <= pdf.numPages; i++) {
        checkAbort(ctx.signal);
        ctx.progress((i - 1) / pdf.numPages, `Processing page ${i} of ${pdf.numPages}`);
        const { canvas, ctx: c, vp } = await render(pdf, i, 2, bg);
        process(canvas, c, o, await pageLines(pdf, i), 2);
        const jpg = await out.embedJpg(await (await canvasBlob(canvas, "image/jpeg", 0.88)).arrayBuffer());
        const pg = out.addPage([vp.width / 2, vp.height / 2]);
        pg.drawImage(jpg, { x: 0, y: 0, width: vp.width / 2, height: vp.height / 2 });
      }
      return [pdfOut(await out.save(), `${baseName(f.name)}-${id.replace(/^pdf-|-pdf$/g, "")}.pdf`)];
    },
  };
}
function toImages(id: string, fmt: "png" | "jpeg" | "webp"): Tool {
  const L = { png: "PNG", jpeg: "JPG", webp: "WebP" }[fmt];
  return {
    id, name: `PDF to ${L}`, category: "pdf", blurb: `Save every PDF page as a ${L} image, in the sharpness you need.`, keywords: [`pdf to ${fmt === "jpeg" ? "jpg" : fmt}`, `convert pdf to ${L.toLowerCase()}`, "pdf pages to images"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "image",
    options: [sel("dpi", "Resolution", "150", [["72", "72 dpi (screen)"], ["150", "150 dpi"], ["300", "300 dpi (print)"]]), txt("pages", "Pages", "all")],
    async run(items, o, ctx) {
      const [f] = needFiles(items, "a PDF"), pdf = await openPdf(f.blob), out: Item[] = [];
      for (const i of parseRanges(String(o.pages), pdf.numPages)) {
        checkAbort(ctx.signal);
        ctx.progress(i / pdf.numPages, `Rendering page ${i + 1}`);
        const { canvas } = await render(pdf, i + 1, Number(o.dpi) / 72);
        out.push(file(await canvasBlob(canvas, `image/${fmt}`, 0.92), `${baseName(f.name)}-${i + 1}.${fmt === "jpeg" ? "jpg" : fmt}`));
      }
      return out;
    },
  };
}
function fromImages(id: string, label: string, accept: string): Tool {
  return {
    id, name: `${label} to PDF`, category: "pdf", blurb: `Combine ${label} images into one PDF, A4 or fitted to each image.`, keywords: [`${label.toLowerCase()} to pdf`, `convert ${label.toLowerCase()} to pdf`, "photos to pdf"],
    input: { kind: "files", accept, multiple: true, label: `${label} images`, camera: true }, output: "pdf",
    options: [sel("size", "Page size", "a4", [["a4", "A4"], ["letter", "Letter"], ["fit", "Fit to image"]]), { key: "margin", label: "Margin", type: "range", min: 0, max: 60, default: 18, suffix: "pt" }],
    async run(items, o) {
      const imgs = needFiles(items, "images"), { PDFDocument } = await pdfLib(), doc = await PDFDocument.create();
      for (const f of imgs) {
        const b = await loadBitmap(f.blob), { canvas, ctx } = makeCanvas(b.width, b.height);
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, b.width, b.height);
        ctx.drawImage(b, 0, 0);
        const img = await doc.embedJpg(await (await canvasBlob(canvas, "image/jpeg", 0.9)).arrayBuffer());
        const m = Number(o.margin), base = o.size === "a4" ? A4 : o.size === "letter" ? LETTER : null;
        const [pw, ph] = base ? (b.width > b.height ? [base[1], base[0]] : base) : [b.width * 0.75 + 2 * m, b.height * 0.75 + 2 * m];
        const s = Math.min((pw - 2 * m) / img.width, (ph - 2 * m) / img.height), pg = doc.addPage([pw, ph]);
        pg.drawImage(img, { x: (pw - img.width * s) / 2, y: (ph - img.height * s) / 2, width: img.width * s, height: img.height * s });
      }
      return [pdfOut(await doc.save(), imgs.length === 1 ? `${baseName(imgs[0].name)}.pdf` : "images.pdf")];
    },
  };
}
async function textPdf(title: string, blocks: { kind: "h" | "p" | "li" | "code" | "row"; text: string; cells?: string[] }[], landscape = false) {
  const { PDFDocument, StandardFonts, rgb } = await pdfLib();
  const doc = await PDFDocument.create(), font = await doc.embedFont(StandardFonts.Helvetica), bold = await doc.embedFont(StandardFonts.HelveticaBold), mono = await doc.embedFont(StandardFonts.Courier);
  const [W, H] = landscape ? [A4[1], A4[0]] : A4, M = 50;
  let page = doc.addPage([W, H]), y = H - M;
  const safe = (s: string) => s.replace(/[^\x20-\x7e\xa0-\xff]/g, (c) => ({ "₹": "Rs.", "–": "-", "—": "-", "’": "'", "‘": "'", "“": '"', "”": '"', "•": "-", "…": "..." })[c] ?? "?");
  const newPage = () => ((page = doc.addPage([W, H])), (y = H - M));
  const wrap = (s: string, f: typeof font, size: number, max: number) => {
    const out: string[] = [];
    let line = "";
    for (const w of safe(s).split(/\s+/)) {
      if (f.widthOfTextAtSize(line + " " + w, size) > max && line) out.push(line), (line = w);
      else line = line ? line + " " + w : w;
    }
    return [...out, line];
  };
  if (title) {
    page.drawText(safe(title), { x: M, y: y - 6, size: 20, font: bold, color: rgb(0.12, 0.25, 0.16) });
    y -= 40;
  }
  for (const b of blocks) {
    if (b.kind === "row" && b.cells) {
      const cw = (W - 2 * M) / b.cells.length;
      if (y < M + 20) newPage();
      b.cells.forEach((c, i) => page.drawText(safe(c).slice(0, Math.floor(cw / 5)), { x: M + i * cw + 4, y, size: 9, font: b.text === "head" ? bold : font }));
      page.drawLine({ start: { x: M, y: y - 5 }, end: { x: W - M, y: y - 5 }, thickness: 0.4, color: rgb(0.8, 0.85, 0.8) });
      y -= 18;
      continue;
    }
    const size = b.kind === "h" ? 14 : b.kind === "code" ? 9 : 11, f = b.kind === "h" ? bold : b.kind === "code" ? mono : font, x = b.kind === "li" ? M + 14 : M;
    const lines = b.kind === "code" ? safe(b.text).split("\n") : wrap(b.text, f, size, W - M - x);
    if (b.kind === "h") y -= 6;
    lines.forEach((l, i) => {
      if (y < M) newPage();
      if (b.kind === "li" && i === 0) page.drawText("-", { x: M + 4, y, size, font });
      page.drawText(l, { x, y, size, font: f, color: rgb(0.1, 0.12, 0.1) });
      y -= size * 1.45;
    });
    y -= b.kind === "li" ? 2 : 8;
  }
  return doc.save();
}

const conversions: Tool[] = [
  toImages("pdf-to-jpg", "jpeg"), toImages("pdf-to-png", "png"), toImages("pdf-to-webp", "webp"),
  fromImages("jpg-to-pdf", "JPG", "image/jpeg,.jpg,.jpeg"), fromImages("png-to-pdf", "PNG", "image/png,.png"), fromImages("webp-to-pdf", "WebP", "image/webp,.webp"),
  {
    id: "pdf-to-markdown", name: "PDF to Markdown", category: "pdf", blurb: "Readable Markdown from a PDF, with headings guessed from font size.", keywords: ["pdf to markdown", "pdf to md", "notes from pdf"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "text",
    async run(items, _o, ctx) {
      const pages = await allText(needFiles(items, "a PDF")[0], ctx);
      return [text(pages.map((ls, i) => `<!-- Page ${i + 1} -->\n` + ls.map((l) => (l.length < 60 && /^[A-Z0-9][^.!?]*$/.test(l) && l.split(" ").length < 9 ? `## ${l}` : /^[•\-*]\s/.test(l) ? `- ${l.slice(2)}` : l)).join("\n\n")).join("\n\n---\n\n"), { format: "markdown" })];
    },
  },
  {
    id: "pdf-to-html", name: "PDF to HTML", category: "pdf", blurb: "A simple, clean HTML page with the text of each PDF page.", keywords: ["pdf to html", "pdf web page", "convert pdf html"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "files",
    async run(items, _o, ctx) {
      const f = needFiles(items, "a PDF")[0], pages = await allText(f, ctx), e = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      const html = `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${e(baseName(f.name))}</title><style>body{font:16px/1.6 system-ui;max-width:760px;margin:40px auto;padding:0 16px;color:#1c2a20}section{border-bottom:1px solid #dde7df;padding:16px 0}h2{font-size:12px;color:#6b8f71;text-transform:uppercase;letter-spacing:.1em}</style></head><body>${pages.map((ls, i) => `<section><h2>Page ${i + 1}</h2>${ls.map((l) => `<p>${e(l)}</p>`).join("")}</section>`).join("")}</body></html>`;
      return [file(new Blob([html], { type: "text/html" }), `${baseName(f.name)}.html`)];
    },
  },
  {
    id: "pdf-to-excel", name: "PDF Table to Excel / CSV", category: "pdf", blurb: "Pull tables out of text-based PDFs (bank statements, mark sheets) into CSV and Excel.", keywords: ["pdf to excel", "pdf table", "bank statement to excel", "pdf to csv", "extract table"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "text",
    options: [{ key: "gap", label: "Column gap", type: "range", min: 4, max: 40, default: 12, suffix: "pt" }],
    async run(items, o, ctx) {
      const f = needFiles(items, "a PDF")[0], pdf = await openPdf(f.blob), rows: string[][] = [];
      for (let i = 1; i <= pdf.numPages; i++) {
        ctx.progress(i / pdf.numPages, `Reading page ${i}`);
        for (const l of await pageLines(pdf, i)) {
          const cells: string[] = [];
          l.parts.forEach((p, k) => (k && p.x - (l.parts[k - 1].x + l.parts[k - 1].w) > Number(o.gap) ? cells.push(p.s.trim()) : cells.length ? (cells[cells.length - 1] += (k ? " " : "") + p.s.trim()) : cells.push(p.s.trim())));
          if (cells.some(Boolean)) rows.push(cells.map((c) => c.replace(/\s+/g, " ").trim()));
        }
      }
      const width = Math.max(...rows.map((r) => r.length)), norm = rows.map((r) => Array.from({ length: width }, (_, i) => r[i] ?? ""));
      const { toCsv, writeXlsx } = await import("./data");
      return [text(toCsv(norm), { view: { type: "table", head: norm[0] ?? [], rows: norm.slice(1, 500) } }), file(writeXlsx([{ name: "PDF", rows: norm }]), `${baseName(f.name)}.xlsx`)];
    },
  },
  {
    id: "markdown-to-pdf", name: "Markdown to PDF", category: "pdf", blurb: "Notes, READMEs or assignments in Markdown to a clean A4 PDF.", keywords: ["markdown to pdf", "md to pdf", "readme pdf", "notes pdf"],
    input: { kind: "text", placeholder: "# Title\n\nSome text…", sample: "# Unit 3 Notes\n\nNeural networks learn by **backpropagation**.\n\n- Forward pass\n- Loss\n- Backward pass\n\n## Formula\n\n```\nw = w - lr * dL/dw\n```" }, output: "pdf",
    async run(items) {
      const md = items.map((i) => (i.kind === "text" ? i.text : "")).join("\n");
      const blocks: Parameters<typeof textPdf>[1] = [];
      let code: string[] | null = null, title = "";
      for (const l of md.split("\n")) {
        if (l.startsWith("```")) {
          if (code) blocks.push({ kind: "code", text: code.join("\n") }), (code = null);
          else code = [];
          continue;
        }
        if (code) {
          code.push(l);
          continue;
        }
        const clean = l.replace(/\*\*|__|`/g, "").replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
        if (/^# /.test(l) && !title) title = clean.slice(2);
        else if (/^#{1,6} /.test(l)) blocks.push({ kind: "h", text: clean.replace(/^#+ /, "") });
        else if (/^\s*([-*]|\d+\.) /.test(l)) blocks.push({ kind: "li", text: clean.replace(/^\s*([-*]|\d+\.) /, "") });
        else if (l.trim()) blocks.push({ kind: "p", text: clean });
      }
      return [pdfOut(await textPdf(title, blocks), `${(title || "document").replace(/[^\w-]+/g, "-").toLowerCase()}.pdf`)];
    },
  },
  {
    id: "csv-to-pdf", name: "CSV / Table to PDF", category: "pdf", blurb: "Print a CSV as a neat table PDF (landscape for wide tables).", keywords: ["csv to pdf", "table pdf", "print csv", "excel to pdf"],
    input: { kind: "text", placeholder: "Paste CSV…", sample: "name,dept,cgpa\nAsha,CSE,8.9\nRavi,ECE,7.6" }, output: "pdf",
    options: [txt("title", "Title", "Report")],
    async run(items, o) {
      const rows = parseCsv(items.map((i) => (i.kind === "text" ? i.text : "")).join("\n").trim());
      return [pdfOut(await textPdf(String(o.title), rows.map((r, i) => ({ kind: "row" as const, text: i ? "" : "head", cells: r })), (rows[0]?.length ?? 0) > 6), "table.pdf")];
    },
  },
  {
    id: "html-to-pdf", name: "HTML to PDF (Text)", category: "pdf", blurb: "Turn simple HTML (headings, paragraphs, lists) into a printable PDF.", keywords: ["html to pdf", "web page to pdf", "convert html"],
    input: { kind: "text", placeholder: "Paste HTML…", sample: "<h1>Report</h1><p>This is a <b>test</b>.</p><ul><li>One</li><li>Two</li></ul>" }, output: "pdf",
    async run(items) {
      const doc = new DOMParser().parseFromString(items.map((i) => (i.kind === "text" ? i.text : "")).join(""), "text/html");
      const blocks: Parameters<typeof textPdf>[1] = [];
      let title = doc.querySelector("h1")?.textContent?.trim() ?? doc.title;
      doc.body.querySelectorAll("h1,h2,h3,h4,p,li,pre,td,th,blockquote").forEach((el) => {
        const t = (el.textContent ?? "").trim();
        if (!t || (el.tagName === "H1" && t === title)) return;
        blocks.push({ kind: /^H\d/.test(el.tagName) ? "h" : el.tagName === "LI" ? "li" : el.tagName === "PRE" ? "code" : "p", text: t });
      });
      if (!blocks.length) blocks.push({ kind: "p", text: doc.body.textContent ?? "" });
      title ||= "Document";
      return [pdfOut(await textPdf(title, blocks), "document.pdf")];
    },
  },
];

const pageOps: Tool[] = [
  edit("pdf-extract-odd-even", "Extract Odd / Even Pages", "Keep only odd or only even pages (handy for manual double-sided printing).", ["odd pages", "even pages", "duplex", "double sided print"], [sel("which", "Keep", "odd", [["odd", "Odd pages"], ["even", "Even pages"]])], (doc, _l, o) => {
    for (let i = doc.getPageCount() - 1; i >= 0; i--) if ((i % 2 === 0) !== (o.which === "odd")) doc.removePage(i);
  }),
  edit("pdf-insert-blank", "Insert Blank Pages", "Add empty pages after every page, or at a page you choose (for notes or printing).", ["blank page", "insert page", "add empty page", "notes page"], [txt("after", "After page (or “every”)", "every")], (doc, _l, o) => {
    const n = doc.getPageCount(), size = doc.getPage(0).getSize();
    const at = String(o.after).trim() === "every" ? [...Array(n).keys()] : [Number(o.after) - 1];
    at.sort((a, b) => b - a).forEach((i) => doc.insertPage(Math.min(n, i + 1), [size.width, size.height]));
  }, "blank-pages"),
  {
    id: "pdf-duplicate-pages", name: "Duplicate PDF Pages", category: "pdf", blurb: "Repeat pages N times, e.g. to print several copies of a form on one PDF.", keywords: ["duplicate pages", "copy pages", "repeat pages", "multiple copies"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "pdf", options: [txt("pages", "Pages", "all"), { key: "n", label: "Copies of each", type: "number", min: 2, max: 20, default: 2 }],
    async run(items, o) {
      const [f] = needFiles(items, "a PDF"), { PDFDocument } = await pdfLib(), src = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true }), out = await PDFDocument.create();
      const idx = parseRanges(String(o.pages), src.getPageCount()).flatMap((i) => Array(Number(o.n)).fill(i));
      (await out.copyPages(src, idx)).forEach((p) => out.addPage(p));
      return [pdfOut(await out.save(), `${baseName(f.name)}-copies.pdf`)];
    },
  },
  {
    id: "pdf-split-every", name: "Split PDF Every N Pages", category: "pdf", blurb: "Cut a long PDF into equal chunks (e.g. every 2 pages), zipped.", keywords: ["split every", "chunk pdf", "split by pages", "equal parts"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "files", options: [{ key: "n", label: "Pages per file", type: "number", min: 1, default: 2 }],
    async run(items, o) {
      const [f] = needFiles(items, "a PDF"), { PDFDocument } = await pdfLib(), src = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true }), n = Number(o.n), z: Record<string, Uint8Array> = {};
      for (let s = 0, k = 1; s < src.getPageCount(); s += n, k++) {
        const d = await PDFDocument.create();
        (await d.copyPages(src, [...Array(Math.min(n, src.getPageCount() - s)).keys()].map((x) => x + s))).forEach((p) => d.addPage(p));
        z[`${baseName(f.name)}-part${k}.pdf`] = await d.save();
      }
      return [file(new Blob([zipSync(z) as BlobPart], { type: "application/zip" }), `${baseName(f.name)}-split.zip`)];
    },
  },
  {
    id: "pdf-interleave", name: "Merge Front & Back Scans", category: "pdf", blurb: "Interleave a fronts PDF and a backs PDF (even reversed) into one correctly ordered document.", keywords: ["duplex scan", "interleave", "front back", "merge odd even", "single sided scanner"],
    input: { kind: "files", accept: PDF, multiple: true, label: "Fronts PDF, then backs PDF" }, output: "pdf", options: [tog("rev", "Backs were scanned in reverse", true)],
    async run(items, o) {
      const fs = needFiles(items, "two PDFs");
      if (fs.length < 2) throw new Error("Add the fronts PDF and the backs PDF.");
      const { PDFDocument } = await pdfLib(), [a, b] = await Promise.all(fs.slice(0, 2).map(async (f) => PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true }))), out = await PDFDocument.create();
      const fa = await out.copyPages(a, [...Array(a.getPageCount()).keys()]), fb = await out.copyPages(b, [...Array(b.getPageCount()).keys()]);
      if (o.rev) fb.reverse();
      for (let i = 0; i < Math.max(fa.length, fb.length); i++) (fa[i] && out.addPage(fa[i]), fb[i] && out.addPage(fb[i]));
      return [pdfOut(await out.save(), "merged-duplex.pdf")];
    },
  },
  {
    id: "pdf-split-halves", name: "Split Scanned Pages in Half", category: "pdf", blurb: "Book scans with two pages per sheet → one page each (left/right split).", keywords: ["split page in half", "book scan", "two pages per sheet", "split spread"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "pdf", options: [sel("dir", "Split", "v", [["v", "Left | Right"], ["h", "Top / Bottom"]])],
    async run(items, o) {
      const [f] = needFiles(items, "a PDF"), { PDFDocument } = await pdfLib(), src = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true }), out = await PDFDocument.create();
      for (let i = 0; i < src.getPageCount(); i++) {
        const { width: w, height: h } = src.getPage(i).getSize();
        const [p1, p2] = await out.copyPages(src, [i, i]);
        if (o.dir === "v") (p1.setCropBox(0, 0, w / 2, h), p1.setMediaBox(0, 0, w / 2, h), p2.setCropBox(w / 2, 0, w / 2, h), p2.setMediaBox(w / 2, 0, w / 2, h));
        else (p1.setCropBox(0, h / 2, w, h / 2), p1.setMediaBox(0, h / 2, w, h / 2), p2.setCropBox(0, 0, w, h / 2), p2.setMediaBox(0, 0, w, h / 2));
        out.addPage(p1);
        out.addPage(p2);
      }
      return [pdfOut(await out.save(), `${baseName(f.name)}-split.pdf`)];
    },
  },
  edit("crop-pdf", "Crop PDF Margins", "Trim white margins from every page by a percentage.", ["crop pdf", "trim margins", "remove white space", "cut edges"], [{ key: "t", label: "Top", type: "range", min: 0, max: 30, default: 5, suffix: "%" }, { key: "b", label: "Bottom", type: "range", min: 0, max: 30, default: 5, suffix: "%" }, { key: "l", label: "Left", type: "range", min: 0, max: 30, default: 5, suffix: "%" }, { key: "r", label: "Right", type: "range", min: 0, max: 30, default: 5, suffix: "%" }], (doc, _l, o) => {
    for (const p of doc.getPages()) {
      const { width: w, height: h } = p.getSize(), [t, b, l, r] = [o.t, o.b, o.l, o.r].map((x) => Number(x) / 100);
      p.setCropBox(w * l, h * b, w * (1 - l - r), h * (1 - t - b));
      p.setMediaBox(w * l, h * b, w * (1 - l - r), h * (1 - t - b));
    }
  }, "cropped"),
  {
    id: "resize-pdf-pages", name: "Resize PDF to A4 / Letter", category: "pdf", blurb: "Scale every page to one paper size so the whole document prints evenly.", keywords: ["resize pdf", "a4", "letter", "page size", "scale pdf"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "pdf", options: [sel("size", "Page size", "a4", [["a4", "A4"], ["letter", "US Letter"], ["a5", "A5"], ["legal", "Legal"]])],
    async run(items, o) {
      const [f] = needFiles(items, "a PDF"), { PDFDocument } = await pdfLib(), src = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true }), out = await PDFDocument.create();
      const S: Record<string, [number, number]> = { a4: A4, letter: LETTER, a5: [419.53, 595.28], legal: [612, 1008] };
      for (const ep of await out.embedPages(src.getPages())) {
        let [W, H] = S[String(o.size)];
        if (ep.width > ep.height) [W, H] = [H, W];
        const k = Math.min(W / ep.width, H / ep.height), pg = out.addPage([W, H]);
        pg.drawPage(ep, { x: (W - ep.width * k) / 2, y: (H - ep.height * k) / 2, width: ep.width * k, height: ep.height * k });
      }
      return [pdfOut(await out.save(), `${baseName(f.name)}-${o.size}.pdf`)];
    },
  },
  {
    id: "pdf-n-up", name: "Multiple Pages per Sheet (N-up)", category: "pdf", blurb: "Put 2, 4, 6 or 9 pages on each A4 sheet to save paper when printing notes.", keywords: ["n-up", "2 pages per sheet", "4 pages per page", "print handouts", "save paper"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "pdf", options: [sel("n", "Pages per sheet", "4", ["2", "4", "6", "9"]), tog("border", "Thin border around pages", true)],
    async run(items, o) {
      const [f] = needFiles(items, "a PDF"), { PDFDocument, rgb } = await pdfLib(), src = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true }), out = await PDFDocument.create();
      const n = Number(o.n), [cols, rows] = n === 2 ? [1, 2] : n === 4 ? [2, 2] : n === 6 ? [2, 3] : [3, 3], landscape = n === 2;
      const [W, H] = landscape ? [A4[1], A4[0]] : A4, [c, r] = landscape ? [2, 1] : [cols, rows], g = 14, cw = (W - g * (c + 1)) / c, ch = (H - g * (r + 1)) / r;
      const eps = await out.embedPages(src.getPages());
      for (let i = 0; i < eps.length; i += n) {
        const pg = out.addPage([W, H]);
        eps.slice(i, i + n).forEach((ep, k) => {
          const x0 = g + (k % c) * (cw + g), y0 = H - g - (Math.floor(k / c) + 1) * ch - Math.floor(k / c) * g, s = Math.min(cw / ep.width, ch / ep.height);
          const x = x0 + (cw - ep.width * s) / 2, y = y0 + (ch - ep.height * s) / 2;
          pg.drawPage(ep, { x, y, width: ep.width * s, height: ep.height * s });
          if (o.border) pg.drawRectangle({ x, y, width: ep.width * s, height: ep.height * s, borderColor: rgb(0.75, 0.8, 0.76), borderWidth: 0.5 });
        });
      }
      return [pdfOut(await out.save(), `${baseName(f.name)}-${n}up.pdf`)];
    },
  },
  edit("pdf-add-margins", "Add Margins to PDF", "Add white space around every page, e.g. for binding or annotations.", ["add margin", "binding margin", "white border", "pad pdf"], [{ key: "m", label: "Margin", type: "range", min: 5, max: 120, default: 36, suffix: "pt" }], async (doc, _l, o) => {
    const m = Number(o.m);
    for (const p of doc.getPages()) {
      const { x, y, width, height } = p.getMediaBox();
      p.setMediaBox(x - m, y - m, width + 2 * m, height + 2 * m);
      p.setCropBox(x - m, y - m, width + 2 * m, height + 2 * m);
    }
  }, "margins"),
  edit("pdf-header-footer", "Add Header & Footer to PDF", "Stamp a header, footer and page numbers (e.g. “Roll no. 21AD001 · Page 3 of 10”).", ["header", "footer", "pdf header footer", "add text to pdf", "roll number"], [txt("head", "Header", "Assignment 2 – Data Structures"), txt("foot", "Footer", "Khaleel · 21AD001"), tog("num", "Page X of Y on the right", true), { key: "size", label: "Font size", type: "number", min: 6, max: 18, default: 9 }], async (doc, { StandardFonts, rgb }, o) => {
    const f = await doc.embedFont(StandardFonts.Helvetica), s = Number(o.size), n = doc.getPageCount();
    doc.getPages().forEach((p, i) => {
      const { width: w, height: h } = p.getSize(), c = rgb(0.35, 0.4, 0.36);
      if (String(o.head)) p.drawText(String(o.head), { x: 36, y: h - 26, size: s, font: f, color: c });
      if (String(o.foot)) p.drawText(String(o.foot), { x: 36, y: 20, size: s, font: f, color: c });
      if (o.num) {
        const t = `Page ${i + 1} of ${n}`;
        p.drawText(t, { x: w - 36 - f.widthOfTextAtSize(t, s), y: 20, size: s, font: f, color: c });
      }
    });
  }, "stamped"),
  edit("pdf-bates-numbering", "Bates Numbering", "Legal-style sequential stamps (ABC000001…) on every page.", ["bates", "bates numbering", "legal documents", "exhibit numbers"], [txt("prefix", "Prefix", "DOC"), { key: "start", label: "Start at", type: "number", min: 1, default: 1 }, { key: "digits", label: "Digits", type: "number", min: 3, max: 9, default: 6 }], async (doc, { StandardFonts, rgb }, o) => {
    const f = await doc.embedFont(StandardFonts.HelveticaBold);
    doc.getPages().forEach((p, i) => {
      const t = `${o.prefix}${String(Number(o.start) + i).padStart(Number(o.digits), "0")}`, { width: w } = p.getSize();
      p.drawText(t, { x: w - 36 - f.widthOfTextAtSize(t, 9), y: 14, size: 9, font: f, color: rgb(0.1, 0.1, 0.1) });
    });
  }, "bates"),
  edit("pdf-background-color", "PDF Background Colour", "Put a soft background colour behind every page (e.g. sepia for easier reading).", ["background color", "sepia pdf", "tint pdf", "paper colour"], [txt("c", "Colour", "#f6f1e3")], (doc, { rgb }, o) => {
    const h = String(o.c).replace("#", ""), c = rgb(parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255);
    for (const p of doc.getPages()) {
      const { x, y, width, height } = p.getMediaBox();
      p.drawRectangle({ x, y, width, height, color: c, blendMode: "Multiply" as never });
    }
  }, "background"),
  {
    id: "pdf-add-image", name: "Add Signature / Logo to PDF", category: "pdf", blurb: "Place a signature, stamp or logo image on chosen pages of a PDF.", keywords: ["sign pdf", "signature", "stamp pdf", "add logo", "e-sign", "add image to pdf"],
    input: { kind: "files", accept: "application/pdf,.pdf,image/png,image/jpeg", multiple: true, label: "PDF + signature image (PNG with transparency is best)" }, output: "pdf",
    options: [txt("pages", "Pages", "last"), sel("pos", "Position", "br", [["br", "Bottom right"], ["bl", "Bottom left"], ["bc", "Bottom centre"], ["tr", "Top right"]]), { key: "w", label: "Width", type: "range", min: 5, max: 60, default: 22, suffix: "% of page" }],
    async run(items, o) {
      const fs = needFiles(items, "a PDF and an image"), pdfF = fs.find((f) => /pdf/.test(f.blob.type) || /\.pdf$/i.test(f.name)), imgF = fs.find((f) => f !== pdfF);
      if (!pdfF || !imgF) throw new Error("Add one PDF and one image.");
      const { PDFDocument } = await pdfLib(), doc = await PDFDocument.load(await pdfF.blob.arrayBuffer(), { ignoreEncryption: true });
      const b = await loadBitmap(imgF.blob), { canvas, ctx } = makeCanvas(b.width, b.height);
      ctx.drawImage(b, 0, 0);
      const img = await doc.embedPng(await (await canvasBlob(canvas)).arrayBuffer()), n = doc.getPageCount();
      const pages = String(o.pages).trim() === "last" ? [n - 1] : parseRanges(String(o.pages), n);
      for (const i of pages) {
        const p = doc.getPage(i), { width: W } = p.getSize(), w = (W * Number(o.w)) / 100, h = (img.height / img.width) * w, m = 36;
        const x = o.pos === "bl" ? m : o.pos === "bc" ? (W - w) / 2 : W - w - m, y = o.pos === "tr" ? p.getSize().height - h - m : m;
        p.drawImage(img, { x, y, width: w, height: h });
      }
      return [pdfOut(await doc.save(), `${baseName(pdfF.name)}-signed.pdf`)];
    },
  },
  {
    id: "pdf-qr-stamp", name: "Add QR Code to PDF", category: "pdf", blurb: "Stamp a QR code (link, ID or verification text) on every page.", keywords: ["qr code pdf", "stamp qr", "verification qr", "link qr"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "pdf", options: [txt("data", "QR content", "https://example.com/verify/123"), { key: "size", label: "Size", type: "range", min: 30, max: 160, default: 64, suffix: "pt" }],
    async run(items, o) {
      const [f] = needFiles(items, "a PDF"), QR = await import("qrcode"), { PDFDocument } = await pdfLib(), doc = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true });
      const url = await QR.toDataURL(String(o.data), { margin: 1, width: 512 }), png = await doc.embedPng(await (await fetch(url)).arrayBuffer()), s = Number(o.size);
      for (const p of doc.getPages()) p.drawImage(png, { x: p.getSize().width - s - 24, y: 24, width: s, height: s });
      return [pdfOut(await doc.save(), `${baseName(f.name)}-qr.pdf`)];
    },
  },
  edit("flatten-pdf", "Flatten PDF Forms", "Lock filled-in form fields into the page so they can't be edited.", ["flatten", "lock form", "flatten fields", "fillable pdf"], [], (doc) => {
    try {
      doc.getForm().flatten();
    } catch {
      /* no form */
    }
  }, "flat"),
  edit("remove-pdf-annotations", "Remove PDF Annotations", "Strip comments, highlights, links and sticky notes from every page.", ["remove comments", "delete annotations", "clean pdf", "remove highlights"], [], (doc, { PDFName }) => {
    for (const p of doc.getPages()) p.node.delete(PDFName.of("Annots"));
  }, "clean"),
  {
    id: "pdf-form-filler", name: "Fill PDF Form", category: "pdf", blurb: "List a PDF's form fields, then fill them from simple “Field: value” lines.", keywords: ["fill pdf form", "fillable pdf", "form fields", "auto fill"],
    input: { kind: "files", accept: PDF, label: "Fillable PDF" }, output: "pdf",
    options: [{ key: "values", label: "Values (Field name: value, one per line; leave empty to list fields)", type: "text", default: "" }, tog("flat", "Flatten after filling")],
    async run(items, o) {
      const [f] = needFiles(items, "a PDF"), { PDFDocument, PDFTextField, PDFCheckBox, PDFDropdown, PDFRadioGroup } = await pdfLib(), doc = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true }), form = doc.getForm(), fields = form.getFields();
      if (!fields.length) throw new Error("This PDF has no fillable form fields.");
      const vals = Object.fromEntries(String(o.values).split(/\n|;/).map((l) => l.split(":")).filter((p) => p.length > 1).map(([k, ...v]) => [k.trim().toLowerCase(), v.join(":").trim()]));
      const report: string[] = [];
      for (const fl of fields) {
        const name = fl.getName(), v = vals[name.toLowerCase()];
        const kind = fl instanceof PDFTextField ? "text" : fl instanceof PDFCheckBox ? "checkbox" : fl instanceof PDFDropdown ? `dropdown (${fl.getOptions().join(" / ")})` : fl instanceof PDFRadioGroup ? `radio (${fl.getOptions().join(" / ")})` : "other";
        if (v !== undefined) {
          if (fl instanceof PDFTextField) fl.setText(v);
          else if (fl instanceof PDFCheckBox) /^(y|yes|true|1|x|✓)$/i.test(v) ? fl.check() : fl.uncheck();
          else if (fl instanceof PDFDropdown || fl instanceof PDFRadioGroup) fl.select(v);
        }
        report.push(`${v !== undefined ? "✓" : "•"} ${name}: ${kind}${v !== undefined ? ` = ${v}` : ""}`);
      }
      if (o.flat) form.flatten();
      return [text(report.join("\n")), pdfOut(await doc.save(), `${baseName(f.name)}-filled.pdf`)];
    },
  },
];

const readers: Tool[] = [
  {
    id: "pdf-info", name: "PDF Info & Properties", category: "pdf", blurb: "Pages, page sizes, title, author, creator app, encryption and form fields.", keywords: ["pdf properties", "pdf metadata", "page count", "pdf details", "pdf size"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "text",
    async run(items) {
      const [f] = needFiles(items, "a PDF"), { PDFDocument } = await pdfLib(), bytes = await f.blob.arrayBuffer(), doc = await PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
      const s = doc.getPage(0).getSize(), mm = (pt: number) => Math.round((pt / 72) * 25.4);
      const named = Math.abs(s.width - 595) < 3 ? "A4" : Math.abs(s.width - 612) < 3 ? (s.height > 900 ? "Legal" : "Letter") : "custom";
      let fieldCount = 0;
      try { fieldCount = doc.getForm().getFields().length; } catch { /* none */ }
      return [statsItem([{ label: "Pages", value: String(doc.getPageCount()) }, { label: "Page size", value: `${mm(s.width)} × ${mm(s.height)} mm (${named})` }, { label: "File size", value: `${nf(f.blob.size / 1024, 1)} KB` }, { label: "Title", value: doc.getTitle() || "–" }, { label: "Author", value: doc.getAuthor() || "–" }, { label: "Created with", value: [doc.getCreator(), doc.getProducer()].filter(Boolean).join(" / ") || "–" }, { label: "Created", value: doc.getCreationDate()?.toLocaleString("en-IN") ?? "–" }, { label: "Encrypted", value: doc.isEncrypted ? "Yes" : "No" }, { label: "Form fields", value: String(fieldCount) }])];
    },
  },
  {
    id: "pdf-word-count", name: "PDF Word Counter", category: "pdf", blurb: "Words, characters and reading time of a PDF, per page and in total.", keywords: ["pdf word count", "count words in pdf", "pdf length"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "text",
    async run(items, _o, ctx) {
      const pages = await allText(needFiles(items, "a PDF")[0], ctx), wc = pages.map((p) => p.join(" ").split(/\s+/).filter(Boolean).length), tot = wc.reduce((a, b) => a + b, 0);
      return [statsItem([{ label: "Total words", value: tot.toLocaleString() }, { label: "Characters", value: pages.flat().join("").length.toLocaleString() }, { label: "Reading time", value: `${Math.max(1, Math.round(tot / 230))} min` }, ...wc.slice(0, 40).map((n, i) => ({ label: `Page ${i + 1}`, value: `${n} words` }))])];
    },
  },
  {
    id: "search-pdf", name: "Search Inside PDF", category: "pdf", blurb: "Find every match of a word or phrase, with page numbers and context.", keywords: ["search pdf", "find in pdf", "ctrl f pdf", "locate text"],
    input: { kind: "files", accept: PDF, multiple: true, label: "PDFs" }, output: "text", options: [txt("q", "Find", "neural")],
    async run(items, o, ctx) {
      const q = String(o.q).toLowerCase(), out: string[] = [];
      for (const f of needFiles(items, "a PDF")) (await allText(f, ctx)).forEach((ls, p) => ls.forEach((l) => l.toLowerCase().includes(q) && out.push(`${f.name} · p${p + 1}: ${l}`)));
      return [text(out.length ? `${out.length} match(es)\n\n${out.join("\n")}` : "No matches.")];
    },
  },
  {
    id: "compare-pdf", name: "Compare Two PDFs (Text)", category: "pdf", blurb: "Line-by-line text differences between two versions of a document.", keywords: ["compare pdf", "pdf diff", "document changes", "version compare"],
    input: { kind: "files", accept: PDF, multiple: true, label: "Two PDFs" }, output: "text",
    async run(items, _o, ctx) {
      const fs = needFiles(items, "two PDFs");
      if (fs.length < 2) throw new Error("Add two PDFs.");
      const [a, b] = await Promise.all(fs.slice(0, 2).map(async (f) => (await allText(f, ctx)).flat()));
      const sa = new Set(a), sb = new Set(b), rem = a.filter((l) => !sb.has(l)), add = b.filter((l) => !sa.has(l));
      return [text(`${add.length} line(s) added, ${rem.length} removed\n\n${rem.map((l) => `- ${l}`).join("\n")}\n${add.map((l) => `+ ${l}`).join("\n")}`, { format: "code" })];
    },
  },
  {
    id: "extract-pdf-links", name: "Extract Links from PDF", category: "pdf", blurb: "Every clickable link and URL mentioned in a PDF.", keywords: ["pdf links", "extract urls", "hyperlinks pdf"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "text",
    async run(items) {
      const [f] = needFiles(items, "a PDF"), pdf = await openPdf(f.blob), links = new Set<string>();
      for (let i = 1; i <= pdf.numPages; i++) {
        const p = await pdf.getPage(i);
        for (const a of (await p.getAnnotations()) as { url?: string }[]) if (a.url) links.add(a.url);
        for (const l of await pageLines(pdf, i)) for (const m of lineText(l.parts).match(/https?:\/\/[^\s)]+/g) ?? []) links.add(m);
      }
      return [text(links.size ? [...links].join("\n") : "No links found.")];
    },
  },
  {
    id: "pdf-text-by-page", name: "PDF to Text Files (Per Page)", category: "pdf", blurb: "One .txt file per page, zipped. Good for feeding notes into other tools.", keywords: ["pdf pages text", "split text", "txt per page"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "files",
    async run(items, _o, ctx) {
      const f = needFiles(items, "a PDF")[0], pages = await allText(f, ctx), z: Record<string, Uint8Array> = {};
      pages.forEach((ls, i) => (z[`page-${String(i + 1).padStart(3, "0")}.txt`] = strToU8(ls.join("\n"))));
      return [file(new Blob([zipSync(z) as BlobPart], { type: "application/zip" }), `${baseName(f.name)}-text.zip`)];
    },
  },
  {
    id: "pdf-long-image", name: "PDF to One Long Image", category: "pdf", blurb: "Stack all pages into one tall image, easy to share on WhatsApp.", keywords: ["pdf to long image", "scroll screenshot", "pdf one image", "whatsapp pdf"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "image", options: [{ key: "w", label: "Width", type: "number", min: 400, max: 2000, default: 1080, suffix: "px" }],
    async run(items, o, ctx) {
      const [f] = needFiles(items, "a PDF"), pdf = await openPdf(f.blob), n = Math.min(pdf.numPages, 30), parts: HTMLCanvasElement[] = [];
      for (let i = 1; i <= n; i++) {
        ctx.progress(i / n, `Rendering page ${i}`);
        const p = await pdf.getPage(i), s = Number(o.w) / p.getViewport({ scale: 1 }).width;
        parts.push((await render(pdf, i, s)).canvas);
      }
      const H = parts.reduce((a, c) => a + c.height + 12, 0), { canvas, ctx: c } = makeCanvas(Number(o.w), Math.min(H, 32000));
      c.fillStyle = "#d9e2db";
      c.fillRect(0, 0, canvas.width, canvas.height);
      let y = 0;
      for (const p of parts) (c.drawImage(p, 0, y), (y += p.height + 12));
      return [file(await canvasBlob(canvas, "image/jpeg", 0.88), `${baseName(f.name)}-long.jpg`)];
    },
  },
  {
    id: "pdf-contact-sheet", name: "PDF Page Thumbnails Sheet", category: "pdf", blurb: "All pages as a grid of thumbnails on one image, for a quick overview.", keywords: ["thumbnails", "contact sheet", "pdf overview", "page grid"],
    input: { kind: "files", accept: PDF, label: "PDF" }, output: "image", options: [{ key: "cols", label: "Columns", type: "number", min: 2, max: 8, default: 4 }],
    async run(items, o, ctx) {
      const [f] = needFiles(items, "a PDF"), pdf = await openPdf(f.blob), n = Math.min(pdf.numPages, 48), cols = Number(o.cols), tw = 300, thumbs: HTMLCanvasElement[] = [];
      for (let i = 1; i <= n; i++) {
        ctx.progress(i / n, `Page ${i}`);
        const p = await pdf.getPage(i);
        thumbs.push((await render(pdf, i, tw / p.getViewport({ scale: 1 }).width)).canvas);
      }
      const th = Math.max(...thumbs.map((t) => t.height)), g = 20, rows = Math.ceil(n / cols), { canvas, ctx: c } = makeCanvas(cols * (tw + g) + g, rows * (th + g + 18) + g);
      c.fillStyle = "#eef3ef";
      c.fillRect(0, 0, canvas.width, canvas.height);
      c.font = "600 13px system-ui";
      c.fillStyle = "#2f5a3a";
      thumbs.forEach((t, i) => {
        const x = g + (i % cols) * (tw + g), y = g + Math.floor(i / cols) * (th + g + 18);
        c.drawImage(t, x, y);
        c.fillText(`${i + 1}`, x, y + t.height + 14);
      });
      return [file(await canvasBlob(canvas, "image/jpeg", 0.9), `${baseName(f.name)}-thumbnails.jpg`)];
    },
  },
];

const rasterTools: Tool[] = [
  raster("pdf-grayscale", "PDF to Black & White", "Convert a colour PDF to grayscale to save ink when printing.", ["grayscale pdf", "black and white pdf", "remove colour", "save ink"], [], (_c, cx) => {
    const im = cx.getImageData(0, 0, cx.canvas.width, cx.canvas.height), d = im.data;
    for (let i = 0; i < d.length; i += 4) d[i] = d[i + 1] = d[i + 2] = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    cx.putImageData(im, 0, 0);
  }),
  raster("pdf-dark-mode", "PDF Dark Mode", "Invert pages for comfortable night reading (images stay mostly natural).", ["dark mode pdf", "invert pdf", "night reading", "black background"], [], (_c, cx) => {
    const im = cx.getImageData(0, 0, cx.canvas.width, cx.canvas.height), d = im.data;
    for (let i = 0; i < d.length; i += 4) {
      const l = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      for (let j = 0; j < 3; j++) d[i + j] = Math.min(255, Math.max(0, 255 - l + (d[i + j] - l) * 0.6));
      (d[i] = Math.max(d[i], 20)), (d[i + 1] = Math.max(d[i + 1], 24)), (d[i + 2] = Math.max(d[i + 2], 22));
    }
    cx.putImageData(im, 0, 0);
  }),
  raster("redact-pdf", "Redact PDF (Black Out Text)", "Permanently black out words like phone numbers or Aadhaar numbers. Pages become images so text can't be recovered.", ["redact", "black out", "hide text", "censor pdf", "aadhaar mask"], [txt("words", "Words / patterns to hide (comma separated)", "9876543210, confidential"), tog("digits", "Also hide long numbers (10+ digits, e.g. phone/Aadhaar)", true)], (_c, cx, o, lines, k) => {
    const terms = String(o.words).split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const H = cx.canvas.height;
    cx.fillStyle = "#000";
    for (const l of lines)
      for (const p of l.parts) {
        const s = p.s.toLowerCase();
        if (terms.some((t) => s.includes(t)) || (o.digits && /\d[\d\s-]{9,}/.test(p.s))) cx.fillRect(p.x * k - 2, H - (l.y + 10) * k - 2, p.w * k + 4, 14 * k);
      }
  }),
];

export const PDF_GEN_TOOLS: Tool[] = [...conversions, ...pageOps, ...readers, ...rasterTools];
export { files };
