/// <reference lib="webworker" />
// All on-device AI runs here, off the main thread, so the UI stays smooth.
// Models download once from the Hugging Face hub, then load from the browser cache (works offline).
import { env, pipeline, RawImage, Tensor, TextStreamer } from "@huggingface/transformers";

env.allowLocalModels = false;
env.useBrowserCache = true;
// Use the bundled WebAssembly runtime (no CDN).
const origin = self.location.origin;
(env.backends.onnx as { wasm?: { wasmPaths?: unknown } }).wasm!.wasmPaths = {
  mjs: `${origin}/vendor/ort/ort-wasm-simd-threaded.asyncify.mjs`,
  wasm: `${origin}/vendor/ort/ort-wasm-simd-threaded.asyncify.wasm`,
};

export const MODELS = {
  summarize: "Xenova/distilbart-cnn-6-6",
  asr: "Xenova/whisper-tiny",
  upscale: "Xenova/swin2SR-classical-sr-x2-64",
  removebg: "briaai/RMBG-1.4",
  removebgFallback: "Xenova/modnet",
  handwriting: "Xenova/trocr-small-handwritten",
  sql: "onnx-community/Qwen2.5-Coder-0.5B-Instruct",
  chat: "onnx-community/Qwen2.5-0.5B-Instruct",
} as const;

/** Make pipeline output safe to post back: images become RGBA, tensors become typed arrays. */
async function plain(v: unknown): Promise<unknown> {
  if (v instanceof RawImage) return toRgba(v);
  if (v instanceof Tensor) return { data: v.data, dims: v.dims };
  if (Array.isArray(v)) return Promise.all(v.map(plain));
  if (v && typeof v === "object" && !ArrayBuffer.isView(v)) {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) o[k] = await plain(x);
    return o;
  }
  return v;
}

type Msg = { id: number; task: string; payload: Record<string, unknown> };
type AnyPipe = (...args: unknown[]) => Promise<unknown>;

const cache = new Map<string, Promise<AnyPipe>>();
// Only use WebGPU when a real adapter exists: a failed WebGPU start would also block the WASM fallback.
// Phone GPUs often run out of memory on bigger models ("Device is lost"), so phones use the CPU.
const isPhone = /Android|iPhone|iPad|Mobi/i.test(self.navigator.userAgent);
let gpuBroken = false;
const GPU_ERR = /webgpu|GPUBuffer|Device is lost|device lost|mapAsync|OrtRun|out of memory/i;
const gpuReady: Promise<boolean> = (async () => {
  if (isPhone) return false;
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
    return !!(gpu && (await gpu.requestAdapter()));
  } catch {
    return false;
  }
})();

function load(task: string, model: string, id: number, opts: Record<string, unknown> = {}): Promise<AnyPipe> {
  const key = `${task}|${model}`;
  if (!cache.has(key)) {
    const make = (device: "webgpu" | "wasm") =>
      pipeline(task as never, model, {
        device,
        ...opts,
        progress_callback: (p: { status: string; progress?: number; loaded?: number; total?: number }) => {
          if (p.status === "progress_total") post(id, "progress", { progress: (p.progress ?? 0) / 100, status: `Downloading AI model (first time only)`, loaded: p.loaded, total: p.total });
          if (p.status === "ready") post(id, "progress", { progress: 1, status: "Model ready" });
        },
      } as never) as unknown as Promise<AnyPipe>;
    const { gpu, ...rest } = opts;
    opts = rest;
    const p = gpuReady.then((ok) => (ok && gpu !== false && !gpuBroken ? make("webgpu") : make("wasm"))).catch((e) => {
      cache.delete(key);
      throw e;
    });
    cache.set(key, p);
  }
  return cache.get(key)!;
}

function post(id: number, type: string, data: Record<string, unknown>, transfer: Transferable[] = []) {
  (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, type, ...data }, transfer);
}

async function toRgba(img: RawImage) {
  const rgba = img.channels === 4 ? img : img.rgba();
  const data = new Uint8ClampedArray(rgba.data as Uint8ClampedArray);
  return { data, width: rgba.width, height: rgba.height };
}

const handlers: Record<string, (id: number, p: Record<string, unknown>) => Promise<unknown>> = {
  async summarize(id, p) {
    const pipe = await load("summarization", MODELS.summarize, id, { gpu: false });
    const chunks = p.chunks as string[];
    const out: string[] = [];
    for (let i = 0; i < chunks.length; i++) {
      post(id, "progress", { progress: i / chunks.length, status: `Summarising part ${i + 1} of ${chunks.length}` });
      const r = (await pipe(chunks[i], { max_new_tokens: p.maxTokens ?? 130, min_length: 30, no_repeat_ngram_size: 3 })) as { summary_text: string }[];
      out.push(r[0].summary_text.trim());
    }
    return { text: out.join("\n\n") };
  },

  async asr(id, p) {
    const pipe = await load("automatic-speech-recognition", MODELS.asr, id, { gpu: false });
    post(id, "progress", { progress: 0.5, status: "Listening… this can take a minute for long audio" });
    const lang = p.language as string;
    const r = (await pipe(p.audio, {
      chunk_length_s: 30,
      stride_length_s: 5,
      return_timestamps: true,
      task: "transcribe",
      ...(lang && lang !== "auto" ? { language: lang } : {}),
    })) as { text: string; chunks?: { text: string; timestamp: [number, number | null] }[] };
    return { text: r.text.trim(), chunks: r.chunks ?? [] };
  },

  async upscale(id, p) {
    const pipe = await load("image-to-image", MODELS.upscale, id);
    post(id, "progress", { progress: 0.6, status: "Upscaling with AI" });
    const img = await RawImage.fromBlob(p.blob as Blob);
    const out = (await pipe(img)) as RawImage;
    return toRgba(out);
  },

  async removebg(id, p) {
    let pipe: AnyPipe;
    try {
      pipe = await load("background-removal", p.portrait ? MODELS.removebgFallback : MODELS.removebg, id);
    } catch {
      pipe = await load("background-removal", MODELS.removebgFallback, id);
    }
    post(id, "progress", { progress: 0.7, status: "Cutting out the subject" });
    const img = await RawImage.fromBlob(p.blob as Blob);
    const out = (await pipe(img)) as RawImage | RawImage[];
    return toRgba(Array.isArray(out) ? out[0] : out);
  },

  async sql(id, p) {
    const pipe = await load("text-generation", MODELS.sql, id, { dtype: "q4" });
    post(id, "progress", { progress: 0.9, status: "Writing SQL" });
    const messages = [
      { role: "system", content: "You write one SQLite query that answers the user's question. Reply with only the SQL inside ```sql fences. Use only the tables and columns given." },
      { role: "user", content: `Schema:\n${p.schema}\n\nQuestion: ${p.question}` },
    ];
    const r = (await pipe(messages, { max_new_tokens: 200, do_sample: false })) as { generated_text: { role: string; content: string }[] }[];
    const last = r[0].generated_text.at(-1)?.content ?? "";
    const m = last.match(/```(?:sql)?\s*([\s\S]*?)```/i);
    return { sql: (m ? m[1] : last).trim() };
  },

  /** Any transformers.js pipeline: { task, model, input, args?, opts?, dtype?, gpu? }. */
  async pipe(id, p) {
    const pipe = await load(p.task as string, p.model as string, id, { gpu: p.gpu ?? false, ...(p.dtype ? { dtype: p.dtype } : {}) });
    post(id, "progress", { progress: 0.85, status: (p.status as string) ?? "Thinking on your device…" });
    const input = p.input instanceof Blob ? await RawImage.fromBlob(p.input) : p.input;
    const r = await pipe(input, ...((p.args as unknown[]) ?? []), p.opts ?? {});
    return { out: await plain(r) };
  },

  /** Small on-device chat model for writing tools. */
  async chat(id, p) {
    const coder = p.model === "coder";
    const pipe = await load("text-generation", coder ? MODELS.sql : MODELS.chat, id, coder ? { dtype: "q4" } : { dtype: "q8" });
    let n = 0;
    const max = (p.max as number) ?? 320;
    const streamer = new TextStreamer((pipe as unknown as { tokenizer: never }).tokenizer, {
      skip_prompt: true,
      callback_function: () => post(id, "progress", { progress: Math.min(0.99, ++n / max), status: `Writing… ${n} words-pieces` }),
    } as never);
    const messages = [
      { role: "system", content: p.system as string },
      { role: "user", content: p.user as string },
    ];
    const temp = (p.temp as number) ?? 0.7;
    const r = (await pipe(messages, { max_new_tokens: max, do_sample: temp > 0, temperature: temp, top_p: 0.9, repetition_penalty: 1.12, streamer })) as { generated_text: { role: string; content: string }[] }[];
    return { text: (r[0].generated_text.at(-1)?.content ?? "").trim() };
  },

  async handwriting(id, p) {
    const pipe = await load("image-to-text", MODELS.handwriting, id, { gpu: false });
    const lines = p.lines as Blob[];
    const out: string[] = [];
    for (let i = 0; i < lines.length; i++) {
      post(id, "progress", { progress: i / lines.length, status: `Reading handwriting, line ${i + 1} of ${lines.length}` });
      const r = (await pipe(await RawImage.fromBlob(lines[i]), { max_new_tokens: 64 })) as { generated_text: string }[];
      out.push(r[0]?.generated_text?.trim() ?? "");
    }
    return { lines: out };
  },
};

self.onmessage = async (e: MessageEvent<Msg>) => {
  const { id, task, payload } = e.data;
  try {
    let result: Record<string, unknown>;
    try {
      result = (await handlers[task](id, payload)) as Record<string, unknown>;
    } catch (err) {
      // GPU crashed or ran out of memory: switch to the CPU (WebAssembly) and try once more.
      if (gpuBroken || !GPU_ERR.test(err instanceof Error ? err.message : String(err))) throw err;
      gpuBroken = true;
      cache.clear();
      post(id, "progress", { progress: 0.5, status: "Graphics chip ran out of memory, switching to the CPU…" });
      result = (await handlers[task](id, payload)) as Record<string, unknown>;
    }
    const transfer = result && (result as { data?: Uint8ClampedArray }).data ? [(result as { data: Uint8ClampedArray }).data.buffer] : [];
    post(id, "result", { result }, transfer);
  } catch (err) {
    post(id, "error", { message: err instanceof Error ? err.message : String(err) });
  }
};
