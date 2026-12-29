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
  // qpdf: PDF passwords
  ["@neslinesli93/qpdf-wasm/dist/qpdf.js", "qpdf/qpdf.js"],
  ["@neslinesli93/qpdf-wasm/dist/qpdf.wasm", "qpdf/qpdf.wasm"],
  // QR code and barcode reader
  ["zxing-wasm/dist/reader/zxing_reader.wasm", "zxing/zxing_reader.wasm"],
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
// Fonts for the font tools
for (const [f, w] of Object.entries({ "playfair-display": [400, 700], "source-sans-3": [400, 700], montserrat: [400, 700], merriweather: [400, 700], "space-grotesk": [400, 700], inter: [400, 700], poppins: [400, 700], lora: [400, 700], "dm-serif-display": [400], "dm-sans": [400, 700], oswald: [400, 700], "open-sans": [400, 700], "bebas-neue": [400], fraunces: [400, 700], "work-sans": [400, 700], "libre-baskerville": [400, 700], nunito: [400, 700], syne: [400, 700], "archivo-black": [400], "cormorant-garamond": [400, 700], raleway: [400, 700] })) {
  for (const k of w) {
    const src = join(nm, "@fontsource", f, "files", `${f}-latin-${k}-normal.woff2`);
    if (!existsSync(src)) continue;
    mkdirSync(join(out, "fonts"), { recursive: true });
    cpSync(src, join(out, "fonts", `${f}-${k}.woff2`));
    n++;
  }
}
// Hindi letters for the Hindi version of the site
for (const k of [400, 600]) cpSync(join(nm, "@fontsource/poppins/files", `poppins-devanagari-${k}-normal.woff2`), join(out, "fonts", `poppins-devanagari-${k}.woff2`));
// The same families as files a PDF can hold (WOFF 1, which the browser can unpack itself)
for (const f of ["source-sans-3", "open-sans", "inter", "montserrat", "poppins", "lora", "merriweather", "playfair-display", "cormorant-garamond"]) {
  for (const k of [400, 700]) for (const i of ["", "-italic"]) for (const x of ["", "-ext"]) {
    const src = join(nm, "@fontsource", f, "files", `${f}-latin${x}-${k}-${i ? "italic" : "normal"}.woff`);
    if (!existsSync(src)) { console.warn("missing", src); continue; }
    mkdirSync(join(out, "pdf-fonts"), { recursive: true });
    cpSync(src, join(out, "pdf-fonts", `${f}-${k}${i}${x}.woff`));
    n++;
  }
}
const ort = join(nm, "onnxruntime-web", "dist");
if (existsSync(ort)) {
  mkdirSync(join(out, "ort"), { recursive: true });
  for (const f of readdirSync(ort)) {
    if (/^ort-wasm-simd-threaded(\.asyncify)?\.(wasm|mjs)$/.test(f)) { cpSync(join(ort, f), join(out, "ort", f)); n++; }
  }
}
console.log(`Kitnuvo: copied ${n} offline assets to public/vendor`);
