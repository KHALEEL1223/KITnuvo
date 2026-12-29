import { baseName, canvasBlob, checkAbort, file, joinMarks, formatBytes, loadBitmap, makeCanvas, needFiles, needText, openPdf, parseRanges, pdfLib, text, withExt } from "@/lib/helpers";
import { loadPdf, readyPdf } from "@/lib/pdfsafe";
import { compressPdf, sizeFields } from "@/lib/compress";
import type { Item, Tool } from "@/lib/types";

const PDF = "application/pdf,.pdf";

const merge: Tool = {
  id: "merge-pdf",
  name: "Merge PDF",
  category: "pdf",
  blurb: "Combine several PDFs into one, in the order you choose.",
  keywords: ["merge", "combine", "join", "append", "pdfs together"],
  input: { kind: "files", accept: PDF, multiple: true, label: "Two or more PDFs" },
  output: "pdf",
  async run(items, _o, ctx) {
    const pdfs = needFiles(items, "PDF files");
    if (pdfs.length < 2) throw new Error("Add at least two PDFs to merge.");
    const { PDFDocument } = await pdfLib();
    const out = await PDFDocument.create();
    for (let i = 0; i < pdfs.length; i++) {
      ctx.progress(i / pdfs.length, `Adding ${pdfs[i].name}`);
      const doc = await loadPdf(pdfs[i].blob);
      (await out.copyPages(doc, doc.getPageIndices())).forEach((p) => out.addPage(p));
    }
    return [file(new Blob([(await out.save()) as BlobPart], { type: "application/pdf" }), "merged.pdf")];
  },
};

const split: Tool = {
  id: "split-pdf",
  name: "Split / Extract Pages",
  category: "pdf",
  blurb: "Pull out page ranges, or split every page into its own PDF.",
  keywords: ["split", "extract pages", "separate", "page range", "remove pages", "select pages"],
  input: { kind: "files", accept: PDF, label: "PDF" },
  output: "files",
  options: [
    { key: "pages", label: "Pages", type: "text", default: "1-3", placeholder: "e.g. 1-3, 5, 8-" },
    { key: "each", label: "One PDF per page", type: "toggle", default: false },
  ],
  async run(items, o) {
    const [f] = needFiles(items, "a PDF");
    const { PDFDocument } = await pdfLib();
    const doc = await loadPdf(f.blob);
    const idx = parseRanges(String(o.pages), doc.getPageCount());
    const make = async (pages: number[], name: string) => {
      const out = await PDFDocument.create();
      (await out.copyPages(doc, pages)).forEach((p) => out.addPage(p));
      return file(new Blob([(await out.save()) as BlobPart], { type: "application/pdf" }), name);
    };
    if (o.each) return Promise.all(idx.map((i) => make([i], `${baseName(f.name)}-page-${i + 1}.pdf`)));
    return [await make(idx, `${baseName(f.name)}-pages.pdf`)];
  },
};

const PAGE_SIZES: Record<string, [number, number] | null> = { fit: null, a4: [595.28, 841.89], letter: [612, 792] };

const imagesToPdf: Tool = {
  id: "images-to-pdf",
  name: "Images to PDF",
  category: "pdf",
  blurb: "Turn photos or scans into a single, neat PDF.",
  keywords: ["jpg to pdf", "png to pdf", "photos to pdf", "image to pdf", "scan to pdf", "convert images", "make pdf"],
  input: { kind: "files", accept: "image/*", multiple: true, label: "Images", camera: true },
  output: "pdf",
  options: [
    { key: "size", label: "Page size", type: "select", default: "a4", choices: [{ value: "a4", label: "A4" }, { value: "letter", label: "Letter" }, { value: "fit", label: "Fit to image" }] },
    { key: "margin", label: "Margin", type: "range", min: 0, max: 60, default: 20, suffix: "pt" },
  ],
  async run(items, o, ctx) {
    const imgs = needFiles(items, "images");
    const { PDFDocument } = await pdfLib();
    const doc = await PDFDocument.create();
    for (let i = 0; i < imgs.length; i++) {
      ctx.progress(i / imgs.length, `Placing image ${i + 1}`);
      const bmp = await loadBitmap(imgs[i].blob);
      const { canvas, ctx: c } = makeCanvas(bmp.width, bmp.height);
      c.fillStyle = "#fff";
      c.fillRect(0, 0, bmp.width, bmp.height);
      c.drawImage(bmp, 0, 0);
      const jpg = await doc.embedJpg(await (await canvasBlob(canvas, "image/jpeg", 0.9)).arrayBuffer());
      const landscape = bmp.width > bmp.height, bw = bmp.width, bh = bmp.height;
      bmp.close();
      canvas.width = 0; // lets go of the picture now, not later
      const size = PAGE_SIZES[String(o.size)];
      const m = Number(o.margin);
      const [pw, ph] = size ? (landscape ? [size[1], size[0]] : size) : [bw * 0.75 + m * 2, bh * 0.75 + m * 2];
      const page = doc.addPage([pw, ph]);
      const s = Math.min((pw - m * 2) / jpg.width, (ph - m * 2) / jpg.height);
      page.drawImage(jpg, { x: (pw - jpg.width * s) / 2, y: (ph - jpg.height * s) / 2, width: jpg.width * s, height: jpg.height * s });
    }
    return [file(new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" }), imgs.length === 1 ? withExt(imgs[0].name, "pdf") : "images.pdf")];
  },
};

const pdfToImages: Tool = {
  id: "pdf-to-images",
  name: "PDF to Images",
  category: "pdf",
  blurb: "Save every page as a sharp PNG or JPG.",
  keywords: ["pdf to jpg", "pdf to png", "pdf to image", "render pages", "convert pdf", "page images"],
  input: { kind: "files", accept: PDF, label: "PDF" },
  output: "image",
  options: [
    { key: "format", label: "Format", type: "select", default: "image/png", choices: [{ value: "image/png", label: "PNG" }, { value: "image/jpeg", label: "JPG" }] },
    { key: "scale", label: "Sharpness", type: "select", default: "2", choices: [{ value: "1", label: "Normal (72 dpi)" }, { value: "2", label: "High (144 dpi)" }, { value: "3", label: "Print (216 dpi)" }] },
  ],
  async run(items, o, ctx) {
    const [f] = needFiles(items, "a PDF");
    const pdf = await openPdf(f.blob);
    const out: Item[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      checkAbort(ctx.signal);
      ctx.progress((i - 1) / pdf.numPages, `Rendering page ${i} of ${pdf.numPages}`);
      const page = await pdf.getPage(i);
      const vp = page.getViewport({ scale: Number(o.scale) });
      const { canvas, ctx: c } = makeCanvas(vp.width, vp.height);
      c.fillStyle = "#fff";
      c.fillRect(0, 0, vp.width, vp.height);
      await page.render({ canvas, canvasContext: c, viewport: vp } as never).promise;
      const ext = o.format === "image/png" ? "png" : "jpg";
      out.push(file(await canvasBlob(canvas, String(o.format), 0.92), `${baseName(f.name)}-${i}.${ext}`));
    }
    return out;
  },
};

const pdfToText: Tool = {
  id: "pdf-to-text",
  name: "PDF to Text",
  category: "pdf",
  blurb: "Copy all the text out of a PDF, page by page.",
  keywords: ["pdf to text", "extract text", "copy text", "pdf to txt", "read pdf"],
  input: { kind: "files", accept: PDF, label: "PDF" },
  output: "text",
  async run(items, _o, ctx) {
    const [f] = needFiles(items, "a PDF");
    const pdf = await openPdf(f.blob);
    const pages: string[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      ctx.progress(i / pdf.numPages, `Reading page ${i}`);
      const tc = await (await pdf.getPage(i)).getTextContent();
      let line = "";
      const lines: string[] = [];
      for (const it of tc.items as { str: string; hasEOL?: boolean }[]) {
        line += it.str;
        if (it.hasEOL) lines.push(line), (line = "");
      }
      if (line) lines.push(line);
      pages.push(joinMarks(lines.join("\n")));
    }
    const t = pages.join("\n\n").trim();
    if (!t) throw new Error("This PDF has no text layer (it's probably a scan). Use PDF to Word, which reads scans, or PDF to Images and then Image to Text.");
    return [text(t, { name: withExt(f.name, "txt") })];
  },
};

const rotate: Tool = {
  id: "rotate-pdf",
  name: "Rotate PDF",
  category: "pdf",
  blurb: "Turn all pages, or just some, by 90° steps.",
  keywords: ["rotate", "turn", "sideways", "landscape", "orientation"],
  input: { kind: "files", accept: PDF, label: "PDF" },
  output: "pdf",
  options: [
    { key: "angle", label: "Rotate by", type: "select", default: "90", choices: [{ value: "90", label: "90° right" }, { value: "180", label: "180°" }, { value: "270", label: "90° left" }] },
    { key: "pages", label: "Pages", type: "text", default: "all", placeholder: "all, or 1-3, 5" },
  ],
  async run(items, o) {
    const [f] = needFiles(items, "a PDF");
    const { PDFDocument, degrees } = await pdfLib();
    const doc = await loadPdf(f.blob);
    for (const i of parseRanges(String(o.pages), doc.getPageCount())) {
      const p = doc.getPage(i);
      p.setRotation(degrees((p.getRotation().angle + Number(o.angle)) % 360));
    }
    return [file(new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" }), `${baseName(f.name)}-rotated.pdf`)];
  },
};

const pageNumbers: Tool = {
  id: "pdf-page-numbers",
  name: "Add Page Numbers",
  category: "pdf",
  blurb: "Stamp neat page numbers or a watermark on every page.",
  keywords: ["page numbers", "number pages", "watermark", "stamp", "footer", "header"],
  input: { kind: "files", accept: PDF, label: "PDF" },
  output: "pdf",
  options: [
    { key: "pos", label: "Position", type: "select", default: "bc", choices: [{ value: "bc", label: "Bottom centre" }, { value: "br", label: "Bottom right" }, { value: "tr", label: "Top right" }] },
    { key: "fmt", label: "Format", type: "select", default: "n", choices: [{ value: "n", label: "1" }, { value: "n/t", label: "1 / 10" }, { value: "page n", label: "Page 1" }] },
    { key: "watermark", label: "Watermark text (optional)", type: "text", default: "", placeholder: "e.g. CONFIDENTIAL" },
  ],
  async run(items, o) {
    const [f] = needFiles(items, "a PDF");
    const { PDFDocument, StandardFonts, rgb, degrees } = await pdfLib();
    const doc = await loadPdf(f.blob);
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const total = doc.getPageCount();
    doc.getPages().forEach((p, i) => {
      const { width, height } = p.getSize();
      const label = o.fmt === "n/t" ? `${i + 1} / ${total}` : o.fmt === "page n" ? `Page ${i + 1}` : String(i + 1);
      const tw = font.widthOfTextAtSize(label, 10);
      const x = o.pos === "bc" ? (width - tw) / 2 : width - tw - 36;
      const y = o.pos === "tr" ? height - 30 : 22;
      p.drawText(label, { x, y, size: 10, font, color: rgb(0.3, 0.3, 0.35) });
      const wm = String(o.watermark).trim();
      if (wm) {
        const size = Math.min(72, (width * 0.9) / Math.max(4, wm.length) * 1.6);
        const ww = bold.widthOfTextAtSize(wm, size);
        p.drawText(wm, { x: width / 2 - (ww / 2) * 0.7, y: height / 2 - (ww / 2) * 0.7, size, font: bold, color: rgb(0.6, 0.6, 0.65), opacity: 0.18, rotate: degrees(45) });
      }
    });
    return [file(new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" }), `${baseName(f.name)}-numbered.pdf`)];
  },
};

const textToPdf: Tool = {
  id: "text-to-pdf",
  name: "Text to PDF",
  category: "pdf",
  blurb: "Turn notes or any text into a clean, printable PDF.",
  keywords: ["text to pdf", "export pdf", "save as pdf", "notes to pdf", "txt to pdf", "make pdf", "print"],
  input: { kind: "text", placeholder: "Paste or type text…" },
  output: "pdf",
  options: [
    { key: "title", label: "Title (optional)", type: "text", default: "" },
    { key: "size", label: "Font size", type: "range", min: 9, max: 16, default: 11, suffix: "pt" },
  ],
  async run(items, o) {
    const body = needText(items), title = String(o.title).trim(), px = Number(o.size) * (96 / 72);
    const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const { htmlToPdf } = await import("@/lib/htmlpdf");
    const html = (title ? `<h1>${esc(title)}</h1>` : "") + body.split(/\n/).map((l) => (l.trim() ? `<p>${esc(l.replace(/\t/g, "    "))}</p>` : "<p>&nbsp;</p>")).join("");
    const pdf = await htmlToPdf(html, { size: "a4", margin: 72, title: title || undefined, css: `body{font-size:${px}px;line-height:1.5}p{margin:0;white-space:pre-wrap;overflow-wrap:anywhere}h1{font-size:${px * 1.8}px;margin:0 0 .6em}` });
    return [file(pdf, `${(title || "notes").replace(/[^\p{L}\p{M}\p{N}]+/gu, "-").replace(/^-|-$/g, "").toLowerCase() || "notes"}.pdf`)];
  },
};

const compress: Tool = {
  id: "compress-pdf",
  name: "Compress PDF to Size",
  category: "pdf",
  blurb: "Any size you type, in KB or MB. Keeps text selectable whenever it can.",
  keywords: ["compress pdf", "reduce pdf size", "100kb", "200kb", "shrink pdf", "smaller pdf", "pdf size", "exam form", "upload limit"],
  input: { kind: "files", accept: PDF, multiple: true, label: "PDFs" },
  output: "pdf",
  badge: "india",
  options: [
    ...sizeFields({ mode: "kb", max: 100, min: 50 }),
    { key: "gray", label: "Black & white (smaller)", type: "toggle", default: false },
    { key: "flatten", label: "Allow turning pages into images", hint: "Only when that's the one way to reach your size", type: "toggle", default: true, when: ["mode", "kb", "range", "percent"] },
  ],
  async run(items, o, ctx) {
    const out: Item[] = [];
    for (const f of needFiles(items, "a PDF")) {
      const { bytes } = await compressPdf(f.blob, o, ctx);
      out.push(file(new Blob([bytes as BlobPart], { type: "application/pdf" }), `${baseName(f.name)}-compressed.pdf`));
    }
    return out;
  },
};

const pdfToWord: Tool = {
  id: "pdf-to-word",
  name: "PDF to Word (.docx)",
  category: "pdf",
  blurb: "An editable Word document with the headings, tables and pictures kept. Reads scanned pages too.",
  keywords: ["pdf to word", "pdf to docx", "word", "docx", "editable", "convert pdf to word"],
  input: { kind: "files", accept: PDF, label: "PDF" },
  output: "files",
  async run(items, _o, ctx) {
    const out: Item[] = [];
    let read = 0, kept = 0;
    const list = needFiles(items, "a PDF"), { pdfToDocx } = await import("@/lib/pdfword");
    for (const f of list) {
      const r = await pdfToDocx(new File([await readyPdf(f.blob)], f.name, { type: "application/pdf" }), ctx);
      out.push(file(r.blob, withExt(f.name, "docx")));
      (read += r.read), (kept += r.kept);
    }
    if (read) out.push(text("Some pages are scans. Their words were read from the picture, so check them against the original."));
    if (kept) out.push(text("Some scanned pages were kept as pictures, because their words couldn't be read well enough. Kitnuvo reads printed English."));
    return out;
  },
};

export const PDF_TOOLS = [merge, split, compress, pdfToWord, imagesToPdf, pdfToImages, pdfToText, textToPdf, rotate, pageNumbers];
