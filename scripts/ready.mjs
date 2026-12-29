// Runs before `npm install`. The site is uploaded to GitHub in several folders, and Vercel starts a build after each one.
// This stops those early builds until every folder has arrived, so visitors keep the present site until the new one is whole.
// On Vercel it also takes out files left over from the first version. It never deletes anything on your own computer.
import { createHash } from "node:crypto";
import { existsSync, readFileSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), ".."), at = (f) => resolve(root, f);
if (existsSync(at("scripts/upload-list.json"))) {
  const { folders, first, leftovers } = JSON.parse(readFileSync(at("scripts/upload-list.json"), "utf8"));
  const mark = (f) => createHash("sha1").update(readFileSync(at(f), "latin1").replace(/\r/g, ""), "latin1").digest("hex").slice(0, 12);
  // Missing, or still the first version's file.
  const waiting = Object.entries(folders).map(([name, files]) => [name, files.filter((f) => !existsSync(at(f)) || (first[f] && mark(f) === first[f]))]).filter(([, files]) => files.length);
  if (waiting.length) {
    console.error("\nKITNUVO IS NOT COMPLETE YET. This is normal while you are still uploading the folders.\nThe present site stays online. Still to upload:");
    for (const [name, files] of waiting) console.error(`  ${name}: ${files.length} files, for example ${files.slice(0, 3).join(", ")}`);
    console.error("");
    process.exit(1);
  }
  if (process.env.VERCEL) for (const f of leftovers) rmSync(at(f), { force: true });
  console.log("Kitnuvo: every uploaded folder is here.");
}
