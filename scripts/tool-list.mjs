// Writes src/tools/list.ts: what every tool is called, needs and offers, without its code.
// Runs before each build, and with "npm run tools" after adding or changing a tool.
import { existsSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const [major, minor] = process.versions.node.split(".").map(Number);
if (!registerHooks || major < 22 || (major === 22 && minor < 18)) {
  console.log("Tool list left as it is (rebuilding it needs Node 22.18 or newer).");
  process.exit(0);
}
registerHooks({
  resolve(spec, ctx, next) {
    const p = spec.startsWith("@/") ? resolve(root, "src", spec.slice(2)) : spec.startsWith(".") && ctx.parentURL?.startsWith("file:") ? resolve(dirname(fileURLToPath(ctx.parentURL)), spec) : null;
    if (p && !p.includes("node_modules")) for (const x of ["", ".ts", ".tsx", "/index.ts"]) if (existsSync(p + x) && statSync(p + x).isFile()) return { url: pathToFileURL(p + x).href, shortCircuit: true };
    return next(spec, ctx);
  },
});
const load = (p) => import(pathToFileURL(resolve(root, p)).href);

/** Tools that also belong in another section. */
const ALSO = { "speech-to-text": ["voice"], "voice-changer": ["voice"], "voice-recorder": ["voice"], "remove-silence": ["voice"], "noise-reduction": ["voice"], "ai-subtitle-generator": ["voice"], "text-to-srt": ["voice"], "remove-background": ["images"], "upscale-image": ["images"], "base64-to-image": ["images"] };
const KEEP = ["id", "name", "category", "also", "blurb", "keywords", "input", "output", "options", "ai", "works", "live", "badge"];
const { MODULES } = await load("src/tools/modules.ts");
const { SAMPLES } = await load("src/tools/samples.ts");
const seen = new Set(), list = [], full = [], more = {};
for (const [m, get] of Object.entries(MODULES))
  for (const t of await get()) {
    if (seen.has(t.id)) throw new Error(`Duplicate tool id: ${t.id}`);
    seen.add(t.id);
    const o = Object.fromEntries(KEEP.filter((k) => t[k] !== undefined).map((k) => [k, t[k]]));
    if (o.input?.kind === "text" && !o.input.sample && SAMPLES[t.id]) o.input = { ...o.input, sample: SAMPLES[t.id] };
    if (ALSO[t.id]) o.also = [...new Set([...(o.also ?? []), ...ALSO[t.id]])];
    JSON.stringify(o, (k, v) => {
      if (typeof v === "function") throw new Error(`${t.id}: "${k}" can't be a function`);
      return v;
    });
    // Search words, settings and samples are heavy, and a page needs only its own, so they go into more.ts.
    const extra = {};
    if (o.keywords?.length) extra.k = o.keywords;
    if (o.options?.length) extra.o = o.options;
    if (o.input) { const { sample, placeholder, ...keep } = o.input; if (sample || placeholder) { extra.i = { ...(placeholder && { placeholder }), ...(sample && { sample }) }; o.input = keep; } }
    more[t.id] = extra;
    delete o.keywords;
    delete o.options;
    full.push({ ...o, options: extra.o, input: o.input && { ...o.input, ...extra.i }, m });
    list.push({ ...o, m, ...(t.run && { run: 1 }), ...(t.app && { app: 1 }) });
  }
const out = `// Made by scripts/tool-list.mjs. Don't edit: change the tool itself, then run "npm run tools".\nexport const LIST: string = ${JSON.stringify(JSON.stringify(list))};\n`;
const put = (p, text) => (!existsSync(resolve(root, p)) || readFileSync(resolve(root, p), "utf8") !== text) && writeFileSync(resolve(root, p), text);
put("src/tools/list.ts", out);
put("src/tools/more.ts", `// Made by scripts/tool-list.mjs. Search words (k), settings (o) and samples (i) of every tool. See lib/about.ts.\nexport const MORE: string = ${JSON.stringify(JSON.stringify(more))};\n`);
console.log(`${list.length} tools listed.`);

// The icon drawings go into one picture file, so they don't weigh down the scripts.
const { PATHS } = await load("src/lib/glyph-paths.ts");
const { createHash } = await import("node:crypto");
const names = Object.keys(PATHS);
const svg = `<svg xmlns="http://www.w3.org/2000/svg">${names.map((n) => (PATHS[n][0] ? `<path id="g-${n}-t" d="${PATHS[n][0]}"/>` : "") + `<path id="g-${n}" d="${PATHS[n][1]}"/>`).join("")}</svg>`;
put("public/glyphs.svg", svg);
put(
  "src/lib/glyph-names.ts",
  `// Made by scripts/tool-list.mjs from glyph-paths.ts. The drawings are in public/glyphs.svg.
export const GLYPH_FILE = "/glyphs.svg?v=${createHash("sha1").update(svg).digest("hex").slice(0, 8)}";
/** Icons with a tinted shape under the outline. */
export const TINTED = new Set("${names.filter((n) => PATHS[n][0]).join(" ")}".split(" "));
/** Icons drawn as one outline. */
export const SOLO = new Set("${names.filter((n) => !PATHS[n][0]).join(" ")}".split(" "));
`,
);

// Real examples for the guides: what a text tool gives for its own sample. Only answers that never change are kept.
const examples = {};
for (const t of full) {
  const sample = t.input?.kind === "text" && !t.ai && t.input.sample;
  if (!sample || t.output !== "text" || sample.length > 700) continue;
  const opts = Object.fromEntries((t.options ?? []).map((o) => [o.key, o.default]));
  const once = async () => {
    const real = (await MODULES[t.m]()).find((x) => x.id === t.id);
    const r = await Promise.race([real.run([{ kind: "text", text: sample }], opts, { progress() {}, signal: new AbortController().signal }), new Promise((_, no) => setTimeout(() => no(new Error("slow")), 1500).unref())]);
    return r.length === 1 && r[0].kind === "text" ? r[0].text : "";
  };
  try {
    const a = await once(), b = await once();
    if (a && a === b && a.length <= 900 && a !== sample && !a.includes(String(new Date().getFullYear()))) examples[t.id] = a;
  } catch {} // needs a browser
}
put("src/guides/examples.json", JSON.stringify(examples));
console.log(`${Object.keys(examples).length} examples for the guides.`);
process.exit(0);
