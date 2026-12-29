"use client";

// The video editor's two windows: export, and change shape.
import { Check, Download } from "lucide-react";
import { useEffect, useState } from "react";
import { Chips, saveBlob, Status, useJob } from "@/components/editor";
import { Button, Label, Segmented } from "@/components/ui";
import { formatBytes } from "@/lib/helpers";
import { Sheet, SizeGrid } from "./design";
import { bitrate, filmSize, makeFilm, type FilmOpts } from "./film";
import { lengthOf, stamp, type Movie } from "./movie";

type T = FilmOpts["type"];
export function FilmSheet({ m, name, onClose, pack }: { m: Movie; name: string; onClose: () => void; pack: () => Promise<void> }) {
  const [type, setType] = useState<T>("mp4");
  const [side, setSide] = useState("1080");
  const [gif, setGif] = useState("360");
  const [fps, setFps] = useState("30");
  const [q, setQ] = useState<FilmOpts["q"]>("good");
  const [done, setDone] = useState("");
  const job = useJob();
  const secs = lengthOf(m), pic = type === "mp4" || type === "gif", s = +(type === "gif" ? gif : side), [w, h] = filmSize(m, s), rate = type === "gif" ? 12 : +fps;
  const guess = type === "mp4" ? ((bitrate(w, h, rate, q) + 192000) / 8) * secs : 0;
  const bigGif = type === "gif" && w * h * 4 * rate * secs > 900e6;
  // Closing the tab half-way would lose the video.
  useEffect(() => {
    if (!job.busy) return;
    const f = (e: BeforeUnloadEvent) => e.preventDefault();
    addEventListener("beforeunload", f);
    return () => removeEventListener("beforeunload", f);
  }, [job.busy]);
  const go = () => job.run(async (ctx) => {
    setDone("");
    const f = await makeFilm(m, { type, side: s, fps: rate, q }, ctx);
    if (ctx.signal.aborted) return;
    saveBlob(f.blob, `${name}.${f.ext}`);
    document.documentElement.dataset.filmHow = f.how;
    setDone(`${name}.${f.ext}, ${formatBytes(f.blob.size)}`);
  });
  const close = () => (job.cancel(), onClose());
  return (
    <Sheet title="Export" onClose={() => !job.busy && close()}>
      <div className="space-y-4">
        <Segmented value={type} onChange={setType} options={[{ value: "mp4", label: "MP4 video" }, { value: "gif", label: "GIF" }, { value: "mp3", label: "Sound only" }]} />
        <p className="text-sm text-muted">{type === "mp4" ? "Plays everywhere: phones, WhatsApp, Instagram and YouTube." : type === "gif" ? "A short silent loop. Best under 10 seconds." : "Just the sound, as an MP3."}</p>
        {type === "mp4" && <>
          <div>
            <Label hint={`${w} × ${h} px`}>Size</Label>
            <Chips value={side} onChange={setSide} options={[["480", "480p"], ["720", "720p"], ["1080", "1080p"], ["2160", "4K"]]} />
          </div>
          <div><Label>Frames per second</Label><Chips value={fps} onChange={setFps} options={[["24", "24"], ["30", "30"], ["60", "60"]]} /></div>
          <div><Label hint={`about ${formatBytes(guess)}`}>Quality</Label><Chips value={q} onChange={setQ} options={[["small", "Small file"], ["good", "Good"], ["best", "Best"]]} /></div>
          {side === "2160" && <p className="text-xs text-muted">4K takes a while, and only looks sharper if your clips are 4K too.</p>}
        </>}
        {type === "gif" && <div><Label hint={`${w} × ${h} px`}>Size</Label><Chips value={gif} onChange={setGif} options={[["240", "Small"], ["360", "Medium"], ["480", "Large"]]} />{bigGif && <p className="mt-2 text-xs text-[var(--warn)]">{stamp(secs)} is too long for a GIF this size. Pick a smaller one, or save an MP4.</p>}</div>}
        <Button variant="primary" size="lg" className="w-full" disabled={!!job.busy || !secs || bigGif} onClick={() => void go()}><Download className="size-4" /> Save {type === "mp4" ? "video" : type === "gif" ? "GIF" : "sound"}</Button>
        <Status s={job.busy} onCancel={job.cancel} />
        {job.busy && pic && <p className="text-xs text-muted">Keep this tab open. It is all made on this device.</p>}
        {done && <p className="flex items-center gap-1.5 text-sm text-muted"><Check className="size-4 text-[var(--ok)]" /> Saved {done}</p>}
        <div className="border-t border-line pt-3">
          <Button size="sm" variant="soft" className="w-full" disabled={!!job.busy} onClick={() => void job.run(pack)}>Save an editable project file</Button>
          <p className="mt-1.5 text-xs text-muted">A backup with all your clips in it, so it can be large.</p>
        </div>
      </div>
    </Sheet>
  );
}

export const FILM_SIZES: [string, string, number, number][] = [["wide", "Wide, YouTube 16:9", 1920, 1080], ["tall", "Tall, Reels 9:16", 1080, 1920], ["square", "Square 1:1", 1080, 1080], ["feed", "Feed post 4:5", 1080, 1350], ["old", "Classic 4:3", 1440, 1080], ["cinema", "Cinema 21:9", 2520, 1080]];
export function FilmSizes({ value, onPick }: { value?: [number, number]; onPick: (w: number, h: number, name: string) => void }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(112px,1fr))] gap-2">
      {FILM_SIZES.map(([id, n, w, h]) => {
        const s = 40 / Math.max(w, h), on = !!value && value[0] === w && value[1] === h;
        return (
          <button key={id} type="button" data-film={id} aria-pressed={on} onClick={() => onPick(w, h, n.split(",")[0].replace(/ \d.*/, ""))} className={`grid place-items-center gap-1.5 rounded-xl border px-2 py-3 text-center text-xs transition-[background,transform] duration-200 hover:-translate-y-0.5 ${on ? "border-brand-400 bg-brand-500/14" : "border-line bg-surface hover:bg-[var(--line)]"}`}>
            <span className="grid h-10 place-items-center"><span className="block rounded-[3px] border-2 border-brand-500 bg-brand-500/20" style={{ width: w * s, height: h * s }} /></span>
            <span className="font-medium leading-tight">{n}</span>
          </button>
        );
      })}
    </div>
  );
}
export function SizePick({ m, onClose, go }: { m: Movie; onClose: () => void; go: (w: number, h: number) => void }) {
  const [more, setMore] = useState(false);
  return (
    <Sheet title="Change shape" onClose={onClose} wide={more}>
      <div className="space-y-4">
        <p className="text-sm text-muted">Clips refill the new shape, and text and pictures are moved to fit.</p>
        <FilmSizes value={[m.w, m.h]} onPick={(w, h) => go(w, h)} />
        <button type="button" onClick={() => setMore(!more)} className="text-sm text-muted hover:text-fg">{more ? "Hide other sizes" : "Other sizes"}</button>
        {more && <SizeGrid value={[m.w, m.h]} onPick={(w, h) => go(w, h)} />}
      </div>
    </Sheet>
  );
}
