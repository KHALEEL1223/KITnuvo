// ffmpeg.wasm, loaded once from /public/vendor (copied by `npm install`), so video and
// audio conversion runs fully offline in the browser. Nothing is uploaded.
import type { FFmpeg } from "@ffmpeg/ffmpeg";
import type { RunContext } from "./types";

let ff: Promise<FFmpeg> | null = null;
let busy: Promise<unknown> = Promise.resolve();

export function getFFmpeg(ctx?: RunContext): Promise<FFmpeg> {
  if (!ff) {
    ff = (async () => {
      ctx?.progress(0.02, "Loading the video engine (first time only, ~31 MB)…");
      const { FFmpeg } = await import("@ffmpeg/ffmpeg");
      const f = new FFmpeg();
      const base = `${location.origin}/vendor/ffmpeg`;
      await f.load({ coreURL: `${base}/ffmpeg-core.js`, wasmURL: `${base}/ffmpeg-core.wasm`, classWorkerURL: `${base}/worker.js?v=4` });
      return f;
    })().catch((e) => {
      ff = null;
      throw new Error("Couldn't start the video engine. Run `npm install` so the offline files are copied. " + (e?.message ?? ""));
    });
  }
  return ff;
}

export type FFInput = { name: string; data: Blob | Uint8Array };

let seq = 0;
/**
 * Run one ffmpeg command. `args` may use {in0}, {in1}… for input paths and {out} for the output path.
 * Returns the output bytes. Calls are queued, since one ffmpeg instance runs one job at a time.
 */
export async function runFF(inputs: FFInput[], args: string[], outName: string, ctx?: RunContext, duration?: number): Promise<Uint8Array> {
  return (await runFFMulti(inputs, args, outName, ctx, duration))[0].data;
}

/** Like runFF, but `outName` may hold a pattern such as `part%03d.mp4`; returns every file it made, in order. */
export function runFFMulti(inputs: FFInput[], args: string[], outName: string, ctx?: RunContext, duration?: number): Promise<{ name: string; data: Uint8Array }[]> {
  const job = busy.then(async () => {
    const f = await getFFmpeg(ctx);
    const id = ++seq;
    const names = inputs.map((x, i) => `in${id}_${i}${ext(x.name)}`);
    const multi = outName.includes("%");
    const out = multi ? `out${id}_${outName}` : `out${id}${ext(outName)}`;
    let made: string[] = [out];
    for (let i = 0; i < inputs.length; i++) {
      const d = inputs[i].data;
      await f.writeFile(names[i], d instanceof Blob ? new Uint8Array(await d.arrayBuffer()) : d);
    }
    const onProg = ({ progress }: { progress: number }) => {
      if (progress >= 0 && progress <= 1) ctx?.progress(0.05 + progress * 0.9, `Processing… ${Math.round(progress * 100)}%`);
    };
    let last = "";
    const onLog = ({ message }: { message: string }) => {
      last = message;
      if ((globalThis as { __ffLog?: boolean }).__ffLog) console.log("[ff]", message);
      const m = duration && /time=(\d+):(\d+):([\d.]+)/.exec(message);
      if (m && duration) ctx?.progress(Math.min(0.95, (+m[1] * 3600 + +m[2] * 60 + +m[3]) / duration), "Processing…");
    };
    f.on("progress", onProg);
    f.on("log", onLog);
    const abort = () => f.terminate();
    ctx?.signal.addEventListener("abort", abort);
    try {
      const full = ["-hide_banner", "-y", ...args.map((a) => a.replace(/\{in(\d+)\}/g, (_, i) => names[+i]).replace("{out}", out))];
      const code = await f.exec(full);
      if (code !== 0) throw new Error("ffmpeg couldn't process this file. " + last.slice(0, 160));
      if (multi) made = (await f.listDir("/")).filter((n) => !n.isDir && n.name.startsWith(`out${id}_`)).map((n) => n.name).sort();
      const res: { name: string; data: Uint8Array }[] = [];
      for (const n of made) res.push({ name: n.replace(`out${id}_`, ""), data: (await f.readFile(n)) as Uint8Array });
      if (!res.length || !res[0].data.length) throw new Error("ffmpeg produced an empty file.");
      return res;
    } catch (e) {
      if (ctx?.signal.aborted) ff = null;
      throw e;
    } finally {
      f.off("progress", onProg);
      f.off("log", onLog);
      ctx?.signal.removeEventListener("abort", abort);
      if (!ctx?.signal.aborted) {
        for (const n of [...names, ...made]) await f.deleteFile(n).catch(() => {});
      }
    }
  });
  busy = job.catch(() => {});
  return job;
}

const ext = (n: string) => (/\.[a-z0-9]+$/i.exec(n)?.[0] ?? "").toLowerCase();

export const MIME: Record<string, string> = {
  mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mkv: "video/x-matroska", avi: "video/x-msvideo", gif: "image/gif", webp: "image/webp",
  mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", m4a: "audio/mp4", aac: "audio/aac", flac: "audio/flac", opus: "audio/ogg", png: "image/png", jpg: "image/jpeg",
};
export const blobOf = (data: Uint8Array, e: string) => new Blob([data as BlobPart], { type: MIME[e] ?? "application/octet-stream" });
