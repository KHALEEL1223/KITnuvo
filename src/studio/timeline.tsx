"use client";

// The timeline: what is on screen above, the main clips in the middle, sounds below.
import { Captions, Film, Music, Shuffle, Type, Volume2, VolumeX } from "lucide-react";
import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { cx } from "@/components/ui";
import { drawBg, plainCanvas } from "./draw";
import { onStrips, PER, stripOf, waveOf } from "./media";
import { lengthOf, place, stamp, type Clip, type Movie, type Spot } from "./movie";
import type { Layer } from "./model";
import { label } from "./panels";
import type { Player } from "./player";
import { pic, usePics } from "./store";

export type Sel = { k: "clip" | "layer" | "sound" | "cue" | "trans"; ids: string[] } | null;
type Bar = { k: "layer" | "sound" | "cue"; id: string; t0: number; t1: number };
type Drag = { k: "clip" | "layer" | "sound" | "cue"; id: string; how: "move" | "l" | "r"; x: number; from: Movie; moved: boolean };

export const GUT = 40;
export const useTime = (p: Player) => (useSyncExternalStore(p.sub, p.snap, () => 0), p.t);

/** Put things that don't overlap in the same row. Later ones may need a row above. */
function rows<T extends { t0: number; t1: number }>(xs: T[]): T[][] {
  const out: T[][] = [];
  for (const x of xs) {
    const free = out.findIndex((r) => r.every((y) => x.t0 >= y.t1 - 0.001 || x.t1 <= y.t0 + 0.001));
    if (free < 0) out.push([x]);
    else out[free].push(x);
  }
  return out;
}

function Wave({ src, a, b, w, h, className }: { src: string; a: number; b: number; w: number; h: number; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cw = Math.min(3000, Math.max(2, Math.round(w)));
  useEffect(() => {
    let on = true;
    void waveOf(src).then((d) => {
      const c = ref.current;
      if (!on || !c) return;
      const x = c.getContext("2d")!;
      x.clearRect(0, 0, c.width, c.height);
      if (!d) return;
      x.fillStyle = getComputedStyle(c).color;
      for (let i = 0; i < cw; i += 2) {
        const s = Math.floor((a + ((b - a) * i) / cw) * PER), e = Math.max(s + 1, Math.floor((a + ((b - a) * (i + 2)) / cw) * PER));
        let m = 0;
        for (let j = s; j < e; j++) m = Math.max(m, d[j] ?? 0);
        const y = Math.max(1, m * h);
        x.fillRect(i, (h - y) / 2, 1.4, y);
      }
    });
    return () => void (on = false);
  }, [src, a, b, cw, h]);
  return <canvas ref={ref} width={cw} height={h} className={cx("pointer-events-none absolute left-0 w-full", className)} style={{ height: h }} />;
}
function Film1({ c, w, h }: { c: Clip; w: number; h: number }) {
  const ref = useRef<HTMLCanvasElement>(null), v = usePics();
  const [n, setN] = useState(0);
  useEffect(() => (c.kind === "video" ? onStrips(() => setN((k) => k + 1)) : undefined), [c.kind]);
  const cw = Math.min(3000, Math.max(2, Math.round(w)));
  useEffect(() => {
    const x = ref.current!.getContext("2d")!;
    x.clearRect(0, 0, cw, h);
    if (c.kind === "bg") {
      const t = plainCanvas(120, 80);
      drawBg(t.x, c.bg ?? { k: "paint", v: "#1f4a40" }, 120, 80, 300);
      for (let i = 0; i < cw; i += 80) x.drawImage(t.c, i, 0, 80, h);
      return;
    }
    const s = c.kind === "video" ? stripOf(c.src!, c.len ?? c.b) : null, one = c.kind === "pic" ? pic(c.src!) : null;
    const first = one ?? s?.shots.find(Boolean);
    if (!first) return;
    const fw = Math.max(16, (h * first.width) / first.height);
    for (let i = 0; i < cw; i += fw) {
      const p = one ?? s!.shots[Math.min(s!.shots.length - 1, Math.max(0, Math.floor((c.a + ((c.b - c.a) * (i + fw / 2)) / cw) / s!.every)))] ?? first;
      x.drawImage(p, i, 0, fw, h);
      x.fillStyle = "rgb(0 0 0 / .18)";
      x.fillRect(i + fw - 0.7, 0, 0.7, h);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c.src, c.kind, c.a, c.b, c.bg, cw, h, n, v]);
  return <canvas ref={ref} width={cw} height={h} className="pointer-events-none absolute inset-0 size-full" />;
}

const Head = memo(function Head({ player, pps, box }: { player: Player; pps: number; box: React.RefObject<HTMLDivElement | null> }) {
  const t = useTime(player), x = GUT + t * pps;
  useEffect(() => {
    const el = box.current;
    if (!el || !player.playing) return;
    if (x > el.scrollLeft + el.clientWidth - 60 || x < el.scrollLeft + GUT) el.scrollLeft = Math.max(0, x - GUT - 30);
  }, [x, box, player]);
  return (
    <div className="pointer-events-none absolute inset-y-0 left-0 z-20" style={{ transform: `translateX(${x}px)` }}>
      <div className="h-full w-0.5 -translate-x-1/2 bg-[#ff3d5a]" />
      <div className="absolute left-0 top-0 h-4 w-3.5 -translate-x-1/2 rounded-b-md rounded-t-[3px] bg-[#ff3d5a]" />
    </div>
  );
});

export function Timeline({ m, player, sel, onSel, change, seal, pps, setPps, moveClip }: {
  m: Movie; player: Player; sel: Sel; onSel: (s: Sel) => void; change: (f: (m: Movie) => Movie, tag?: string) => void; seal: () => void; pps: number; setPps: (n: number) => void;
  /** Give the pieces new places or lengths; what lies above follows. */
  moveClip: (m: Movie, clips: Clip[]) => Movie;
}) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  const scrub = useRef(false);
  const [line, setLine] = useState<number | null>(null);
  const [drop, setDrop] = useState<{ i: number; x: number } | null>(null);
  const spots = place(m.clips), total = lengthOf(m);
  const lays = useMemo(() => rows<Bar & { l: Layer }>(m.layers.map((l) => ({ k: "layer", id: l.id, t0: l.t0 ?? 0, t1: l.t1 ?? total, l }))).reverse(), [m.layers, total]);
  const snds = useMemo(() => rows(m.sounds.map((s) => ({ k: "sound" as const, id: s.id, t0: s.t0, t1: s.t0 + s.b - s.a, s }))), [m.sounds]);
  const width = GUT + Math.max(total * pps + 48, 300);
  const at = (e: { clientX: number }) => { const b = box.current!; return Math.max(0, (e.clientX - b.getBoundingClientRect().left + b.scrollLeft - GUT) / pps); };

  // Ctrl + wheel zooms around the pointer.
  const z = useRef({ pps, setPps });
  z.current = { pps, setPps };
  useEffect(() => {
    const el = box.current!;
    const f = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const { pps, setPps } = z.current, x = e.clientX - el.getBoundingClientRect().left - GUT, t = (el.scrollLeft + x) / pps, n = Math.max(2, Math.min(400, pps * Math.exp(-e.deltaY * 0.002)));
      setPps(n);
      requestAnimationFrame(() => (el.scrollLeft = t * n - x));
    };
    el.addEventListener("wheel", f, { passive: false });
    return () => el.removeEventListener("wheel", f);
  }, []);

  const start = (e: React.PointerEvent, k: Drag["k"], id: string, how: Drag["how"]) => {
    if (e.button > 0) return;
    e.stopPropagation();
    const was = sel?.k === k && sel.ids.includes(id);
    if (!was) onSel({ k, ids: [id] });
    // On a touch screen the first tap picks a piece; only then can it be dragged, so scrolling still works.
    if (e.pointerType === "touch" && !was) return;
    box.current!.setPointerCapture(e.pointerId);
    drag.current = { k, id, how, x: e.clientX, from: m, moved: false };
  };
  const snap = (vals: number[], skip: string, src: Movie) => {
    const to = [0, player.t, ...place(src.clips).filter((s) => s.c.id !== skip).flatMap((s) => [s.t0, s.t1]), ...src.layers.filter((l) => l.id !== skip).flatMap((l) => [l.t0 ?? 0, l.t1 ?? 0]), ...src.sounds.filter((s) => s.id !== skip).flatMap((s) => [s.t0, s.t0 + s.b - s.a]), ...src.cues.filter((s) => s.id !== skip).flatMap((s) => [s.t0, s.t1])];
    let best = 7 / pps, by = 0, l: number | null = null;
    for (const v of vals) for (const t of to) if (Math.abs(t - v) < best) (best = Math.abs(t - v)), (by = t - v), (l = t);
    setLine(l);
    return by;
  };
  const move = (e: React.PointerEvent) => {
    if (scrub.current) return player.seek(at(e));
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.abs(e.clientX - d.x) < 4) return;
    d.moved = true;
    let by = (e.clientX - d.x) / pps;
    const f = d.from, tag = `t${d.k}${d.how}${d.id}`, min = 0.1;
    if (d.k === "clip") {
      const all = place(f.clips), i = all.findIndex((s) => s.c.id === d.id), s = all[i], c = s.c;
      if (d.how === "move") {
        const t = at(e), rest = all.filter((x) => x !== s);
        let j = rest.findIndex((x) => t < (x.t0 + x.t1) / 2);
        if (j < 0) j = rest.length;
        return setDrop({ i: j, x: j < rest.length ? rest[j].t0 : rest.length ? rest.at(-1)!.t1 : 0 });
      }
      if (d.how === "r") by += snap([s.t1 + by], d.id, f);
      let n: Clip;
      if (d.how === "r") n = { ...c, b: Math.max(c.a + min * c.speed, Math.min(c.kind === "video" ? (c.len ?? 1e9) : 3600, c.b + by * c.speed)) };
      else if (c.kind === "video") n = { ...c, a: Math.max(0, Math.min(c.b - min * c.speed, c.a + by * c.speed)) };
      else n = { ...c, b: Math.max(min, c.b - by) };
      const clips = f.clips.map((x) => (x.id === d.id ? n : x));
      return change(() => moveClip(f, clips), tag);
    }
    if (d.k === "layer") {
      const l = f.layers.find((x) => x.id === d.id)!, a = l.t0 ?? 0, b = l.t1 ?? total;
      by += snap(d.how === "move" ? [a + by, b + by] : [(d.how === "l" ? a : b) + by], d.id, f);
      // A clip on top can't be longer than its file.
      const room = l.vid ? (l.vlen ?? 1e9) : 1e9;
      if (d.how === "move") {
        const ids = l.g ? f.layers.filter((x) => x.g === l.g).map((x) => x.id) : sel?.k === "layer" && sel.ids.includes(l.id) ? sel.ids : [l.id];
        by = Math.max(by, -Math.min(...f.layers.filter((x) => ids.includes(x.id)).map((x) => x.t0 ?? 0)));
        return change(() => ({ ...f, layers: f.layers.map((x) => (ids.includes(x.id) ? { ...x, t0: (x.t0 ?? 0) + by, t1: (x.t1 ?? total) + by } : x)) }), tag);
      }
      const n = d.how === "l" ? (() => { const t0 = Math.max(0, l.vid ? a - (l.va ?? 0) : 0, Math.min(b - min, a + by)); return { ...l, t0, va: l.vid ? (l.va ?? 0) + t0 - a : l.va }; })() : { ...l, t1: Math.max(a + min, Math.min(a + room - (l.va ?? 0), b + by)) };
      return change(() => ({ ...f, layers: f.layers.map((x) => (x.id === d.id ? n : x)) }), tag);
    }
    if (d.k === "sound") {
      const s = f.sounds.find((x) => x.id === d.id)!, end = s.t0 + s.b - s.a;
      by += snap(d.how === "move" ? [s.t0 + by, end + by] : [(d.how === "l" ? s.t0 : end) + by], d.id, f);
      const n = d.how === "move" ? { ...s, t0: Math.max(0, s.t0 + by) } : d.how === "l" ? (() => { const k = Math.max(-s.a, -s.t0, Math.min(s.b - s.a - min, by)); return { ...s, a: s.a + k, t0: s.t0 + k }; })() : { ...s, b: Math.max(s.a + min, Math.min(s.len, s.b + by)) };
      return change(() => ({ ...f, sounds: f.sounds.map((x) => (x.id === d.id ? n : x)) }), tag);
    }
    const i = f.cues.findIndex((x) => x.id === d.id), q = f.cues[i], lo = f.cues[i - 1]?.t1 ?? 0, hi = f.cues[i + 1]?.t0 ?? 1e9;
    by += snap(d.how === "move" ? [q.t0 + by, q.t1 + by] : [(d.how === "l" ? q.t0 : q.t1) + by], d.id, f);
    if (d.how === "move") by = Math.max(lo - q.t0, Math.min(hi - q.t1, by));
    const n = d.how === "move" ? { ...q, t0: q.t0 + by, t1: q.t1 + by } : d.how === "l" ? { ...q, t0: Math.max(lo, Math.min(q.t1 - min, q.t0 + by)) } : { ...q, t1: Math.min(hi, Math.max(q.t0 + min, q.t1 + by)) };
    change(() => ({ ...f, cues: f.cues.map((x) => (x.id === d.id ? n : x)) }), tag);
  };
  const up = () => {
    const d = drag.current;
    drag.current = null;
    scrub.current = false;
    setLine(null);
    if (d?.k === "clip" && d.how === "move" && drop) {
      const c = m.clips.find((x) => x.id === d.id)!, rest = m.clips.filter((x) => x !== c), next = [...rest.slice(0, drop.i), c, ...rest.slice(drop.i)];
      if (next.some((x, i) => x !== m.clips[i])) change((o) => moveClip(o, next));
    }
    setDrop(null);
    if (d) seal();
  };
  const seekAt = (e: React.PointerEvent, clear: boolean) => {
    if (e.button > 0) return;
    if (clear) onSel(null);
    if (clear && e.pointerType === "touch") return void player.seek(at(e));
    box.current!.setPointerCapture(e.pointerId);
    scrub.current = true;
    player.seek(at(e));
  };
  const on = (k: string, id: string) => sel?.k === k && sel.ids.includes(id);
  const Grip = ({ k, id, s }: { k: Drag["k"]; id: string; s: "l" | "r" }) => (
    <span data-grip={s} onPointerDown={(e) => start(e, k, id, s)} className={cx("absolute inset-y-0 z-10 w-2.5 cursor-ew-resize touch-none bg-white/90 after:absolute after:inset-y-[28%] after:left-1/2 after:w-0.5 after:-translate-x-1/2 after:rounded after:bg-black/45 after:content-[''] [@media(pointer:coarse)]:w-4", s === "l" ? "left-0 rounded-l-md" : "right-0 rounded-r-md")} />
  );
  const barCls = (k: string, id: string) => cx("absolute inset-y-0.5 flex items-center overflow-hidden rounded-lg border text-left text-[11px] font-medium", on(k, id) ? "z-[5] touch-none border-white ring-2 ring-brand-400" : "border-black/10");
  const every = [0.1, 0.2, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => s * pps >= 58) ?? 600;
  const marks = Math.ceil((width - GUT) / pps / every);
  const Side = ({ icon: I, h, children, title }: { icon: typeof Film; h: number; children?: React.ReactNode; title: string }) => <div title={title} className="sticky left-0 z-10 grid shrink-0 place-items-center border-r border-line bg-[var(--card)] text-muted" style={{ width: GUT, height: h }}>{children ?? <I className="size-4" />}</div>;
  // Many rows get slimmer, so the main clips stay in sight.
  const low = lays.length > 4 ? 24 : 32;
  const clipsMuted = !!m.clips.length && m.clips.every((c) => c.kind !== "video" || c.mute), hasSound = m.clips.some((c) => c.kind === "video");
  return (
    <div ref={box} data-timeline className="relative min-h-0 flex-1 select-none overflow-auto bg-[color-mix(in_oklab,var(--fg)_4%,var(--card))] [scrollbar-width:thin]" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
      <div className="relative min-h-full" style={{ width }}>
        <Head player={player} pps={pps} box={box} />
        <div data-ruler className="sticky top-0 z-[15] h-6 cursor-pointer touch-none border-b border-line bg-[var(--card)]" onPointerDown={(e) => seekAt(e, false)}>
          {Array.from({ length: marks + 1 }, (_, i) => <span key={i} className="tabular pointer-events-none absolute bottom-0 h-2 border-l border-line-strong pl-1 text-[10px] leading-none text-muted" style={{ left: GUT + i * every * pps, height: 14 }}>{every < 1 ? `${(i * every).toFixed(1)}s` : stamp(i * every)}</span>)}
        </div>
        <div className="space-y-1 pb-4 pt-1.5" onPointerDown={(e) => !(e.target as HTMLElement).closest("[data-bar]") && seekAt(e, true)}>
          {lays.map((r, i) => (
            <div key={i} className={cx("flex", low === 32 ? "h-8" : "h-6")}>
              <Side icon={Type} h={low} title="On top">{i ? <span /> : undefined}</Side>
              <div className="relative flex-1">
                {r.map(({ l, t0, t1 }) => (
                  <div key={l.id} data-bar="layer" data-id={l.id} onPointerDown={(e) => start(e, "layer", l.id, "move")} className={cx(barCls("layer", l.id), "cursor-grab px-2.5 text-white", l.k === "text" ? "bg-[#6a55c9]" : l.vid ? "bg-[#1f7a8c]" : l.k === "pic" ? "bg-[#b4562f]" : "bg-[#a23b72]", l.hide && "opacity-40")} style={{ left: t0 * pps, width: Math.max(8, (t1 - t0) * pps) }}>
                    <span className="truncate">{l.name ?? (l.vid ? "Clip on top" : label(l))}</span>
                    {on("layer", l.id) && sel!.ids.length === 1 && <><Grip k="layer" id={l.id} s="l" /><Grip k="layer" id={l.id} s="r" /></>}
                  </div>
                ))}
              </div>
            </div>
          ))}
          {!!m.cues.length && (
            <div className="flex h-7">
              <Side icon={Captions} h={28} title="Captions" />
              <div className="relative flex-1">
                {m.cues.map((q) => (
                  <div key={q.id} data-bar="cue" data-id={q.id} onPointerDown={(e) => start(e, "cue", q.id, "move")} className={cx(barCls("cue", q.id), "cursor-grab bg-[#d9a520] px-2 text-[#2b2005]")} style={{ left: q.t0 * pps, width: Math.max(6, (q.t1 - q.t0) * pps - 1) }}>
                    <span className="truncate" translate="no">{q.text}</span>
                    {on("cue", q.id) && <><Grip k="cue" id={q.id} s="l" /><Grip k="cue" id={q.id} s="r" /></>}
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="flex h-[62px]">
            <Side icon={Film} h={62} title="Main clips">
              {hasSound ? <button type="button" aria-label={clipsMuted ? "Turn clip sound on" : "Mute all clips"} title={clipsMuted ? "Turn clip sound on" : "Mute all clips"} onPointerDown={(e) => e.stopPropagation()} onClick={() => change((o) => ({ ...o, clips: o.clips.map((c) => ({ ...c, mute: !clipsMuted })) }))} className="grid size-8 place-items-center rounded-lg hover:bg-surface">{clipsMuted ? <VolumeX className="size-4" /> : <Volume2 className="size-4" />}</button> : undefined}
            </Side>
            <div className="relative flex-1">
              {!spots.length && <p className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-xs text-muted">Add a video or photo and it lands here</p>}
              {spots.map((s: Spot, i) => {
                const { c } = s, w = Math.max(6, (s.t1 - s.t0) * pps);
                return (
                  <div key={c.id} data-bar="clip" data-id={c.id} onPointerDown={(e) => start(e, "clip", c.id, "move")} className={cx(barCls("clip", c.id), "cursor-grab bg-[#26352f]", drag.current?.k === "clip" && drop && drag.current.id === c.id && "opacity-45")} style={{ left: s.t0 * pps, width: w }}>
                    <Film1 c={c} w={w} h={56} />
                    {c.kind === "video" && !c.mute && <><span className="pointer-events-none absolute inset-x-0 bottom-0 h-4 bg-black/45" /><Wave src={c.src!} a={c.a} b={c.b} w={w} h={16} className="bottom-0 text-[#b9f3d4]" /></>}
                    {w > 54 && <span className="tabular pointer-events-none absolute left-1.5 top-1 max-w-[90%] truncate rounded bg-black/55 px-1.5 py-0.5 text-[10px] text-white">{stamp(s.t1 - s.t0, true)}{c.speed !== 1 && ` · ${c.speed}×`}</span>}
                    {on("clip", c.id) && <><Grip k="clip" id={c.id} s="l" /><Grip k="clip" id={c.id} s="r" /></>}
                    {i > 0 && s.d > 0 && <span className="pointer-events-none absolute inset-y-0 left-0 border-r border-white/60 bg-white/25" style={{ width: s.d * pps }} />}
                  </div>
                );
              })}
              {spots.slice(1).map((s) => (
                <button key={"t" + s.c.id} type="button" data-bar="trans" aria-label={`Transition: ${s.c.tr === "none" ? "none" : s.c.tr}`} title="Transition" onPointerDown={(e) => e.stopPropagation()} onClick={() => (onSel({ k: "trans", ids: [s.c.id] }), !player.playing && player.seek(s.t0 + s.d / 2))} className={cx("absolute top-1/2 z-[6] grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-lg border shadow", on("trans", s.c.id) ? "border-brand-400 bg-brand-500 text-white" : s.c.tr !== "none" ? "border-white bg-white text-[#16201b]" : "border-line-strong bg-[var(--card)] text-muted hover:text-fg")} style={{ left: (s.t0 + s.d / 2) * pps }}>
                  <Shuffle className="size-3.5" />
                </button>
              ))}
              {drop && <span className="absolute inset-y-0 z-10 w-1 -translate-x-1/2 rounded bg-brand-400" style={{ left: drop.x * pps }} />}
            </div>
          </div>
          {snds.map((r, i) => (
            <div key={i} className="flex h-10">
              <Side icon={Music} h={40} title="Sounds">{i ? <span /> : undefined}</Side>
              <div className="relative flex-1">
                {r.map(({ s, t0, t1 }) => (
                  <div key={s.id} data-bar="sound" data-id={s.id} onPointerDown={(e) => start(e, "sound", s.id, "move")} className={cx(barCls("sound", s.id), "cursor-grab px-2.5 text-white", s.voice ? "bg-[#2f6fb0]" : "bg-[#2c8a5b]", s.mute && "opacity-45")} style={{ left: t0 * pps, width: Math.max(8, (t1 - t0) * pps) }}>
                    <Wave src={s.src} a={s.a} b={s.b} w={(t1 - t0) * pps} h={34} className="top-0 text-white/45" />
                    <span className="relative truncate [text-shadow:0_1px_2px_rgb(0_0_0/.5)]">{s.name}</span>
                    {on("sound", s.id) && <><Grip k="sound" id={s.id} s="l" /><Grip k="sound" id={s.id} s="r" /></>}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
        {line !== null && <span className="pointer-events-none absolute inset-y-6 z-[18] w-px bg-[#ffd23f]" style={{ left: GUT + line * pps }} />}
      </div>
    </div>
  );
}
