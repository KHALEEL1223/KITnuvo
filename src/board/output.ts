"use client";

// Saving a board as a picture, SVG, PDF or a file that opens here again.
import { canvasBlob, makeCanvas, pdfLib } from "@/lib/helpers";
import { dataUrl, drawItems, fontCss, toSvg, type Look } from "./draw";
import type { Board } from "./engine";
import { uid, type It, type R } from "./model";
import { PAPER, pic, picBlob, putPic, type Saved } from "./store";

const PAD = 40;
/** What to save: everything, the chosen items, or one frame. */
export function area(b: Board, what: "all" | "sel" | string): { r: R; items: It[] } | null {
  const f = what !== "all" && what !== "sel" ? b.get(what) : undefined;
  if (f) return { r: { x: f.x, y: f.y, w: f.w, h: f.h }, items: b.items.filter((i) => i.id !== f.id) };
  const items = what === "sel" ? b.items.filter((i) => b.sel.has(i.id) || (i.k === "line" && i.a!.id && i.b!.id && b.sel.has(i.a!.id) && b.sel.has(i.b!.id))) : b.items, u = b.bounds(items);
  if (!u) return null;
  const top = items.some((i) => i.k === "frame" && i.y < u.y + 30) ? 26 : 0;
  return { items, r: { x: Math.floor(u.x - PAD), y: Math.floor(u.y - PAD - top), w: Math.ceil(u.w + PAD * 2), h: Math.ceil(u.h + PAD * 2 + top) } };
}
async function ready(items: It[]) {
  await document.fonts.ready;
  for (let n = 0; n < 200 && items.some((i) => i.img && !pic(i.img)); n++) {
    if (n > 20 && !(await Promise.all(items.filter((i) => i.img && !pic(i.img)).map((i) => picBlob(i.img!)))).some(Boolean)) break;
    await new Promise((r) => setTimeout(r, 50));
  }
}
export async function picture(b: Board, what: string, scale: number, back: boolean): Promise<{ c: HTMLCanvasElement; k: number }> {
  const a = area(b, what);
  if (!a) throw new Error("There is nothing on the board to save yet.");
  await ready(a.items);
  // Browsers can't make endless pictures, so a huge board is saved a little smaller.
  const k = Math.min(scale, 16000 / Math.max(a.r.w, a.r.h), Math.sqrt(120e6 / (a.r.w * a.r.h))), l: Look = PAPER[b.paper], { canvas, ctx } = makeCanvas(Math.round(a.r.w * k), Math.round(a.r.h * k));
  if (back) ((ctx.fillStyle = l.bg), ctx.fillRect(0, 0, canvas.width, canvas.height));
  ctx.setTransform(k, 0, 0, k, -a.r.x * k, -a.r.y * k);
  drawItems(ctx, a.items, b.get, a.r, l, Math.max(1, k), pic);
  return { c: canvas, k };
}
export const png = async (b: Board, what: string, scale: number, back: boolean) => { const { c, k } = await picture(b, what, scale, back); return { blob: await canvasBlob(c, "image/png"), k, w: c.width, h: c.height }; };
export async function svg(b: Board, what: string, back: boolean): Promise<Blob> {
  const a = area(b, what);
  if (!a) throw new Error("There is nothing on the board to save yet.");
  const pics = new Map<string, string>();
  for (const i of a.items) if (i.img && !pics.has(i.img)) { const f = await picBlob(i.img); if (f) pics.set(i.img, await dataUrl(f)); }
  return new Blob([toSvg(a.items, b.get, a.r, PAPER[b.paper], back, pics, await fontCss(a.items))], { type: "image/svg+xml" });
}
/** One page for the whole board, or a page for each frame in reading order. */
export async function pdf(b: Board, what: string): Promise<{ blob: Blob; pages: number }> {
  const { PDFDocument } = await pdfLib(), d = await PDFDocument.create(), frames = b.items.filter((i) => i.k === "frame").sort((x, y) => (Math.abs(x.y - y.y) < 80 ? x.x - y.x : x.y - y.y)), list = what === "frames" ? frames.map((f) => f.id) : [what];
  if (!list.length) throw new Error("Add a frame first. Each frame becomes a page.");
  for (const w of list) {
    const a = area(b, w);
    if (!a) throw new Error("There is nothing on the board to save yet.");
    const { c } = await picture(b, w, 3, true), jpg = await canvasBlob(c, "image/jpeg", 0.92), s = Math.min(1, 14000 / Math.max(a.r.w, a.r.h)) * 0.75;
    d.addPage([a.r.w * s, a.r.h * s]).drawImage(await d.embedJpg(await jpg.arrayBuffer()), { x: 0, y: 0, width: a.r.w * s, height: a.r.h * s });
    c.width = c.height = 0;
  }
  d.setTitle(b.name);
  return { blob: new Blob([(await d.save()) as BlobPart], { type: "application/pdf" }), pages: list.length };
}
export async function pack(s: Saved): Promise<Blob> {
  const pics: Record<string, string> = {};
  for (const i of s.items) if (i.img && !pics[i.img]) { const f = await picBlob(i.img); if (f) pics[i.img] = await dataUrl(f); }
  return new Blob([JSON.stringify({ kitnuvo: "board", v: 1, board: { ...s, thumb: undefined }, pics })], { type: "application/json" });
}
const KINDS = ["note", "shape", "text", "draw", "image", "frame", "line"];
export async function unpack(f: Blob): Promise<Saved> {
  let j: { kitnuvo?: string; board?: Saved; pics?: Record<string, string> };
  try { j = JSON.parse(await f.text()); } catch { throw new Error("That isn't a Kitnuvo board file."); }
  if (j.kitnuvo !== "board" || !Array.isArray(j.board?.items)) throw new Error("That isn't a Kitnuvo board file.");
  const ids = new Map<string, string>(), num = (n: unknown) => typeof n === "number" && Number.isFinite(n);
  for (const [k, v] of Object.entries(j.pics ?? {})) if (/^data:image\/(png|jpe?g|webp);base64,/.test(v)) { const id = uid(); ids.set(k, id); await putPic(id, await (await fetch(v)).blob()); }
  const color = (c: unknown) => (typeof c === "string" && /^(ink|#[0-9a-f]{6})$/i.test(c) ? c : undefined);
  const items = j.board.items.filter((i) => i && typeof i.id === "string" && KINDS.includes(i.k) && num(i.x) && num(i.y) && num(i.w) && num(i.h) && (i.k !== "line" || (num(i.a?.x) && num(i.a?.y) && num(i.b?.x) && num(i.b?.y))) && (i.k !== "draw" || (Array.isArray(i.pts) && i.pts.length > 2 && i.pts.every(num)))).map((i) => ({ ...i, c: color(i.c), ...(i.img ? { img: ids.get(i.img) ?? i.img } : {}) }));
  return { id: uid(), name: String(j.board.name ?? "Board").slice(0, 120), at: Date.now(), items, paper: PAPER[j.board.paper] ? j.board.paper : "white", grid: ["dots", "lines", "none"].includes(j.board.grid) ? j.board.grid : "dots" };
}
