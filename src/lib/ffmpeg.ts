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

/** Plain words for the usual reasons a file can't be used. */
function why(said: string, last: string) {
  if (/does not contain any stream|matches no streams/i.test(said)) return !/Stream #\d+:\d+.*Audio:/.test(said.split("Output #")[0]) ? "This file has no sound in it." : "This file has no picture in it, only sound.";
  if (/moov atom not found|Invalid data found|End of file|EBML header parsing failed/i.test(said)) return "This file is damaged or wasn't saved completely, so it can't be opened.";
  if (/memory|Cannot enlarge/i.test(said)) return "This file is too big for the memory this browser may use. Trim it into shorter parts first.";
  return "This file couldn't be processed. " + last.slice(0, 160);
}
/** Length and size read by the video engine, for kinds of file the browser itself can't open. */
export function ffInfo(input: FFInput, ctx?: RunContext): Promise<{ duration?: number; width?: number; height?: number }> {
  const job = busy.then(async () => {
    const f = await getFFmpeg(ctx), name = `info${++seq}${ext(input.name)}`;
    let said = "";
    const onLog = ({ message }: { message: string }) => void (said += message + "\n");
    await f.writeFile(name, input.data instanceof Blob ? new Uint8Array(await input.data.arrayBuffer()) : input.data);
    f.on("log", onLog);
    try {
      await f.exec(["-hide_banner", "-i", name]);
    } finally {
      f.off("log", onLog);
      await f.deleteFile(name).catch(() => {});
    }
    const d = /Duration: (\d+):(\d+):([\d.]+)/.exec(said), s = /Video:.*?, (\d{2,5})x(\d{2,5})/.exec(said), turned = /rotation of -?(90|270)/.test(said);
    return { duration: d ? +d[1] * 3600 + +d[2] * 60 + +d[3] : undefined, width: s ? +s[turned ? 2 : 1] : undefined, height: s ? +s[turned ? 1 : 2] : undefined };
  });
  busy = job.catch(() => {});
  return job;
}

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
    let last = "", said = "";
    const onLog = ({ message }: { message: string }) => {
      if (message.trim() && !/^Aborted/.test(message)) last = message;
      if (said.length < 60_000) said += message + "\n";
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
      if (code !== 0) throw new Error(why(said, last));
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
