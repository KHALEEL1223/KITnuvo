"use client";

import { motion, Reorder } from "motion/react";
import { ArrowDown, ArrowUp, Check, Copy, Download, FileUp, FlipHorizontal2, GripVertical, Maximize, Mic, Pause, Play, Plus, RotateCcw, Search, Square, Trash2, Volume2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "@/lib/toast";
import { Status, saveBlob as save, useJob } from "@/components/editor";
import { Button, Input, Label, Range, Segmented, Select, Toggle, cx, inputCls } from "@/components/ui";
import { runAI } from "@/lib/ai";
import { audioToMono } from "@/lib/helpers";
import { dur, ease } from "@/lib/motion";
import type { RunContext } from "@/lib/types";
import { ACCENT, PREVIEW, RATE, VOICE, VOICES, join, level, saveSpeech, silence, speak, toBuffer, toSrt, wordTimes, type Mark, type Voice } from "@/lib/voice";
import { docText } from "@/tools/gen/voice";
import { Big, Panel, Split, uid, usePersist } from "./kit";

/* ---------- shared player ---------- */

let ac: AudioContext | null = null;
const audioCtx = () => (ac ??= new AudioContext());

/** Plays PCM pieces back to back while they are still being made. */
function usePlayer() {
  const nodes = useRef<AudioBufferSourceNode[]>([]);
  const t0 = useRef(0);
  const end = useRef(0);
  const [playing, setPlaying] = useState(false);
  const stop = useCallback(() => {
    nodes.current.forEach((n) => ((n.onended = null), n.stop()));
    nodes.current = [];
    end.current = 0;
    setPlaying(false);
  }, []);
  const push = useCallback((pcm: Float32Array, offset = 0) => {
    const c = audioCtx();
    void c.resume();
    const n = c.createBufferSource();
    n.buffer = toBuffer(pcm);
    n.connect(c.destination);
    const at = Math.max(c.currentTime + 0.06, end.current);
    if (!nodes.current.length) t0.current = at - offset;
    n.start(at, offset);
    end.current = at + pcm.length / RATE - offset;
    nodes.current.push(n);
    n.onended = () => {
      nodes.current = nodes.current.filter((x) => x !== n);
      if (!nodes.current.length) setPlaying(false);
    };
    setPlaying(true);
    return at - t0.current; // when this piece is heard, in player time
  }, []);
  useEffect(() => stop, [stop]);
  /** Seconds since the first piece began. */
  const time = useCallback(() => audioCtx().currentTime - t0.current, []);
  return { playing, push, stop, time };
}

const TINT: Record<Voice["lang"], string> = { a: "#2f9e6b", b: "#3d7fb8", h: "#e07a1f", e: "#c8483f", i: "#8a6d1f" };

function Face({ v, size = 40 }: { v: Voice; size?: number }) {
  // A small waveform portrait, different for every voice.
  const seed = [...v.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  return (
    <span className="grid shrink-0 place-items-center rounded-full" style={{ width: size, height: size, background: `color-mix(in oklab, ${TINT[v.lang]} ${v.sex === "f" ? 88 : 68}%, ${v.sex === "f" ? "white" : "black"})` }}>
      <svg viewBox="0 0 24 24" width={size * 0.62} height={size * 0.62} aria-hidden>
        {[4, 8, 12, 16, 20].map((x, i) => {
          const h = 4 + ((seed >> (i * 4)) & 15) * 0.85;
          return <rect key={x} x={x - 1.1} width={2.2} rx={1.1} y={12 - h / 2} height={h} fill="#fff" />;
        })}
      </svg>
    </span>
  );
}

/* ---------- Voice Studio ---------- */

type Line = { id: string; voice: string; text: string; speed: number; gap: number };
const START: Line[] = [
  { id: "a", voice: "af_heart", text: "Every great video starts with a clear voice. So let's find yours.", speed: 1.05, gap: 0.4 },
  { id: "b", voice: "am_michael", text: "Give each line its own speaker, change the speed, and move lines around until it sounds right.", speed: 1.05, gap: 0.4 },
];

export function VoiceStudio() {
  const [lines, setLines] = usePersist<Line[]>("voice-studio", START);
  const [pick, setPick] = useState<string>("a");
  const [q, setQ] = useState("");
  const [lang, setLang] = useState<"all" | Voice["lang"]>("all");
  const [sex, setSex] = useState<"all" | "f" | "m">("all");
  const [fmt, setFmt] = useState("mp3");
  const [at, setAt] = useState<string | null>(null);
  const cache = useRef(new Map<string, { pcm: Float32Array; marks: Mark[] }>());
  const job = useJob();
  const play = usePlayer();
  const cur = lines.find((l) => l.id === pick) ?? lines[0];
  const set = (id: string, p: Partial<Line>) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, ...p } : l)));

  const make = async (l: Line, ctx: RunContext) => {
    const key = `${l.voice}|${l.speed}|${l.text}`;
    const hit = cache.current.get(key);
    if (hit) return hit;
    const s = await speak(l.text, { voice: l.voice, speed: l.speed }, ctx);
    const r = { pcm: level(s.pcm), marks: s.marks };
    cache.current.set(key, r);
    return r;
  };
  const playLines = (ls: Line[]) =>
    job.run(async (ctx) => {
      play.stop();
      for (const l of ls.filter((x) => x.text.trim())) {
        const r = await make(l, ctx);
        if (ctx.signal.aborted) return;
        setAt(l.id);
        play.push(join([r.pcm, silence(l.gap)]));
      }
    });
  const preview = (v: Voice) =>
    job.run(async (ctx) => {
      play.stop();
      const r = await make({ id: "", voice: v.id, speed: 1.05, gap: 0, text: PREVIEW[v.lang] }, ctx);
      if (!ctx.signal.aborted) play.push(r.pcm);
    });
  const exportAll = () =>
    job.run(async (ctx) => {
      const ok = lines.filter((l) => l.text.trim());
      if (!ok.length) throw new Error("Write a line first.");
      const parts: Float32Array[] = [];
      const marks: Mark[] = [];
      let t = 0;
      for (const [i, l] of ok.entries()) {
        const r = await make(l, { ...ctx, progress: (p, s) => ctx.progress((i + p) / ok.length, s) });
        marks.push(...r.marks.map((m) => ({ ...m, start: m.start + t, end: m.end + t })));
        parts.push(r.pcm, silence(l.gap));
        t += r.pcm.length / RATE + l.gap;
      }
      if (fmt === "srt") return save(new Blob([toSrt(marks)], { type: "text/plain" }), "voice-studio.srt");
      const f = await saveSpeech(join(parts), "voice-studio", fmt, ctx);
      save(f.blob, f.name);
      toast.success("Saved your audio");
    });
  const stop = () => (job.cancel(), play.stop(), setAt(null));
  useEffect(() => {
    if (!play.playing && !job.busy) setAt(null);
  }, [play.playing, job.busy]);

  const shown = VOICES.filter((v) => (lang === "all" || v.lang === lang) && (sex === "all" || v.sex === sex) && `${v.name} ${v.tone} ${ACCENT[v.lang]}`.toLowerCase().includes(q.toLowerCase()));
  const words = lines.reduce((a, l) => a + (l.text.match(/\S+/g)?.length ?? 0), 0);
  const secs = lines.reduce((a, l) => a + (l.text.match(/\S+/g)?.length ?? 0) / (2.75 * l.speed) + l.gap, 0);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-3">
        <div className="glass sticky top-2 z-10 flex flex-wrap items-center gap-2 rounded-2xl p-2.5">
          <Button variant="primary" onClick={() => (play.playing || job.busy ? stop() : playLines(lines))}>
            {play.playing || job.busy ? <Square className="size-4 fill-current" /> : <Play className="size-4 fill-current" />}
            {play.playing || job.busy ? "Stop" : "Play all"}
          </Button>
          <span className="tabular px-1 text-xs text-muted">
            {words} words · about {Math.floor(secs / 60)}:{String(Math.round(secs % 60)).padStart(2, "0")}
          </span>
          <span className="flex-1" />
          <Select value={fmt} onChange={setFmt} className="w-32">
            <option value="mp3">MP3</option>
            <option value="wav">WAV</option>
            <option value="m4a">M4A</option>
            <option value="srt">Subtitles</option>
          </Select>
          <Button variant="soft" onClick={exportAll} disabled={!!job.busy}>
            <Download className="size-4" /> Export
          </Button>
        </div>
        <Status s={job.busy} onCancel={stop} />
        <Reorder.Group axis="y" values={lines} onReorder={setLines} className="space-y-2.5">
          {lines.map((l) => {
            const v = VOICE[l.voice];
            const on = l.id === cur?.id;
            return (
              <Reorder.Item key={l.id} value={l} onPointerDownCapture={() => setPick(l.id)} className={cx("glass rounded-2xl p-3 transition-shadow", on && "ring-2 ring-brand-400/60", at === l.id && play.playing && "ring-2 ring-[var(--hue,var(--color-brand-500))]")}>
                <div className="flex items-center gap-2.5">
                  <GripVertical className="size-4 shrink-0 cursor-grab text-muted" />
                  <Face v={v} size={34} />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{v.name}</div>
                    <div className="truncate text-xs text-muted">
                      {ACCENT[v.lang]}, {v.tone}
                    </div>
                  </div>
                  <Button size="sm" onClick={() => playLines([l])} aria-label={`Play ${v.name}'s line`}>
                    <Play className="size-4 fill-current" />
                  </Button>
                  <Button size="sm" onClick={() => setLines((ls) => ls.flatMap((x) => (x.id === l.id ? [x, { ...x, id: uid() }] : [x])))} aria-label="Duplicate line">
                    <Copy className="size-4" />
                  </Button>
                  <Button
                    size="sm"
                    aria-label="Delete line"
                    disabled={lines.length < 2}
                    onClick={() => {
                      const before = lines;
                      setLines(lines.filter((x) => x.id !== l.id));
                      toast("Line removed", { action: { label: "Undo", onClick: () => setLines(before) } });
                    }}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </div>
                <textarea aria-label={`What ${v.name} says`} value={l.text} rows={Math.min(8, Math.max(2, Math.ceil(l.text.length / 78)))} onChange={(e) => set(l.id, { text: e.target.value })} placeholder="What should this voice say?" className={cx(inputCls, "mt-2.5 h-auto resize-y py-2 text-[15px] leading-relaxed")} />
                {on && (
                  <div className="mt-2.5 grid grid-cols-[minmax(0,1fr)] gap-4 sm:grid-cols-2">
                    <Range label="Speed" value={l.speed} min={0.6} max={1.8} step={0.05} suffix="×" onChange={(x) => set(l.id, { speed: x })} />
                    <Range label="Pause after" value={l.gap} min={0} max={4} step={0.1} suffix="s" onChange={(x) => set(l.id, { gap: x })} />
                  </div>
                )}
              </Reorder.Item>
            );
          })}
        </Reorder.Group>
        <Button
          variant="soft"
          className="w-full border-dashed"
          onClick={() => {
            const id = uid();
            setLines([...lines, { id, voice: cur?.voice ?? "af_heart", text: "", speed: cur?.speed ?? 1.05, gap: 0.4 }]);
            setPick(id);
          }}
        >
          <Plus className="size-4" /> Add a line
        </Button>
      </div>

      <div className="glass self-start rounded-3xl p-4 lg:sticky lg:top-2">
        <div className="mb-3 flex items-baseline justify-between">
          <h3 className="font-display text-base font-semibold">Voices</h3>
          <span className="text-xs text-muted">{shown.length} to choose from</span>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="deep, whisper, news…" aria-label="Search voices" className="pl-9" />
        </div>
        <div className="mt-2 flex gap-2">
          <Select value={lang} onChange={(x) => setLang(x as typeof lang)} className="flex-1">
            <option value="all">All accents</option>
            {Object.entries(ACCENT).map(([k, n]) => (
              <option key={k} value={k}>
                {n}
              </option>
            ))}
          </Select>
          <Segmented value={sex} onChange={setSex} options={[{ value: "all", label: "All" }, { value: "f", label: "Women" }, { value: "m", label: "Men" }]} />
        </div>
        <div className="mt-3 max-h-[60vh] space-y-1 overflow-y-auto pr-1">
          {shown.map((v) => (
            <div key={v.id} className={cx("flex items-center gap-2.5 rounded-xl p-1.5 transition-colors", cur?.voice === v.id ? "bg-brand-500/15" : "hover:bg-surface")}>
              <button onClick={() => cur && set(cur.id, { voice: v.id })} className="flex min-w-0 flex-1 items-center gap-2.5 text-left">
                <Face v={v} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{v.name}</span>
                  <span className="block truncate text-xs text-muted">
                    {ACCENT[v.lang]}, {v.tone}
                  </span>
                </span>
                {cur?.voice === v.id && <Check className="size-4 shrink-0 text-brand-500" />}
              </button>
              <Button size="sm" onClick={() => preview(v)} aria-label={`Hear ${v.name}`}>
                <Volume2 className="size-4" />
              </Button>
            </div>
          ))}
          {!shown.length && <p className="py-8 text-center text-sm text-muted">No voice matches that.</p>}
        </div>
      </div>
    </div>
  );
}

/* ---------- Read Aloud ---------- */

export function ReadAloud() {
  const [src, setSrc] = usePersist("read-aloud", "Reading along while you listen helps the words stick. Press play, and each word will light up as it is spoken.\n\nYou can click any sentence to start from there. Try pasting a chapter from your textbook, or open a PDF.");
  const [voice, setVoice] = usePersist("read-aloud-voice", "af_heart");
  const [speed, setSpeed] = usePersist("read-aloud-speed", 1.05);
  const [size, setSize] = usePersist("read-aloud-size", 20);
  const [edit, setEdit] = useState(false);
  const [word, setWord] = useState<{ at: number; len: number } | null>(null);
  const marks = useRef<Mark[]>([]);
  const base = useRef(0);
  const job = useJob();
  const play = usePlayer();
  const fileRef = useRef<HTMLInputElement>(null);
  const live = useRef<HTMLSpanElement>(null);

  const start = (from = 0) => {
    play.stop();
    marks.current = [];
    base.current = from;
    void job.run((ctx) =>
      speak(src.slice(from), { voice, speed, onChunk: (pcm, m) => {
        if (ctx.signal.aborted) return;
        const len = m.end - m.start;
        const at = play.push(pcm) + pcm.length / RATE - len;
        marks.current.push({ ...m, start: at, end: at + len });
      } }, ctx),
    );
  };
  const stop = () => (job.cancel(), play.stop(), setWord(null));

  useEffect(() => {
    if (!play.playing) return void (!job.busy && setWord(null));
    let raf = 0;
    const tick = () => {
      const t = play.time();
      const w = wordTimes(src.slice(base.current), marks.current).findLast((x) => x.start <= t);
      if (w) setWord((o) => (o?.at === base.current + w.at ? o : { at: base.current + w.at, len: w.len }));
      raf = window.setTimeout(tick, 50);
    };
    tick();
    return () => clearTimeout(raf);
  }, [play.playing, play, src, job.busy]);
  useEffect(() => {
    void live.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [word]);

  const sentences = useMemo(() => [...src.matchAll(/[^.!?…।\n]*[.!?…।]*["'”’)]*\s*/g)].filter((m) => m[0]).map((m) => ({ at: m.index, t: m[0] })), [src]);
  const on = play.playing || !!job.busy;
  return (
    <div className="space-y-3">
      <div className="glass flex flex-wrap items-center gap-2 rounded-2xl p-2.5">
        <Button variant="primary" onClick={() => (on ? stop() : (setEdit(false), start()))}>
          {on ? <Square className="size-4 fill-current" /> : <Play className="size-4 fill-current" />} {on ? "Stop" : "Read it to me"}
        </Button>
        <Select value={voice} onChange={setVoice} className="w-52">
          {VOICES.map((v) => (
            <option key={v.id} value={v.id}>
              {v.name}, {ACCENT[v.lang]}
            </option>
          ))}
        </Select>
        <Select value={String(speed)} onChange={(v) => setSpeed(+v)} className="w-24">
          {[0.7, 0.85, 1, 1.05, 1.2, 1.4, 1.6].map((x) => (
            <option key={x} value={x}>
              {x}×
            </option>
          ))}
        </Select>
        <span className="flex-1" />
        <Button size="sm" variant="soft" onClick={() => setSize(Math.max(14, size - 2))} aria-label="Smaller text">
          A−
        </Button>
        <Button size="sm" variant="soft" onClick={() => setSize(Math.min(40, size + 2))} aria-label="Bigger text">
          A+
        </Button>
        <Button size="sm" variant="soft" onClick={() => fileRef.current?.click()}>
          <FileUp className="size-4" /> Open file
        </Button>
        <Button size="sm" variant="soft" onClick={() => (stop(), setEdit(!edit))}>
          {edit ? "Done" : "Edit text"}
        </Button>
        <input
          ref={fileRef}
          type="file"
          hidden
          accept=".pdf,.txt,.md"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            stop();
            try {
              setSrc(await docText({ kind: "file", blob: f, name: f.name }));
            } catch (x) {
              toast.error((x as Error).message);
            }
          }}
        />
      </div>
      <Status s={play.playing ? null : job.busy} onCancel={stop} />
      {edit ? (
        <textarea autoFocus value={src} onChange={(e) => setSrc(e.target.value)} aria-label="Text to read" className={cx(inputCls, "h-[58vh] p-6 text-base leading-relaxed")} />
      ) : (
        <div className="glass max-h-[64vh] overflow-y-auto whitespace-pre-wrap rounded-3xl p-6 leading-[1.75] sm:p-10" style={{ fontSize: size }}>
          <div className="mx-auto max-w-[68ch]">
            {sentences.map((s) => {
              const hit = word && word.at >= s.at && word.at < s.at + s.t.length;
              const k = hit ? word.at - s.at : 0;
              return (
                <span key={s.at} onClick={() => start(s.at)} className={cx("cursor-pointer rounded-md transition-colors", hit ? "bg-brand-500/12" : "hover:bg-surface")}>
                  {hit ? (
                    <>
                      {s.t.slice(0, k)}
                      <span ref={live} className="rounded-md bg-brand-500 px-0.5 text-white">
                        {s.t.slice(k, k + word.len)}
                      </span>
                      {s.t.slice(k + word.len)}
                    </>
                  ) : (
                    s.t
                  )}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- Pronunciation ---------- */

const HARD = ["entrepreneur", "schedule", "Worcestershire", "epitome", "rendezvous", "algorithm", "quinoa", "colonel", "comfortable", "pronunciation", "genre", "mischievous"];

export function Pronounce() {
  const [w, setW] = useState("entrepreneur");
  const [ipa, setIpa] = useState<Record<string, string>>({});
  const job = useJob();
  const play = usePlayer();
  const say = (word: string, voice: string, speed: number) =>
    job.run(async (ctx) => {
      if (!word.trim()) throw new Error("Type a word first.");
      play.stop();
      const r = await speak(word, { voice, speed }, ctx);
      setIpa((x) => ({ ...x, [`${word}|${voice[0]}`]: r.phonemes.join(" ") }));
      if (!ctx.signal.aborted) play.push(level(r.pcm));
    });
  const row = (title: string, f: string, m: string) => {
    const p = ipa[`${w}|${f[0]}`];
    return (
      <Panel title={title}>
        <div className="mb-4 min-h-10 font-serif text-3xl text-brand-600 dark:text-brand-300">{p ? `/${p.trim()}/` : <span className="font-sans text-sm text-muted">Press play to see its phonetic spelling</span>}</div>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" onClick={() => say(w, f, 1)}>
            <Volume2 className="size-4" /> {VOICE[f].name}
          </Button>
          <Button variant="soft" onClick={() => say(w, m, 1)}>
            <Volume2 className="size-4" /> {VOICE[m].name}
          </Button>
          <Button variant="soft" onClick={() => say(w, f, 0.6)}>
            Slowly
          </Button>
        </div>
      </Panel>
    );
  };
  return (
    <div className="space-y-4">
      <Input value={w} onChange={(e) => setW(e.target.value)} onKeyDown={(e) => e.key === "Enter" && say(w, "af_heart", 1)} aria-label="Word or phrase" placeholder="Type a word or short phrase" className="h-16 px-5" style={{ fontSize: 26 }} />
      <div className="flex flex-wrap gap-2">
        {HARD.map((x) => (
          <Button key={x} size="sm" variant="soft" onClick={() => (setW(x), say(x, "af_heart", 1))}>
            {x}
          </Button>
        ))}
      </div>
      <Status s={job.busy} onCancel={job.cancel} />
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-2">
        {row("American English", "af_heart", "am_michael")}
        {row("British English", "bf_emma", "bm_george")}
      </div>
    </div>
  );
}

/* ---------- Dictation test ---------- */

const norm = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}' ]/gu, "").replace(/\s+/g, " ").trim();

export function Dictation() {
  const [list, setList] = usePersist("dictation", "necessary\nembarrass\nrhythm\naccommodate\nThe museum opens on Wednesday.");
  const [voice, setVoice] = useState("bf_emma");
  const [speed, setSpeed] = useState(0.9);
  const [order, setOrder] = useState<string[] | null>(null);
  const [i, setI] = useState(0);
  const [ans, setAns] = useState("");
  const [res, setRes] = useState<{ q: string; a: string; ok: boolean }[]>([]);
  const job = useJob();
  const play = usePlayer();
  const say = (t: string, s = speed) =>
    job.run(async (ctx) => {
      play.stop();
      const r = await speak(t, { voice, speed: s }, ctx);
      if (!ctx.signal.aborted) play.push(level(r.pcm));
    });
  const begin = (words?: string[]) => {
    const w = words ?? list.split("\n").map((x) => x.trim()).filter(Boolean).map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]);
    if (!w.length) return toast.error("Add a few words first.");
    setOrder(w);
    setI(0);
    setRes([]);
    setAns("");
    void say(w[0]);
  };
  const next = () => {
    if (!order) return;
    setRes([...res, { q: order[i], a: ans, ok: norm(ans) === norm(order[i]) }]);
    setAns("");
    setI(i + 1);
    if (order[i + 1]) void say(order[i + 1]);
  };
  if (!order)
    return (
      <Split
        left={
          <>
            <label className="block">
              <Label>Voice</Label>
              <Select value={voice} onChange={setVoice}>
                {VOICES.filter((v) => "ab".includes(v.lang)).map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}, {ACCENT[v.lang]}
                  </option>
                ))}
              </Select>
            </label>
            <Range label="Speed" value={speed} min={0.6} max={1.3} step={0.05} suffix="×" onChange={setSpeed} />
            <Button variant="primary" size="lg" className="w-full" onClick={() => begin()}>
              <Play className="size-4 fill-current" /> Start the test
            </Button>
          </>
        }
        right={
          <Panel title="Words or sentences, one per line">
            <textarea aria-label="Word list" value={list} onChange={(e) => setList(e.target.value)} className={cx(inputCls, "h-72 p-4 text-base leading-relaxed")} />
          </Panel>
        }
      />
    );
  const done = i >= order.length;
  const good = res.filter((r) => r.ok).length;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="h-2 overflow-hidden rounded-full bg-[var(--line)]">
        <motion.div className="h-full rounded-full bg-brand-500" animate={{ width: `${(i / order.length) * 100}%` }} transition={{ duration: dur.slow, ease }} />
      </div>
      {!done ? (
        <Panel title={`Word ${i + 1} of ${order.length}`} action={<Button size="sm" onClick={() => setOrder(null)}>Stop test</Button>}>
          <div className="mb-4 flex gap-2">
            <Button variant="soft" onClick={() => say(order[i])}>
              <Volume2 className="size-4" /> Again
            </Button>
            <Button variant="soft" onClick={() => say(order[i], 0.6)}>
              Slowly
            </Button>
          </div>
          <form onSubmit={(e) => (e.preventDefault(), next())} className="flex gap-2">
            <Input autoFocus autoComplete="off" autoCorrect="off" spellCheck={false} value={ans} onChange={(e) => setAns(e.target.value)} placeholder="Type what you hear" aria-label="Your answer" className="h-12" style={{ fontSize: 18 }} />
            <Button variant="primary" className="h-12">
              Next
            </Button>
          </form>
          <div className="mt-3">
            <Status s={job.busy} />
          </div>
        </Panel>
      ) : (
        <Panel title={good === order.length ? "Perfect score!" : `${good} of ${order.length} correct`} action={<Button size="sm" variant="soft" onClick={() => setOrder(null)}>Edit list</Button>}>
          <ul className="divide-y divide-[var(--line)]">
            {res.map((r, k) => (
              <li key={k} className="flex items-center gap-3 py-2.5">
                {r.ok ? <Check className="size-5 shrink-0 text-[var(--ok)]" /> : <X className="size-5 shrink-0 text-[var(--bad)]" />}
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{r.q}</span>
                  {!r.ok && <span className="block text-sm text-[var(--bad)]">You wrote: {r.a || "nothing"}</span>}
                </span>
                <Button size="sm" onClick={() => say(r.q)} aria-label={`Hear ${r.q}`}>
                  <Volume2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
          <div className="mt-4 flex gap-2">
            <Button variant="primary" onClick={() => begin()}>
              <RotateCcw className="size-4" /> Try again
            </Button>
            {good < order.length && (
              <Button variant="soft" onClick={() => begin(res.filter((r) => !r.ok).map((r) => r.q))}>
                Practise only the mistakes
              </Button>
            )}
          </div>
        </Panel>
      )}
    </div>
  );
}

/* ---------- Teleprompter ---------- */

export function Teleprompter() {
  const [src, setSrc] = usePersist("teleprompter", "Hello, and welcome!\n\nThis is your teleprompter. Paste your script here, press play, and read as the words roll up.\n\nPress the space bar to pause. Use the up and down arrow keys to change the speed.\n\nLook at the camera, breathe, and smile. You've got this.");
  const [wpm, setWpm] = usePersist("teleprompter-wpm", 130);
  const [size, setSize] = usePersist("teleprompter-size", 54);
  const [mirror, setMirror] = useState(false);
  const [on, setOn] = useState(false);
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const words = src.match(/\S+/g)?.length ?? 0;

  useEffect(() => {
    if (!on || !open) return;
    if (count > 0) {
      const t = setTimeout(() => setCount(count - 1), 1000);
      return () => clearTimeout(t);
    }
    let raf = 0, last = performance.now(), y = box.current!.scrollTop;
    const step = (now: number) => {
      const b = box.current;
      if (!b || !inner.current) return;
      if (Math.abs(b.scrollTop - y) > 4) y = b.scrollTop; // moved by hand
      y += ((inner.current.offsetHeight / Math.max(1, words)) * wpm * (now - last)) / 60000;
      last = now;
      b.scrollTop = y;
      if (y >= b.scrollHeight - b.clientHeight) return setOn(false);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [on, open, count, wpm, words]);

  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => {
      if ([" ", "PageDown", "PageUp"].includes(e.key)) (e.preventDefault(), setOn((x) => !x));
      else if (e.key === "ArrowUp") (e.preventDefault(), setWpm((x) => Math.min(320, x + 5)));
      else if (e.key === "ArrowDown") (e.preventDefault(), setWpm((x) => Math.max(40, x - 5)));
      else if (e.key === "Escape") close();
    };
    addEventListener("keydown", k);
    return () => removeEventListener("keydown", k);
  });
  const close = () => {
    setOpen(false);
    setOn(false);
    if (document.fullscreenElement) void document.exitFullscreen();
  };
  const go = () => {
    setOpen(true);
    setCount(3);
    setOn(true);
    requestAnimationFrame(() => (box.current!.scrollTop = 0));
  };
  return (
    <>
      <Split
        left={
          <>
            <Range label="Reading speed" value={wpm} min={40} max={320} step={5} suffix=" words/min" onChange={setWpm} />
            <Range label="Text size" value={size} min={24} max={120} step={2} suffix="px" onChange={setSize} />
            <Toggle label="Mirror the text" hint="For a glass teleprompter" checked={mirror} onChange={setMirror} />
            <Big label="Talk length" value={`${Math.floor(words / wpm)}:${String(Math.round(((words / wpm) % 1) * 60) % 60).padStart(2, "0")}`} sub={`${words} words`} />
            <Button variant="primary" size="lg" className="w-full" onClick={go}>
              <Play className="size-4 fill-current" /> Start
            </Button>
          </>
        }
        right={
          <Panel title="Your script">
            <textarea aria-label="Script" value={src} onChange={(e) => setSrc(e.target.value)} className={cx(inputCls, "h-[52vh] p-5 text-lg leading-relaxed")} />
          </Panel>
        }
      />
      {open && createPortal(
        <div ref={wrap} className="fixed inset-0 z-[90] bg-black text-white">
          <div className="pointer-events-none absolute inset-x-0 top-[38%] z-10 flex justify-between px-3 text-2xl text-brand-300">
            <span>▶</span>
            <span>◀</span>
          </div>
          {count > 0 && <div className="absolute inset-0 z-20 grid place-items-center bg-black/70 font-display text-[140px] font-bold">{count}</div>}
          <div ref={box} className="h-full overflow-y-auto px-[8vw] [scrollbar-width:none]" style={{ transform: mirror ? "scaleX(-1)" : undefined }}>
            <div className="h-[38vh]" />
            <div ref={inner} className="mx-auto max-w-5xl whitespace-pre-wrap font-semibold leading-[1.4]" style={{ fontSize: `min(${size}px, 11vw)` }}>
              {src}
            </div>
            <div className="h-[64vh]" />
          </div>
          <div className="absolute inset-x-0 bottom-0 z-30 flex flex-wrap items-center justify-center gap-2 bg-gradient-to-t from-black via-black/80 to-transparent p-4">
            <Button variant="primary" onClick={() => setOn(!on)}>
              {on ? <Pause className="size-4 fill-current" /> : <Play className="size-4 fill-current" />} {on ? "Pause" : "Play"}
            </Button>
            <button className="grid size-10 place-items-center rounded-xl bg-white/15" onClick={() => setWpm(Math.max(40, wpm - 5))} aria-label="Slower">
              <ArrowDown className="size-4" />
            </button>
            <span className="tabular w-28 text-center text-sm">{wpm} words/min</span>
            <button className="grid size-10 place-items-center rounded-xl bg-white/15" onClick={() => setWpm(Math.min(320, wpm + 5))} aria-label="Faster">
              <ArrowUp className="size-4" />
            </button>
            <button className="grid size-10 place-items-center rounded-xl bg-white/15" onClick={() => setMirror(!mirror)} aria-label="Mirror">
              <FlipHorizontal2 className="size-4" />
            </button>
            <button className="grid size-10 place-items-center rounded-xl bg-white/15" onClick={() => (document.fullscreenElement ? document.exitFullscreen() : wrap.current?.requestFullscreen())} aria-label="Full screen">
              <Maximize className="size-4" />
            </button>
            <button className="grid size-10 place-items-center rounded-xl bg-white/15" onClick={close} aria-label="Close">
              <X className="size-4" />
            </button>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

/* ---------- microphone ---------- */

function useMic(onDone: (b: Blob) => void) {
  const [rec, setRec] = useState<MediaRecorder | null>(null);
  const [secs, setSecs] = useState(0);
  const [vol, setVol] = useState(0);
  const cb = useRef(onDone);
  cb.current = onDone;
  useEffect(() => {
    if (!rec) return;
    const c = audioCtx();
    const src = c.createMediaStreamSource(rec.stream);
    const an = c.createAnalyser();
    src.connect(an);
    const d = new Float32Array(an.fftSize);
    const t0 = Date.now();
    const t = setInterval(() => {
      an.getFloatTimeDomainData(d);
      setVol(Math.min(1, Math.sqrt(d.reduce((a, x) => a + x * x, 0) / d.length) * 6));
      setSecs((Date.now() - t0) / 1000);
    }, 80);
    return () => {
      clearInterval(t);
      src.disconnect();
      if (rec.state !== "inactive") rec.stop();
      rec.stream.getTracks().forEach((x) => x.stop());
    };
  }, [rec]);
  const start = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { noiseSuppression: true, echoCancellation: true } });
      const r = new MediaRecorder(stream);
      const parts: Blob[] = [];
      r.ondataavailable = (e) => parts.push(e.data);
      r.onstop = () => {
        setRec(null);
        cb.current(new Blob(parts, { type: r.mimeType }));
      };
      r.start();
      setSecs(0);
      setRec(r);
    } catch {
      toast.error("Microphone access is blocked. Allow it in your browser's address bar.");
    }
  };
  return { on: !!rec, secs, vol, start, stop: () => rec?.stop() };
}

function MicButton({ mic, disabled }: { mic: ReturnType<typeof useMic>; disabled?: boolean }) {
  return (
    <div className="flex flex-col items-center gap-3 py-3">
      <button disabled={disabled} onClick={mic.on ? mic.stop : mic.start} aria-label={mic.on ? "Stop recording" : "Start recording"} className={cx("relative grid size-24 place-items-center rounded-full text-white transition-colors disabled:opacity-50", mic.on ? "bg-[var(--bad)]" : "bg-brand-500 hover:bg-brand-600")} style={{ boxShadow: mic.on ? `0 0 0 ${6 + mic.vol * 26}px color-mix(in oklab, var(--bad) 22%, transparent)` : undefined }}>
        {mic.on ? <Square className="size-8 fill-current" /> : <Mic className="size-9" />}
      </button>
      <span className="tabular text-sm text-muted">{mic.on ? `${Math.floor(mic.secs / 60)}:${String(Math.floor(mic.secs % 60)).padStart(2, "0")} · tap to finish` : "Tap to talk"}</span>
    </div>
  );
}

const LANGS = [["english", "English"], ["hindi", "Hindi"], ["tamil", "Tamil"], ["telugu", "Telugu"], ["urdu", "Urdu"], ["malayalam", "Malayalam"], ["kannada", "Kannada"], ["bengali", "Bengali"], ["auto", "Detect language"]];
type Asr = { text: string; chunks: { text: string; timestamp: [number, number | null] }[] };

export function DictationPad() {
  const [note, setNote] = usePersist("dictation-pad", "");
  const [lang, setLang] = usePersist("dictation-lang", "english");
  const [tidy, setTidy] = useState(true);
  const job = useJob();
  const mic = useMic((b) =>
    job.run(async (ctx) => {
      ctx.progress(0, "Writing it down");
      const audio = await audioToMono(b, 16000);
      const r = await runAI<Asr>("asr", { audio, language: lang }, ctx, [audio.buffer]);
      let t = (r.text ?? r.chunks.map((c) => c.text).join("")).trim();
      if (!t || /^[[(].*[\])]$/.test(t)) throw new Error("No speech was heard. Move closer to the microphone and try again.");
      if (tidy) t = t.replace(/\s*\bnew (?:line|paragraph)\b[.,]?\s*/gi, "\n").replace(/\b(?:um+|uh+|erm)\b[,.]?\s*/gi, "").replace(/(^|[.!?]\s+)(\p{Ll})/gu, (_, a, c) => a + c.toUpperCase());
      setNote((n) => (n ? n.replace(/\s*$/, " ") : "") + t);
    }),
  );
  return (
    <Split
      left={
        <>
          <MicButton mic={mic} disabled={!!job.busy} />
          <label className="block">
            <Label>Language</Label>
            <Select value={lang} onChange={setLang}>
              {LANGS.map(([v, n]) => (
                <option key={v} value={v}>
                  {n}
                </option>
              ))}
            </Select>
          </label>
          <Toggle label="Tidy up" hint="Drops “um”, fixes capitals. Say “new line” to break." checked={tidy} onChange={setTidy} />
          <Status s={job.busy} onCancel={job.cancel} />
        </>
      }
      right={
        <Panel title="Your note" action={<span className="text-xs text-muted">{note.match(/\S+/g)?.length ?? 0} words</span>}>
          <textarea aria-label="Your note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Tap the microphone and start talking. Each take is added to the end." className={cx(inputCls, "h-[46vh] p-5 text-base leading-relaxed")} />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="primary" disabled={!note} onClick={() => (navigator.clipboard.writeText(note), toast.success("Copied to clipboard"))}>
              <Copy className="size-4" /> Copy
            </Button>
            <Button variant="soft" disabled={!note} onClick={() => save(new Blob([note], { type: "text/plain" }), "note.txt")}>
              <Download className="size-4" /> Save
            </Button>
            <Button
              disabled={!note}
              onClick={() => {
                const b = note;
                setNote("");
                toast("Note cleared", { action: { label: "Undo", onClick: () => setNote(b) } });
              }}
            >
              <Trash2 className="size-4" /> Clear
            </Button>
          </div>
        </Panel>
      }
    />
  );
}

const FILL = /\b(um+|uh+|erm|like|basically|actually|literally|you know|i mean|sort of|kind of)\b/gi;

/** Pauses longer than `min` seconds, from the loudness of the recording. */
export function findPauses(a: Float32Array, rate: number, min = 0.7): [number, number][] {
  const step = Math.round(rate * 0.03);
  const e: number[] = [];
  for (let i = 0; i + step <= a.length; i += step) {
    let s = 0;
    for (let k = i; k < i + step; k++) s += a[k] * a[k];
    e.push(Math.sqrt(s / step));
  }
  const sorted = [...e].sort((x, y) => x - y);
  const floor = sorted[Math.floor(e.length * 0.1)] ?? 0;
  const loud = sorted[Math.floor(e.length * 0.9)] ?? 0;
  const th = Math.max(0.004, floor + (loud - floor) * 0.12);
  const talk = e.findIndex((x) => x > th);
  const last = e.findLastIndex((x) => x > th);
  const out: [number, number][] = [];
  let from = -1;
  for (let i = Math.max(0, talk); i <= last; i++) {
    if (e[i] <= th) from = from < 0 ? i : from;
    else {
      if (from >= 0 && (i - from) * 0.03 >= min) out.push([from * 0.03, i * 0.03]);
      from = -1;
    }
  }
  return out;
}

export function PaceCoach() {
  const [r, setR] = useState<{ text: string; secs: number; pauses: [number, number][]; peaks: number[]; url: string } | null>(null);
  const job = useJob();
  const fileRef = useRef<HTMLInputElement>(null);
  const work = (b: Blob) =>
    job.run(async (ctx) => {
      ctx.progress(0, "Listening back");
      const a = await audioToMono(b, 16000);
      const pauses = findPauses(a, 16000);
      const n = 120;
      const peaks = Array.from({ length: n }, (_, i) => {
        let m = 0;
        for (let k = Math.floor((i * a.length) / n); k < ((i + 1) * a.length) / n; k += 8) m = Math.max(m, Math.abs(a[k]));
        return m;
      });
      const secs = a.length / 16000;
      const x = await runAI<Asr>("asr", { audio: a, language: "english" }, ctx, [a.buffer]);
      const t = (x.text ?? x.chunks.map((c) => c.text).join("")).trim();
      if (!/[a-z]{2}/i.test(t)) throw new Error("No speech was heard in that recording.");
      setR({ text: t, secs, pauses, peaks, url: URL.createObjectURL(b) });
    });
  const mic = useMic(work);
  const words = r?.text.match(/\S+/g)?.length ?? 0;
  const quiet = r?.pauses.reduce((a, p) => a + p[1] - p[0], 0) ?? 0;
  const wpm = r ? Math.round((words / r.secs) * 60) : 0;
  const fill = r ? [...r.text.matchAll(FILL)].map((m) => m[0].toLowerCase()) : [];
  const top = Math.max(0.01, ...(r?.peaks ?? []));
  const advice = wpm < 100 ? "Slower than most talks. Trim the long pauses or speak a little faster." : wpm <= 165 ? "A comfortable pace that is easy to follow." : wpm <= 190 ? "Quick. Fine for a lively video, a bit fast for an interview." : "Very fast. Take a breath at the end of each sentence.";
  return (
    <Split
      left={
        <>
          <MicButton mic={mic} disabled={!!job.busy} />
          <Button variant="soft" className="w-full" onClick={() => fileRef.current?.click()}>
            <FileUp className="size-4" /> Use a recording
          </Button>
          <input ref={fileRef} hidden type="file" accept="audio/*,video/*" onChange={(e) => e.target.files?.[0] && work(e.target.files[0])} />
          <p className="text-sm text-muted">Try 30 seconds on any topic. Interview answers and presentations usually land best at 120 to 160 words a minute.</p>
          <Status s={job.busy} onCancel={job.cancel} />
        </>
      }
      right={
        !r ? (
          <Panel className="grid min-h-72 place-items-center text-center text-muted">
            <p>Your pace, pauses and filler words show up here.</p>
          </Panel>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <Big label="Pace" value={wpm} sub="words per minute" tone={wpm >= 100 && wpm <= 165 ? "var(--ok)" : "var(--warn)"} />
              <Big label="Talking pace" value={Math.round((words / Math.max(1, r.secs - quiet)) * 60)} sub="without the pauses" />
              <Big label="Long pauses" value={r.pauses.length} sub={`${quiet.toFixed(1)} s in total`} />
              <Big label="Filler words" value={fill.length} sub={[...new Set(fill)].slice(0, 4).join(", ") || "none heard"} tone={fill.length > words / 25 ? "var(--warn)" : undefined} />
            </div>
            <Panel title={advice}>
              <div className="flex h-20 items-center gap-px" aria-hidden>
                {r.peaks.map((p, i) => {
                  const t = ((i + 0.5) / r.peaks.length) * r.secs;
                  return <span key={i} className={cx("flex-1 rounded-full", r.pauses.some((x) => t >= x[0] && t <= x[1]) ? "bg-[var(--warn)]" : "bg-brand-500")} style={{ height: `${Math.max(5, (p / top) * 100)}%` }} />;
                })}
              </div>
              <p className="mt-2 text-xs text-muted">Orange marks a long pause.</p>
              <audio controls src={r.url} className="mt-3 w-full" />
            </Panel>
            <Panel title="What you said">
              <p className="leading-relaxed">
                {r.text.split(FILL).map((x, i) =>
                  i % 2 ? (
                    <mark key={i} className="rounded bg-[var(--warn)]/25 px-1 text-fg">
                      {x}
                    </mark>
                  ) : (
                    x
                  ),
                )}
              </p>
              <p className="mt-3 text-xs text-muted">Speech recognition often skips “um” and “uh”, so the real count can be higher.</p>
            </Panel>
          </>
        )
      }
    />
  );
}
