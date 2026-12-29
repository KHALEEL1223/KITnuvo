// PDF to an editable Word file: paragraphs with their look, tables, pictures, and scanned pages read as text.
import type { Line, Sty } from "@/pdf/content";
import { canvasBlob, checkAbort, joinMarks, makeCanvas } from "./helpers";
import { root } from "./bridge";
import type { RunContext } from "./types";

type Row = { y: number; h: number; cells: (Line & { bx: number; by: number; bw: number; bh: number })[] };
type Cell = Row["cells"][0];
type Block = { y: number; xml: string };

const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, "");
const run = (t: string, s?: Sty, size?: number, plain = false) => {
  const hex = s && !plain && /^#[0-9a-f]{6}$/i.test(s.color) && !/^#(0|1|2){1}.(0|1|2).(0|1|2)./i.test(s.color) && !/^#f.f.f./i.test(s.color) ? s.color.slice(1) : "", z = Math.max(8, Math.min(144, Math.round((size ?? s?.size ?? 11) * 2)));
  const face = s?.mono ? "Courier New" : s?.serif ? "Times New Roman" : "Calibri";
  return `<w:r><w:rPr><w:rFonts w:ascii="${face}" w:hAnsi="${face}" w:cs="Nirmala UI"/>${s?.bold ? "<w:b/><w:bCs/>" : ""}${s?.italic ? "<w:i/><w:iCs/>" : ""}${hex ? `<w:color w:val="${hex}"/>` : ""}<w:sz w:val="${z}"/><w:szCs w:val="${z}"/></w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
};
const runsOf = (l: Line) => {
  let xml = "", from = 0;
  // Marks joined back to their letters shift the styles, so such a line keeps the look it starts with.
  const text = joinMarks(l.text);
  if (text !== l.text || l.ocr) return run(text, l.styles[0], l.ocr ? Math.round(l.size) : undefined, l.ocr);
  for (let i = 1; i <= l.text.length; i++) if (i === l.text.length || l.sty[i] !== l.sty[from]) (xml += run(l.text.slice(from, i), l.styles[l.sty[from] ?? 0]), (from = i));
  return xml;
};
const tw = (pt: number) => Math.round(pt * 20);

/** Rows of cells whose left (or right, or middle) edges line up. */
function tableAt(rows: Row[], i: number, ruled: (a: number, b: number) => boolean): number {
  const n = rows[i].cells.length;
  if (n < 2) return 0;
  let e = i + 1;
  while (e < rows.length && rows[e].cells.length >= 1 && rows[e].y - (rows[e - 1].y + rows[e - 1].h) < Math.max(16, rows[e].h * 1.8)) {
    const cols = rows[i].cells;
    if (rows[e].cells.length < 2 || !rows[e].cells.every((c) => cols.some((q) => Math.abs(q.bx - c.bx) < 8 || Math.abs(q.bx + q.bw - c.bx - c.bw) < 8 || Math.abs(q.bx + q.bw / 2 - c.bx - c.bw / 2) < 8))) break;
    e++;
  }
  if (e - i < 2) return 0;
  const all = rows.slice(i, e).flatMap((r) => r.cells), long = all.reduce((a, c) => a + c.text.length, 0) / all.length;
  return ruled(rows[i].y, rows[e - 1].y + rows[e - 1].h) || n > 2 || long < 26 ? e - i : 0;
}

export async function pdfToDocx(f: File, ctx: RunContext): Promise<{ blob: Blob; /** Scanned pages turned into words. */ read: number; /** Scanned pages kept as pictures. */ kept: number }> {
  const { openAny, textOf, frameOf, invert, seenToUser, stripBox, put, ocrPage, raster, seen, srcs } = await import("@/pdf/model");
  const { paragraphs } = await import("@/pdf/words"), { shapesOf } = await import("@/pdf/model");
  const { pages } = await openAny([f], root().kitPass), media: Uint8Array[] = [], body: string[] = [];
  let read = 0, kept = 0, size: [number, number] = [595, 842];
  try {
    for (const [i, page] of pages.entries()) {
      let p = page;
      checkAbort(ctx.signal);
      ctx.progress(i / pages.length, `Reading page ${i + 1} of ${pages.length}`);
      const t = await textOf(p.src!, p.n);
      let lines = t.lines.filter((l) => !l.hidden || t.scan);
      const scan = t.scan || !lines.length;
      if (scan && !lines.length) {
        // Scans are often sideways or upside down: turn the page until the words make sense.
        let best = -1, turn = p.r;
        for (const r of [0, 180, 90, 270]) {
          const q = { ...page, r }, ls = await ocrPage(q, (k, s) => ctx.progress((i + k) / pages.length, `Page ${i + 1} of ${pages.length}: ${s}`)), n = ls.reduce((a, l) => a + l.text.length, 0), sure = n ? ls.reduce((a, l) => a + (l.sure ?? 0) * l.text.length, 0) / n : 0;
          checkAbort(ctx.signal);
          if (sure > best) (best = sure), (lines = ls), (turn = r);
          if (best > 78) break;
        }
        if (best < 62) (lines = []), kept++;
        else (p = { ...page, r: turn }), read++;
      }
      const m = invert(seenToUser(await frameOf(p), p.r)), [PW, PH] = seen(p);
      if (!i) size = [PW, PH];
      const cells: Cell[] = lines.map((l) => { const b = stripBox(l, m); return { ...l, bx: b.x, by: b.y, bw: b.w, bh: b.h, deg: b.deg } as Cell & { deg: number }; }).filter((c) => Math.abs((c as Cell & { deg: number }).deg) < 8).sort((a, b) => a.by + a.bh / 2 - b.by - b.bh / 2 || a.bx - b.bx);
      const rows: Row[] = [];
      for (const c of cells) {
        const r = rows.at(-1);
        if (r && Math.abs(r.y + r.h / 2 - c.by - c.bh / 2) < Math.min(r.h, c.bh) * 0.4) r.cells.push(c);
        else rows.push({ y: c.by, h: c.bh, cells: [c] });
      }
      rows.forEach((r) => r.cells.sort((a, b) => a.bx - b.bx));
      const shapes = scan ? (lines.length ? [] : [{ kind: "image", x: 0, y: 0, w: PW, h: PH }]) : (await shapesOf(p.src!, p.n)).map((s) => { const [a, b] = [put(m, s.x0, s.y0), put(m, s.x1, s.y1)]; return { kind: s.kind, x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) }; });
      const ruled = (a: number, b: number) => shapes.some((s) => s.kind !== "image" && s.y > a - 12 && s.y + s.h < b + 12 && (s.w > 40 || s.h > 8));
      const blocks: Block[] = [], free: Cell[] = [];
      for (let k = 0; k < rows.length; ) {
        const n = tableAt(rows, k, ruled);
        if (!n) { free.push(...rows[k].cells); k++; continue; }
        const part = rows.slice(k, k + n), wide = part.reduce((a, r) => (r.cells.length > a.cells.length ? r : a)), xs = wide.cells.map((c) => c.bx), ends = [...xs.slice(1), Math.max(...part.flatMap((r) => r.cells.map((c) => c.bx + c.bw))) + 8], grid = xs.map((x, q) => Math.max(20, ends[q] - x));
        const line = ruled(part[0].y, part.at(-1)!.y + part.at(-1)!.h) ? "single" : "nil", side = ["top", "left", "bottom", "right", "insideH", "insideV"].map((s) => `<w:${s} w:val="${line}" w:sz="4" w:color="8A8A8A"/>`).join("");
        const trs = part.map((r) => {
          const at = xs.map(() => "");
          for (const c of r.cells) { const mid = (q: number) => Math.min(Math.abs(wide.cells[q].bx - c.bx), Math.abs(wide.cells[q].bx + wide.cells[q].bw - c.bx - c.bw), Math.abs(wide.cells[q].bx + wide.cells[q].bw / 2 - c.bx - c.bw / 2)); let best = 0; xs.forEach((_, q) => mid(q) < mid(best) && (best = q)); at[best] += (at[best] ? run(" ") : "") + runsOf(c); }
          return `<w:tr>${at.map((x, q) => `<w:tc><w:tcPr><w:tcW w:w="${tw(grid[q])}" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:spacing w:before="20" w:after="20"/></w:pPr>${x}</w:p></w:tc>`).join("")}</w:tr>`;
        });
        blocks.push({ y: part[0].y, xml: `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/><w:tblBorders>${side}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${grid.map((g) => `<w:gridCol w:w="${tw(g)}"/>`).join("")}</w:tblGrid>${trs.join("")}</w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="60"/></w:pPr></w:p>` });
        k += n;
      }
      const sizes = free.flatMap((c) => Array<number>(Math.min(60, c.text.length)).fill(c.size)).sort((a, b) => a - b), normal = sizes[sizes.length >> 1] ?? 11, left = Math.min(...free.map((c) => c.bx), 72), right = Math.max(...free.map((c) => c.bx + c.bw), PW - 72);
      const spot = new Map(free.map((c) => [c.id, c]));
      for (const g of paragraphs(free) as Cell[][]) {
        // A new bullet always starts its own paragraph.
        const parts: Cell[][] = [];
        for (const l of g) if (!parts.length || /^([•▪●○◦–-]|\d{1,3}[.)])\s/.test(l.text)) parts.push([l]); else parts.at(-1)!.push(l);
        for (const q of parts) {
          const a = spot.get(q[0].id)!, head = a.size > normal * 1.18 && q.length < 4, lvl = a.size > normal * 1.6 ? 1 : 2, mid = q.every((c) => Math.abs(c.bx + c.bw / 2 - (left + right) / 2) < 6 && c.bx > left + 24), end = !mid && q.every((c) => c.bx + c.bw > right - 6 && c.bx > left + (right - left) * 0.4), indent = Math.max(0, Math.min(...q.map((c) => c.bx)) - left);
          let xml = "";
          q.forEach((l, z) => (xml += (z ? run(" ", l.styles[0]) : "") + runsOf(l)));
          blocks.push({ y: a.by, xml: `<w:p><w:pPr>${head ? `<w:pStyle w:val="Heading${lvl}"/>` : ""}<w:spacing w:before="${head ? 160 : 0}" w:after="${head ? 80 : 100}"/>${mid ? '<w:jc w:val="center"/>' : end ? '<w:jc w:val="right"/>' : indent > 6 ? `<w:ind w:left="${tw(indent)}"/>` : ""}</w:pPr>${xml}</w:p>` });
        }
      }
      for (const s of shapes.filter((q) => q.kind === "image" && q.w > 14 && q.h > 14 && (scan || q.w * q.h < PW * PH * 0.9))) {
        // The picture is cut from the page as it looks, so masks, turns and colours are right.
        const k = Math.min(3, 1800 / Math.max(s.w, s.h)), whole = await raster(p, k), { canvas, ctx: c } = makeCanvas(s.w * k, s.h * k);
        c.drawImage(whole, -s.x * k, -s.y * k);
        media.push(new Uint8Array(await (await canvasBlob(canvas, "image/jpeg", 0.92)).arrayBuffer()));
        const id = media.length, fit = Math.min(1, (size[0] - 114) / s.w, (size[1] - 130) / s.h), [cx, cy] = [s.w, s.h].map((v) => Math.round(v * fit * 12700));
        blocks.push({ y: s.y, xml: `<w:p><w:pPr><w:spacing w:after="100"/><w:ind w:left="${tw(Math.max(0, s.x - left))}"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${id}" name="Picture ${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdP${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>` });
      }
      body.push(...blocks.sort((a, b) => a.y - b.y).map((b) => b.xml));
      if (i < pages.length - 1) body.push('<w:p><w:r><w:br w:type="page"/></w:r></w:p>');
    }
  } finally {
    for (const id of new Set(pages.map((p) => p.src))) if (id !== null) srcs.delete(id);
  }
  if (!body.some((x) => x.includes("<w:t ") || x.includes("<w:drawing"))) throw new Error("No words or pictures were found in this PDF.");
  const { zipSync, strToU8 } = await import("fflate"), X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships", W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const style = (n: number, z: number) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:sz w:val="${z}"/></w:rPr></w:style>`;
  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>`),
    "_rels/.rels": strToU8(`${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${R}/officeDocument" Target="word/document.xml"/></Relationships>`),
    "word/_rels/document.xml.rels": strToU8(`${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdS" Type="${R}/styles" Target="styles.xml"/>${media.map((_, i) => `<Relationship Id="rIdP${i + 1}" Type="${R}/image" Target="media/p${i + 1}.jpg"/>`).join("")}</Relationships>`),
    "word/styles.xml": strToU8(`${X}<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Nirmala UI"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${style(1, 36)}${style(2, 28)}</w:styles>`),
    "word/document.xml": strToU8(`${X}<w:document ${W} xmlns:r="${R}" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${body.join("")}<w:sectPr><w:pgSz w:w="${tw(size[0])}" w:h="${tw(size[1])}"${size[0] > size[1] ? ' w:orient="landscape"' : ""}/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>`),
  };
  media.forEach((b, i) => (files[`word/media/p${i + 1}.jpg`] = b));
  return { blob: new Blob([zipSync(files) as BlobPart], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }), read, kept };
}
