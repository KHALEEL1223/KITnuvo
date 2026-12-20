// Main-thread side of the AI worker: one shared worker, promise-based calls with progress and cancel.
import { addModelDownload } from "./privacy";
import type { RunContext } from "./types";

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void; ctx: RunContext; task: string; counted?: boolean }>();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL("./ai.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent) => {
      const { id, type } = e.data;
      const job = pending.get(id);
      if (!job) return;
      if (type === "progress") {
        job.ctx.progress(e.data.progress, e.data.status);
        if (e.data.total && e.data.progress >= 0.999 && !job.counted) {
          job.counted = true;
          addModelDownload(e.data.total, `${job.task} model (saved for offline use)`);
        }
      }
      else if (type === "result") {
        pending.delete(id);
        job.resolve(e.data.result);
      } else if (type === "error") {
        pending.delete(id);
        job.reject(new Error(friendly(e.data.message)));
      }
    };
    worker.onerror = (e) => {
      for (const [id, job] of pending) {
        pending.delete(id);
        job.reject(new Error(friendly(e.message || "The AI engine crashed.")));
      }
      worker = null;
    };
  }
  return worker;
}

function friendly(msg: string) {
  if (/webgpu|GPUBuffer|Device is lost|mapAsync|OrtRun/i.test(msg))
    return "Your device ran out of memory for this AI model. Close other tabs or apps and try again.";
  if (/fetch|network|Failed to load|404|ERR_/i.test(msg))
    return "Couldn't download the AI model. Connect to the internet once so it can be saved for offline use, then try again.";
  if (/memory|OOM|allocation/i.test(msg)) return "Your device ran out of memory. Try a smaller file.";
  return msg;
}

export function runAI<T>(task: string, payload: Record<string, unknown>, ctx: RunContext, transfer: Transferable[] = []): Promise<T> {
  const w = getWorker();
  const id = ++seq;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, ctx, task });
    ctx.signal.addEventListener("abort", () => {
      if (!pending.has(id)) return;
      pending.delete(id);
      // A model run can't be interrupted mid-way, so restart the worker.
      worker?.terminate();
      worker = null;
      reject(new DOMException("Cancelled", "AbortError"));
    });
    w.postMessage({ id, task, payload }, transfer);
  });
}

export async function rgbaToBlob(r: { data: Uint8ClampedArray; width: number; height: number }, type = "image/png", quality?: number) {
  const c = document.createElement("canvas");
  c.width = r.width;
  c.height = r.height;
  c.getContext("2d")!.putImageData(new ImageData(new Uint8ClampedArray(r.data), r.width, r.height), 0, 0);
  return new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("Encode failed"))), type, quality));
}
