// Gives the exact frame of a clip at any moment, for exporting. MP4 and MOV files are read and decoded directly, which is
// quick and never skips a frame. Anything else is stepped through with a video element.
import { fileUrl, seekTo } from "./media";
import { getAsset } from "./store";

export type Frames = { at(t: number): Promise<HTMLCanvasElement>; close(): void; how: string };
type Track = { codec: string; desc?: Uint8Array; w: number; h: number; turn: number; pts: Float64Array; off: Float64Array; size: Uint32Array; key: Uint8Array };

/* ---------- reading an MP4 ---------- */

type Box = { t: string; a: number; b: number };
function boxes(v: DataView, a: number, b: number): Box[] {
  const out: Box[] = [];
  while (a + 8 <= b) {
    let n = v.getUint32(a), h = 8;
    const t = String.fromCharCode(v.getUint8(a + 4), v.getUint8(a + 5), v.getUint8(a + 6), v.getUint8(a + 7));
    if (n === 1) (n = Number(v.getBigUint64(a + 8))), (h = 16);
    else if (n === 0) n = b - a;
    if (n < h || a + n > b) break;
    out.push({ t, a: a + h, b: a + n });
    a += n;
  }
  return out;
}
const hex = (n: number) => n.toString(16).padStart(2, "0");
function hevcName(d: Uint8Array) {
  const v = new DataView(d.buffer, d.byteOffset);
  let f = v.getUint32(2), r = 0;
  for (let i = 0; i < 32; i++) (r = (r << 1) | (f & 1)), (f >>>= 1);
  const c = [...d.subarray(6, 12)];
  while (c.length && !c.at(-1)) c.pop();
  return `hvc1.${["", "A", "B", "C"][d[1] >> 6]}${d[1] & 31}.${(r >>> 0).toString(16).toUpperCase()}.${d[1] & 32 ? "H" : "L"}${d[12]}${c.map((x) => "." + x.toString(16).toUpperCase()).join("")}`;
}
async function readMp4(f: Blob): Promise<Track> {
  const no = new Error("not a plain MP4");
  let at = 0, moov: DataView | null = null;
  for (let i = 0; at + 8 <= f.size && i < 200; i++) {
    const v = new DataView(await f.slice(at, at + 16).arrayBuffer());
    let n = v.getUint32(0);
    const t = String.fromCharCode(v.getUint8(4), v.getUint8(5), v.getUint8(6), v.getUint8(7));
    if (!i && !["ftyp", "moov", "wide", "mdat", "free", "skip"].includes(t)) throw no;
    if (n === 1) n = Number(v.getBigUint64(8));
    else if (n === 0) n = f.size - at;
    if (n < 8) throw no;
    if (t === "moof") throw no;
    if (t === "moov") {
      if (n > 80e6) throw no;
      moov = new DataView(await f.slice(at + 8, at + n).arrayBuffer());
    }
    at += n;
  }
  if (!moov) throw no;
  const v = moov, top = boxes(v, 0, v.byteLength), kid = (b: Box | undefined, ...path: string[]) => path.reduce<Box | undefined>((x, t) => x && boxes(v, x.a, x.b).find((y) => y.t === t), b);
  const mvhd = top.find((b) => b.t === "mvhd")!, whole = v.getUint32(mvhd.a + (v.getUint8(mvhd.a) ? 20 : 12));
  const trak = top.filter((b) => b.t === "trak").find((b) => { const h = kid(b, "mdia", "hdlr"); return h && v.getUint32(h.a + 8) === 0x76696465; });
  const stbl = kid(trak, "mdia", "minf", "stbl"), g = (t: string) => { const b = kid(stbl, t); if (!b) throw no; return b.a + 4; };
  if (!trak || !stbl) throw no;
  const tk = kid(trak, "tkhd")!, m = tk.a + (v.getUint8(tk.a) ? 52 : 40), turn = (Math.round((Math.atan2(v.getInt32(m + 4), v.getInt32(m)) * 2) / Math.PI) * 90 + 360) % 360;
  const md = kid(trak, "mdia", "mdhd")!, scale = v.getUint32(md.a + (v.getUint8(md.a) ? 20 : 12));
  // What kind of picture it holds
  const e = g("stsd") + 4, kind = String.fromCharCode(...[4, 5, 6, 7].map((i) => v.getUint8(e + i))), w = v.getUint16(e + 32), h = v.getUint16(e + 34), inner = boxes(v, e + 86, e + v.getUint32(e));
  const raw = (t: string) => { const b = inner.find((x) => x.t === t); if (!b) throw no; return new Uint8Array(v.buffer.slice(v.byteOffset + b.a, v.byteOffset + b.b)); };
  let codec: string, desc: Uint8Array | undefined;
  if (kind === "avc1" || kind === "avc3") (desc = raw("avcC")), (codec = `avc1.${hex(desc[1])}${hex(desc[2])}${hex(desc[3])}`);
  else if (kind === "hvc1" || kind === "hev1") (desc = raw("hvcC")), (codec = hevcName(desc));
  else throw no;
  const pasp = inner.find((x) => x.t === "pasp");
  if (pasp && v.getUint32(pasp.a) !== v.getUint32(pasp.a + 4)) throw no;
  // Which bytes and which moment each frame has
  const sz = g("stsz"), same = v.getUint32(sz), n = v.getUint32(sz + 4), size = new Uint32Array(n), off = new Float64Array(n), pts = new Float64Array(n), key = new Uint8Array(n);
  if (!n) throw no;
  for (let i = 0; i < n; i++) size[i] = same || v.getUint32(sz + 8 + i * 4);
  const co = kid(stbl, "stco"), chunks = co ? co.a + 4 : g("co64"), nc = v.getUint32(chunks), chunkAt = (i: number) => (co ? v.getUint32(chunks + 4 + i * 4) : Number(v.getBigUint64(chunks + 4 + i * 8)));
  const sc = g("stsc"), runs = v.getUint32(sc);
  for (let r = 0, s = 0; r < runs; r++) {
    const from = v.getUint32(sc + 4 + r * 12) - 1, per = v.getUint32(sc + 8 + r * 12), to = r + 1 < runs ? v.getUint32(sc + 4 + (r + 1) * 12) - 1 : nc;
    for (let c = from; c < to; c++) for (let k = 0, o = chunkAt(c); k < per && s < n; k++, s++) (off[s] = o), (o += size[s]);
  }
  const ts = g("stts");
  for (let r = 0, s = 0, t = 0; r < v.getUint32(ts); r++) for (let k = v.getUint32(ts + 4 + r * 8), d = v.getUint32(ts + 8 + r * 8); k > 0 && s < n; k--) (pts[s++] = t), (t += d);
  const ct = kid(stbl, "ctts");
  if (ct) for (let r = 0, s = 0, a = ct.a + 4; r < v.getUint32(a); r++) for (let k = v.getUint32(a + 4 + r * 8), d = v.getInt32(a + 8 + r * 8); k > 0 && s < n; k--) pts[s++] += d;
  const ss = kid(stbl, "stss");
  if (ss) for (let i = 0; i < v.getUint32(ss.a + 4); i++) key[v.getUint32(ss.a + 8 + i * 4) - 1] = 1;
  else key.fill(1);
  // Some files start their picture a little late, or skip the first frames
  let shift = 0;
  const el = kid(trak, "edts", "elst");
  if (el) {
    const v1 = v.getUint8(el.a), step = v1 ? 20 : 12;
    let used = 0;
    for (let i = 0; i < v.getUint32(el.a + 4); i++) {
      const p = el.a + 8 + i * step, dur = v1 ? Number(v.getBigUint64(p)) : v.getUint32(p), from = v1 ? Number(v.getBigInt64(p + 8)) : v.getInt32(p + 4);
      if (from < 0) shift += dur / whole;
      else if (!used++) shift -= from / scale;
    }
    if (used > 1) throw no;
  }
  for (let i = 0; i < n; i++) pts[i] = pts[i] / scale + shift;
  return { codec, desc, w, h, turn, pts, off, size, key };
}

/* ---------- decoding it ---------- */

class Direct implements Frames {
  how = "direct";
  private dec!: VideoDecoder;
  private q: VideoFrame[] = [];
  private cur: VideoFrame | null = null;
  private next = 0;
  private bad: Error | null = null;
  private done = false;
  private wake: (() => void) | null = null;
  private block: { a: number; d: Uint8Array } | null = null;
  private c = document.createElement("canvas");
  private x = this.c.getContext("2d")!;
  private shown: VideoFrame | null = null;
  constructor(private f: Blob, private k: Track, private cfg: VideoDecoderConfig) {
    const flip = k.turn % 180 !== 0;
    this.c.width = flip ? k.h : k.w;
    this.c.height = flip ? k.w : k.h;
    this.start(0);
  }
  private start(t: number) {
    if (this.dec && this.dec.state !== "closed") this.dec.close();
    this.q.forEach((x) => x.close());
    this.q = [];
    this.cur?.close();
    this.cur = null;
    this.done = false;
    const { pts, key } = this.k;
    this.next = 0;
    for (let i = 0; i < pts.length; i++) if (key[i] && pts[i] <= t + 1e-4) this.next = i;
    const dec: VideoDecoder = new VideoDecoder({ output: (fr) => (dec === this.dec ? (this.q.push(fr), this.wake?.()) : fr.close()), error: (e) => ((this.bad = e), this.wake?.()) });
    this.dec = dec;
    dec.configure(this.cfg);
    dec.addEventListener("dequeue", () => this.wake?.());
  }
  private async bytes(i: number) {
    const { off, size } = this.k, a = off[i], b = a + size[i];
    if (!this.block || a < this.block.a || b > this.block.a + this.block.d.length) this.block = { a, d: new Uint8Array(await this.f.slice(a, Math.max(b, a + 4e6)).arrayBuffer()) };
    return this.block.d.subarray(a - this.block.a, b - this.block.a);
  }
  async at(t: number) {
    const { pts, key } = this.k, us = t * 1e6 + 500;
    // Go back, or jump ahead when there is a better place to start from.
    let near = -1;
    for (let i = this.next; i < pts.length && pts[i] <= t; i++) if (key[i]) near = i;
    if ((this.cur && this.cur.timestamp > us + 1000) || (near > this.next + 40 && pts[near] < t)) this.start(t);
    for (;;) {
      if (this.bad) throw this.bad;
      while (this.q.length && (this.q[0].timestamp <= us || !this.cur)) (this.cur?.close(), (this.cur = this.q.shift()!));
      if (this.q.length || (this.done && this.cur)) break;
      if (this.next >= pts.length) {
        if (this.done) throw new Error("empty clip");
        await this.dec.flush();
        this.done = true;
        continue;
      }
      if (this.dec.decodeQueueSize < 6) {
        const i = this.next++;
        this.dec.decode(new EncodedVideoChunk({ type: key[i] ? "key" : "delta", timestamp: Math.round(pts[i] * 1e6), data: await this.bytes(i) }));
      } else await new Promise<void>((r) => { this.wake = () => ((this.wake = null), r()); setTimeout(r, 400); });
    }
    if (this.shown !== this.cur) {
      const { c, x, k } = this;
      x.setTransform(1, 0, 0, 1, c.width / 2, c.height / 2);
      x.rotate((k.turn * Math.PI) / 180);
      x.drawImage(this.cur!, -k.w / 2, -k.h / 2, k.w, k.h);
      this.shown = this.cur;
    }
    return this.c;
  }
  close() {
    if (this.dec.state !== "closed") this.dec.close();
    this.q.forEach((x) => x.close());
    this.q = [];
    this.cur?.close();
    this.cur = null;
  }
}

async function stepper(id: string): Promise<Frames> {
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = await fileUrl(id);
  await new Promise<void>((ok, no) => ((v.onloadeddata = () => ok()), (v.onerror = () => no(new Error("A clip couldn't be read.")))));
  const c = document.createElement("canvas"), x = c.getContext("2d")!;
  c.width = v.videoWidth;
  c.height = v.videoHeight;
  return {
    how: "stepped",
    async at(t) {
      await seekTo(v, t);
      x.drawImage(v, 0, 0, c.width, c.height);
      return c;
    },
    close: () => (v.removeAttribute("src"), v.load()),
  };
}
export async function framesOf(id: string): Promise<Frames> {
  const a = await getAsset(id);
  if (!a) throw new Error("A clip in this project is missing.");
  if (typeof VideoDecoder !== "undefined")
    try {
      const k = await readMp4(a.blob), cfg: VideoDecoderConfig = { codec: k.codec, codedWidth: k.w, codedHeight: k.h, description: k.desc };
      if ((await VideoDecoder.isConfigSupported(cfg)).supported) {
        const d = new Direct(a.blob, k, cfg);
        let slow: Frames | null = null;
        // If decoding ever trips, carry on by stepping through the clip.
        return { get how() { return slow ? "stepped" : d.how; }, async at(t) { if (!slow) try { return await d.at(t); } catch { d.close(); slow = await stepper(id); } return slow.at(t); }, close: () => (slow ? slow.close() : d.close()) };
      }
    } catch {}
  return stepper(id);
}
