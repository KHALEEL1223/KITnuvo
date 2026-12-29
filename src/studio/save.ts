// Turning a design into files.
import { encodeImage, fitImage } from "@/lib/compress";
import { canvasBlob, checkAbort, pdfLib } from "@/lib/helpers";
import { PATHS } from "@/lib/glyph-paths";
import { FONTS, fontOf, lines } from "@/lib/paint";
import type { RunContext } from "@/lib/types";
import { drawLayer, plainCanvas, readyPage, renderPage, toObj, drawBg } from "./draw";
import { fontFile } from "./fonts";
import type { Design, Layer, Page, Paint } from "./model";
import { SHAPES } from "./shapes";

export type Out = "png" | "jpg" | "webp" | "svg" | "pdf";
export type SaveOpts = { type: Out; scale: number; quality: number; clear: boolean; limit?: number };
const EXT: Record<string, string> = { png: "image/png", jpg: "image/jpeg", webp: "image/webp" };
/** Browsers stop drawing above this many pixels. */
export const tooBig = (w: number, h: number) => Math.max(w, h) > 16000 || w * h > 200e6;

export async function savePages(d: Design, pages: Page[], name: string, o: SaveOpts, ctx: RunContext): Promise<{ name: string; blob: Blob }[]> {
  if (o.type !== "svg" && tooBig(d.w * o.scale, d.h * o.scale)) throw new Error("That size is bigger than a browser can draw. Choose a smaller size.");
  const see = (p: Page): Page => (o.clear ? { ...p, bg: { k: "none" } } : p);
  const step = async (i: number) => {
    checkAbort(ctx.signal);
    ctx.progress(i / pages.length, pages.length > 1 ? `Saving page ${i + 1} of ${pages.length}` : "Saving");
    await new Promise((r) => setTimeout(r, 0));
  };
  if (o.type === "pdf") {
    const { PDFDocument } = await pdfLib();
    const pdf = await PDFDocument.create();
    pdf.setTitle(name);
    for (const [i, p] of pages.entries()) {
      await step(i);
      const c = await renderPage(d, p, o.scale, true);
      const img = await pdf.embedJpg(await (await canvasBlob(c, "image/jpeg", o.quality / 100)).arrayBuffer());
      // 150 pixels to the inch, so an A4 page comes out as A4 paper.
      const k = 72 / 150, pg = pdf.addPage([d.w * k, d.h * k]);
      pg.drawImage(img, { x: 0, y: 0, width: d.w * k, height: d.h * k });
    }
    return [{ name: `${name}.pdf`, blob: new Blob([(await pdf.save()) as BlobPart], { type: "application/pdf" }) }];
  }
  const out: { name: string; blob: Blob }[] = [];
  for (const [i, p] of pages.entries()) {
    await step(i);
    const n = pages.length > 1 ? `${name}-${i + 1}` : name;
    if (o.type === "svg") {
      out.push({ name: `${n}.svg`, blob: await toSvg(d, see(p)) });
      continue;
    }
    const c = await renderPage(d, see(p), o.scale, o.type === "jpg"), t = EXT[o.type];
    out.push({ name: `${n}.${o.type}`, blob: o.limit ? await fitImage(c, t, { min: 0, max: o.limit }, ctx.signal) : await encodeImage(c, t, o.type === "png" ? 1 : o.quality / 100) });
  }
  return out;
}
export async function zip(files: { name: string; blob: Blob }[]): Promise<Blob> {
  const { zipSync } = await import("fflate");
  const m: Record<string, [Uint8Array, { level: 0 }]> = {};
  for (const f of files) m[f.name] = [new Uint8Array(await f.blob.arrayBuffer()), { level: 0 }];
  return new Blob([zipSync(m) as BlobPart], { type: "application/zip" });
}

/* ---------- SVG ---------- */

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
const n = (x: number) => +x.toFixed(2);
const b64 = async (b: Blob) => new Promise<string>((ok, no) => {
  const r = new FileReader();
  r.onload = () => ok(r.result as string);
  r.onerror = () => no(r.error);
  r.readAsDataURL(b);
});
/** Shapes, icons and plain words stay sharp at any size. Photos and special effects go in as pictures. */
async function toSvg(d: Design, p: Page): Promise<Blob> {
  await readyPage(p);
  const defs: string[] = [], fonts = new Map<string, string>();
  let id = 0;
  const paint = (v: Paint | undefined): string => {
    if (!v || v === "none") return "none";
    if (typeof v === "string") return v;
    const a = (v.deg * Math.PI) / 180, k = `g${id++}`, dx = Math.cos(a) / 2, dy = Math.sin(a) / 2;
    defs.push(`<linearGradient id="${k}" x1="${n(0.5 - dx)}" y1="${n(0.5 - dy)}" x2="${n(0.5 + dx)}" y2="${n(0.5 + dy)}"><stop stop-color="${v.a}"/><stop offset="1" stop-color="${v.b}"/></linearGradient>`);
    return `url(#${k})`;
  };
  const picture = async (l: Layer) => {
    // Room around it for shadows and glow.
    const m = Math.max(l.w, l.h) * 0.35 + 10, r = { ...l, r: 0, blend: undefined };
    const s = Math.min(2, 4000 / (Math.max(l.w, l.h) + 2 * m)), { c, x } = plainCanvas((l.w + 2 * m) * s, (l.h + 2 * m) * s);
    x.scale(s, s);
    x.translate(m - l.x, m - l.y);
    drawLayer(x, r, 4000);
    return `<image x="${n(l.x - m)}" y="${n(l.y - m)}" width="${n(l.w + 2 * m)}" height="${n(l.h + 2 * m)}" href="${await b64(await canvasBlob(c))}"/>`;
  };
  const body: string[] = [];
  if (p.bg.k === "paint") body.push(`<rect width="${d.w}" height="${d.h}" fill="${paint(p.bg.v)}"/>`);
  else if (p.bg.k !== "none") {
    const s = Math.min(1, 2600 / Math.max(d.w, d.h)), { c, x } = plainCanvas(d.w * s, d.h * s);
    x.scale(s, s);
    drawBg(x, p.bg, d.w, d.h, 4000);
    body.push(`<image width="${d.w}" height="${d.h}" preserveAspectRatio="none" href="${await b64(await canvasBlob(c, "image/jpeg", 0.92))}"/>`);
  }
  for (const [i, l] of p.layers.entries()) {
    if (l.hide) continue;
    let s = "";
    if (l.k === "blur" || l.k === "pixel" || l.k === "mark") {
      // These change what is underneath, so take that part of the finished page.
      const { c, x } = plainCanvas(d.w, d.h);
      drawBg(x, p.bg, d.w, d.h, 4000);
      p.layers.slice(0, i + 1).forEach((q) => drawLayer(x, q, 4000));
      const cut = plainCanvas(l.w, l.h);
      cut.x.drawImage(c, -l.x, -l.y);
      body.push(`<image x="${n(l.x)}" y="${n(l.y)}" width="${n(l.w)}" height="${n(l.h)}" href="${await b64(await canvasBlob(cut.c))}"/>`);
      continue;
    }
    if (l.k === "shape" && !l.shadow) {
      const f = paint(l.fill), line = l.color && l.color !== "none" && l.sw ? l.sw : 0;
      if (!l.shape || l.shape === "rect") s = `<rect x="${n(l.x + line / 2)}" y="${n(l.y + line / 2)}" width="${n(Math.max(0, l.w - line))}" height="${n(Math.max(0, l.h - line))}" rx="${n(Math.min(l.radius ?? 0, l.w / 2, l.h / 2))}" fill="${f}"${line ? ` stroke="${l.color}" stroke-width="${n(line)}"` : ""}/>`;
      else {
        const k = `c${id++}`, path = `d="${SHAPES[l.shape]?.d ?? SHAPES.rect.d}"`, tr = `translate(${n(l.x)} ${n(l.y)}) scale(${+(l.w / 100).toFixed(4)} ${+(l.h / 100).toFixed(4)})`;
        if (line) defs.push(`<clipPath id="${k}"><path transform="${tr}" ${path} clip-rule="evenodd"/></clipPath>`);
        s = `<g${line ? ` clip-path="url(#${k})"` : ""}><path transform="${tr}" ${path} fill="${f}" fill-rule="evenodd"${line ? ` stroke="${l.color}" stroke-width="${n(line * 2)}" vector-effect="non-scaling-stroke"` : ""}/></g>`;
      }
    } else if (l.k === "icon" && !l.shadow) {
      const g = PATHS[l.icon ?? "star"] ?? PATHS.star;
      s = `<g transform="translate(${n(l.x)} ${n(l.y)}) scale(${+(l.w / 256).toFixed(4)} ${+(l.h / 256).toFixed(4)})">${g[0] ? `<path d="${g[0]}" fill="${l.color2 ?? l.color}"${l.color2 ? "" : ' opacity=".2"'}/>` : ""}<path d="${g[1]}" fill="${l.color}"/></g>`;
    } else if (l.k === "text" && !l.curve && (!l.effect || l.effect === "none")) {
      const file = fontFile(l.font ?? "", l.bold);
      const system = !file && FONTS.slice(5).some((f) => f.value === l.font);
      if (file || system) {
        if (file) fonts.set(file.url, `@font-face{font-family:"${file.name}";font-weight:${l.bold ? 700 : 400};src:url(${await b64(await (await fetch(file.url)).blob())}) format("woff2")}`);
        const o = toObj(l), size = l.size ?? 40, L = size * (l.lh ?? 1.2), pad = l.bg ? size * 0.35 : 0, al = l.align ?? "left";
        const X = al === "left" ? l.x + pad : al === "center" ? l.x + l.w / 2 : l.x + l.w - pad;
        const fam = fontOf(o).split("px ").slice(1).join("px ").replace(/"/g, "'");
        if (l.bg) s = `<rect x="${n(l.x)}" y="${n(l.y)}" width="${n(l.w)}" height="${n(l.h)}" rx="${n(l.radius ?? size * 0.18)}" fill="${l.bg}"/>`;
        s += `<text font-family="${esc(fam)}" font-size="${n(size)}" font-weight="${l.bold ? 700 : 400}"${l.italic ? ' font-style="italic"' : ""} text-anchor="${{ left: "start", center: "middle", right: "end" }[al]}" letter-spacing="${n((l.ls ?? 0) * size)}" fill="${typeof l.fill === "object" ? paint(l.fill) : (l.color ?? "#16201b")}">${lines(o).map((t, j) => `<tspan x="${n(X)}" y="${n(l.y + (l.bg ? size * 0.18 : 0) + L * j + L / 2 + size * 0.35)}">${esc(t)}</tspan>`).join("")}</text>`;
      }
    }
    if (!s) s = await picture(l);
    const vector = !s.startsWith("<image");
    body.push(`<g${l.r ? ` transform="rotate(${n(l.r)} ${n(l.x + l.w / 2)} ${n(l.y + l.h / 2)})"` : ""}${vector && l.o !== undefined && l.o < 1 ? ` opacity="${n(l.o)}"` : ""}${l.blend && l.blend !== "source-over" ? ` style="mix-blend-mode:${l.blend}"` : ""}>${s}</g>`);
  }
  const css = [...fonts.values()].join("");
  return new Blob([`<svg xmlns="http://www.w3.org/2000/svg" width="${d.w}" height="${d.h}" viewBox="0 0 ${d.w} ${d.h}">${css || defs.length ? `<defs>${css ? `<style>${css}</style>` : ""}${defs.join("")}</defs>` : ""}${body.join("")}</svg>`], { type: "image/svg+xml" });
}
