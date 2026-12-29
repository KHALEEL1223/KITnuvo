// Plays a Studio video on the page: keeps every clip and sound in step with one clock.
import { clipGain, isOn, layerGain, layerTime, lengthOf, place, soundGain, srcTime, type LiveAt, type Movie } from "./movie";
import { plainCanvas } from "./draw";
import { fileUrl } from "./media";

type Voice = { el: HTMLVideoElement | HTMLAudioElement; src: string; gain?: GainNode; want: number; ready: boolean; c?: HTMLCanvasElement; x?: CanvasRenderingContext2D; seen?: number };
type Need = { key: string; src: string; video: boolean; at: number; speed: number; on: boolean; gain: number };
const AHEAD = 1.6;

export class Player {
  m: Movie;
  t = 0;
  playing = false;
  /** Waiting for a clip to load. */
  held = false;
  private subs = new Set<() => void>();
  private pool = new Map<string, Voice>();
  private ac?: AudioContext;
  private master?: GainNode;
  private last = 0;
  private raf = 0;
  ver = 0;
  /** Opened a little way in, past the entrances. The first play still starts at the beginning. */
  private peeking = false;
  constructor(m: Movie) {
    this.m = m;
    if (m.layers.length && m.clips[0]?.kind !== "video") (this.t = Math.min(1.6, lengthOf(m) * 0.45)), (this.peeking = true);
  }
  sub = (f: () => void) => (this.subs.add(f), () => void this.subs.delete(f));
  snap = () => this.ver;
  private tell() {
    this.ver++;
    this.subs.forEach((f) => f());
  }
  set(m: Movie) {
    this.m = m;
    this.t = Math.min(this.t, lengthOf(m));
    this.sync();
    this.tell();
  }
  seek(t: number) {
    this.t = Math.max(0, Math.min(t, lengthOf(this.m)));
    this.peeking = false;
    this.last = performance.now();
    this.sync(true);
    this.tell();
  }
  async play(from?: number) {
    if (this.playing) return;
    const n = lengthOf(this.m);
    if (!n) return;
    this.t = from ?? (this.peeking || this.t >= n - 0.05 ? 0 : this.t);
    this.peeking = false;
    if (!this.ac) {
      this.ac = new AudioContext({ latencyHint: "interactive" });
      this.master = this.ac.createGain();
      this.master.connect(this.ac.destination);
    }
    this.playing = true;
    void this.ac.resume();
    this.last = performance.now();
    this.sync(true);
    this.tell();
    this.raf = requestAnimationFrame(this.tick);
  }
  pause() {
    if (!this.playing) return;
    this.playing = false;
    this.held = false;
    cancelAnimationFrame(this.raf);
    this.sync(true);
    this.tell();
  }
  toggle = () => (this.playing ? this.pause() : void this.play());
  mute(on: boolean) {
    if (this.master) this.master.gain.value = on ? 0 : 1;
  }
  close() {
    this.playing = false;
    cancelAnimationFrame(this.raf);
    for (const k of [...this.pool.keys()]) this.drop(k);
    void this.ac?.close();
    this.ac = this.master = undefined;
    this.subs.clear();
  }
  private tick = () => {
    if (!this.playing) return;
    const now = performance.now(), n = lengthOf(this.m);
    // Hold the clock while the clip on screen is still loading, so nothing is skipped.
    const stuck = this.needs(this.t).some((q) => q.on && q.video && (() => { const v = this.pool.get(q.key); return !v || !v.ready || v.el.readyState < 3 || (v.el.seeking && Math.abs(v.el.currentTime - q.at) > 0.3); })());
    if (!stuck) {
      this.t += Math.min(0.25, (now - this.last) / 1000);
      // A slow computer can fall behind on a heavy clip. Wait for the picture then, as jumping to catch up makes it worse.
      const q = this.needs(this.t).find((x) => x.on && x.video), el = q && this.pool.get(q.key)?.el, late = el && !el.seeking && !el.paused ? (q.at - el.currentTime) / q.speed : 0;
      if (late > 0.1 && late < 0.8) this.t -= late - 0.05;
    }
    this.last = now;
    this.held = stuck;
    if (this.t >= n) {
      this.t = n;
      return this.pause();
    }
    this.sync();
    this.tell();
    this.raf = requestAnimationFrame(this.tick);
  };

  /** Every clip and sound that plays now, or will in a moment. */
  private needs(t: number): Need[] {
    const m = this.m, all = place(m.clips), out: Need[] = [], soon = this.playing ? AHEAD : 0, shown = Math.max(0, Math.min(t, lengthOf(m) - 0.001));
    all.forEach((s, i) => {
      if (s.c.kind !== "video" || shown < s.t0 - soon || shown >= s.t1) return;
      out.push({ key: s.c.id, src: s.c.src!, video: true, at: srcTime(s, shown), speed: s.c.speed, on: shown >= s.t0, gain: clipGain(all, i, shown) });
    });
    for (const l of m.layers) if (l.vid && !l.hide && (isOn(l, shown) || ((l.t0 ?? 0) > shown && (l.t0 ?? 0) < shown + soon))) out.push({ key: l.id, src: l.vid, video: true, at: Math.min(layerTime(l, shown), (l.vlen ?? 1e9) - 0.03), speed: 1, on: isOn(l, shown), gain: layerGain(l, shown) });
    if (this.playing)
      for (const s of m.sounds) {
        const n = s.b - s.a;
        if (t < s.t0 - soon || t >= s.t0 + n) continue;
        out.push({ key: s.id, src: s.src, video: false, at: Math.max(s.a, s.a + t - s.t0), speed: 1, on: t >= s.t0, gain: soundGain(m, s, t) });
      }
    return out;
  }
  private drop(k: string) {
    const v = this.pool.get(k);
    if (!v) return;
    v.el.pause();
    v.gain?.disconnect();
    v.el.removeAttribute("src");
    v.el.load();
    this.pool.delete(k);
  }
  private make(q: Need): Voice {
    const el = document.createElement(q.video ? "video" : "audio") as HTMLVideoElement;
    el.preload = "auto";
    el.playsInline = true;
    const v: Voice = { el, src: q.src, want: q.at, ready: false };
    this.pool.set(q.key, v);
    void fileUrl(q.src).then((u) => {
      if (this.pool.get(q.key) !== v) return;
      el.src = u;
      el.addEventListener("loadeddata", () => ((v.ready = true), Math.abs(el.currentTime - v.want) > 0.02 ? (el.currentTime = v.want) : this.redraw()), { once: true });
      el.addEventListener("seeked", () => {
        // While paused, chase the latest position without piling up jumps.
        if (!this.playing && Math.abs(el.currentTime - v.want) > 0.02) el.currentTime = v.want;
        else this.redraw();
      });
    }, () => {});
    return v;
  }
  private redraw() {
    if (!this.playing) this.tell();
  }
  private wire(v: Voice) {
    if (v.gain || !this.ac) return;
    v.gain = this.ac.createGain();
    v.gain.gain.value = 0;
    this.ac.createMediaElementSource(v.el).connect(v.gain).connect(this.master!);
  }
  private sync(jump = false) {
    const need = this.needs(this.t), keep = new Set(need.map((q) => q.key));
    // A few paused clips stay loaded, so going back and forth is quick.
    const idle = [...this.pool.keys()].filter((k) => !keep.has(k));
    for (const k of idle) this.pool.get(k)!.el.pause();
    for (const k of idle.slice(0, Math.max(0, this.pool.size - 6))) this.drop(k);
    for (const q of need) {
      let v = this.pool.get(q.key);
      if (v && v.src !== q.src) (this.drop(q.key), (v = undefined));
      v ??= this.make(q);
      v.want = q.at;
      if (!v.ready) continue;
      const { el } = v;
      if (el.playbackRate !== q.speed) el.playbackRate = Math.max(0.0625, Math.min(16, q.speed));
      if (this.playing) {
        this.wire(v);
        if (v.gain) v.gain.gain.setTargetAtTime(q.on ? q.gain : 0, this.ac!.currentTime, 0.012);
        if (q.on) {
          if (Math.abs(el.currentTime - q.at) > (jump ? 0.03 : 0.14) && !el.seeking) el.currentTime = q.at;
          if (el.paused) void el.play().catch(() => {});
        } else {
          if (!el.paused) el.pause();
          if (Math.abs(el.currentTime - q.at) > 0.03 && !el.seeking) el.currentTime = q.at;
        }
      } else {
        if (!el.paused) el.pause();
        if (Math.abs(el.currentTime - q.at) > 0.005 && !el.seeking) el.currentTime = q.at;
      }
    }
  }
  /** The frame to draw for a clip right now. */
  live: LiveAt = (key) => {
    const v = this.pool.get(key), el = v?.el as HTMLVideoElement | undefined;
    if (!v || !el?.videoWidth || el.readyState < 2) return v?.c ?? null;
    if (el.seeking && v.c) return v.c;
    const k = Math.min(1, 1440 / Math.max(el.videoWidth, el.videoHeight)), w = Math.round(el.videoWidth * k), h = Math.round(el.videoHeight * k);
    if (!v.c || v.c.width !== w || v.c.height !== h) ({ c: v.c, x: v.x } = plainCanvas(w, h)), (v.seen = undefined);
    if (v.seen !== el.currentTime) (v.x!.drawImage(el, 0, 0, w, h), (v.seen = el.currentTime));
    return v.c;
  };
}
