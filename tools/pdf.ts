import { baseName, canvasBlob, checkAbort, file, formatBytes, loadBitmap, makeCanvas, needFiles, needText, openPdf, parseRanges, pdfLib, text, withExt } from "@/lib/helpers";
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
      const doc = await PDFDocument.load(await pdfs[i].blob.arrayBuffer(), { ignoreEncryption: true });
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
    const doc = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true });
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
      const size = PAGE_SIZES[String(o.size)];
      const m = Number(o.margin);
      const [pw, ph] = size ? (bmp.width > bmp.height ? [size[1], size[0]] : size) : [bmp.width * 0.75 + m * 2, bmp.height * 0.75 + m * 2];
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
      pages.push(lines.join("\n"));
    }
    const t = pages.join("\n\n").trim();
    if (!t) throw new Error("This PDF has no text layer (it's probably a scan). Use PDF to Images, then Image to Text.");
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
    const doc = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true });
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
    const doc = await PDFDocument.load(await f.blob.arrayBuffer(), { ignoreEncryption: true });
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
    const body = needText(items);
    const { PDFDocument, StandardFonts, rgb } = await pdfLib();
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const size = Number(o.size);
    const [W, H, M] = [595.28, 841.89, 56];
    const lh = size * 1.5;
    // WinAnsi fonts can't draw every character, so replace the ones they can't.
    const safe = (s: string) =>
      s
        .replace(/[•●▪]/g, "-")
        .replace(/[“”]/g, '"')
        .replace(/[‘’]/g, "'")
        .replace(/[—–]/g, "-")
        .replace(/[^\x20-\x7e\xa0-\xff\n]/g, "?");
    const wrap = (para: string, f: typeof font, s: number) => {
      const out: string[] = [];
      let line = "";
      for (const w of para.split(/\s+/)) {
        const tryL = line ? `${line} ${w}` : w;
        if (f.widthOfTextAtSize(tryL, s) > W - M * 2 && line) out.push(line), (line = w);
        else line = tryL;
      }
      out.push(line);
      return out;
    };
    let page = doc.addPage([W, H]);
    let y = H - M;
    const title = safe(String(o.title).trim());
    if (title) {
      for (const l of wrap(title, bold, size * 1.8)) page.drawText(l, { x: M, y: (y -= size * 1.8), size: size * 1.8, font: bold, color: rgb(0.1, 0.1, 0.15) });
      y -= lh;
    }
    for (const para of safe(body).split("\n")) {
      for (const l of para.trim() ? wrap(para, font, size) : [""]) {
        if (y - lh < M) (page = doc.addPage([W, H])), (y = H - M);
        y -= lh;
        if (l) page.drawText(l, { x: M, y, size, font, color: rgb(0.12, 0.12, 0.16) });
      }
    }
    return [file(new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" }), `${(title || "notes").replace(/[^\w-]+/g, "-").toLowerCase()}.pdf`)];
  },
};

const compress: Tool = {
  id: "compress-pdf",
  name: "Compress PDF to Size",
  category: "pdf",
  blurb: "Shrink a PDF under 100 KB, 200 KB or any limit for exam and job forms.",
  keywords: ["compress pdf", "reduce pdf size", "100kb", "200kb", "shrink pdf", "smaller pdf", "pdf size", "exam form", "upload limit"],
  input: { kind: "files", accept: PDF, label: "PDF" },
  output: "pdf",
  badge: "india",
  options: [
    { key: "target", label: "Target size", type: "select", default: "100", choices: ["50", "100", "200", "300", "500", "1000", "2000"].map((v) => ({ value: v, label: +v >= 1000 ? `${+v / 1000} MB` : `${v} KB` })) },
    { key: "gray", label: "Black & white (smaller)", type: "toggle", default: false },
  ],
  async run(items, o, ctx) {
    const [f] = needFiles(items, "a PDF");
    const target = Number(o.target) * 1024;
    if (f.blob.size <= target) return [file(f.blob, f.name)];
    const pdf = await openPdf(f.blob);
    const { PDFDocument } = await pdfLib();
    // Try progressively smaller renders until the file fits.
    const tries: [number, number][] = [[1.6, 0.8], [1.4, 0.7], [1.2, 0.62], [1.0, 0.55], [0.85, 0.48], [0.7, 0.42], [0.6, 0.36], [0.5, 0.3]];
    let best: Blob | null = null;
    for (let t = 0; t < tries.length; t++) {
      const [scale, q] = tries[t];
      ctx.progress(t / tries.length, `Trying quality ${Math.round(q * 100)}%`);
      const doc = await PDFDocument.create();
      for (let i = 1; i <= pdf.numPages; i++) {
        checkAbort(ctx.signal);
        const page = await pdf.getPage(i);
        const base = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale });
        const { canvas, ctx: c } = makeCanvas(vp.width, vp.height);
        c.fillStyle = "#fff";
        c.fillRect(0, 0, vp.width, vp.height);
        await page.render({ canvas, canvasContext: c, viewport: vp } as never).promise;
        if (o.gray) {
          const id = c.getImageData(0, 0, canvas.width, canvas.height);
          for (let k = 0; k < id.data.length; k += 4) id.data[k] = id.data[k + 1] = id.data[k + 2] = 0.3 * id.data[k] + 0.59 * id.data[k + 1] + 0.11 * id.data[k + 2];
          c.putImageData(id, 0, 0);
        }
        const jpg = await doc.embedJpg(await (await canvasBlob(canvas, "image/jpeg", q)).arrayBuffer());
        doc.addPage([base.width, base.height]).drawImage(jpg, { x: 0, y: 0, width: base.width, height: base.height });
      }
      best = new Blob([(await doc.save({ useObjectStreams: true })) as BlobPart], { type: "application/pdf" });
      if (best.size <= target) break;
    }
    if (!best || best.size > target)
      throw new Error(`Got it down to ${formatBytes(best?.size ?? 0)}, but not under ${formatBytes(target)}. Try Black & white, or split the PDF first.`);
    return [file(best, `${baseName(f.name)}-${o.target}kb.pdf`)];
  },
};

/** Minimal .docx writer (WordprocessingML in a zip). */
export async function makeDocx(paragraphs: { text: string; heading?: boolean; pageBreak?: boolean }[]) {
  const { zipSync, strToU8 } = await import("fflate");
  const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  const body = paragraphs
    .map((p) =>
      p.pageBreak
        ? '<w:p><w:r><w:br w:type="page"/></w:r></w:p>'
        : `<w:p>${p.heading ? '<w:pPr><w:pStyle w:val="Heading1"/></w:pPr>' : ""}<w:r>${p.heading ? "<w:rPr><w:b/><w:sz w:val=\"32\"/></w:rPr>" : ""}<w:t xml:space="preserve">${esc(p.text)}</w:t></w:r></w:p>`,
    )
    .join("");
  const files = {
    "[Content_Types].xml": strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
    "_rels/.rels": strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'),
    "word/document.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134"/></w:sectPr></w:body></w:document>`),
  };
  return new Blob([zipSync(files) as BlobPart], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" });
}

const pdfToWord: Tool = {
  id: "pdf-to-word",
  name: "PDF to Word (.docx)",
  category: "pdf",
  blurb: "Turn a PDF's text into an editable Word document.",
  keywords: ["pdf to word", "pdf to docx", "word", "docx", "editable", "convert pdf to word"],
  input: { kind: "files", accept: PDF, label: "PDF" },
  output: "files",
  async run(items, _o, ctx) {
    const [f] = needFiles(items, "a PDF");
    const pdf = await openPdf(f.blob);
    const paras: { text: string; heading?: boolean; pageBreak?: boolean }[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      ctx.progress(i / pdf.numPages, `Reading page ${i}`);
      const tc = await (await pdf.getPage(i)).getTextContent();
      let line = "",
        lastY: number | null = null,
        size = 0;
      const lines: { t: string; size: number; gap: number }[] = [];
      for (const it of tc.items as { str: string; transform: number[]; height: number }[]) {
        const y = it.transform[5];
        if (lastY !== null && Math.abs(y - lastY) > 2) {
          lines.push({ t: line.trim(), size, gap: Math.abs(y - lastY) });
          (line = ""), (size = 0);
        }
        line += it.str;
        size = Math.max(size, it.height);
        lastY = y;
      }
      if (line.trim()) lines.push({ t: line.trim(), size, gap: 0 });
      const body = lines.filter((l) => l.t).map((l) => l.size);
      const normal = body.sort((a, b) => a - b)[Math.floor(body.length / 2)] ?? 10;
      // Join wrapped lines into paragraphs; bigger text becomes a heading.
      let cur = "";
      for (const l of lines) {
        if (!l.t) continue;
        if (l.size > normal * 1.25) {
          if (cur) paras.push({ text: cur }), (cur = "");
          paras.push({ text: l.t, heading: true });
          continue;
        }
        cur = cur ? `${cur} ${l.t}` : l.t;
        if (/[.!?:]$/.test(l.t) || l.gap > normal * 1.9) paras.push({ text: cur }), (cur = "");
      }
      if (cur) paras.push({ text: cur });
      if (i < pdf.numPages) paras.push({ text: "", pageBreak: true });
    }
    if (!paras.some((p) => p.text)) throw new Error("This PDF has no text layer (it's probably a scan). Run PDF to Images, then Image to Text first.");
    return [file(await makeDocx(paras), withExt(f.name, "docx"))];
  },
};

export const PDF_TOOLS = [merge, split, compress, pdfToWord, imagesToPdf, pdfToImages, pdfToText, textToPdf, rotate, pageNumbers];
