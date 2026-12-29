import { runAI } from "./ai";
import { makeCanvas } from "./helpers";
import type { RunContext } from "./types";

/** Remove whatever is under `mask` (any non-transparent pixel) and fill the gap from its surroundings. */
export async function eraseArea(src: HTMLCanvasElement, mask: HTMLCanvasElement, ctx: RunContext): Promise<HTMLCanvasElement> {
  const W = src.width, H = src.height;
  const md = mask.getContext("2d", { willReadFrequently: true })!.getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (md[(y * W + x) * 4 + 3] > 20) (x0 = Math.min(x0, x)), (x1 = Math.max(x1, x)), (y0 = Math.min(y0, y)), (y1 = Math.max(y1, y));
  if (x1 < 0) throw new Error("Paint over the thing you want to remove first.");
  // Give the model plenty of surroundings, but no more than it needs.
  const side = Math.max(512, Math.max(x1 - x0, y1 - y0) * 2.4);
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const X = Math.max(0, Math.floor(Math.min(cx - side / 2, W - side))), Y = Math.max(0, Math.floor(Math.min(cy - side / 2, H - side)));
  const w = Math.min(W - X, Math.ceil(side)), h = Math.min(H - Y, Math.ceil(side));
  const px = src.getContext("2d", { willReadFrequently: true })!.getImageData(X, Y, w, h);
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (md[((y + Y) * W + x + X) * 4 + 3] > 20) m[y * w + x] = 1;
  ctx.progress(0.02, "Removing it");
  const r = await runAI<{ data: Uint8ClampedArray }>("inpaint", { rgba: px.data, mask: m, width: w, height: h }, ctx);
  const out = makeCanvas(W, H);
  out.ctx.drawImage(src, 0, 0);
  out.ctx.putImageData(new ImageData(new Uint8ClampedArray(r.data), w, h), X, Y);
  return out.canvas;
}
