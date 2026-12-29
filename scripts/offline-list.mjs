// After a build: lists the scripts and styles, so the service worker can save them all for offline use.
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
const dir = resolve(process.env.KIT_DIST || ".next", "static");
const files = readdirSync(dir, { recursive: true }).map((f) => String(f).replace(/\\/g, "/")).filter((f) => /\.(js|css|woff2)$/.test(f) && !/_(build|ssg)Manifest/.test(f));
const glyphs = readFileSync("src/lib/glyph-names.ts", "utf8").match(/\/glyphs\.svg\?v=\w+/)[0];
writeFileSync(resolve(dir, "offline.json"), JSON.stringify([...files.map((f) => `/_next/static/${f}`), glyphs]));
console.log(`${files.length} files listed for offline use.`);
