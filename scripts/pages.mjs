// Makes the folders for each tool's own page: /merge-pdf, /hi/merge-pdf and /ta/merge-pdf.
// Their names have brackets, which GitHub's upload page skips, so they are made here before each build.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
for (const [dir, lang] of [["[slug]", "en"], ["hi/[slug]", "hi"], ["ta/[slug]", "ta"]]) {
  const file = resolve(root, "src/app", dir, "page.tsx");
  const text = `// Made by scripts/pages.mjs. The page itself is in src/guides/page.tsx.
import { pages } from "@/guides/page";
const p = pages("${lang}");
export const dynamicParams = true;
export const generateStaticParams = p.params;
export const generateMetadata = p.meta;
export default p.Page;
`;
  mkdirSync(dirname(file), { recursive: true });
  if (!existsSync(file) || readFileSync(file, "utf8") !== text) writeFileSync(file, text);
}
// Each tool's guide: /guide/merge-pdf.
for (const [dir, lang] of [["guide/[id]", "en"], ["hi/guide/[id]", "hi"], ["ta/guide/[id]", "ta"]]) {
  const file = resolve(root, "src/app", dir, "page.tsx");
  const text = `// Made by scripts/pages.mjs. The page itself is in src/guides/guide.tsx.
import { guides } from "@/guides/guide";
const p = guides("${lang}");
export const dynamicParams = true;
export const generateStaticParams = () => [];
export const generateMetadata = p.meta;
export default p.Page;
`;
  mkdirSync(dirname(file), { recursive: true });
  if (!existsSync(file) || readFileSync(file, "utf8") !== text) writeFileSync(file, text);
}
