// Copies ffmpeg.wasm, the OCR engine, OCR language data, PDF worker and AI runtime (WebAssembly) into /public/vendor
// so Kitnuvo works offline with no CDN and no API keys. Runs automatically after `npm install`.
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";

const nm = join(process.cwd(), "node_modules");
const out = join(process.cwd(), "public", "vendor");
const files = [
  ["tesseract.js/dist/worker.min.js", "tess/worker.min.js"],
  ["tesseract.js-core/tesseract-core-lstm.wasm.js", "tess/core/tesseract-core-lstm.wasm.js"],
  ["tesseract.js-core/tesseract-core-simd-lstm.wasm.js", "tess/core/tesseract-core-simd-lstm.wasm.js"],
  ["tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js", "tess/core/tesseract-core-relaxedsimd-lstm.wasm.js"],
  ["@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz", "tess/lang/eng.traineddata.gz"],
  ["pdfjs-dist/build/pdf.worker.min.mjs", "pdf/pdf.worker.min.mjs"],
  ["sql.js/dist/sql-wasm.js", "sql/sql-wasm.js"],
  ["sql.js/dist/sql-wasm.wasm", "sql/sql-wasm.wasm"],
  // ffmpeg.wasm: video and audio conversion, fully offline
  ["@ffmpeg/core/dist/esm/ffmpeg-core.js", "ffmpeg/ffmpeg-core.js"],
  ["@ffmpeg/core/dist/esm/ffmpeg-core.wasm", "ffmpeg/ffmpeg-core.wasm"],
  ["@ffmpeg/ffmpeg/dist/esm/worker.js", "ffmpeg/worker.js"],
  ["@ffmpeg/ffmpeg/dist/esm/const.js", "ffmpeg/const.js"],
  ["@ffmpeg/ffmpeg/dist/esm/errors.js", "ffmpeg/errors.js"],
];
let n = 0;
for (const [from, to] of files) {
  const src = join(nm, from);
  if (!existsSync(src)) continue;
  const dest = join(out, to);
  mkdirSync(join(dest, ".."), { recursive: true });
  cpSync(src, dest);
  n++;
}
const ort = join(nm, "onnxruntime-web", "dist");
if (existsSync(ort)) {
  mkdirSync(join(out, "ort"), { recursive: true });
  for (const f of readdirSync(ort)) {
    if (/^ort-wasm-simd-threaded(\.asyncify)?\.(wasm|mjs)$/.test(f)) { cpSync(join(ort, f), join(out, "ort", f)); n++; }
  }
}
console.log(`Kitnuvo: copied ${n} offline assets to public/vendor`);
