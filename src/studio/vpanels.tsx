"use client";

// The video editor's side panels: clips, transitions, movement, sound and captions.
import { AudioLines, Camera, FlipHorizontal2, FlipVertical2, Keyboard, Layers2, Mic, Music, Play, Plus, RotateCw, Scaling, Square, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Chips, FileButton, saveBlob, type useJob } from "@/components/editor";
import { Button, cx, Label, Range, Segmented, Select, Toggle } from "@/components/ui";
import { ADJ0, SLIDERS, type Adj } from "@/lib/adjust";
import { runAI } from "@/lib/ai";
import { audioToMono, encodeWav, readText } from "@/lib/helpers";
import { paintCss } from "./draw";
import { mixdown } from "./film";
import { FILM_SIZES } from "./filmsheet";
import { sizeName, uid, type Bg, type Layer, type Paint } from "./model";
import { CAPS, lengthOf, lenOf, LOOPS, MOVES, stamp, TRANS, type Clip, type Cue, type Movie, type Sound } from "./movie";
import { Colors, FontPick, Looks, PaintPick, Section, tile } from "./panels";
import { onStrips, stripOf } from "./media";
import { pic, usePics } from "./store";
import { effect, HITS, tune, TUNES } from "./tunes";

type Up<T> = (p: Partial<T>, tag?: string) => void;
type SetMovie = (n: Movie | ((m: Movie) => Movie), tag?: string) => void;
const r1 = (n: number) => Math.round(n * 10) / 10;
export const VIDEO_TYPES = "video/*,.mkv,.avi,.mov,.m4v,.wmv,.flv,.ts";
const small = "text-xs text-muted";

/* ---------- adding things ---------- */

export function MediaPanel({ files, bg, used, empty, top }: { files: (f: File[]) => void; bg?: (b: Bg) => void; used: string[]; empty?: boolean; top?: boolean }) {
  const [p, setP] = useState<Paint>("#1f4a40");
  return (
    <div className="space-y-4">
      <FileButton variant="primary" className="w-full" accept={`${VIDEO_TYPES},image/*,.heic,.heif`} multiple onFiles={files}><Upload className="size-4" /> {top ? "Put a clip on top" : "Add videos or photos"}</FileButton>
      {top ? <p className={small}>It plays in its own frame over your video, for picture-in-picture.</p> : <p className={small}>{empty ? "Or drop files anywhere on the canvas. They play in the order you add them." : "New clips go to the end. Drag them along the timeline to change the order."}</p>}
      {bg && (
        <Section title="Plain background" open={!!empty}>
          <p className={small}>A coloured piece to put titles on.</p>
          <PaintPick label="Colour" value={p} onChange={setP} used={used} />
          <Button size="sm" variant="soft" className="w-full" onClick={() => bg({ k: "paint", v: p })}><span className="size-4 rounded" style={{ background: paintCss(p) }} /> Add 3 seconds</Button>
        </Section>
      )}
    </div>
  );
}

export function SoundsPanel({ files, rec, record, busy, add }: { files: (f: File[]) => void; rec: boolean; record: () => void; busy: boolean; add: (blob: () => Promise<Blob>, name: string, hit: boolean) => void }) {
  const [on, setOn] = useState<string | null>(null);
  const el = useRef<HTMLAudioElement | null>(null);
  const url = useRef("");
  const stop = () => { el.current?.pause(); el.current = null; if (url.current) URL.revokeObjectURL(url.current); url.current = ""; setOn(null); };
  useEffect(() => stop, []);
  const hear = async (id: string, make: () => Promise<Blob>) => {
    const same = on === id;
    stop();
    if (same) return;
    setOn(id);
    const b = await make();
    url.current = URL.createObjectURL(b);
    const a = (el.current = new Audio(url.current));
    a.onended = stop;
    void a.play().catch(stop);
  };
  const row = (id: string, name: string, mood: string, make: () => Promise<Blob>, hit: boolean) => (
    <li key={id} className="flex items-center gap-2 rounded-xl border border-line bg-surface p-1.5">
      <button type="button" aria-label={on === id ? `Stop ${name}` : `Listen to ${name}`} onClick={() => void hear(id, make)} className="grid size-8 shrink-0 place-items-center rounded-lg bg-[var(--card)] hover:text-brand-600">{on === id ? <Square className="size-3.5 fill-current" /> : <Play className="size-3.5 fill-current" />}</button>
      <span className="min-w-0 flex-1 leading-tight"><span className="block truncate text-sm font-medium">{name}</span>{mood && <span className="block truncate text-[11px] text-muted">{mood}</span>}</span>
      <button type="button" aria-label={`Add ${name}`} disabled={busy} onClick={() => (stop(), add(make, name, hit))} className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-[var(--line)] disabled:opacity-40"><Plus className="size-4" /></button>
    </li>
  );
  return (
    <div className="space-y-4">
      <div className="grid gap-2">
        <FileButton variant="primary" accept="audio/*,.mp3,.wav,.m4a,.ogg,.opus,.flac" multiple onFiles={files}><Music className="size-4" /> Add your own sound</FileButton>
        <Button variant={rec ? "primary" : "soft"} onClick={record} className={cx(rec && "!bg-[#c9283e]")}>{rec ? <Square className="size-4 fill-current" /> : <Mic className="size-4" />} {rec ? "Stop recording" : "Record your voice"}</Button>
        <p className={small}>{rec ? "Recording. The video plays without sound so it isn't picked up." : "Recording starts at the playhead while the video plays."}</p>
      </div>
      <Section title="Music">
        <ul className="space-y-1.5">{TUNES.map((t) => row(t.id, t.name, t.mood, () => tune(t.id), false))}</ul>
        <p className={small}>Made for Kitnuvo, free to use anywhere, and no credit needed.</p>
      </Section>
      <Section title="Sound effects"><ul className="space-y-1.5">{HITS.map((t) => row(t.id, t.name, "", () => effect(t.id), true))}</ul></Section>
    </div>
  );
}

/* ---------- what you picked ---------- */

const SPEEDS: [string, string][] = [["0.25", "¼×"], ["0.5", "½×"], ["1", "1×"], ["1.5", "1.5×"], ["2", "2×"], ["4", "4×"]];
const Adjust = ({ adj, up }: { adj?: Partial<Adj>; up: (a: Partial<Adj>, tag: string) => void }) => (
  <>{SLIDERS.flatMap((g) => g.items).map(([k, n, a, b]) => <Range key={k} label={n} value={adj?.[k as keyof Adj] ?? ADJ0[k as keyof Adj]} min={a} max={b} onChange={(v) => up({ ...adj, [k]: v }, "adj" + k)} />)}</>
);

export function ClipPanel({ c, up, lift, detach }: { c: Clip; up: Up<Clip>; lift: () => void; detach: () => void }) {
  usePics();
  const [, tick] = useState(0);
  useEffect(() => onStrips(() => tick((x) => x + 1)), []);
  const vid = c.kind === "video", n = lenOf(c);
  const s = vid ? stripOf(c.src!, c.len ?? c.b) : null;
  const shot = vid ? (s!.shots[Math.floor((c.a + c.b) / 2 / s!.every)] ?? s!.shots.find(Boolean) ?? null) : c.kind === "pic" ? pic(c.src!) : null;
  return (
    <div className="space-y-4">
      <p className="truncate text-sm font-semibold">{c.name ?? "Clip"} <span className="tabular font-normal text-muted">· {stamp(n, true)}</span></p>
      {!vid && <Range label="Shows for" value={r1(c.b)} min={0.5} max={Math.max(20, Math.ceil(c.b))} step={0.1} suffix=" s" onChange={(b) => up({ a: 0, b }, "len")} />}
      {c.kind === "bg" && <PaintPick label="Colour" value={c.bg?.k === "paint" ? c.bg.v : undefined} onChange={(v) => up({ bg: { k: "paint", v } }, "bg")} />}
      {vid && (
        <Section title="Speed">
          <Chips value={String(c.speed)} onChange={(v) => up({ speed: +v })} options={SPEEDS.some(([v]) => +v === c.speed) ? SPEEDS : [...SPEEDS, [String(c.speed), `${c.speed}×`]]} />
          <Range label="Exact speed" value={c.speed} min={0.25} max={4} step={0.05} suffix="×" onChange={(speed) => up({ speed: Math.round(speed * 100) / 100 }, "speed")} />
          <p className={small}>Voices keep their natural pitch.</p>
        </Section>
      )}
      {vid && (
        <Section title="Sound">
          <Toggle label="Mute" checked={!!c.mute} onChange={(mute) => up({ mute })} />
          {!c.mute && <>
            <Range label="Volume" value={Math.round(c.vol * 100)} min={0} max={200} suffix="%" onChange={(v) => up({ vol: v / 100 }, "vol")} />
            <Range label="Fade in" value={c.fin ?? 0} min={0} max={r1(Math.min(5, n / 2))} step={0.1} suffix=" s" onChange={(fin) => up({ fin }, "fin")} />
            <Range label="Fade out" value={c.fout ?? 0} min={0} max={r1(Math.min(5, n / 2))} step={0.1} suffix=" s" onChange={(fout) => up({ fout }, "fout")} />
            <Button size="sm" variant="soft" className="w-full" onClick={detach}><AudioLines className="size-4" /> Move the sound to its own track</Button>
          </>}
        </Section>
      )}
      {c.kind !== "bg" && (
        <>
          <Section title="Framing">
            <Segmented value={c.fit} onChange={(fit) => up({ fit })} options={[{ value: "fill", label: "Fill" }, { value: "fit", label: "Fit" }, { value: "blur", label: "Soft edges" }]} />
            <Range label="Zoom" value={Math.round((c.zoom ?? 1) * 100)} min={100} max={400} suffix="%" onChange={(z) => up({ zoom: z / 100 }, "zoom")} />
            {(c.fit === "fill" || (c.zoom ?? 1) > 1) && <>
              <Range label="Left or right" value={Math.round((c.px ?? 0) * 100)} min={-100} max={100} onChange={(v) => up({ px: v / 100 }, "px")} />
              <Range label="Up or down" value={Math.round((c.py ?? 0) * 100)} min={-100} max={100} onChange={(v) => up({ py: v / 100 }, "py")} />
            </>}
            <div className="grid grid-cols-3 gap-2">
              <Button size="sm" variant="soft" onClick={() => up({ r: ((c.r ?? 0) + 90) % 360 })}><RotateCw className="size-4" /> Turn</Button>
              <Button size="sm" variant="soft" aria-label="Flip left to right" onClick={() => up({ fx: !c.fx })}><FlipHorizontal2 className="size-4" /></Button>
              <Button size="sm" variant="soft" aria-label="Flip upside down" onClick={() => up({ fy: !c.fy })}><FlipVertical2 className="size-4" /></Button>
            </div>
            <Button size="sm" variant="soft" className="w-full" onClick={lift}><Layers2 className="size-4" /> Put it on top, in a corner</Button>
          </Section>
          <Section title="Camera movement" open={c.kind === "pic"}>
            <Chips value={c.move ?? "none"} onChange={(move) => up({ move })} options={[["none", "Still"], ["in", "Zoom in"], ["out", "Zoom out"], ["left", "Pan left"], ["right", "Pan right"]]} />
          </Section>
          <Section title="Filters" open={false}>
            <Looks l={{ src: c.src, look: c.look }} shot={shot} set={(look) => up({ look, amt: c.amt ?? 100 })} />
            {!!c.look && c.look !== "Original" && <Range label="Strength" value={c.amt ?? 100} min={0} max={100} suffix="%" onChange={(amt) => up({ amt }, "amt")} />}
          </Section>
          <Section title="Light and colour" open={false} right={c.adj && <button type="button" className="text-xs text-muted hover:text-fg" onClick={() => up({ adj: undefined })}>Reset</button>}>
            <Adjust adj={c.adj} up={(adj, t) => up({ adj }, t)} />
          </Section>
        </>
      )}
    </div>
  );
}

export function TransPanel({ c, up, all, show }: { c: Clip; up: Up<Clip>; all: () => void; show: () => void }) {
  return (
    <div className="space-y-4">
      <p className="text-sm font-semibold">Transition into {c.name ?? "this clip"}</p>
      <div className="grid grid-cols-2 gap-2">
        {TRANS.map(([id, n]) => <button key={id} type="button" aria-pressed={c.tr === id} onClick={() => (up({ tr: id }), id !== "none" && setTimeout(show, 60))} className={cx(tile, "px-2 py-3 text-xs font-medium", c.tr === id && "!border-brand-400 !bg-brand-500/14")}>{n}</button>)}
      </div>
      {c.tr !== "none" && <>
        <Range label="Takes" value={c.td} min={0.2} max={3} step={0.1} suffix=" s" onChange={(td) => up({ td: r1(td) }, "td" + c.id)} />
        <Button size="sm" variant="soft" className="w-full" onClick={show}><Play className="size-4" /> Play it</Button>
      </>}
      <Button size="sm" variant="soft" className="w-full" onClick={all}>Use between every clip</Button>
      <p className={small}>The two clips overlap while it plays, so the video gets a little shorter.</p>
    </div>
  );
}

export function MotionPanel({ ls, up, total, preview }: { ls: Layer[]; up: (v: Partial<Layer>, tag?: string) => void; total: number; preview: () => void }) {
  const l = ls[0], a = l.t0 ?? 0, b = l.t1 ?? total, text = ls.every((x) => x.k === "text");
  const moves = MOVES.filter(([m]) => text || (m !== "type" && m !== "words"));
  return (
    <div className="space-y-4 border-b border-line pb-4">
      <Section title="Animation">
        <Label>Comes in</Label>
        <Chips value={l.in ?? "none"} onChange={(v) => (up({ in: v }), v !== "none" && setTimeout(preview, 60))} options={moves} />
        <Label>Goes out</Label>
        <Chips value={l.out ?? "none"} onChange={(v) => up({ out: v })} options={moves} />
        <Label>While it shows</Label>
        <Chips value={l.loop ?? "none"} onChange={(v) => (up({ loop: v }), v !== "none" && setTimeout(preview, 60))} options={LOOPS} />
        {((l.in ?? "none") !== "none" || (l.out ?? "none") !== "none") && <Range label="Animation time" value={l.ad ?? 0.5} min={0.1} max={2} step={0.1} suffix=" s" onChange={(ad) => up({ ad: r1(ad) }, "ad")} />}
        <Button size="sm" variant="soft" className="w-full" onClick={preview}><Play className="size-4" /> Play it</Button>
      </Section>
      {ls.length === 1 && (
        <Section title="When it shows" open={false}>
          <Range label="From" value={r1(a)} min={0} max={r1(Math.max(total, b))} step={0.1} suffix=" s" onChange={(t) => up({ t0: Math.min(t, b - 0.1), ...(l.vid ? { va: Math.max(0, (l.va ?? 0) + Math.min(t, b - 0.1) - a) } : {}) }, "t0")} />
          <Range label="Until" value={r1(b)} min={0} max={r1(Math.max(total, b))} step={0.1} suffix=" s" onChange={(t) => up({ t1: Math.max(a + 0.1, l.vid ? Math.min(t, a + (l.vlen ?? 1e9) - (l.va ?? 0)) : t) }, "t1")} />
          <Button size="sm" variant="soft" className="w-full" onClick={() => up({ t0: 0, t1: l.vid ? Math.min(total, l.vlen ?? total) : total, ...(l.vid ? { va: 0 } : {}) })}>For the whole video</Button>
        </Section>
      )}
      {l.vid && (
        <Section title="Sound">
          <Toggle label="Mute" checked={!!l.mute} onChange={(mute) => up({ mute })} />
          {!l.mute && <Range label="Volume" value={Math.round((l.vol ?? 1) * 100)} min={0} max={200} suffix="%" onChange={(v) => up({ vol: v / 100 }, "vol")} />}
        </Section>
      )}
    </div>
  );
}

export function SoundPanel({ s, up, duck, setDuck }: { s: Sound; up: Up<Sound>; duck: boolean; setDuck: (d: boolean) => void }) {
  const n = s.b - s.a, max = r1(Math.min(10, n / 2));
  return (
    <div className="space-y-4">
      <p className="truncate text-sm font-semibold">{s.name} <span className="tabular font-normal text-muted">· {stamp(n, true)}</span></p>
      <Toggle label="Mute" checked={!!s.mute} onChange={(mute) => up({ mute })} />
      <Range label="Volume" value={Math.round(s.vol * 100)} min={0} max={200} suffix="%" onChange={(v) => up({ vol: v / 100 }, "vol")} />
      <Range label="Fade in" value={s.fin} min={0} max={max} step={0.1} suffix=" s" onChange={(fin) => up({ fin: r1(fin) }, "fin")} />
      <Range label="Fade out" value={s.fout} min={0} max={max} step={0.1} suffix=" s" onChange={(fout) => up({ fout: r1(fout) }, "fout")} />
      <Toggle label="This is someone speaking" checked={!!s.voice} onChange={(voice) => up({ voice })} hint="Used for captions" />
      {!s.voice && <Toggle label="Quieter while someone speaks" checked={duck} onChange={setDuck} hint="Follows your captions and voice recordings" />}
    </div>
  );
}

export function CuePanel({ q, up, style }: { q: Cue; up: Up<Cue>; style: () => void }) {
  return (
    <div className="space-y-4">
      <p className="tabular text-sm font-semibold">Caption, {stamp(q.t0, true)} to {stamp(q.t1, true)}</p>
      <textarea aria-label="Caption text" value={q.text} onChange={(e) => up({ text: e.target.value }, "text")} rows={3} className="w-full rounded-xl border border-line bg-surface p-3 text-sm outline-none focus:border-brand-400" />
      <Button size="sm" variant="soft" className="w-full" onClick={style}>Change how all captions look</Button>
    </div>
  );
}

export function MoviePanel({ m, set, size, freeze, keys }: { m: Movie; set: SetMovie; size: () => void; freeze: () => void; keys: () => void }) {
  return (
    <div className="space-y-4">
      <div><p className="text-sm font-semibold">Your video</p><p className={cx(small, "tabular")}>{FILM_SIZES.find((s) => s[2] === m.w && s[3] === m.h)?.[1] ?? sizeName(m.w, m.h)}, {m.w} × {m.h} · {stamp(lengthOf(m), true)}</p></div>
      <p className={small}>Pick anything on the canvas or the timeline to change it here.</p>
      <Button size="sm" variant="soft" className="w-full" onClick={size}><Scaling className="size-4" /> Change shape</Button>
      <Button size="sm" variant="soft" className="w-full" onClick={freeze}><Camera className="size-4" /> Save this frame as a picture</Button>
      <Button size="sm" variant="soft" className="w-full" onClick={keys}><Keyboard className="size-4" /> Keyboard shortcuts</Button>
      <Section title="Behind everything" open={false}><PaintPick label="Colour" value={m.back} onChange={(back) => set((o) => ({ ...o, back }), "back")} /></Section>
    </div>
  );
}

/* ---------- captions ---------- */

type Asr = { text: string; chunks: { text: string; timestamp: [number, number | null] }[] };
/** Long sentences become a few short captions, timed by how many letters each has. */
export function toCues(chunks: Asr["chunks"], total: number, max = 38): Cue[] {
  const out: Cue[] = [];
  chunks.forEach((c, i) => {
    const t0 = c.timestamp[0] ?? 0, t1 = Math.min(total, c.timestamp[1] ?? chunks[i + 1]?.timestamp[0] ?? total), words = c.text.trim().split(/\s+/).filter(Boolean);
    if (!words.length || t1 - t0 < 0.05 || /^[\[(].*[\])]$/.test(c.text.trim())) return;
    // Sentences first, then each is shared out evenly so no word is left on its own.
    const lines = (words.join(" ").match(/[^.!?।]+[.!?।]*\s*/g) ?? [words.join(" ")]).flatMap((x) => {
      const ws = x.trim().split(/\s+/).filter(Boolean), n = Math.ceil(x.trim().length / max), aim = x.trim().length / n, got: string[] = [];
      for (const w of ws) got.length && (got.at(-1)!.length + w.length / 2 < aim || got.length === n) && got.at(-1)!.length + w.length < max * 1.25 ? (got[got.length - 1] += " " + w) : got.push(w);
      return got;
    });
    const all = lines.join("").length;
    let at = t0;
    for (const l of lines) { const n = ((t1 - t0) * l.length) / all; out.push({ id: uid(), t0: at, t1: at + n, text: l }); at += n; }
  });
  out.sort((a, b) => a.t0 - b.t0);
  for (let i = 1; i < out.length; i++) if (out[i].t0 < out[i - 1].t1) out[i - 1].t1 = Math.max(out[i - 1].t0 + 0.05, out[i].t0);
  return out;
}
const srtTime = (t: number) => { const ms = Math.round(t * 1000), p = (n: number, k = 2) => String(n).padStart(k, "0"); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; };
export const toSrt = (q: Cue[]) => q.map((c, i) => `${i + 1}\n${srtTime(c.t0)} --> ${srtTime(c.t1)}\n${c.text}\n`).join("\n");
export function fromSrt(s: string): Cue[] {
  const at = (x: string) => { const p = x.trim().replace(",", ".").split(":").map(Number); return p.reduce((n, v) => n * 60 + v, 0); };
  return s.replace(/\r/g, "").split(/\n\s*\n/).flatMap((b) => { const l = b.split("\n"), i = l.findIndex((x) => x.includes("-->")); if (i < 0) return []; const [a, z] = l[i].split("-->"), t0 = at(a), t1 = at(z.trim().split(/\s/)[0]), text = l.slice(i + 1).join("\n").replace(/<[^>]+>/g, "").trim(); return text && t1 > t0 ? [{ id: uid(), t0, t1, text }] : []; });
}
const LANGS = ["english", "hindi", "spanish", "french", "german", "portuguese", "arabic", "bengali", "tamil", "telugu", "marathi", "gujarati", "urdu", "punjabi", "chinese", "japanese", "korean", "russian", "indonesian", "italian"];

export function CaptionPanel({ m, set, job, seek, name }: { m: Movie; set: SetMovie; job: ReturnType<typeof useJob>; seek: (t: number) => void; name: string }) {
  const [lang, setLang] = useState("english");
  const caps = (p: Partial<Movie["caps"]>, tag?: string) => set((o) => ({ ...o, caps: { ...o.caps, ...p } }), tag && "caps" + tag);
  const auto = () => job.run(async (ctx) => {
    ctx.progress(0, "Listening to your video");
    const mix = await mixdown(m, ctx, "talk");
    if (!mix) throw new Error("There's no speech to listen to. Add a clip with sound, or record your voice first.");
    const audio = await audioToMono(encodeWav(mix), 16000);
    let top = 0;
    for (let i = 0; i < audio.length; i += 7) top = Math.max(top, Math.abs(audio[i]));
    if (top < 0.004) throw new Error("The sound is silent, so there's nothing to caption.");
    const r = await runAI<Asr>("asr", { audio, language: lang }, ctx, [audio.buffer]);
    const cues = toCues(r.chunks?.length ? r.chunks : [{ text: r.text, timestamp: [0, null] }], lengthOf(m), m.w < m.h ? 24 : 38);
    if (!cues.length) throw new Error("No clear speech was found.");
    set((o) => ({ ...o, cues, caps: { ...o.caps, show: true } }));
    toast.success(`${cues.length} captions added. Read them through, as names and accents can be misheard.`);
  });
  const add = () => { const t = m.cues.at(-1)?.t1 ?? 0; set((o) => ({ ...o, cues: [...o.cues, { id: uid(), t0: t, t1: t + 2, text: "New caption" }] })); seek(t + 0.1); };
  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Language spoken</Label>
        <Select value={lang} onChange={setLang}>{LANGS.map((l) => <option key={l} value={l}>{l[0].toUpperCase() + l.slice(1)}</option>)}</Select>
        <Button variant="primary" className="w-full" disabled={!!job.busy} onClick={() => void auto()}><AudioLines className="size-4" /> {m.cues.length ? "Write them again" : "Write captions for me"}</Button>
        <p className={small}>Runs on this device. The first time, it fetches a speech model of about 75 MB. Music tracks are ignored.</p>
        <div className="grid grid-cols-2 gap-2">
          <Button size="sm" variant="soft" onClick={add}><Plus className="size-4" /> Add one</Button>
          <FileButton size="sm" variant="soft" accept=".srt,.vtt" onFiles={(f) => void readText(f[0]).then((s) => { const cues = fromSrt(s); if (!cues.length) return void toast.error("No captions were found in that file."); set((o) => ({ ...o, cues })); })}><Upload className="size-4" /> Open SRT</FileButton>
        </div>
      </div>
      {!!m.cues.length && (
        <>
          <Section title="Style">
            <Toggle label="Show captions" checked={m.caps.show} onChange={(show) => caps({ show })} />
            <div className="grid grid-cols-2 gap-2">
              {CAPS.map((s) => (
                <button key={s.name} type="button" onClick={() => caps({ bg: undefined, ecol: undefined, eamt: undefined, caps: false, bold: false, ...s.c })} className="grid h-14 place-items-center overflow-hidden rounded-xl border border-line bg-[linear-gradient(135deg,#4c6b61,#1d2f2a)] px-1 transition-transform hover:-translate-y-0.5">
                  <span className="rounded px-1.5 py-0.5 text-[13px]" style={{ fontFamily: s.c.font, color: s.c.color, background: s.c.bg, fontWeight: s.c.bold ? 700 : 400, textTransform: s.c.caps ? "uppercase" : undefined, textShadow: s.c.effect === "outline" ? `0 0 2px ${s.c.ecol}, 0 0 2px ${s.c.ecol}, 0 1px 2px ${s.c.ecol}` : s.c.effect === "neon" ? `0 0 8px ${s.c.ecol}` : s.c.effect === "lift" ? "0 2px 5px rgb(0 0 0/.6)" : undefined }}>{s.name}</span>
                </button>
              ))}
            </div>
            <FontPick value={m.caps.font} onChange={(font) => caps({ font })} />
            <Range label="Size" value={Math.round(m.caps.size * 1000)} min={25} max={140} onChange={(v) => caps({ size: v / 1000 }, "size")} />
            <Range label="Height on screen" value={Math.round((1 - m.caps.y) * 100)} min={4} max={96} suffix="%" onChange={(v) => caps({ y: 1 - v / 100 }, "y")} />
            <Colors label="Letters" value={m.caps.color} onChange={(color) => caps({ color }, "color")} />
            <Colors label="Box behind" none value={m.caps.bg} onChange={(bg) => caps({ bg: bg === "none" ? undefined : bg }, "bg")} />
            <Label>Movement</Label>
            <Chips value={m.caps.pop} onChange={(pop) => caps({ pop })} options={[["none", "None"], ["pop", "Pop"], ["words", "Word by word"]]} />
          </Section>
          <Section title={`Words (${m.cues.length})`}>
            <ul className="space-y-1.5">
              {m.cues.map((q) => (
                <li key={q.id} data-cue className="rounded-xl border border-line bg-surface p-1.5">
                  <div className="flex items-center justify-between">
                    <button type="button" onClick={() => seek(Math.min(q.t0 + 0.25, (q.t0 + q.t1) / 2))} className="tabular rounded-md px-1.5 py-0.5 text-[11px] text-muted hover:text-fg">{stamp(q.t0, true)} – {stamp(q.t1, true)}</button>
                    <button type="button" aria-label="Delete this caption" onClick={() => set((o) => ({ ...o, cues: o.cues.filter((x) => x.id !== q.id) }))} className="grid size-7 place-items-center rounded-md text-muted hover:text-fg"><Trash2 className="size-3.5" /></button>
                  </div>
                  <textarea aria-label={`Caption at ${stamp(q.t0)}`} rows={Math.min(3, Math.ceil(q.text.length / 32) || 1)} value={q.text} onFocus={() => seek(Math.min(q.t0 + 0.25, (q.t0 + q.t1) / 2))} onChange={(e) => set((o) => ({ ...o, cues: o.cues.map((x) => (x.id === q.id ? { ...x, text: e.target.value } : x)) }), "cue" + q.id)} className="w-full resize-none rounded-lg bg-transparent px-1.5 py-0.5 text-sm outline-none focus:bg-[var(--card)]" />
                </li>
              ))}
            </ul>
            <div className="grid grid-cols-2 gap-2">
              <Button size="sm" variant="soft" onClick={() => saveBlob(new Blob([toSrt(m.cues)], { type: "application/x-subrip" }), `${name || "captions"}.srt`)}>Save SRT</Button>
              <Button size="sm" variant="soft" onClick={() => set((o) => ({ ...o, cues: [] }))}>Remove all</Button>
            </div>
          </Section>
        </>
      )}
    </div>
  );
}
