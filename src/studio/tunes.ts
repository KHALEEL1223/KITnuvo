// Music beds and small sound effects, composed here in code, so they are free to use anywhere.
import { encodeWav } from "@/lib/helpers";

type Note = [at: number, midi: number, len: number, vel?: number];
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const seeded = (s: number) => () => ((s = (s * 16807) % 2147483647) / 2147483647);

export const TUNES: { id: string; name: string; mood: string; bpm: number }[] = [
  { id: "calm", name: "Morning light", mood: "Calm piano", bpm: 74 }, { id: "bright", name: "Open road", mood: "Bright and happy", bpm: 112 }, { id: "lofi", name: "Late study", mood: "Slow, lo-fi beat", bpm: 80 }, { id: "drive", name: "Go time", mood: "Energetic", bpm: 126 }, { id: "wide", name: "Big sky", mood: "Wide and hopeful", bpm: 88 },
];
export const HITS: { id: string; name: string }[] = [{ id: "whoosh", name: "Whoosh" }, { id: "pop", name: "Pop" }, { id: "ding", name: "Ding" }, { id: "click", name: "Click" }, { id: "boom", name: "Boom" }, { id: "rise", name: "Riser" }];

const CHORDS: Record<string, number[][]> = {
  calm: [[48, 60, 64, 67, 71], [45, 57, 60, 64, 67], [41, 57, 60, 65, 69], [43, 55, 59, 62, 69]],
  bright: [[50, 62, 66, 69], [57, 61, 64, 69], [47, 59, 62, 66], [43, 59, 62, 67]],
  lofi: [[50, 60, 65, 69, 72], [43, 59, 65, 69, 74], [48, 59, 64, 67, 71], [45, 60, 64, 67, 72]],
  drive: [[45, 57, 60, 64], [41, 57, 60, 65], [48, 55, 60, 64], [43, 55, 59, 62]],
  wide: [[52, 64, 68, 71], [47, 63, 66, 71], [49, 61, 64, 68], [45, 61, 64, 69]],
};

const made = new Map<string, Promise<Blob>>();
export const tune = (id: string) => {
  let t = made.get(id);
  if (!t) made.set(id, (t = compose(id)));
  t.catch(() => made.delete(id));
  return t;
};
/** 32 bars, so it can run under most short videos without starting over. */
async function compose(id: string): Promise<Blob> {
  const { bpm } = TUNES.find((x) => x.id === id)!, beat = 60 / bpm, bar = beat * 4, bars = 32, secs = bars * bar + 2.5;
  const ac = new OfflineAudioContext(2, Math.ceil(secs * 44100), 44100), r = seeded(id.length * 977 + bpm);
  const master = ac.createDynamicsCompressor(), out = ac.createGain();
  master.threshold.value = -14;
  master.ratio.value = 3;
  out.gain.value = 0.72;
  out.connect(master).connect(ac.destination);
  // A small room: filtered noise that dies away.
  const ir = ac.createBuffer(2, 44100 * 2.2, 44100);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < d.length; i++) d[i] = (r() * 2 - 1) * (1 - i / d.length) ** 3; }
  const room = ac.createConvolver(), wet = ac.createGain();
  room.buffer = ir;
  wet.gain.value = { calm: 0.5, bright: 0.22, lofi: 0.25, drive: 0.16, wide: 0.6 }[id]!;
  room.connect(wet).connect(out);
  const noise = ac.createBuffer(1, 44100, 44100), nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = r() * 2 - 1;

  const voice = (ns: Note[], type: OscillatorType, vol: number, o: { cut?: number; atk?: number; rel?: number; pan?: number; det?: number; pluck?: boolean } = {}) => {
    for (const [at, midi, len, vel = 1] of ns)
      for (const d of o.det ? [-o.det, o.det] : [0]) {
        const s = ac.createOscillator(), g = ac.createGain(), f = ac.createBiquadFilter(), p = ac.createStereoPanner(), a = o.atk ?? 0.006, rel = o.rel ?? 0.25, v = vol * vel * (o.det ? 0.6 : 1);
        s.type = type;
        s.frequency.value = hz(midi);
        s.detune.value = d;
        f.type = "lowpass";
        f.frequency.setValueAtTime((o.cut ?? 3000) * (o.pluck ? 1.8 : 1), at);
        if (o.pluck) f.frequency.exponentialRampToValueAtTime((o.cut ?? 3000) * 0.3, at + len);
        p.pan.value = (o.pan ?? 0) + (d ? Math.sign(d) * 0.35 : 0);
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(v, at + a);
        if (o.pluck) g.gain.exponentialRampToValueAtTime(v * 0.08, at + Math.max(a + 0.02, len));
        else g.gain.setValueAtTime(v, Math.max(at + a, at + len));
        g.gain.linearRampToValueAtTime(0, Math.max(at + a, at + len) + rel);
        s.connect(f).connect(g).connect(p);
        p.connect(out);
        p.connect(room);
        s.start(at);
        s.stop(at + len + rel + a + 0.05);
      }
  };
  const hit = (at: number, vol: number, type: BiquadFilterType, freq: number, len: number) => {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = noise;
    f.type = type;
    f.frequency.value = freq;
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0008, at + len);
    s.connect(f).connect(g).connect(out);
    s.start(at, r() * 0.5, len + 0.02);
  };
  const kick = (at: number, vol: number) => {
    const s = ac.createOscillator(), g = ac.createGain();
    s.frequency.setValueAtTime(130, at);
    s.frequency.exponentialRampToValueAtTime(44, at + 0.12);
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0008, at + 0.34);
    s.connect(g).connect(out);
    s.start(at);
    s.stop(at + 0.36);
  };
  const cs = CHORDS[id];
  let step = 2;
  const write = (b: number) => {
    const t = b * bar, ch = cs[b % 4], top = ch.slice(1), last = b === bars - 1, full = b >= 2 && b < 30, lift = b >= 12 && b < 28;
    const swing = id === "lofi" ? beat * 0.1 : 0, soft = 0.85 + r() * 0.3;
    // Chords
    if (id === "calm" || id === "lofi") voice(top.map((n, i) => [t + i * 0.018, n, bar * 0.86, soft * (0.8 + r() * 0.3)]), "triangle", 0.09, { cut: id === "lofi" ? 1300 : 2300, pluck: true, rel: 0.5 });
    if (id === "calm" || id === "wide") voice(top.slice(0, 3).map((n) => [t, n, bar * 0.95]), "sawtooth", id === "wide" ? 0.028 : 0.012, { cut: lift ? 1500 : 850, atk: 0.7, rel: 1.1, det: 9 });
    if (id === "bright") for (const k of [0, 1.5, 2, 3.5]) voice(top.map((n) => [t + k * beat, n, beat * 0.55, k % 1 ? 0.75 : 1]), "triangle", 0.085, { cut: 3600, pluck: true });
    if (id === "drive" && full) voice(top.map((n) => [t, n, bar * 0.96]), "sawtooth", 0.022, { cut: lift ? 2600 : 1100, atk: 0.03, det: 8 });
    // Bass
    const low = ch[0] - (ch[0] > 47 ? 12 : 0);
    voice((id === "drive" ? [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5] : id === "bright" ? [0, 1.5, 2, 3] : [0, 2.5]).map((k) => [t + k * beat, low, beat * (id === "drive" ? 0.36 : 0.8)]), id === "drive" ? "sawtooth" : "sine", id === "drive" ? 0.1 : 0.2, { cut: 420, rel: 0.08 });
    // Tune: small steps through the chord, with some rests
    if (b >= 1 && !last) for (let k = 0; k < 8; k++) {
      if (r() < (id === "calm" ? 0.55 : id === "lofi" ? 0.62 : 0.4) - (lift ? 0.14 : 0)) continue;
      step = Math.max(0, Math.min(top.length * 2 - 1, step + Math.round((r() - 0.5) * 3)));
      voice([[t + (k * beat) / 2 + (k % 2 ? swing : 0), top[step % top.length] + 12 * (step >= top.length ? 2 : 1), beat * (0.4 + r() * 0.6), 0.6 + r() * 0.5]], id === "drive" ? "square" : "sine", id === "drive" ? 0.025 : 0.06, { cut: 4200, pluck: true, pan: (r() - 0.5) * 0.7, rel: 0.4 });
    }
    // Drums
    if (full && id !== "calm" && !last) for (let k = 0; k < 4; k++) {
      const q = t + k * beat;
      if (id === "drive" || k % 2 === 0) kick(q, id === "wide" ? 0.34 : 0.5);
      if (k % 2) (hit(q, id === "lofi" ? 0.12 : 0.2, "bandpass", 1900, 0.17), hit(q, 0.08, "highpass", 5200, 0.1));
      hit(q, 0.045, "highpass", 8600, 0.045);
      hit(q + beat / 2 + swing, id === "drive" ? 0.08 : 0.055, "highpass", 8200, 0.06);
      if (id === "lofi" && k === 2) kick(q + beat * 0.75, 0.3);
    }
    if (last) voice(top.map((n) => [t, n, bar]), "triangle", 0.09, { cut: 2000, rel: 1.6 });
  };
  // Each bar is written just before it plays: notes that wait their turn would slow everything down.
  write(0);
  for (let b = 1; b < bars; b++) void ac.suspend(b * bar - 0.1).then(() => (write(b), ac.resume()));
  const out1 = await ac.startRendering(), ds = [out1.getChannelData(0), out1.getChannelData(1)];
  let top = 0;
  for (const d of ds) for (let i = 0; i < d.length; i++) top = Math.max(top, Math.abs(d[i]));
  for (const d of ds) for (let i = 0; i < d.length; i++) d[i] *= 0.92 / (top || 1);
  return encodeWav(out1);
}

export async function effect(id: string): Promise<Blob> {
  const secs = { whoosh: 0.7, pop: 0.2, ding: 1.6, click: 0.09, boom: 1.6, rise: 2.2 }[id]!, ac = new OfflineAudioContext(2, Math.ceil(secs * 44100), 44100), r = seeded(4242);
  const g = ac.createGain();
  g.connect(ac.destination);
  const n = ac.createBuffer(1, Math.ceil(secs * 44100), 44100), d = n.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = r() * 2 - 1;
  const hiss = (f0: number, f1: number, q: number, env: [number, number][]) => {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), e = ac.createGain();
    s.buffer = n;
    f.type = "bandpass";
    f.Q.value = q;
    f.frequency.setValueAtTime(f0, 0);
    f.frequency.exponentialRampToValueAtTime(f1, secs);
    e.gain.setValueAtTime(0.0001, 0);
    env.forEach(([t, v]) => e.gain.linearRampToValueAtTime(v, t));
    s.connect(f).connect(e).connect(g);
    s.start();
  };
  const tone = (f0: number, f1: number, vol: number, len: number, type: OscillatorType = "sine") => {
    const s = ac.createOscillator(), e = ac.createGain();
    s.type = type;
    s.frequency.setValueAtTime(f0, 0);
    s.frequency.exponentialRampToValueAtTime(f1, len);
    e.gain.setValueAtTime(0, 0);
    e.gain.linearRampToValueAtTime(vol, 0.004);
    e.gain.exponentialRampToValueAtTime(0.0006, len);
    s.connect(e).connect(g);
    s.start();
  };
  if (id === "whoosh") hiss(400, 3200, 1.1, [[0.3, 0.9], [0.68, 0]]);
  if (id === "pop") tone(320, 900, 0.7, 0.12);
  if (id === "ding") (tone(1318, 1318, 0.4, 1.5), tone(2637, 2637, 0.16, 1), tone(3951, 3951, 0.06, 0.6));
  if (id === "click") (tone(1900, 900, 0.4, 0.03, "square"), hiss(4000, 3000, 1, [[0.002, 0.5], [0.03, 0]]));
  if (id === "boom") (tone(110, 32, 0.95, 1.5), hiss(300, 60, 0.6, [[0.01, 0.6], [0.5, 0]]));
  if (id === "rise") (hiss(300, 7000, 1.4, [[2.1, 0.7], [2.19, 0]]), tone(160, 900, 0.0001, 0.02));
  return encodeWav(await ac.startRendering());
}
