/// <reference lib="webworker" />
// All on-device AI runs here, off the main thread, so the UI stays smooth.
// Models download once from the Hugging Face hub, then load from the browser cache (works offline).
import { AutoTokenizer, env, pipeline, RawImage, StyleTextToSpeech2Model, Tensor, TextStreamer } from "@huggingface/transformers";

env.allowLocalModels = false;
env.useBrowserCache = true;
// Use the bundled WebAssembly runtime (no CDN).
const origin = self.location.origin;
(env.backends.onnx as { wasm?: { wasmPaths?: unknown } }).wasm!.wasmPaths = {
  mjs: `${origin}/vendor/ort/ort-wasm-simd-threaded.asyncify.mjs`,
  wasm: `${origin}/vendor/ort/ort-wasm-simd-threaded.asyncify.wasm`,
};

(env.backends.onnx as { wasm?: { numThreads?: number } }).wasm!.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;

export const MODELS = {
  summarize: "Xenova/distilbart-cnn-6-6",
  asr: "Xenova/whisper-tiny",
  upscale: "Xenova/swin2SR-classical-sr-x2-64",
  // Cut-outs: the first handles any subject on any computer, the second only knows people.
  // (BiRefNet lite was tried too, but it runs out of memory on ordinary laptop graphics.)
  removebg: "onnx-community/ormbg-ONNX", // Apache 2.0
  removebgPeople: "Xenova/modnet", // Apache 2.0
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

type Kokoro = { model: (i: Record<string, unknown>) => Promise<{ waveform: Tensor }>; tokenizer: (t: string, o: object) => { input_ids: Tensor } };
let kokoro: Promise<Kokoro> | null = null;
const KOKORO = "onnx-community/Kokoro-82M-v1.0-ONNX";
function loadKokoro(id: number): Promise<Kokoro> {
  kokoro ??= (async () => {
    const model = await StyleTextToSpeech2Model.from_pretrained(KOKORO, {
      // Half precision is the fastest on a laptop CPU; phones get the smaller 92 MB version.
      dtype: /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ? "q8" : "fp16", device: "wasm",
      progress_callback: (x: { status: string; progress?: number; loaded?: number; total?: number; file?: string }) => {
        if (x.status === "progress" && x.file?.endsWith(".onnx")) post(id, "progress", { progress: (x.progress ?? 0) / 100, status: "Downloading the voice model (first time only)", loaded: x.loaded, total: x.total });
      },
    } as never);
    const tokenizer = await AutoTokenizer.from_pretrained(KOKORO);
    return { model, tokenizer } as unknown as Kokoro;
  })().catch((e) => {
    kokoro = null;
    throw e;
  });
  return kokoro;
}
const voiceMem = new Map<string, Float32Array>();
async function voiceData(v: string): Promise<Float32Array> {
  if (!/^[a-z]{2}_[a-z]+$/.test(v)) throw new Error("Unknown voice.");
  if (!voiceMem.has(v)) {
    const url = `https://huggingface.co/${KOKORO}/resolve/main/voices/${v}.bin`;
    const store = await caches.open("kitnuvo-voices").catch(() => null);
    let res = await store?.match(url);
    if (!res) {
      res = await fetch(url);
      if (!res.ok) throw new Error("Couldn't download this voice. Check your connection and try again.");
      await store?.put(url, res.clone());
    }
    voiceMem.set(v, new Float32Array(await res.arrayBuffer()));
  }
  return voiceMem.get(v)!;
}

function post(id: number, type: string, data: Record<string, unknown>, transfer: Transferable[] = []) {
  (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, type, ...data }, transfer);
}

async function toRgba(img: RawImage) {
  const rgba = img.channels === 4 ? img : img.rgba();
  const data = new Uint8ClampedArray(rgba.data as Uint8ClampedArray);
  return { data, width: rgba.width, height: rgba.height };
}

/* ---------- object eraser (MI-GAN, MIT licence) ---------- */
const MIGAN = "https://huggingface.co/andraniksargsyan/migan/resolve/main/migan_pipeline_v2.onnx";
type Ort = typeof import("onnxruntime-web/wasm");
let migan: Promise<{ ort: Ort; s: import("onnxruntime-web/wasm").InferenceSession }> | null = null;
async function fetchModel(url: string, id: number, status: string): Promise<Uint8Array> {
  const store = await caches.open("kitnuvo-models").catch(() => null);
  const hit = await store?.match(url);
  if (hit) return new Uint8Array(await hit.arrayBuffer());
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error("Couldn't download the model. Check your internet connection for this first run.");
  const total = Number(res.headers.get("content-length")) || 0;
  const parts: Uint8Array[] = [];
  let loaded = 0;
  for (const r = res.body.getReader(); ; ) {
    const { done, value } = await r.read();
    if (done) break;
    parts.push(value);
    loaded += value.length;
    post(id, "progress", { progress: total ? loaded / total : 0, status, loaded, total });
  }
  const all = new Uint8Array(loaded);
  let p = 0;
  for (const x of parts) (all.set(x, p), (p += x.length));
  await store?.put(url, new Response(all)).catch(() => {});
  return all;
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
    const img = await RawImage.fromBlob(p.blob as Blob);
    const people: [string, object] = [MODELS.removebgPeople, {}], any: [string, object] = [MODELS.removebg, { gpu: false, dtype: "q8" }];
    let bad: unknown;
    for (const [model, opts] of p.portrait ? [people, any] : [any, people]) {
      try {
        const pipe = await load("background-removal", model, id, opts as Record<string, unknown>);
        post(id, "progress", { progress: 0.7, status: "Cutting out the subject" });
        const out = (await pipe(img)) as RawImage | RawImage[];
        return toRgba(Array.isArray(out) ? out[0] : out);
      } catch (e) {
        console.warn(`Cut-out model ${model} didn't run`, e);
        bad = e;
      }
    }
    throw bad;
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

  /** Kokoro-82M: natural speech. { text, lang, voices: [[id, weight]…], speed } -> 24 kHz mono audio. */
  async speak(id, p) {
    const k = await loadKokoro(id);
    const { toPhonemes } = await import("./phonemes");
    const ph = (p.phonemes as string) || (await toPhonemes(p.text as string, (p.lang as string) ?? "a"));
    const { input_ids } = k.tokenizer(ph, { truncation: true });
    const n = Math.min(Math.max((input_ids.dims.at(-1) as number) - 2, 0), 509);
    const style = new Float32Array(256);
    const mix = p.voices as [string, number][];
    const sum = mix.reduce((a, [, w]) => a + w, 0) || 1;
    for (const [v, w] of mix) {
      const d = await voiceData(v);
      for (let i = 0; i < 256; i++) style[i] += (d[n * 256 + i] * w) / sum;
    }
    // The half-size model now and then returns pure silence for one exact text and speed; a hair faster or slower fixes it.
    for (const nudge of [1, 0.98, 1.02, 0.95, 1.05, 0.91]) {
      const r = await k.model({ input_ids, style: new Tensor("float32", style, [1, 256]), speed: new Tensor("float32", [(Number(p.speed) || 1) * nudge], [1]) });
      const audio = new Float32Array(r.waveform.data as Float32Array);
      if (!ph.trim() || (audio.some((x) => Math.abs(x) > 0.004) && !audio.some(Number.isNaN))) return { audio, phonemes: ph };
    }
    throw new Error("The voice came out silent. Try a slightly different speed, or change a few words.");
  },

  /** Fill the masked area from its surroundings. rgba: picture; mask: one byte per pixel, >0 = remove. */
  async inpaint(id, p) {
    migan ??= (async () => {
      const ort = await import("onnxruntime-web/wasm");
      ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 2) : 1;
      ort.env.wasm.wasmPaths = `${origin}/vendor/ort/`;
      const model = await fetchModel(MIGAN, id, "Downloading the eraser model (first time only)");
      return { ort, s: await ort.InferenceSession.create(model, { executionProviders: ["wasm"] }) };
    })().catch((e) => {
      migan = null;
      throw e;
    });
    const { ort, s } = await migan;
    const w = p.width as number, h = p.height as number, n = w * h;
    const rgba = p.rgba as Uint8ClampedArray, mask = p.mask as Uint8Array;
    const img = new Uint8Array(n * 3), m = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      img[i] = rgba[i * 4];
      img[n + i] = rgba[i * 4 + 1];
      img[2 * n + i] = rgba[i * 4 + 2];
      m[i] = mask[i] ? 0 : 255; // the model expects 255 for pixels to keep
    }
    const r = await s.run({ [s.inputNames[0]]: new ort.Tensor("uint8", img, [1, 3, h, w]), [s.inputNames[1]]: new ort.Tensor("uint8", m, [1, 1, h, w]) });
    const d = r[s.outputNames[0]].data as Uint8Array;
    const out = new Uint8ClampedArray(rgba);
    for (let i = 0; i < n; i++) if (mask[i]) (out[i * 4] = d[i]), (out[i * 4 + 1] = d[n + i]), (out[i * 4 + 2] = d[2 * n + i]);
    return { data: out, width: w, height: h };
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
