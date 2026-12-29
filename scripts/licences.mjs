// Writes public/licences.txt: who made the fonts, icons and engines that ship with the site.
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
const dir = "node_modules/@fontsource", rows = [];
let ofl = "";
for (const f of readdirSync(dir)) {
  const t = readFileSync(`${dir}/${f}/LICENSE`, "utf8");
  if (!/SIL OPEN FONT LICENSE Version 1\.1/i.test(t)) throw new Error(`${f} is not under the SIL Open Font License`);
  const first = t.split("\n")[0].trim(), again = first.search(/ \S+\.ttf: /);
  rows.push(`- ${f}: ${again > 0 ? first.slice(0, again) : first}`);
  ofl ||= t.slice(t.indexOf("-----"));
}
const about = (n) => {
  const p = `node_modules/${n}/package.json`;
  return existsSync(p) ? JSON.parse(readFileSync(p, "utf8")).license : "";
};
const kit = ["@ffmpeg/core", "@ffmpeg/ffmpeg", "@huggingface/transformers", "onnxruntime-web", "tesseract.js", "pdf-lib", "pdfjs-dist", "jszip", "fflate", "lucide-react", "motion", "next", "react", "sonner"].map((n) => [n, about(n)]).filter(([, l]) => l).map(([n, l]) => `- ${n}: ${l}`);
writeFileSync("public/licences.txt", `KITNUVO: LICENCES OF THE PARTS IT USES

The Studio's templates, scenes, shapes and stickers were drawn for Kitnuvo in code, and so were the video editor's music and sound effects, which you may use anywhere. No stock photos, videos or music are included.

ICONS
- Phosphor Icons, MIT License, https://phosphoricons.com
- Lucide, ISC License, https://lucide.dev

ENGINES AND LIBRARIES
${kit.join("\n")}

ON-DEVICE MODELS THE STUDIO CAN FETCH WHEN YOU FIRST USE THEM (not included with the site)
- ormbg, for cut-outs: Apache-2.0, https://huggingface.co/onnx-community/ormbg-ONNX
- MODNet, for people: Apache-2.0, https://huggingface.co/Xenova/modnet
- Whisper tiny, for captions: MIT, https://github.com/openai/whisper

FONTS (all under the SIL Open Font License 1.1, copied below)
- Geist, Fredoka, Instrument Serif, Caveat, Audiowide: from Google Fonts, by their project authors
${rows.join("\n")}

${ofl.trim()}
`);
console.log("licences.txt written:", rows.length, "fonts,", kit.length, "libraries");
