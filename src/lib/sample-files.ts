// Made-up files, so any tool can be tried without having one ready. Drawn on the spot, nothing is downloaded.
import { canvasBlob, encodeWav, file, makeCanvas, pdfLib } from "./helpers";
import type { Item, Tool } from "./types";

/** A made-up landscape, so people can try an editor without a photo. */
export function samplePhoto(w = 1600, h = 1067): HTMLCanvasElement {
  const { canvas, ctx: c } = makeCanvas(w, h);
  const g = c.createLinearGradient(0, 0, 0, h * 0.7);
  g.addColorStop(0, "#35597a");
  g.addColorStop(0.55, "#e8a77b");
  g.addColorStop(1, "#f8dfae");
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  const s = c.createRadialGradient(w * 0.68, h * 0.42, 0, w * 0.68, h * 0.42, w * 0.3);
  s.addColorStop(0, "rgb(255 248 220 / .95)");
  s.addColorStop(0.16, "rgb(255 236 180 / .75)");
  s.addColorStop(1, "rgb(255 220 160 / 0)");
  c.fillStyle = s;
  c.fillRect(0, 0, w, h);
  const cols = ["#8d8fa3", "#5f6f80", "#3e5a5c", "#24443d", "#132a24"];
  cols.forEach((col, i) => {
    c.fillStyle = col;
    c.beginPath();
    c.moveTo(0, h);
    for (let x = 0; x <= w; x += 6) c.lineTo(x, h * (0.48 + i * 0.105) + Math.sin(x / (210 - i * 26) + i * 2.1) * h * (0.075 - i * 0.006) + Math.sin(x / (61 - i * 5) + i) * h * 0.018);
    c.lineTo(w, h);
    c.fill();
  });
  c.fillStyle = "#0d1f1a";
  for (let i = 0; i < 46; i++) {
    const x = ((i * 137.5) % 100) / 100 * w, b = h * (0.9 + ((i * 53) % 20) / 130), t = h * (0.09 + ((i * 31) % 17) / 160);
    c.beginPath();
    c.moveTo(x, b - t);
    c.lineTo(x + t * 0.24, b);
    c.lineTo(x - t * 0.24, b);
    c.fill();
  }
  return canvas;
}

/** A small finished-looking document, for trying things without a file. */
export async function samplePdf(): Promise<File> {
  const { PDFDocument, StandardFonts, rgb } = await pdfLib();
  const d = await PDFDocument.create();
  const b = await d.embedFont(StandardFonts.HelveticaBold), t = await d.embedFont(StandardFonts.Helvetica);
  const ink = rgb(0.1, 0.18, 0.14), green = rgb(0.18, 0.5, 0.33);
  const P = (title: string, body: string[], n: number) => {
    const p = d.addPage([595, 842]);
    p.drawRectangle({ x: 0, y: 812, width: 595, height: 30, color: green });
    p.drawText(title, { x: 56, y: 730, size: 28, font: b, color: ink });
    body.forEach((l, i) => p.drawText(l, { x: 56, y: 688 - i * 22, size: 12.5, font: t, color: ink }));
    p.drawText(`Page ${n}`, { x: 520, y: 30, size: 10, font: t, color: ink });
    return p;
  };
  const p1 = P("Internship agreement", ["This letter confirms a summer internship between Sunrise Labs and the student", "named below. It runs for eight weeks from 4 May and includes a monthly stipend.", "", "The student will work with the web team, attend the weekly review, and hand in a", "short report at the end. Either side may end the arrangement with one week's notice.", "", "Please read the terms on the next page, then sign and date below."], 1);
  for (const [x, l] of [[56, "Student signature"], [330, "Date"]] as const) (p1.drawLine({ start: { x, y: 330 }, end: { x: x + 200, y: 330 }, thickness: 1, color: ink }), p1.drawText(l, { x, y: 314, size: 10, font: t, color: ink }));
  P("Terms", ["1. Working hours are 10 am to 5 pm, Monday to Friday.", "2. Code written during the internship belongs to Sunrise Labs.", "3. The student may show finished public work in a portfolio.", "4. Travel within the city is paid back every Friday.", "5. Private customer data must never leave the office."], 2);
  P("Contacts", ["Mentor: Priya Nair, priya@example.com", "Office: 12 Lake Road, Chennai", "Phone: 044 5550 0142"], 3);
  return new File([(await d.save()) as BlobPart], "agreement.pdf", { type: "application/pdf" });
}

/** A clear page of writing, for the tools that read text in pictures. */
function sampleNotes(): HTMLCanvasElement {
  const { canvas, ctx: c } = makeCanvas(1200, 900);
  c.fillStyle = "#fffdf6";
  c.fillRect(0, 0, 1200, 900);
  c.fillStyle = "#1d2b26";
  c.font = "700 56px Georgia, serif";
  c.fillText("Photosynthesis", 90, 130);
  c.font = "36px Georgia, serif";
  ["Plants turn sunlight, water and carbon dioxide", "into glucose and oxygen.", "", "It happens in the chloroplasts, mostly in the", "leaves. Chlorophyll absorbs red and blue light", "and reflects green, so leaves look green.", "", "Test on Friday: learn the equation."].forEach((l, i) => c.fillText(l, 90, 220 + i * 62));
  return canvas;
}

/** Six seconds of a soft tune. */
async function sampleTune(): Promise<Blob> {
  const ac = new OfflineAudioContext(1, 44100 * 6, 44100);
  [523, 659, 784, 1047, 784, 659, 587, 698, 880, 698, 659, 523].forEach((f, i) => {
    const o = ac.createOscillator(), g = ac.createGain(), t = i * 0.47;
    o.type = "triangle";
    o.frequency.value = f;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.03);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.9);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + 1);
  });
  return encodeWav(await ac.startRendering());
}

/** Tools whose job needs a particular file: a made-up one would only fail or confuse. */
const NOT = /qr|barcode|exif|metadata|passport|signature|heic|steg|unlock|decrypt|unzip|extract-zip|hidden|speech|transcri|subtitle|caption|karaoke|vocal|face|receipt|table|form|watermark-remov|remove-pdf-password|repair|outline|bookmark|attachment|silence|chapters|cover|password|restrict|pdf-add-image|audio-to-video|extract-pdf-images|watermark-remover|remove-.*watermark/;

type Kind = "photo" | "notes" | "pdf" | "tune";
/** What to offer for this tool, or null when a sample wouldn't help. */
export function sampleKind(t: Tool): Kind | null {
  if (t.input?.kind !== "files" || NOT.test(t.id)) return null;
  const a = t.input.accept;
  if (/ocr|(image|photo|picture|scan).*-to-(text|word)|handwrit/.test(t.id)) return "notes";
  if (/^image\/(\*|png|jpeg|webp|bmp)/.test(a) || a === "*/*") return "photo";
  if (a.includes("application/pdf")) return "pdf";
  if (/^(\.mp3,|\.wav,|\.m4a,|\.flac,)?audio\//.test(a) || (/^video/.test(a) && a.includes("audio/") && t.category === "audio")) return t.ai ? null : "tune";
  return null;
}

export async function sampleItems(t: Tool): Promise<Item[]> {
  const kind = sampleKind(t), spec = t.input?.kind === "files" ? t.input : null;
  if (!kind || !spec) return [];
  if (kind === "tune") {
    const tune = file(await sampleTune(), "sample-tune.wav");
    return spec.multiple && /join|merge|mix|crossfade/.test(t.id) ? [tune, { ...tune, name: "sample-tune-2.wav" }] : [tune];
  }
  if (kind === "pdf") {
    const one = await samplePdf();
    return spec.multiple && /merge|combine|interleave|compare/.test(t.id) ? [file(one, "agreement.pdf"), file(await samplePdf(), "agreement-copy.pdf")] : [file(one, "agreement.pdf")];
  }
  if (kind === "notes") return [file(await canvasBlob(sampleNotes(), "image/png"), "sample-notes.png")];
  const type = /^image\/(png|webp|bmp)/.exec(spec.accept)?.[1] === "png" && !spec.accept.includes("jpeg") ? "image/png" : /^image\/webp/.test(spec.accept) ? "image/webp" : "image/jpeg";
  const ext = type.slice(6).replace("jpeg", "jpg");
  const shot = async (w: number, h: number, n: string) => file(await canvasBlob(samplePhoto(w, h), type, 0.95), `${n}.${ext}`);
  // Tools that join pictures need more than one to show anything.
  if (spec.multiple && /pdf|video|collage|stitch|merge|combine|gif|contact|sprite|slideshow|compare|zip|batch/.test(t.id)) return Promise.all([shot(1600, 1067, "sunset"), shot(1200, 1200, "valley"), shot(1067, 1600, "ridge")]);
  return [await shot(1600, 1067, "sunset")];
}
