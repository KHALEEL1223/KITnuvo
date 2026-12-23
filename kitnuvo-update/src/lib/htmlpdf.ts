// Lays a page out with the browser, then writes it as a real PDF: selectable text, sharp lines, links and small files.
// Words the standard PDF fonts can't draw (₹, Tamil, Hindi, emoji) are placed as sharp pictures of the word.
import type { PDFDocument, PDFFont, PDFImage, PDFPage } from "pdf-lib";
import { canvasBlob, makeCanvas, pdfLib } from "./helpers";

export type Sheet = { w: number; h: number; top: number; bottom: number }; // CSS px
export const PX = 96 / 72;
export const A4 = { w: 793.7, h: 1122.52 }, LETTER = { w: 816, h: 1056 };
export const paper = (size: string, land = false) => { const s = size === "letter" ? LETTER : A4; return land ? { w: s.h, h: s.w } : { ...s }; };

type Box = { y: number; b: number; draw: (p: Pen, dy: number) => void | Promise<void>; head?: number };
type Pen = { page: PDFPage; H: number };
type RGBA = [number, number, number, number];
const rgba = (s: string): RGBA => {
  const m = s.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0, 0];
  if (/^color\(srgb/.test(s)) return [m[0], m[1], m[2], m[3] ?? 1];
  if (!/^rgb/.test(s)) { const c = makeCanvas(1, 1).ctx; c.fillStyle = s; c.fillRect(0, 0, 1, 1); const d = c.getImageData(0, 0, 1, 1).data; return [d[0] / 255, d[1] / 255, d[2] / 255, d[3] / 255]; }
  return [m[0] / 255, m[1] / 255, m[2] / 255, m[3] ?? 1];
};
// Characters the built-in PDF fonts know.
const WIN = /^[\x20-\x7e\xa0-\xff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]*$/;

/** A hidden page to lay content out in. Scripts never run inside it. */
export async function hiddenPage(html: string, width: number): Promise<{ doc: Document; close: () => void }> {
  const f = document.createElement("iframe");
  f.setAttribute("sandbox", "allow-same-origin");
  f.style.cssText = `position:fixed;left:-20000px;top:0;width:${width}px;height:1200px;border:0;visibility:hidden`;
  f.srcdoc = html;
  await new Promise((r) => ((f.onload = r), document.body.append(f)));
  const doc = f.contentDocument!;
  await Promise.all([...doc.images].map((i) => i.decode().catch(() => {})));
  await doc.fonts?.ready;
  return { doc, close: () => f.remove() };
}

export async function newPdf() {
  const lib = await pdfLib(), doc = await lib.PDFDocument.create(), fonts = new Map<string, PDFFont>(), pics = new Map<string, PDFImage>();
  const S = lib.StandardFonts;
  const FAM: Record<string, string[]> = { sans: [S.Helvetica, S.HelveticaBold, S.HelveticaOblique, S.HelveticaBoldOblique], serif: [S.TimesRoman, S.TimesRomanBold, S.TimesRomanItalic, S.TimesRomanBoldItalic], mono: [S.Courier, S.CourierBold, S.CourierOblique, S.CourierBoldOblique] };
  const font = async (fam: string, bold: boolean, it: boolean) => {
    const n = FAM[fam][(bold ? 1 : 0) + (it ? 2 : 0)];
    if (!fonts.has(n)) fonts.set(n, await doc.embedFont(n));
    return fonts.get(n)!;
  };
  return { lib, doc: doc as PDFDocument, font, pics };
}
type Out = Awaited<ReturnType<typeof newPdf>>;

/** Turn one laid-out element into one or more PDF pages. */
export async function addPages(out: Out, root: HTMLElement, sheet: Sheet, o: { single?: boolean; skip?: (e: Element) => boolean; numbers?: boolean } = {}): Promise<number> {
  const { lib, doc, font, pics } = out, win = root.ownerDocument.defaultView!, base = root.getBoundingClientRect(), k = 1 / PX;
  const boxes: Box[] = [], keep: { y: number; b: number }[] = [], cuts: number[] = [], tables: { y: number; b: number; hy: number; hb: number }[] = [];
  const X = (x: number) => (x - base.left) * k, C = (c: RGBA) => lib.rgb(Math.min(1, c[0]), Math.min(1, c[1]), Math.min(1, c[2]));
  const yOf = (y: number) => y - base.top;
  const rect = (x: number, y: number, w: number, h: number, c: RGBA, r = 0) => {
    if (c[3] < 0.02 || w <= 0 || h <= 0) return;
    boxes.push({ y, b: y + h, draw: ({ page, H }, dy) => {
      // A box that runs over two pages is cut at the edges of this one.
      const a = Math.max(y + dy, 0), b = Math.min(y + h + dy, H);
      if (b <= a) return;
      const R = Math.min(r, w / 2, (b - a) / 2) * k, W = w * k, Hh = (b - a) * k, yy = (H - a) * k;
      if (R > 0.6) page.drawSvgPath(`M${R},0H${W - R}Q${W},0 ${W},${R}V${Hh - R}Q${W},${Hh} ${W - R},${Hh}H${R}Q0,${Hh} 0,${Hh - R}V${R}Q0,0 ${R},0Z`, { x: X(x), y: yy, color: C(c), opacity: c[3] });
      else page.drawRectangle({ x: X(x), y: (H - b) * k, width: W, height: Hh, color: C(c), opacity: c[3] });
    } });
  };
  const picture = async (key: string, make: () => Promise<{ bytes: Uint8Array; jpg: boolean }>) => {
    if (!pics.has(key)) { const m = await make(); pics.set(key, m.jpg ? await doc.embedJpg(m.bytes) : await doc.embedPng(m.bytes)); }
    return pics.get(key)!;
  };
  const place = (key: string, r: { left: number; top: number; width: number; height: number }, make: () => Promise<{ bytes: Uint8Array; jpg: boolean }>, solid = true) => {
    const y = yOf(r.top), b = y + r.height;
    if (r.width < 0.5 || r.height < 0.5) return;
    boxes.push({ y, b, draw: async ({ page, H }, dy) => page.drawImage(await picture(key, make), { x: X(r.left), y: (H - (b + dy)) * k, width: r.width * k, height: r.height * k }) });
    if (solid) keep.push({ y, b });
  };
  const png = async (c: HTMLCanvasElement) => ({ bytes: new Uint8Array(await (await canvasBlob(c)).arrayBuffer()), jpg: false });

  const style = new Map<Element, CSSStyleDeclaration>(), cs = (e: Element) => { let s = style.get(e); if (!s) style.set(e, (s = win.getComputedStyle(e))); return s; };
  const fam = (s: string) => (/mono|courier|consol|menlo/i.test(s) ? "mono" : /(^|[\s",])(times|georgia|cambria|garamond|serif|palatino|book antiqua)/i.test(s) && !/sans-serif/i.test(s.split(",")[0]) && !/^["\s]*(arial|helvetica|calibri|inter|system)/i.test(s) ? "serif" : "sans");
  let n = 0;
  const words = async (t: Text) => {
    const el = t.parentElement!, s = cs(el), str = t.data;
    if (!str.trim() || s.visibility === "hidden") return;
    const size = parseFloat(s.fontSize), color = rgba(s.color), family = fam(s.fontFamily), bold = +s.fontWeight >= 600, it = /italic|oblique/.test(s.fontStyle);
    if (!size || color[3] < 0.02) return;
    const f = await font(family, bold, it), up = s.textTransform, range = root.ownerDocument.createRange();
    let deco = "", link = "", a: Element | null = el;
    while (a && a !== root) { const c = cs(a); if (c.textDecorationLine && c.textDecorationLine !== "none") deco += c.textDecorationLine; if (!link && a.tagName === "A") link = a.getAttribute("href") ?? ""; a = a.parentElement; }
    type Run = { s: string; l: number; r: number; t: number; b: number };
    const runs: Run[] = [];
    const push = (from: number, to: number) => {
      range.setStart(t, from);
      range.setEnd(t, to);
      const rs = [...range.getClientRects()].filter((r) => r.width > 0);
      if (!rs.length) return;
      if (rs.length > 1 && Math.abs(rs[0].top - rs.at(-1)!.top) > 2 && to - from > 1) { const chars = [...str.slice(from, to)]; let p = from; for (const c of chars) { push(p, p + c.length); p += c.length; } return; } // a long word broken over two lines
      const q = { l: Math.min(...rs.map((r) => r.left)), r: Math.max(...rs.map((r) => r.right)), t: rs[0].top, b: rs[0].bottom };
      let w = str.slice(from, to);
      if (up === "uppercase") w = w.toUpperCase();
      if (up === "capitalize") w = w[0].toUpperCase() + w.slice(1);
      const last = runs.at(-1), gap = last ? q.l - last.r : 0, ok = WIN.test(w);
      if (last && Math.abs(last.t - q.t) < 1.5 && gap >= -0.5 && WIN.test(last.s) === ok && gap < size * (ok ? 0.6 : 0.9)) (last.s += gap > size * 0.08 ? " " + w : w), (last.r = q.r);
      else runs.push({ s: w, ...q });
    };
    const re = /\S+/g;
    for (let m = re.exec(str); m; m = re.exec(str)) push(m.index, m.index + m[0].length);
    for (const r of runs) {
      const y = yOf(r.t), b = yOf(r.b), w = r.r - r.l;
      keep.push({ y, b });
      if (WIN.test(r.s)) {
        const asc = family === "mono" ? 0.83 : family === "serif" ? 0.89 : 0.905, desc = family === "mono" ? 0.3 : family === "serif" ? 0.216 : 0.212, bl = y + (b - y - (asc + desc) * size) / 2 + asc * size;
        boxes.push({ y, b, draw: ({ page, H }, dy) => {
          const natural = f.widthOfTextAtSize(r.s, size * k) || 1, fit = Math.max(40, Math.min(200, ((w * k) / natural) * 100)), z = Math.abs(fit - 100) > 0.4;
          page.pushOperators(lib.pushGraphicsState());
          if (z) page.pushOperators(lib.PDFOperator.of("Tz" as never, [lib.PDFNumber.of(+fit.toFixed(2))]));
          page.drawText(r.s, { x: X(r.l), y: (H - bl - dy) * k, size: size * k, font: f, color: C(color), opacity: color[3] });
          page.pushOperators(lib.popGraphicsState());
        } });
      } else
        place(`w${n++}`, { left: r.l - size * 0.1, top: r.t - size * 0.15, width: w + size * 0.2, height: r.b - r.t + size * 0.3 }, async () => {
          const z = 4, { canvas, ctx } = makeCanvas((w + size * 0.2) * z, (r.b - r.t + size * 0.3) * z);
          ctx.scale(z, z);
          ctx.font = `${s.fontStyle} ${s.fontWeight} ${size}px ${s.fontFamily}`;
          ctx.fillStyle = s.color;
          const m = ctx.measureText(r.s), h = r.b - r.t;
          ctx.fillText(r.s, size * 0.1, size * 0.15 + (h - m.fontBoundingBoxAscent - m.fontBoundingBoxDescent) / 2 + m.fontBoundingBoxAscent, w + 1);
          return png(canvas);
        }, false);
      if (/underline/.test(deco)) rect(r.l, y + (b - y) / 2 + size * 0.46, w, Math.max(0.7, size / 16), color);
      if (/line-through/.test(deco)) rect(r.l, y + (b - y) / 2 + size * 0.06, w, Math.max(0.7, size / 16), color);
      if (/^(https?:|mailto:)/.test(link)) boxes.push({ y, b, draw: ({ page, H }, dy) => {
        const an = doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [X(r.l), (H - b - dy) * k, X(r.r), (H - y - dy) * k], Border: [0, 0, 0], A: { Type: "Action", S: "URI", URI: lib.PDFString.of(link) } });
        page.node.addAnnot(doc.context.register(an));
      } });
    }
  };

  const counts = new Map<string, number>();
  const numeral = (v: number, kind = "decimal") => {
    const roman = (x: number) => ([[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]] as const).reduce((a, [q, t]) => { while (x >= q) (a += t), (x -= q); return a; }, "");
    const t = /alpha|latin/.test(kind) ? String.fromCharCode(97 + ((v - 1) % 26)) : /roman/.test(kind) ? roman(v) : kind === "none" ? "" : String(v);
    return /^upper/.test(kind) ? t.toUpperCase() : t;
  };
  const walk = async (e: Element): Promise<void> => {
    if (o.skip?.(e)) return;
    const s = cs(e), tag = e.tagName.toLowerCase();
    if (s.display === "none" || ["script", "style", "noscript", "template", "head"].includes(tag)) return;
    const r = e.getBoundingClientRect(), y = yOf(r.top);
    if (e !== root && (/page|always/.test(s.breakBefore) || e.classList.contains("pagebreak"))) cuts.push(y);
    if (e !== root && s.breakInside === "avoid") keep.push({ y, b: y + r.height });
    if (s.display !== "inline" || tag === "code" || tag === "mark" || tag === "span") {
      const list = s.display === "inline" ? [...e.getClientRects()] : [r], bg = rgba(s.backgroundColor), rad = parseFloat(s.borderTopLeftRadius) || 0;
      for (const q of list) {
        rect(q.left, yOf(q.top), q.width, q.height, bg, /%/.test(s.borderTopLeftRadius) ? (Math.min(q.width, q.height) * rad) / 100 : rad);
        const B = (["Top", "Right", "Bottom", "Left"] as const).map((d) => ({ w: ["none", "hidden"].includes(s[`border${d}Style`]) ? 0 : parseFloat(s[`border${d}Width`]), c: rgba(s[`border${d}Color`]) }));
        const R0 = /%/.test(s.borderTopLeftRadius) ? (Math.min(q.width, q.height) * rad) / 100 : rad;
        if (R0 > 2 && B.every((b0) => b0.w && b0.w === B[0].w)) {
          // Same border all round with soft corners: one stroked outline.
          const h = B[0].w / 2, w0 = (q.width - 2 * h) * k, h0 = (q.height - 2 * h) * k, r0 = Math.min(R0 * k, w0 / 2, h0 / 2), yy = yOf(q.top) + h;
          boxes.push({ y: yy, b: yy + q.height, draw: ({ page, H }, dy) => page.drawSvgPath(`M${r0},0H${w0 - r0}Q${w0},0 ${w0},${r0}V${h0 - r0}Q${w0},${h0} ${w0 - r0},${h0}H${r0}Q0,${h0} 0,${h0 - r0}V${r0}Q0,0 ${r0},0Z`, { x: X(q.left + h), y: (H - yy - dy) * k, borderColor: C(B[0].c), borderWidth: B[0].w * k, borderOpacity: B[0].c[3] }) });
        } else {
          // In a joined-up table neighbours share one line, so it sits on the edge itself.
          const out0 = (tag === "td" || tag === "th") && s.borderCollapse === "collapse" ? 0.5 : 0, y0 = yOf(q.top), y1 = yOf(q.bottom);
          if (B[0].w) rect(q.left - B[3].w * out0, y0 - B[0].w * out0, q.width + (B[3].w + B[1].w) * out0, B[0].w, B[0].c);
          if (B[2].w) rect(q.left - B[3].w * out0, y1 - B[2].w * (1 - out0), q.width + (B[3].w + B[1].w) * out0, B[2].w, B[2].c);
          if (B[3].w) rect(q.left - B[3].w * out0, y0, B[3].w, q.height, B[3].c);
          if (B[1].w) rect(q.right - B[1].w * (1 - out0), y0, B[1].w, q.height, B[1].c);
        }
      }
    }
    if (tag === "img") {
      const im = e as HTMLImageElement;
      if (im.naturalWidth) place(im.src.length > 400 ? `i${n++}` : im.src, r, async () => {
        const m = /^data:image\/(jpeg|png);base64,(.+)$/.exec(im.src);
        if (m) try { const bytes = Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0)); if (m[1] === "jpeg") return { bytes, jpg: true }; } catch {}
        const z = Math.min(1, 2400 / Math.max(im.naturalWidth, im.naturalHeight)), c = makeCanvas(im.naturalWidth * z, im.naturalHeight * z);
        c.ctx.drawImage(im, 0, 0, c.canvas.width, c.canvas.height);
        return png(c.canvas);
      });
      return;
    }
    if (tag === "canvas") return void place(`c${n++}`, r, () => png(e as HTMLCanvasElement));
    if (tag === "svg" || tag === "math") {
      const key = `v${n++}`, pad = tag === "math" ? 3 : 0, copy = e.cloneNode(true) as SVGElement;
      for (const a of ["position", "left", "top", "width", "height", "margin"]) copy.style?.removeProperty(a);
      const inner = new XMLSerializer().serializeToString(copy), W = r.width + pad * 2, H = r.height + pad * 2;
      const src = tag === "svg" ? inner.replace(/^<svg/, `<svg width="${r.width}" height="${r.height}" color="${s.color}"`).replace(/(<svg[^>]*?) (width|height)="[^"]*"([^>]*?) \2="[^"]*"/g, '$1 $2="100%"$3') : `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}"><foreignObject width="100%" height="100%"><div xmlns="http://www.w3.org/1999/xhtml" style="padding:${pad}px;font-size:${s.fontSize};color:${s.color};white-space:nowrap">${inner}</div></foreignObject></svg>`;
      place(key, { left: r.left - pad, top: r.top - pad, width: W, height: H }, async () => {
        const im = new Image();
        im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(src);
        await im.decode();
        const z = Math.min(4, 3000 / Math.max(W, H)), c = makeCanvas(W * z, H * z);
        c.ctx.drawImage(im, 0, 0, c.canvas.width, c.canvas.height);
        return png(c.canvas);
      });
      return;
    }
    if (tag === "input") { rect(r.left, y, r.width, r.height, [0.45, 0.5, 0.47, 1], 2); rect(r.left + 1, y + 1, r.width - 2, r.height - 2, (e as HTMLInputElement).checked || e.hasAttribute("checked") ? [0.18, 0.49, 0.31, 1] : [1, 1, 1, 1], 1); return; }
    if (tag === "table" && e.querySelector(":scope > thead")) { const h = e.querySelector(":scope > thead")!.getBoundingClientRect(); tables.push({ y, b: y + r.height, hy: yOf(h.top), hb: yOf(h.bottom) }); }
    if (tag === "tr" && r.height < sheet.h * 0.5) keep.push({ y, b: y + r.height });
    if (/^h[1-6]$/.test(tag)) keep.push({ y, b: y + r.height + 34 }); // never leave a heading alone at the foot of a page
    if (s.display === "list-item" && s.listStyleType !== "none") {
      const size = parseFloat(s.fontSize), num = /decimal|alpha|roman/.test(s.listStyleType), sib = [...(e.parentElement?.children ?? [])].filter((x) => x.tagName === "LI"), i = sib.indexOf(e) + (Number(e.parentElement?.getAttribute("start")) || 1);
      const first = root.ownerDocument.createRange();
      first.selectNodeContents(e);
      const q = first.getClientRects()[0], c = rgba(s.color), L = parseFloat(s.lineHeight) || size * 1.3, top = q ? yOf(q.top) : y, mid = top + (q ? Math.min(q.height, L) : L) / 2;
      if (num) { const f = await font(fam(s.fontFamily), false, false), t = (/alpha/.test(s.listStyleType) ? String.fromCharCode(96 + (((i - 1) % 26) + 1)) : String(i)) + "."; boxes.push({ y: top, b: top + size, draw: ({ page, H }, dy) => page.drawText(t, { x: X(r.left) - f.widthOfTextAtSize(t, size * k) - 5 * k, y: (H - (mid + size * 0.34) - dy) * k, size: size * k, font: f, color: C(c) }) }); }
      else rect(r.left - size * 1.0, mid - size * 0.14, size * 0.3, size * 0.3, c, size);
    }
    // Numbers and bullets written by the style sheet (Word lists).
    const bs = win.getComputedStyle(e, "::before"), bump = (list: string, add: boolean) => { const t = list && list !== "none" ? list.split(/\s+/) : []; for (let i = 0; i + 1 < t.length; i += 2) counts.set(t[i], (add ? (counts.get(t[i]) ?? 0) : 0) + Number(t[i + 1])); };
    bump(s.counterReset, false), bump(s.counterIncrement, true);
    if (bs.content && !["none", "normal", '""'].includes(bs.content)) {
      bump(bs.counterReset, false), bump(bs.counterIncrement, true);
      const mark = [...bs.content.matchAll(/"((?:\\.|[^"\\])*)"|counters?\(([\w-]+)(?:,\s*"[^"]*")?(?:,\s*([\w-]+))?\)/g)].map((m) => (m[2] ? numeral(counts.get(m[2]) ?? 0, m[3]) : m[1].replace(/\\([\da-f]{1,6})\s?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/\\(.)/g, "$1"))).join("").replace(/\t/g, " ").trim().replace(/[\uf000-\uf0ff]/g, "•").replace(/^[o§]$/, "•");
      const first = root.ownerDocument.createRange();
      first.selectNodeContents(e);
      const q = [...first.getClientRects()].find((x) => x.width > 0);
      if (mark && q && /block|list-item|flex/.test(s.display)) {
        const size = parseFloat(bs.fontSize), f = await font(fam(bs.fontFamily), +bs.fontWeight >= 600, bs.fontStyle === "italic"), c = rgba(bs.color), x0 = r.left + parseFloat(s.paddingLeft) + Math.min(0, parseFloat(s.textIndent) || 0), bl = yOf(q.top) + q.height / 2 + size * 0.34, t = WIN.test(mark) ? mark : "•";
        boxes.push({ y: yOf(q.top), b: yOf(q.bottom), draw: ({ page, H }, dy) => page.drawText(t, { x: X(x0), y: (H - bl - dy) * k, size: size * k, font: f, color: C(c) }) });
      }
    }
    for (const c of e.childNodes) c.nodeType === 3 ? await words(c as Text) : c.nodeType === 1 && (await walk(c as Element));
  };
  await walk(root);

  /* page breaks */
  const total = Math.max(base.height, 1), room = sheet.h - sheet.top - sheet.bottom, slices: { a: number; b: number; head: number; hy: number }[] = [];
  cuts.sort((a, b) => a - b);
  if (o.single) slices.push({ a: 0, b: sheet.h, head: 0, hy: 0 });
  else
    for (let a = 0, guard = 0; a < total - 1 && guard < 3000; guard++) {
      const t = tables.find((q) => q.hb < a + 1 && q.b > a + 4), head = t && a > 0 && t.hb - t.hy < room / 3 ? t.hb - t.hy : 0;
      let b = Math.min(total, a + room - head);
      if (b < total) for (let i = 0; i < 40; i++) { const x = keep.reduce((m, q) => (q.y > a + 1 && q.y < b - 0.5 && q.b > b + 0.5 && q.b - q.y < room ? Math.min(m, q.y) : m), b); if (x === b) break; b = x; }
      const forced = cuts.find((c) => c > a + 1 && c < b);
      if (forced !== undefined) b = forced;
      if (b <= a + 1) b = Math.min(total, a + room - head);
      const empty = !boxes.some((q) => q.b > a + 0.5 && q.y < b - 0.5);
      if (!empty || !slices.length) slices.push({ a, b, head, hy: t?.hy ?? 0 });
      a = b;
    }
  for (const s of slices) {
    const page = doc.addPage([sheet.w * k, sheet.h * k]), top = o.single ? 0 : sheet.top;
    const band = async (from: number, to: number, at: number) => {
      page.pushOperators(lib.pushGraphicsState(), lib.rectangle(0, (sheet.h - at - (to - from) - 1) * k, sheet.w * k, (to - from + 2) * k), lib.clip(), lib.endPath());
      for (const q of boxes) if (q.b > from + 0.5 && q.y < to - 0.3) await q.draw({ page, H: sheet.h }, at - from);
      page.pushOperators(lib.popGraphicsState());
    };
    if (s.head) await band(s.hy, s.hy + s.head, top);
    await band(s.a, s.b, top + s.head);
  }
  if (o.numbers && slices.length > 1) { const f = await font("sans", false, false), all = doc.getPages().slice(-slices.length); all.forEach((p, i) => { const t = `${i + 1} / ${all.length}`; p.drawText(t, { x: (sheet.w * k - f.widthOfTextAtSize(t, 8.5)) / 2, y: 22, size: 8.5, font: f, color: lib.rgb(0.45, 0.5, 0.47) }); }); }
  return slices.length;
}

const FONT = `Arial,Helvetica,"Liberation Sans","Noto Sans",sans-serif`;
export const PDF_CSS = `*{box-sizing:border-box}body{margin:0;font:14.5px/1.6 ${FONT};color:#1d2521;background:#fff}h1,h2,h3,h4{line-height:1.25;margin:1.3em 0 .5em}h1{font-size:28px}h2{font-size:21px;border-bottom:1px solid #dfe5e0;padding-bottom:5px}h3{font-size:17px}h4{font-size:15px}.page>:first-child{margin-top:0}p,ul,ol,pre,table,blockquote{margin:.75em 0}ul,ol{padding-left:26px}li{margin:.25em 0}pre{background:#f4f6f3;padding:12px 14px;border-radius:8px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:12.5px;line-height:1.5}code,pre{font-family:"Courier New","Liberation Mono",Courier,monospace}:not(pre)>code{background:#eef2ed;padding:1px 4px;border-radius:4px;font-size:.92em}blockquote{border-left:4px solid #9dbf9f;padding:1px 14px;margin-left:0;color:#4c5a52}table{border-collapse:collapse;width:100%}th,td{border:1px solid #cfd8d0;padding:6px 9px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#eef3ec}img{max-width:100%}a{color:#1f6b3f}hr{border:0;border-top:1px solid #dfe5e0;margin:1.6em 0}.math{text-align:center;margin:1em 0}li:has(>input){list-style:none;margin-left:-20px}li>input{margin-right:7px}.hl-kw{color:#8a2f7a}.hl-str{color:#1f7a3f}.hl-num{color:#b35309}.hl-com{color:#6e7a72}.hl-fn{color:#1c62a8}.hl-type{color:#8a6400}`;

/** Whole HTML content to one PDF file. */
export async function htmlToPdf(body: string, o: { size?: string; land?: boolean; margin?: number; css?: string; title?: string; numbers?: boolean } = {}): Promise<Blob> {
  const p = paper(o.size ?? "a4", o.land), m = o.margin ?? 60, out = await newPdf();
  const { doc, close } = await hiddenPage(`<!doctype html><html><head><meta charset="utf-8"><style>${PDF_CSS}${o.css ?? ""}</style></head><body><div class="page" style="width:${p.w}px;padding:0 ${m}px">${body}</div></body></html>`, p.w);
  try {
    await addPages(out, doc.querySelector<HTMLElement>(".page")!, { ...p, top: m, bottom: m }, { numbers: o.numbers });
  } finally {
    close();
  }
  if (o.title) out.doc.setTitle(o.title);
  out.doc.setProducer("Kitnuvo");
  out.doc.setCreator("Kitnuvo");
  return new Blob([(await out.doc.save()) as BlobPart], { type: "application/pdf" });
}
