// Markdown to safe HTML with tables, task lists, maths and coloured code.
import katex from "katex";
import { Marked, type Tokens } from "marked";
import { esc, highlight } from "./highlight";

const safe = (u: string) => (/^(https?:|mailto:|tel:|#|\.{0,2}\/|[\w-]+(\.[\w-]+)*(\/|$|#))/i.test(u.trim()) && !/^\s*(javascript|data|vbscript):/i.test(u) ? u : "#");
const LANG: Record<string, string> = { javascript: "js", typescript: "js", ts: "js", jsx: "js", tsx: "js", python: "py", bash: "sh", shell: "sh", "c++": "c", cpp: "c", markdown: "md", xml: "html" };
export const math = (tex: string, display: boolean, output: "html" | "mathml" = "html") => katex.renderToString(tex, { displayMode: display, throwOnError: false, output, strict: false, trust: false });
export const slug = (s: string) => s.toLowerCase().replace(/<[^>]+>/g, "").replace(/[^\p{L}\p{N}\s-]/gu, "").trim().replace(/\s+/g, "-");

export function mdHtml(src: string, mode: "html" | "mathml" = "html"): string {
  const used = new Map<string, number>();
  const m = new Marked({ gfm: true, breaks: false });
  m.use({
    extensions: [
      { name: "mathBlock", level: "block", start: (s: string) => s.indexOf("$$"), tokenizer: (s: string) => { const x = /^\$\$([\s\S]+?)\$\$(?:\n|$)/.exec(s); return x ? { type: "mathBlock", raw: x[0], text: x[1].trim() } : undefined; }, renderer: (t: Tokens.Generic) => `<div class="math">${math(t.text, true, mode)}</div>` },
      { name: "mathInline", level: "inline", start: (s: string) => s.indexOf("$"), tokenizer: (s: string) => { const x = /^\$(?!\s)((?:\\.|[^$\\\n])+?)(?<!\s)\$(?!\d)/.exec(s); return x ? { type: "mathInline", raw: x[0], text: x[1] } : undefined; }, renderer: (t: Tokens.Generic) => math(t.text, false, mode) },
    ],
    renderer: {
      html: (t: Tokens.HTML | Tokens.Tag) => (/^<(br|hr)\s*\/?>\s*$/i.test(t.text) ? t.text : /^<\/?(kbd|mark|sub|sup|u|details|summary)>$/i.test(t.text.trim()) ? t.text : /^<!--[\s\S]*-->\s*$/.test(t.text) ? "" : esc(t.text)),
      heading(t: Tokens.Heading) {
        const b = slug(t.text), n = used.get(b) ?? 0;
        used.set(b, n + 1);
        return `<h${t.depth} id="${esc(n ? `${b}-${n}` : b)}">${this.parser.parseInline(t.tokens)}</h${t.depth}>\n`;
      },
      code: (t: Tokens.Code) => { const l = (t.lang ?? "").split(/\s/)[0].toLowerCase(); return `<pre><code>${highlight(t.text, LANG[l] ?? (/^(js|py|java|c|html|css|json|sql|sh|md)$/.test(l) ? l : "txt"))}</code></pre>\n`; },
      link(t: Tokens.Link) { const u = safe(t.href); return `<a href="${esc(u)}"${t.title ? ` title="${esc(t.title)}"` : ""}${u[0] === "#" ? "" : ' target="_blank" rel="noopener noreferrer"'}>${this.parser.parseInline(t.tokens)}</a>`; },
      image: (t: Tokens.Image) => (/^(https?:|data:image\/(png|jpe?g|gif|webp);|blob:|\.{0,2}\/|[\w-]+[./])/i.test(t.href) ? `<img src="${esc(t.href)}" alt="${esc(t.text)}" loading="lazy">` : esc(t.text)),
    },
  });
  return m.parse(src, { async: false }) as string;
}

export const DOC_CSS = `body{font:16px/1.65 system-ui,-apple-system,"Segoe UI",sans-serif;color:#1d2521;background:#fff;max-width:760px;margin:40px auto;padding:0 20px}h1,h2,h3,h4{line-height:1.25;margin:1.6em 0 .5em}h1{font-size:2em;margin-top:0}h2{font-size:1.5em;border-bottom:1px solid #dfe5e0;padding-bottom:.25em}pre{background:#f4f6f3;padding:14px;border-radius:10px;overflow:auto;font-size:14px;line-height:1.55}code{font-family:ui-monospace,Consolas,monospace;font-size:.92em}:not(pre)>code{background:#eef2ed;padding:.15em .35em;border-radius:5px}blockquote{border-left:4px solid #9dbf9f;margin:1em 0;padding:.1em 1em;color:#4c5a52}table{border-collapse:collapse;width:100%}th,td{border:1px solid #d5ddd6;padding:7px 10px;text-align:left}th{background:#f1f5f0}img{max-width:100%;border-radius:8px}a{color:#2b7a46}hr{border:0;border-top:1px solid #dfe5e0;margin:2em 0}.math{overflow-x:auto;text-align:center;margin:1em 0}li:has(>input){list-style:none;margin-left:-1.4em}.hl-kw{color:#8a2f7a}.hl-str{color:#1f7a3f}.hl-num{color:#b35309}.hl-com{color:#6e7a72}.hl-fn{color:#1c62a8}.hl-type{color:#8a6400}@media print{body{margin:0;max-width:none;padding:0}pre,table,img,blockquote{break-inside:avoid}h1,h2,h3{break-after:avoid}}`;
export const mdPage = (src: string, title: string) => `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><style>${DOC_CSS}</style></head><body>\n${mdHtml(src, "mathml")}\n</body></html>`;

/** Print one HTML page through a hidden frame ("Save as PDF" in the print window). */
export function printHtml(html: string) {
  const f = document.createElement("iframe");
  f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
  f.srcdoc = html;
  f.onload = () => {
    f.contentWindow!.onafterprint = () => f.remove();
    setTimeout(() => (f.contentWindow!.focus(), f.contentWindow!.print()), 150);
  };
  document.body.append(f);
}
