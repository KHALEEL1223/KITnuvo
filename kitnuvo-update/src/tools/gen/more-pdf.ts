// PDF tools added in v4: Office files to PDF, passwords, pictures, fonts, structure and more.
import { baseName, canvasBlob, checkAbort, file, formatBytes, makeCanvas, needFiles, openPdf, parseRanges, pdfLib, text } from "@/lib/helpers";
import type { Item, OptionField, Options, RunContext, TextItem, Tool } from "@/lib/types";
import { sel, statsItem, tog, txt } from "./factory";

const PDF = "application/pdf,.pdf";
const out = (b: Uint8Array, name: string) => file(new Blob([b as BlobPart], { type: "application/pdf" }), name);
const table = (head: string[], rows: (string | number)[][], note = ""): TextItem => text([head.join("\t"), ...rows.map((r) => r.join("\t"))].join("\n") + note, { view: { type: "table", head, rows } });
const P = (id: string, name: string, blurb: string, keywords: string[], options: OptionField[], run: (f: { blob: Blob; name: string }, o: Options, ctx: RunContext) => Promise<Item[]>, d: Partial<Tool> = {}): Tool => ({
  id, name, category: "pdf", blurb, keywords, options, input: { kind: "files", accept: PDF, multiple: true, label: "PDF" }, output: "pdf",
  async run(items, o, ctx) {
    const list = needFiles(items, "a file"), res: Item[] = [];
    for (const f of list) { checkAbort(ctx.signal); res.push(...(await run(f, o, ctx))); }
    return res;
  },
  ...d,
});
const bytesOf = async (b: Blob) => new Uint8Array(await b.arrayBuffer());
type Doc = import("pdf-lib").PDFDocument;
const load = async (b: Blob): Promise<[Doc, typeof import("pdf-lib")]> => {
  const lib = await pdfLib();
  try {
    const d = await lib.PDFDocument.load(await b.arrayBuffer(), { updateMetadata: false, ignoreEncryption: true });
    if (d.isEncrypted) throw new Error("locked");
    return [d, lib];
  } catch (e) {
    throw new Error((e as Error).message === "locked" ? "This PDF is password protected. Unlock it first with Unlock PDF." : "This file couldn't be opened as a PDF.");
  }
};
const perms = (o: Options) => [`--print=${o.print}`, `--modify=${o.edit ? "all" : o.fill ? "form" : "none"}`, `--extract=${o.copy ? "y" : "n"}`, ...(o.edit ? [] : [`--annotate=${o.notes ? "y" : "n"}`])];
const needPw = (s: unknown, what = "a password") => { const v = String(s ?? ""); if (!v) throw new Error(`Type ${what} first.`); return v; };

const locks: Tool[] = [
  P("protect-pdf", "Password Protect PDF", "Lock a PDF with a password using strong AES-256 encryption.", ["lock pdf", "encrypt pdf", "password pdf", "secure pdf"], [txt("pw", "Password to open", "", "Choose a strong password"), txt("owner", "Second password to change settings", "", "Optional"), sel("print", "Printing", "full", [["full", "Allowed"], ["none", "Not allowed"]]), tog("copy", "Allow copying text", true), tog("edit", "Allow editing", true)], async (f, o) => {
    const { qpdf } = await import("@/lib/qpdf"), pw = needPw(o.pw);
    const r = await qpdf(await bytesOf(f.blob), ["--encrypt", pw, String(o.owner || pw), "256", ...perms(o), "--", "IN", "OUT"]);
    return [out(r, `${baseName(f.name)}-locked.pdf`), text("Keep the password safe. Nobody, Kitnuvo included, can recover it for you.")];
  }, { also: ["security"] }),
  P("unlock-pdf", "Unlock PDF", "Take the password off a PDF you can already open, so it stops asking.", ["remove pdf password", "decrypt pdf", "unlock pdf", "aadhaar pdf password", "bank statement password"], [txt("pw", "Current password", "", "Leave empty if it opens without one")], async (f, o) => {
    const { qpdf } = await import("@/lib/qpdf");
    let r: Uint8Array;
    try {
      r = await qpdf(await bytesOf(f.blob), [`--password=${o.pw}`, "--decrypt", "IN", "OUT"]);
    } catch (e) {
      throw new Error(/password/.test((e as Error).message) && !o.pw ? "This PDF needs its password. Type it in and try again." : (e as Error).message);
    }
    return [out(r, `${baseName(f.name)}-unlocked.pdf`)];
  }, { also: ["security"] }),
  P("change-pdf-password", "Change PDF Password", "Swap the old password on a PDF for a new one.", ["change password", "new pdf password", "reset pdf password"], [txt("old", "Current password"), txt("pw", "New password")], async (f, o) => {
    const { qpdf } = await import("@/lib/qpdf"), pw = needPw(o.pw, "the new password");
    return [out(await qpdf(await bytesOf(f.blob), [`--password=${o.old}`, "--encrypt", pw, pw, "256", "--", "IN", "OUT"]), `${baseName(f.name)}-new-password.pdf`)];
  }, { also: ["security"] }),
  P("restrict-pdf", "PDF Permissions", "Let people read a PDF but not print, copy or edit it.", ["restrict pdf", "disable printing", "prevent copy", "pdf permissions", "read only pdf"], [txt("owner", "Password that lifts the limits", "", "Keep this to yourself"), sel("print", "Printing", "none", [["none", "Not allowed"], ["low", "Low quality only"], ["full", "Allowed"]]), tog("copy", "Allow copying text"), tog("edit", "Allow editing"), tog("fill", "Allow filling in forms", true), tog("notes", "Allow adding notes")], async (f, o) => {
    const { qpdf } = await import("@/lib/qpdf");
    return [out(await qpdf(await bytesOf(f.blob), ["--encrypt", "", needPw(o.owner), "256", ...perms(o), "--", "IN", "OUT"]), `${baseName(f.name)}-restricted.pdf`), text("Anyone can open this PDF without a password. Good PDF apps follow the limits you set, but a determined person can get round them, so use Password Protect PDF for private files.")];
  }, { also: ["security"] }),
];

const office: Tool[] = [
  P("word-to-pdf", "Word to PDF", "Turn .docx files into PDFs with their styles, tables, pictures and page layout.", ["docx to pdf", "word to pdf", "convert word", "doc to pdf"], [], async (f, _o, ctx) => [file(await (await import("@/lib/office")).docxToPdf(f.blob, ctx), `${baseName(f.name)}.pdf`)], { input: { kind: "files", accept: ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document", multiple: true, label: "Word files (.docx)" }, works: "Word" }),
  P("powerpoint-to-pdf", "PowerPoint to PDF", "One PDF page per slide, with text you can still select and search.", ["pptx to pdf", "ppt to pdf", "slides to pdf", "convert powerpoint"], [], async (f, _o, ctx) => [file(await (await import("@/lib/office")).pptxToPdf(f.blob, ctx), `${baseName(f.name)}.pdf`)], { input: { kind: "files", accept: ".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation", multiple: true, label: "PowerPoint files (.pptx)" }, works: "PowerPoint" }),
  P("excel-to-pdf", "Excel to PDF", "Print-ready tables from every sheet, sized to fit the page with headings repeated.", ["xlsx to pdf", "excel to pdf", "spreadsheet to pdf"], [sel("land", "Direction", "auto", [["auto", "Pick for me"], ["no", "Upright"], ["yes", "Sideways"]]), sel("size", "Paper", "a4", [["a4", "A4"], ["letter", "Letter"]]), tog("head", "First row is the heading", true), tog("grid", "Show grid lines", true)], async (f, o) => [file(await (await import("@/lib/office")).xlsxToPdf(f.blob, o as never), `${baseName(f.name)}.pdf`)], { input: { kind: "files", accept: ".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", multiple: true, label: "Excel files (.xlsx)" }, works: "Excel" }),
];

/** Every image inside a PDF, decoded by pdf.js so all formats and colour types work. */
async function pictures(blob: Blob, min: number, ctx: RunContext): Promise<{ page: number; c: HTMLCanvasElement }[]> {
  const pdf = await openPdf(blob), { OPS } = await import("pdfjs-dist"), seen = new Set<string>(), res: { page: number; c: HTMLCanvasElement }[] = [];
  type Raw = { width: number; height: number; kind?: number; data?: Uint8Array | Uint8ClampedArray; bitmap?: ImageBitmap };
  for (let i = 1; i <= pdf.numPages; i++) {
    checkAbort(ctx.signal);
    ctx.progress((i - 1) / pdf.numPages, `Page ${i} of ${pdf.numPages}`);
    const page = await pdf.getPage(i), ops = await page.getOperatorList();
    for (let k = 0; k < ops.fnArray.length; k++) {
      const fn = ops.fnArray[k];
      if (fn !== OPS.paintImageXObject && fn !== OPS.paintInlineImageXObject && fn !== OPS.paintImageXObjectRepeat) continue;
      const id = ops.argsArray[k][0] as string | Raw;
      const im = typeof id === "string" ? await new Promise<Raw | null>((r) => { const t = setTimeout(() => r(null), 4000), store = (id.startsWith("g_") ? page.commonObjs : page.objs) as { get(i: string, cb: (o: Raw) => void): void }; store.get(id, (o) => (clearTimeout(t), r(o))); }) : id;
      if (!im || im.width < min || im.height < min) continue;
      const { canvas, ctx: c } = makeCanvas(im.width, im.height);
      if (im.bitmap) c.drawImage(im.bitmap, 0, 0);
      else if (im.data) {
        const d = c.createImageData(im.width, im.height), s = im.data, n = im.width * im.height;
        if (im.kind === 1) { const row = (im.width + 7) >> 3; for (let y = 0; y < im.height; y++) for (let x = 0; x < im.width; x++) { const v = (s[y * row + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0, q = (y * im.width + x) * 4; (d.data[q] = d.data[q + 1] = d.data[q + 2] = v), (d.data[q + 3] = 255); } }
        else if (im.kind === 2) for (let p = 0; p < n; p++) (d.data[p * 4] = s[p * 3]), (d.data[p * 4 + 1] = s[p * 3 + 1]), (d.data[p * 4 + 2] = s[p * 3 + 2]), (d.data[p * 4 + 3] = 255);
        else d.data.set(s.subarray(0, n * 4));
        c.putImageData(d, 0, 0);
      } else continue;
      // The same logo on every page is saved once.
      const t = makeCanvas(12, 12);
      t.ctx.drawImage(canvas, 0, 0, 12, 12);
      const key = `${im.width}x${im.height}:${[...t.ctx.getImageData(0, 0, 12, 12).data].map((v) => v >> 3).join("")}`;
      if (!seen.has(key)) seen.add(key), res.push({ page: i, c: canvas });
    }
    page.cleanup();
  }
  return res;
}

const STD = /^(Helvetica|Arial|Times|Courier|Symbol|ZapfDingbats)/;
type Dict = import("pdf-lib").PDFDict;
const mm = (pt: number) => Math.round((pt / 72) * 254) / 10;
const SIZES: [string, number, number][] = [["A3", 842, 1191], ["A4", 595, 842], ["A5", 420, 595], ["A6", 298, 420], ["Letter", 612, 792], ["Legal", 612, 1008], ["Tabloid", 792, 1224], ["Slide 16:9", 540, 960], ["Slide 4:3", 540, 720]];
const paperName = (w: number, h: number) => { const [a, b] = [Math.min(w, h), Math.max(w, h)], s = SIZES.find((q) => Math.abs(q[1] - a) < 4 && Math.abs(q[2] - b) < 4); return (s?.[0] ?? "Custom") + (w > h && s ? " sideways" : ""); };

const more: Tool[] = [
  P("extract-pdf-images", "Extract Images from PDF", "Pull every photo and graphic out of a PDF at its original size.", ["pdf images", "get pictures from pdf", "save images from pdf"], [{ key: "min", label: "Skip pictures smaller than", type: "number", default: 32, min: 1, max: 2000, suffix: "px" }, sel("as", "Save as", "auto", [["auto", "PNG or JPG, whichever is smaller"], ["png", "PNG"], ["jpg", "JPG"]])], async (f, o, ctx) => {
    const list = await pictures(f.blob, Number(o.min), ctx), res: Item[] = [];
    if (!list.length) throw new Error("No pictures were found in this PDF. If you want whole pages as pictures, use PDF to JPG.");
    for (const [i, p] of list.entries()) {
      const n = `${baseName(f.name)}-p${p.page}-${i + 1}`, png = o.as === "jpg" ? null : await canvasBlob(p.c), jpg = o.as === "png" ? null : await canvasBlob(p.c, "image/jpeg", 0.95), d = p.c.getContext("2d")!.getImageData(0, 0, p.c.width, p.c.height).data;
      let clear = false;
      for (let q = 3; q < d.length; q += 40) if (d[q] < 250) { clear = true; break; }
      const useJpg = jpg && (!png || (!clear && jpg.size < png.size));
      res.push(useJpg ? file(jpg, `${n}.jpg`) : file(png!, `${n}.png`));
    }
    return res;
  }, { output: "image", also: ["images"] }),
  P("remove-pdf-watermark", "Remove PDF Watermark", "Take repeated stamps such as DRAFT or CONFIDENTIAL off your own documents, keeping real text.", ["delete watermark", "remove draft stamp", "remove confidential", "watermark remover"], [txt("t", "Words in the watermark", "", "Optional, for example DRAFT"), tog("pics", "Also remove pictures repeated on every page", false)], async (f, o, ctx) => {
    const [doc, lib] = await load(f.blob), N = lib.PDFName.of, pages = doc.getPages(), word = String(o.t).trim().toLowerCase().replace(/\s/g, "");
    let gone = 0;
    // 1. Marked watermark annotations and named layers.
    for (const p of pages) {
      const an = p.node.Annots();
      if (an) for (let i = an.size() - 1; i >= 0; i--) { const a = an.lookup(i) as Dict, st = a.get?.(N("Subtype"))?.toString(); if (st === "/Watermark" || (st === "/Stamp" && word)) an.remove(i), gone++; }
    }
    // 2. Drawing steps, page by page.
    const latin = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return s; };
    const decode = (s: import("pdf-lib").PDFObject | undefined) => { const st = s instanceof lib.PDFRef ? doc.context.lookup(s) : s; return st instanceof lib.PDFRawStream ? latin(lib.decodePDFRawStream(st).decode()) : st && "getUnencodedContents" in st ? latin((st as { getUnencodedContents(): Uint8Array }).getUnencodedContents()) : ""; };
    const count = new Map<string, number>(), xo: Record<string, string>[] = [];
    pages.forEach((p, i) => { xo[i] = {}; const d = p.node.Resources()?.lookup(N("XObject")) as Dict | undefined; d?.entries?.().forEach(([k, v]) => { const id = v.toString(); xo[i][k.toString()] = id; count.set(id, (count.get(id) ?? 0) + 1); }); });
    const plain = (s: string) => [...s.matchAll(/\((?:\\.|[^\\)])*\)|<[\da-fA-F\s]+>/g)].map((m) => (m[0][0] === "(" ? m[0].slice(1, -1).replace(/\\(.)/g, "$1") : (m[0].slice(1, -1).replace(/\s/g, "").match(/../g) ?? []).map((h) => String.fromCharCode(parseInt(h, 16))).join("").replace(/\0/g, ""))).join("").toLowerCase().replace(/\s/g, "");
    for (const [i, p] of pages.entries()) {
      ctx.progress(i / pages.length, `Page ${i + 1} of ${pages.length}`);
      const c = p.node.Contents();
      let src = c instanceof lib.PDFArray ? c.asArray().map((x) => decode(x)).join("\n") : decode(p.node.get(N("Contents")));
      const before = src;
      src = src.replace(/\/Artifact\s*<<(?:[^<>]|<<[^<>]*>>)*\/Subtype\s*\/Watermark(?:[^<>]|<<[^<>]*>>)*>>\s*BDC[\s\S]*?EMC/g, () => (gone++, ""));
      if (word) src = src.replace(/BT\b[\s\S]*?\bET\b/g, (b) => { const t = plain(b); return t.includes(word) && t.length <= word.length * 3 + 4 ? (gone++, "") : b; });
      // Forms and pictures drawn on most pages with the watermark words, or pictures when asked.
      src = src.replace(/(\/[^\s/]+)\s+Do\b/g, (m, k: string) => {
        const id = xo[i][k], n = count.get(id) ?? 0, st = id && doc.context.lookup(lib.PDFRef.of(+id.split(" ")[0], +id.split(" ")[1]));
        if (!(st instanceof lib.PDFRawStream)) return m;
        const form = st.dict.get(N("Subtype"))?.toString() === "/Form", many = pages.length > 1 && n >= Math.max(2, pages.length * 0.6);
        const named = form && (/Watermark/.test(st.dict.toString()) || (word && plain(decode(st)).includes(word)));
        return named || (many && o.pics && !form) ? (gone++, "") : m;
      });
      if (src !== before) { const bytes = Uint8Array.from(src, (q) => q.charCodeAt(0) & 255); p.node.set(N("Contents"), doc.context.register(doc.context.flateStream(bytes))); }
    }
    if (!gone) throw new Error("No separate watermark was found. If you didn't type its words, try that. If this is a scan, the mark is part of the picture, so use the whiteout tool in PDF Studio.");
    return [out(await doc.save(), `${baseName(f.name)}-clean.pdf`), text(`Removed ${gone} watermark piece${gone > 1 ? "s" : ""}. Check the pages before you share them.`)];
  }),
  P("pdf-booklet", "PDF Booklet Maker", "Rearrange pages so you can print both sides, fold and staple a real booklet.", ["booklet", "fold", "print booklet", "saddle stitch", "imposition", "zine"], [sel("size", "Paper", "a4", [["a4", "A4 (makes A5 pages)"], ["a3", "A3 (makes A4 pages)"], ["letter", "Letter"]]), { key: "gap", label: "Extra space at the fold", type: "range", min: 0, max: 40, default: 8, suffix: "pt" }, tog("rtl", "Right-to-left book (Urdu, Arabic)")], async (f, o) => {
    const [src, lib] = await load(f.blob), doc = await lib.PDFDocument.create(), [H, W] = o.size === "a3" ? [841.89, 1190.55] : o.size === "letter" ? [612, 792] : [595.28, 841.89];
    const eps = await doc.embedPages(src.getPages()), n = Math.ceil(eps.length / 4) * 4, g = Number(o.gap), half = W / 2;
    const put = (pg: import("pdf-lib").PDFPage, i: number, right: boolean) => {
      const e = eps[i];
      if (!e) return;
      const w = half - g - 10, h = H - 20, k = Math.min(w / e.width, h / e.height), ew = e.width * k, eh = e.height * k;
      pg.drawPage(e, { x: right ? half + g + (w - ew) / 2 : 10 + (w - ew) / 2, y: (H - eh) / 2, width: ew, height: eh });
    };
    for (let s = 0; s < n / 4; s++) {
      const front = doc.addPage([W, H]), back = doc.addPage([W, H]), r = !!o.rtl;
      put(front, n - 1 - 2 * s, r), put(front, 2 * s, !r), put(back, 2 * s + 1, r), put(back, n - 2 - 2 * s, !r);
    }
    return [out(await doc.save(), `${baseName(f.name)}-booklet.pdf`), text(`${eps.length} pages on ${n / 4} sheet${n > 4 ? "s" : ""} of paper${n > eps.length ? `, with ${n - eps.length} blank page${n - eps.length > 1 ? "s" : ""} at the end` : ""}.\n\nIn the print window choose Both sides, Flip on short edge, and Actual size. Then stack, fold down the middle and staple.`)];
  }),
  P("pdf-add-date", "Add Date to PDF", "Stamp today's date, or any date and note, on every page.", ["date stamp", "received stamp", "add date", "timestamp pdf"], [txt("d", "Date", "", "Empty means today"), sel("fmt", "Style", "long", [["long", "22 December 2026"], ["short", "22/12/2026"], ["iso", "2026-12-22"]]), txt("pre", "Words before it", "", "For example Received:"), sel("pos", "Place", "tr", [["tr", "Top right"], ["tl", "Top left"], ["tc", "Top middle"], ["br", "Bottom right"], ["bl", "Bottom left"], ["bc", "Bottom middle"]]), { key: "s", label: "Text size", type: "range", min: 7, max: 28, default: 11, suffix: "pt" }, { key: "c", label: "Colour", type: "color", default: "#1d2521" }, txt("pages", "Pages", "all", "all, 1 or 2-5")], async (f, o) => {
    const [doc, lib] = await load(f.blob), font = await doc.embedFont(lib.StandardFonts.HelveticaBold), raw = String(o.d).trim();
    const iso = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(raw), d = !raw ? new Date() : iso ? new Date(+iso[3], +iso[2] - 1, +iso[1]) : new Date(raw);
    const p2 = (n: number) => String(n).padStart(2, "0"), when = Number.isNaN(+d) ? raw : o.fmt === "long" ? d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : o.fmt === "short" ? `${p2(d.getDate())}/${p2(d.getMonth() + 1)}/${d.getFullYear()}` : `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    const t = `${String(o.pre).trim()} ${when}`.trim(), size = Number(o.s), w = font.widthOfTextAtSize(t, size), [v, h] = String(o.pos), rgb = [1, 3, 5].map((i) => parseInt(String(o.c).slice(i, i + 2), 16) / 255), all = doc.getPages();
    const want = /^all$/i.test(String(o.pages).trim()) ? all.map((_, i) => i) : parseRanges(String(o.pages), all.length);
    for (const i of want) {
      const p = all[typeof i === "number" ? i : 0], b = p.getCropBox(), r = ((p.getRotation().angle % 360) + 360) % 360, vw = r % 180 ? b.height : b.width, vh = r % 180 ? b.width : b.height, m = 28;
      const x = h === "l" ? m : h === "r" ? vw - m - w : (vw - w) / 2, y = v === "t" ? vh - m - size * 0.75 : m; // as the reader sees it
      const [px, py] = r === 90 ? [b.width - y, x] : r === 180 ? [b.width - x, b.height - y] : r === 270 ? [y, b.height - x] : [x, y];
      p.drawText(t, { x: b.x + px, y: b.y + py, size, font, color: lib.rgb(rgb[0], rgb[1], rgb[2]), rotate: lib.degrees(r) });
    }
    return [out(await doc.save(), `${baseName(f.name)}-dated.pdf`)];
  }),
  P("pdf-fonts", "PDF Font List", "See which fonts a PDF uses and whether they are embedded for printing.", ["fonts in pdf", "embedded fonts", "what font is this pdf"], [], async (f) => {
    const [doc, lib] = await load(f.blob), N = lib.PDFName.of, seen = new Map<string, (string | number)[]>(), used = new Map<string, Set<number>>();
    doc.getPages().forEach((p, i) => {
      const dig = (res: Dict | undefined, depth: number) => {
        const fd = res?.lookup(N("Font"));
        if (fd instanceof lib.PDFDict) for (const [, v] of fd.entries()) {
          const d = doc.context.lookup(v);
          if (!(d instanceof lib.PDFDict)) continue;
          const id = d.get(N("BaseFont"))?.toString().slice(1) ?? "(built into the page)", sub = d.get(N("Subtype"))?.toString().slice(1) ?? "", desc = d.lookup(N("DescendantFonts")), child = desc instanceof lib.PDFArray ? (desc.lookup(0) as Dict) : d, fdsc = child.lookup(N("FontDescriptor")) as Dict | undefined;
          const emb = sub === "Type3" || ["FontFile", "FontFile2", "FontFile3"].some((k) => fdsc?.has?.(N(k)));
          const name = id.replace(/^[A-Z]{6}\+/, "").replace(/#20/g, " ");
          seen.set(name + sub, [name, sub === "Type0" ? "Unicode (Type 0)" : sub === "TrueType" ? "TrueType" : sub === "Type1" ? "PostScript (Type 1)" : sub, emb ? (/^[A-Z]{6}\+/.test(id) ? "Yes, only used letters" : "Yes") : STD.test(name) ? "No, standard font" : "No"]);
          (used.get(name + sub) ?? used.set(name + sub, new Set()).get(name + sub)!).add(i + 1);
        }
        const xo = res?.lookup(N("XObject"));
        if (depth < 3 && xo instanceof lib.PDFDict) for (const [, v] of xo.entries()) { const s = doc.context.lookup(v); if (s instanceof lib.PDFRawStream) dig(s.dict.lookup(N("Resources")) as Dict | undefined, depth + 1); }
      };
      dig(p.node.Resources(), 0);
    });
    if (!seen.size) throw new Error("No fonts were found. This PDF is probably a scan, so its text is part of a picture.");
    const pg = (s: Set<number>) => { const a = [...s]; return a.length === doc.getPageCount() ? "All" : a.slice(0, 8).join(", ") + (a.length > 8 ? "…" : ""); };
    return [table(["Font", "Kind", "Embedded", "Pages"], [...seen].map(([k, r]) => [...r, pg(used.get(k)!)]))];
  }, { output: "text", live: true }),
  P("pdf-attachments", "PDF Attachments", "Take out files hidden inside a PDF, or attach your own to it.", ["attach file to pdf", "embedded files", "pdf attachments", "extract attachments"], [sel("mode", "Do", "get", [["get", "Take files out"], ["add", "Attach files to the first PDF"], ["del", "Remove all attachments"]])], async () => [], {
    input: { kind: "files", accept: "*/*", multiple: true, label: "A PDF, plus any files to attach" }, output: "files",
    async run(items, o) {
      const list = needFiles(items, "a PDF"), f = list.find((x) => /\.pdf$/i.test(x.name) || x.blob.type === "application/pdf");
      if (!f) throw new Error("Add a PDF first.");
      if (o.mode === "get") {
        const pdf = await openPdf(f.blob), raw = (await pdf.getAttachments()) as unknown, a = (raw instanceof Map ? [...raw.values()] : Object.values((raw ?? {}) as object)) as { filename: string; content: Uint8Array }[];
        if (!a.length) throw new Error("This PDF has no attached files.");
        return Promise.all(a.map(async (x) => file(new Blob([(x.content ?? (await (pdf as unknown as { getAttachmentContent?: (n: string) => Promise<Uint8Array> }).getAttachmentContent?.(x.filename))) as BlobPart]), x.filename)));
      }
      const [doc, lib] = await load(f.blob);
      if (o.mode === "del") { const names = doc.catalog.lookup(lib.PDFName.of("Names")); if (names instanceof lib.PDFDict) names.delete(lib.PDFName.of("EmbeddedFiles")); return [out(await doc.save(), `${baseName(f.name)}-clean.pdf`)]; }
      const add = list.filter((x) => x !== f);
      if (!add.length) throw new Error("Add the files you want to attach next to the PDF.");
      for (const x of add) await doc.attach(await x.blob.arrayBuffer(), x.name, { mimeType: x.blob.type || "application/octet-stream", creationDate: new Date(), modificationDate: new Date() });
      return [out(await doc.save(), `${baseName(f.name)}-with-files.pdf`), text(`Attached: ${add.map((x) => x.name).join(", ")}. Readers find them under the paperclip.`)];
    },
  }),
  P("pdf-structure", "PDF Structure Viewer", "Look inside a PDF: bookmarks, layers, forms, tags and what each part contains.", ["pdf outline", "pdf bookmarks", "pdf objects", "pdf inspector", "tagged pdf"], [], async (f) => {
    const [doc, lib] = await load(f.blob), pdf = await openPdf(f.blob), N = lib.PDFName.of, kinds = new Map<string, number>();
    for (const [, ob] of doc.context.enumerateIndirectObjects()) { const d = ob instanceof lib.PDFRawStream ? ob.dict : ob instanceof lib.PDFDict ? ob : null, k = d ? (d.get(N("Type"))?.toString() ?? d.get(N("Subtype"))?.toString() ?? (ob instanceof lib.PDFRawStream ? "Page content or data" : "Settings")).replace("/", "") : "Values"; kinds.set(k, (kinds.get(k) ?? 0) + 1); }
    type O = { title: string; items: O[] };
    const tree = (l: O[] | null, d = 0): string[] => (l ?? []).flatMap((x) => [`${"  ".repeat(d)}• ${x.title}`, ...tree(x.items, d + 1)]), marks = tree((await pdf.getOutline()) as O[] | null), oc = await pdf.getOptionalContentConfig(), layers = [...((oc as unknown as Iterable<[string, { name: string }]>) ?? [])].map(([, g]) => g.name), form = doc.catalog.has(N("AcroForm")), tags = doc.catalog.has(N("StructTreeRoot"));
    return [statsItem([{ label: "Pages", value: String(doc.getPageCount()) }, { label: "Bookmarks", value: String(marks.length) }, { label: "Layers", value: layers.length ? layers.join(", ") : "None" }, { label: "Form", value: form ? "Yes" : "No" }, { label: "Tagged for screen readers", value: tags ? "Yes" : "No" }, { label: "Scripts", value: (await pdf.getJSActions()) ? "Yes, be careful" : "None" }, { label: "Objects", value: String(doc.context.enumerateIndirectObjects().length) }], marks.length ? `Bookmarks\n${marks.join("\n")}` : ""), table(["What is inside", "How many"], [...kinds].sort((a, b) => b[1] - a[1]))];
  }, { output: "text", live: true }),
  P("pdf-version", "PDF Version Changer", "Check the PDF version, or save it as another one when a printer or portal insists.", ["pdf 1.4", "pdf 1.7", "convert pdf version", "older pdf"], [sel("v", "Save as version", "1.4", [["1.4", "1.4 (oldest printers and portals)"], ["1.5", "1.5"], ["1.6", "1.6"], ["1.7", "1.7 (most common)"], ["2.0", "2.0"]])], async (f, o) => {
    const head = (await f.blob.slice(0, 1024).text()).match(/%PDF-(\d\.\d)/)?.[1] ?? "?", { qpdf } = await import("@/lib/qpdf");
    const r = await qpdf(await bytesOf(f.blob), [`--force-version=${o.v}`, `--object-streams=${o.v === "1.4" ? "disable" : "preserve"}`, "IN", "OUT"]);
    return [out(r, `${baseName(f.name)}-v${o.v}.pdf`), statsItem([{ label: "It was", value: head }, { label: "Now", value: String(o.v) }], "This rewrites the file structure for the chosen version. Features that didn't exist back then, such as newer encryption, may be ignored by very old readers.")];
  }),
  P("pdf-page-sizes", "PDF Page Sizes", "List the size, direction and rotation of every page and spot the odd ones.", ["page dimensions", "pdf page size", "a4 or letter", "check pdf size"], [], async (f) => {
    const [doc] = await load(f.blob), rows = doc.getPages().map((p, i) => { const b = p.getCropBox(), r = ((p.getRotation().angle % 360) + 360) % 360, [w, h] = r % 180 ? [b.height, b.width] : [b.width, b.height]; return [i + 1, paperName(w, h), `${mm(w)} × ${mm(h)} mm`, `${(w / 72).toFixed(2)} × ${(h / 72).toFixed(2)} in`, `${Math.round(w)} × ${Math.round(h)} pt`, r ? `${r}°` : "None"] as (string | number)[]; });
    const kinds = new Map<string, number>();
    rows.forEach((r) => kinds.set(`${r[1]} (${r[2]})`, (kinds.get(`${r[1]} (${r[2]})`) ?? 0) + 1));
    return [statsItem([{ label: "Result", value: kinds.size === 1 ? `All ${rows.length} pages are ${[...kinds][0][0]}` : `${kinds.size} different sizes` }, ...(kinds.size > 1 ? [...kinds].map(([k, n]) => ({ label: k, value: `${n} page${n > 1 ? "s" : ""}` })) : [])]), table(["Page", "Paper", "Millimetres", "Inches", "Points", "Turned"], rows)];
  }, { output: "text", live: true }),
  P("pdf-size-analyzer", "Why Is My PDF So Big?", "Find what takes up the space, pictures, fonts or hidden data, and how to shrink it.", ["pdf size", "large pdf", "analyze pdf", "reduce pdf", "audit space"], [], async (f) => {
    const [doc, lib] = await load(f.blob), N = lib.PDFName.of, k = { Pictures: 0, Fonts: 0, "Page text and drawings": 0, "Attached files": 0, Other: 0 }, fonts = new Set<string>(), content = new Set<string>(), pics: [number, string, string][] = [];
    for (const [, ob] of doc.context.enumerateIndirectObjects()) if (ob instanceof lib.PDFDict) for (const n of ["FontFile", "FontFile2", "FontFile3"]) { const v = ob.get(N(n)); if (v) fonts.add(v.toString()); }
    doc.getPages().forEach((p) => { const c = p.node.get(N("Contents")), a = c instanceof lib.PDFRef ? doc.context.lookup(c) : c; if (a instanceof lib.PDFArray) a.asArray().forEach((x) => content.add(x.toString())); else if (c) content.add(c.toString()); });
    let sum = 0;
    for (const [ref, ob] of doc.context.enumerateIndirectObjects()) {
      if (!(ob instanceof lib.PDFRawStream)) continue;
      const n = ob.contents.length, st = ob.dict.get(N("Subtype"))?.toString(), ty = ob.dict.get(N("Type"))?.toString(), id = ref.toString();
      sum += n;
      if (st === "/Image") { k.Pictures += n; pics.push([n, `${ob.dict.get(N("Width"))} × ${ob.dict.get(N("Height"))}`, String(ob.dict.get(N("Filter")) ?? "").replace(/[[\]/]/g, "").trim()]); }
      else if (fonts.has(id)) k.Fonts += n;
      else if (ty === "/EmbeddedFile") k["Attached files"] += n;
      else if (content.has(id) || st === "/Form") k["Page text and drawings"] += n;
      else k.Other += n;
    }
    const total = f.blob.size;
    k.Other += Math.max(0, total - sum);
    const list = Object.entries(k).filter(([, v]) => v).sort((a, b) => b[1] - a[1]), top = list[0][0], per = total / doc.getPageCount();
    const tip = top === "Pictures" ? "Pictures take most of the space. Compress PDF will shrink it the most." : top === "Fonts" ? "Fonts take most of the space. This usually happens when whole Indian, Chinese or Japanese fonts are embedded. Printing to PDF again often keeps only the letters used." : top === "Attached files" ? "Files attached inside the PDF take most of the space. Remove them with PDF Attachments." : per < 60000 ? "This PDF is already small for its number of pages." : "Drawings and hidden data take most of the space. Re-saving with Compress PDF may help a little.";
    const F: Record<string, string> = { DCTDecode: "JPEG", FlateDecode: "Lossless", JPXDecode: "JPEG 2000", CCITTFaxDecode: "Fax", JBIG2Decode: "JBIG2" };
    return [statsItem([{ label: "Biggest part", value: `${top}, ${Math.round((list[0][1] / total) * 100)}%` }, ...list.map(([n, v]) => ({ label: n, value: `${formatBytes(v)} (${Math.round((v / total) * 100)}%)` })), { label: "Each page", value: formatBytes(per) }], tip), ...(pics.length ? [table(["Largest pictures", "Pixels", "Kind"], pics.sort((a, b) => b[0] - a[0]).slice(0, 15).map(([n, d, t]) => [formatBytes(n), d, t.split(" ").map((x) => F[x] ?? x).join(" + ")]))] : [])];
  }, { output: "text", live: true }),
];
export const MORE_PDF_TOOLS: Tool[] = [...office, ...locks, ...more];
