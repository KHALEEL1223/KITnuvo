"use client";

import "katex/dist/katex.min.css";
import { Bold, CheckSquare, Code, Download, FileUp, Heading, ImageIcon, Italic, Link2, List, ListOrdered, Play, Printer, Quote, RotateCcw, Sigma, Strikethrough, Table2, Trash2 } from "lucide-react";
import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { CodeBox } from "@/components/code";
import { Chips, FileButton, saveBlob, Swatches } from "@/components/editor";
import { Button, CopyButton, Label, Range, cx } from "@/components/ui";
import { baseName, readText } from "@/lib/helpers";
import { math, mdHtml, mdPage, printHtml, slug } from "@/lib/markdown";
import { usePersist } from "./kit";

const MD = `# Weekend trip plan

A short plan for **two days in Kodaikanal**, with a budget everyone agreed on.

## Before we leave

- [x] Book the bus tickets
- [ ] Pack jackets, it gets *cold* at night
- [ ] Download offline maps

## Budget

| Item | Per person | People | Total |
| --- | --- | --- | --- |
| Bus | ₹900 | 4 | ₹3,600 |
| Stay | ₹1,200 | 4 | ₹4,800 |
| Food | ₹800 | 4 | ₹3,200 |

> Keep ₹500 aside for the lake boat ride.

## Maths works too

The average speed is $v = \\frac{d}{t}$, and for the curious:

$$\\int_0^1 x^2\\,dx = \\frac{1}{3}$$

\`\`\`js
const total = [3600, 4800, 3200].reduce((a, b) => a + b, 0);
console.log(\`Everyone pays ₹\${total / 4}\`);
\`\`\`
`;

/** Put text around the selection, or at the start of each selected line. */
function wrap(t: HTMLTextAreaElement, a: string, b = "", line = false) {
  t.focus();
  const { selectionStart: s, selectionEnd: e, value: v } = t;
  if (line) {
    const from = v.lastIndexOf("\n", s - 1) + 1, block = v.slice(from, e) || "";
    const rows = block.split("\n"), had = rows.every((r) => r.startsWith(a));
    const next = rows.map((r, i) => (had ? r.slice(a.length) : (a === "1. " ? `${i + 1}. ` : a) + r)).join("\n");
    t.setSelectionRange(from, e);
    document.execCommand("insertText", false, next);
    t.setSelectionRange(from, from + next.length);
    return;
  }
  const sel = v.slice(s, e);
  document.execCommand("insertText", false, a + sel + b);
  t.setSelectionRange(s + a.length, s + a.length + sel.length);
}

export function MarkdownEditor() {
  const [src, setSrc] = usePersist("markdown", MD);
  const [name, setName] = useState("document");
  const [view, setView] = useState<"both" | "write" | "read">("both");
  const ta = useRef<HTMLTextAreaElement>(null);
  const read = useRef<HTMLDivElement>(null);
  const late = useDeferredValue(src);
  const html = useMemo(() => mdHtml(late), [late]);
  const heads = useMemo(() => { const seen = new Map<string, number>(); return [...late.replace(/```[\s\S]*?```/g, "").matchAll(/^(#{1,4})\s+(.+)$/gm)].map((m) => { const s = slug(m[2]), n = seen.get(s) ?? 0; seen.set(s, n + 1); return { d: m[1].length, t: m[2].replace(/[*_`]/g, ""), id: n ? `${s}-${n}` : s }; }); }, [late]);
  const words = (late.match(/[\p{L}\p{N}'’]+/gu) ?? []).length;
  const B = ({ i: I, l, on }: { i: typeof Bold; l: string; on: (t: HTMLTextAreaElement) => void }) => (
    <button type="button" title={l} aria-label={l} disabled={view === "read"} onMouseDown={(e) => e.preventDefault()} onClick={() => on(ta.current!)} className="grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-surface hover:text-fg disabled:opacity-40"><I className="size-4" /></button>
  );
  useEffect(() => {
    if (matchMedia("(max-width: 900px)").matches) setView("write");
  }, []);
  return (
    <div className="glass overflow-hidden rounded-3xl">
      <div className="flex flex-wrap items-center gap-1 border-b border-line p-2.5">
        <B i={Heading} l="Heading" on={(t) => wrap(t, "## ", "", true)} />
        <B i={Bold} l="Bold" on={(t) => wrap(t, "**", "**")} />
        <B i={Italic} l="Italic" on={(t) => wrap(t, "*", "*")} />
        <B i={Strikethrough} l="Strikethrough" on={(t) => wrap(t, "~~", "~~")} />
        <B i={List} l="List" on={(t) => wrap(t, "- ", "", true)} />
        <B i={ListOrdered} l="Numbered list" on={(t) => wrap(t, "1. ", "", true)} />
        <B i={CheckSquare} l="Tick list" on={(t) => wrap(t, "- [ ] ", "", true)} />
        <B i={Quote} l="Quote" on={(t) => wrap(t, "> ", "", true)} />
        <B i={Code} l="Code" on={(t) => (t.value.slice(t.selectionStart, t.selectionEnd).includes("\n") ? wrap(t, "```\n", "\n```") : wrap(t, "`", "`"))} />
        <B i={Link2} l="Link" on={(t) => wrap(t, "[", "](https://)")} />
        <B i={ImageIcon} l="Picture" on={(t) => wrap(t, "![", "](https://)")} />
        <B i={Table2} l="Table" on={(t) => wrap(t, "\n| Name | Amount |\n| --- | --- |\n| ", " |  |\n")} />
        <B i={Sigma} l="Formula" on={(t) => wrap(t, "$", "$")} />
        <span className="flex-1" />
        <Chips value={view} onChange={setView} options={[["write", "Write"], ["both", "Both"], ["read", "Read"]]} />
      </div>
      <div className={cx("grid", view === "both" && "md:grid-cols-2")}>
        {view !== "read" && <CodeBox value={src} onChange={setSrc} lang="md" label="Markdown" wrap areaRef={ta} className="h-[64vh] !rounded-none !border-0" size={14.5} onScroll={(p) => view === "both" && read.current && (read.current.scrollTop = p * (read.current.scrollHeight - read.current.clientHeight))} />}
        {view !== "write" && (
          <div ref={read} className={cx("h-[64vh] overflow-auto p-6", view === "both" && "border-t border-line md:border-l md:border-t-0")}>
            {view === "read" && heads.length > 2 && (
              <nav aria-label="Contents" className="mb-6 rounded-xl border border-line bg-surface p-4 text-sm">
                <div className="mb-1.5 font-semibold">Contents</div>
                {heads.map((h) => <a key={h.id} href={`#${h.id}`} onClick={(e) => { e.preventDefault(); void read.current?.querySelector(`#${CSS.escape(h.id)}`)?.scrollIntoView({ behavior: "smooth" }); }} className="block py-0.5 text-muted hover:text-fg" style={{ paddingLeft: (h.d - 1) * 14 }}>{h.t}</a>)}
              </nav>
            )}
            <div className={cx("doc", view === "read" && "mx-auto max-w-3xl")} dangerouslySetInnerHTML={{ __html: html }} />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 border-t border-line p-2.5">
        <span className="px-1.5 text-[13px] text-muted">{words.toLocaleString("en-IN")} words, about {Math.max(1, Math.round(words / 220))} min to read</span>
        <span className="flex-1" />
        <FileButton size="sm" variant="soft" accept=".md,.markdown,.txt,text/*" onFiles={async (f) => (setSrc(await readText(f[0])), setName(baseName(f[0].name)))}><FileUp className="size-4" /> Open</FileButton>
        <CopyButton text={src} />
        <Button size="sm" variant="soft" onClick={() => saveBlob(new Blob([src], { type: "text/markdown" }), `${name}.md`)}><Download className="size-4" /> .md</Button>
        <Button size="sm" variant="soft" onClick={() => saveBlob(new Blob([mdPage(src, heads[0]?.t ?? name)], { type: "text/html" }), `${name}.html`)}><Download className="size-4" /> Web page</Button>
        <Button size="sm" variant="primary" onClick={() => printHtml(mdPage(src, heads[0]?.t ?? name))}><Printer className="size-4" /> Print or PDF</Button>
      </div>
    </div>
  );
}

/* ---------- LaTeX ---------- */
const PAL: [string, [string, string][]][] = [
  ["Common", [["\\frac{a}{b}", "\\frac{a}{b}"], ["\\sqrt{x}", "\\sqrt{x}"], ["\\sqrt[n]{x}", "\\sqrt[n]{x}"], ["x^{2}", "x^{2}"], ["x_{i}", "x_{i}"], ["\\sum_{i=1}^{n}", "\\sum_{i=1}^{n} "], ["\\prod_{i=1}^{n}", "\\prod_{i=1}^{n} "], ["\\int_a^b", "\\int_{a}^{b} "], ["\\lim_{x\\to 0}", "\\lim_{x \\to 0} "], ["\\left(x\\right)", "\\left( x \\right)"], ["\\vec{v}", "\\vec{v}"], ["\\hat{y}", "\\hat{y}"], ["\\bar{x}", "\\bar{x}"], ["\\text{ab}", "\\text{text}"]]],
  ["Greek", "alpha beta gamma delta epsilon theta lambda mu pi rho sigma tau phi omega Gamma Delta Theta Lambda Sigma Phi Psi Omega".split(" ").map((g) => [`\\${g}`, `\\${g} `])],
  ["Signs", ["\\times", "\\div", "\\pm", "\\cdot", "\\neq", "\\approx", "\\leq", "\\geq", "\\infty", "\\partial", "\\nabla", "\\in", "\\notin", "\\subset", "\\cup", "\\cap", "\\forall", "\\exists", "\\to", "\\Rightarrow", "\\iff", "\\degree", "\\angle", "\\therefore"].map((g) => [g, `${g} `])],
  ["Layouts", [["\\begin{pmatrix}a&b\\\\c&d\\end{pmatrix}", "\\begin{pmatrix}\n  a & b \\\\\n  c & d\n\\end{pmatrix}"], ["f=\\begin{cases}x\\\\y\\end{cases}", "f(x) = \\begin{cases}\n  x^2 & x \\ge 0 \\\\\n  -x & x < 0\n\\end{cases}"], ["\\begin{aligned}a&=b\\\\&=c\\end{aligned}", "\\begin{aligned}\n  a &= b + c \\\\\n    &= d\n\\end{aligned}"], ["\\ce{H2O}", "\\mathrm{H_2O}"], ["\\overbrace{a+b}^{n}", "\\overbrace{a+b}^{n}"], ["\\binom{n}{k}", "\\binom{n}{k}"], ["\\boxed{x}", "\\boxed{x}"]]],
];
const READY: [string, string][] = [["Quadratic formula", "x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}"], ["Normal distribution", "f(x) = \\frac{1}{\\sigma\\sqrt{2\\pi}} e^{-\\frac{1}{2}\\left(\\frac{x-\\mu}{\\sigma}\\right)^2}"], ["Bayes", "P(A \\mid B) = \\frac{P(B \\mid A)\\,P(A)}{P(B)}"], ["Euler", "e^{i\\pi} + 1 = 0"], ["Softmax", "\\sigma(z)_i = \\frac{e^{z_i}}{\\sum_{j=1}^{K} e^{z_j}}"], ["Gradient descent", "\\theta_{t+1} = \\theta_t - \\eta \\nabla_\\theta J(\\theta_t)"], ["Maxwell", "\\begin{aligned}\n  \\nabla \\cdot \\mathbf{E} &= \\frac{\\rho}{\\varepsilon_0} \\\\\n  \\nabla \\cdot \\mathbf{B} &= 0 \\\\\n  \\nabla \\times \\mathbf{E} &= -\\frac{\\partial \\mathbf{B}}{\\partial t}\n\\end{aligned}"], ["Matrix", "A = \\begin{bmatrix}\n  1 & 2 & 3 \\\\\n  4 & 5 & 6\n\\end{bmatrix}"]];

let mathCss: Promise<string> | null = null;
/** KaTeX's style rules with its fonts written inside, so a saved picture looks right anywhere. */
function katexCss(): Promise<string> {
  return (mathCss ??= (async () => {
    let css = "";
    for (const s of document.styleSheets) {
      let rules: CSSRuleList;
      try { rules = s.cssRules; } catch { continue; }
      for (const r of rules) {
        if (r instanceof CSSFontFaceRule && /KaTeX/.test(r.cssText)) {
          const u = /url\("([^"]+\.woff2[^"]*)"\)/.exec(r.cssText)?.[1];
          if (!u) continue;
          const b = await (await fetch(new URL(u, s.href ?? location.href))).blob();
          const d = await new Promise<string>((ok) => { const f = new FileReader(); f.onload = () => ok(f.result as string); f.readAsDataURL(b); });
          css += `@font-face{font-family:${r.style.getPropertyValue("font-family")};font-weight:${r.style.getPropertyValue("font-weight") || 400};font-style:${r.style.getPropertyValue("font-style") || "normal"};src:url(${d}) format("woff2")}`;
        } else if (/katex/.test(r.cssText)) css += r.cssText;
      }
    }
    return css;
  })());
}
async function mathSvg(el: HTMLElement, color: string, bg: string): Promise<{ svg: string; w: number; h: number }> {
  const k = el.querySelector<HTMLElement>(".katex")!, r = k.getBoundingClientRect(), base = k.querySelector(".katex-html")!.getBoundingClientRect();
  const pad = 20, w = Math.ceil(Math.max(r.width, base.width)) + pad * 2, h = Math.ceil(Math.max(r.height, base.height)) + pad * 2;
  const c = el.cloneNode(true) as HTMLElement;
  c.querySelectorAll(".katex-mathml").forEach((x) => x.remove());
  c.removeAttribute("class");
  c.setAttribute("style", `color:${color};font-size:${getComputedStyle(el).fontSize};line-height:normal;display:flex;align-items:center;justify-content:center;width:${w}px;height:${h}px;${bg === "none" ? "" : `background:${bg}`}`);
  const st = document.createElement("style");
  st.textContent = (await katexCss()) + ".katex-display{margin:0!important}";
  c.prepend(st);
  c.setAttribute("xmlns", "http://www.w3.org/1999/xhtml");
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><foreignObject width="100%" height="100%">${new XMLSerializer().serializeToString(c)}</foreignObject></svg>`, w, h };
}

export function LatexEditor() {
  const [src, setSrc] = usePersist("latex", READY[0][1]);
  const [pal, setPal] = useState(PAL[0][0]);
  const [size, setSize] = useState(34);
  const [color, setColor] = useState("#111827");
  const [bg, setBg] = useState("#ffffff");
  const ta = useRef<HTMLTextAreaElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const html = useMemo(() => math(src || "\\;", true), [src]);
  const err = /class="katex-error" title="([^"]*)"/.exec(html)?.[1]?.replace(/&#x27;/g, "'").replace(/^ParseError: KaTeX parse error: /, "").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
  const png = async (copy: boolean) => {
    const { svg, w, h } = await mathSvg(box.current!, color, bg);
    const img = new Image();
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
    await img.decode();
    await new Promise((r) => setTimeout(r, 120)); // the fonts inside the picture need a moment
    const c = document.createElement("canvas");
    c.width = w * 4;
    c.height = h * 4;
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const b = await new Promise<Blob>((r, x) => c.toBlob((z) => (z ? r(z) : x(new Error("This browser can't save it as a picture. Use SVG."))), "image/png"));
    if (copy) (await navigator.clipboard.write([new ClipboardItem({ "image/png": b })]), toast.success("Copied. Paste it into Word or a chat"));
    else saveBlob(b, "formula.png");
  };
  const run = (f: Promise<unknown>) => void f.catch((e: Error) => toast.error(e.message));
  return (
    <div className="space-y-4">
      <div className="glass overflow-hidden rounded-3xl">
        <div className="grid min-h-56 place-items-center overflow-auto p-8" style={{ background: bg === "none" ? "repeating-conic-gradient(#0000000d 0 25%, transparent 0 50%) 0 0/20px 20px" : bg }}>
          <div ref={box} style={{ fontSize: size, color }} dangerouslySetInnerHTML={{ __html: html }} />
        </div>
        {err && <p role="alert" className="border-t border-line px-4 py-2 text-sm font-medium text-[var(--bad)]">{err}</p>}
        <div className="flex flex-wrap items-center gap-2 border-t border-line p-2.5">
          <Button size="sm" variant="primary" disabled={!!err} onClick={() => run(png(true))}>Copy picture</Button>
          <Button size="sm" variant="soft" disabled={!!err} onClick={() => run(png(false))}><Download className="size-4" /> PNG</Button>
          <Button size="sm" variant="soft" disabled={!!err} onClick={() => run(mathSvg(box.current!, color, bg).then((s) => saveBlob(new Blob([s.svg], { type: "image/svg+xml" }), "formula.svg")))}><Download className="size-4" /> SVG</Button>
          <Button size="sm" variant="soft" disabled={!!err} onClick={() => navigator.clipboard.writeText(math(src, true, "mathml").replace(/^<span class="katex">|<\/span>$/g, "")).then(() => toast.success("MathML copied. Word can paste it as an equation"))}>Copy MathML</Button>
          <CopyButton text={src} label="Copy LaTeX" />
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="glass space-y-3 rounded-3xl p-4">
          <CodeBox value={src} onChange={setSrc} lang="txt" label="LaTeX" wrap areaRef={ta} className="h-40" size={15} />
          <Chips value={pal} onChange={setPal} options={PAL.map(([n]) => [n, n] as const)} />
          <div className="flex flex-wrap gap-1.5">
            {PAL.find(([n]) => n === pal)![1].map(([show, put]) => (
              <button key={show} title={put} aria-label={put} onMouseDown={(e) => e.preventDefault()} onClick={() => { const t = ta.current!; t.focus(); document.execCommand("insertText", false, put); }} className="grid min-h-11 min-w-11 place-items-center rounded-lg border border-line bg-surface px-2 text-sm hover:bg-[var(--line)]" dangerouslySetInnerHTML={{ __html: math(show.replace("\\ce{H2O}", "\\mathrm{H_2O}"), false) }} />
            ))}
          </div>
        </div>
        <div className="glass space-y-4 self-start rounded-3xl p-4">
          <div>
            <Label>Start from</Label>
            <div className="flex flex-wrap gap-1.5">
              {READY.map(([n, t]) => <button key={n} onClick={() => setSrc(t)} className="rounded-lg border border-line bg-surface px-2.5 py-1.5 text-[13px] font-medium hover:bg-[var(--line)]">{n}</button>)}
            </div>
          </div>
          <Range label="Size" value={size} min={16} max={72} onChange={setSize} />
          <Swatches label="Colour" value={color} onChange={setColor} />
          <Swatches label="Background" none value={bg} onChange={setBg} />
        </div>
      </div>
    </div>
  );
}

/* ---------- playground ---------- */
type Src = { html: string; css: string; js: string };
const START: Record<string, Src> = {
  "Click counter": { html: `<main>\n  <h1>Tap the card</h1>\n  <button id="card">\n    <span id="n">0</span>\n    <small>taps</small>\n  </button>\n</main>`, css: `body {\n  margin: 0;\n  min-height: 100vh;\n  display: grid;\n  place-items: center;\n  font-family: system-ui;\n  background: linear-gradient(135deg, #f3f7ee, #cfe3c8);\n}\nmain { text-align: center; color: #20372a; }\n#card {\n  border: 0;\n  padding: 32px 56px;\n  border-radius: 24px;\n  color: white;\n  background: #2f7d4f;\n  cursor: pointer;\n  transition: transform .15s;\n}\n#card:active { transform: scale(.94); }\n#n { display: block; font-size: 64px; font-weight: 700; }`, js: `let n = 0;\nconst out = document.querySelector("#n");\n\ndocument.querySelector("#card").onclick = () => {\n  n++;\n  out.textContent = n;\n  console.log("Tapped", n, "times");\n};` },
  "Bouncing ball": { html: `<canvas id="c"></canvas>`, css: `body { margin: 0; background: #16251d; }\ncanvas { display: block; }`, js: `const c = document.querySelector("#c");\nconst x = c.getContext("2d");\nconst fit = () => { c.width = innerWidth; c.height = innerHeight; };\nfit();\naddEventListener("resize", fit);\n\nconst b = { x: 80, y: 80, vx: 4, vy: 3, r: 26 };\n(function draw() {\n  x.fillStyle = "rgba(22, 37, 29, .25)";\n  x.fillRect(0, 0, c.width, c.height);\n  b.x += b.vx;\n  b.y += b.vy;\n  if (b.x < b.r || b.x > c.width - b.r) b.vx *= -1;\n  if (b.y < b.r || b.y > c.height - b.r) b.vy *= -1;\n  x.fillStyle = "#f2b84b";\n  x.beginPath();\n  x.arc(b.x, b.y, b.r, 0, 7);\n  x.fill();\n  requestAnimationFrame(draw);\n})();` },
  "Empty page": { html: "", css: "", js: "" },
};
const CSS_START: Src = { html: `<div class="card">\n  <h2>Style me</h2>\n  <p>Change the CSS and watch this card.</p>\n  <button>Button</button>\n</div>`, css: `body {\n  display: grid;\n  place-items: center;\n  min-height: 100vh;\n  margin: 0;\n  background: #e9f0e6;\n  font-family: system-ui;\n}\n\n.card {\n  padding: 32px;\n  border-radius: 20px;\n  background: white;\n  box-shadow: 0 20px 50px #2f7d4f33;\n  transition: rotate .3s;\n}\n.card:hover { rotate: -2deg; }\n\nbutton {\n  border: 0;\n  border-radius: 10px;\n  padding: 10px 18px;\n  color: white;\n  background: #2f7d4f;\n}`, js: "" };
const JS_START: Src = { html: "", css: "", js: `// Press Run, or Ctrl + Enter\nconst marks = { Asha: 91, Ravi: 78, Meera: 85 };\n\nconst avg = Object.values(marks).reduce((a, b) => a + b) / 3;\nconsole.log("Average:", avg.toFixed(1));\n\nconst best = Object.entries(marks).sort((a, b) => b[1] - a[1])[0];\nconsole.log("Top score:", best);\n\nconsole.table(Object.entries(marks).map(([name, mark]) => ({ name, mark })));` };
type Log = { t: string; s: string; n: number };
// Runs inside the preview: sends console output and errors back to this page.
const HOOK = `(()=>{const S=(v,d=0)=>{if(typeof v==="string")return d?JSON.stringify(v):v;if(typeof v==="function")return "ƒ "+(v.name||"function")+"()";if(v instanceof Error)return v.name+": "+v.message;if(v instanceof Element)return "<"+v.tagName.toLowerCase()+(v.id?"#"+v.id:"")+">";if(v&&typeof v==="object"){if(d>3)return Array.isArray(v)?"[…]":"{…}";if(v instanceof Map)return "Map("+v.size+") "+S(Object.fromEntries(v),d+1);if(v instanceof Set)return "Set "+S([...v],d+1);if(v instanceof Date)return v.toISOString();if(Array.isArray(v))return "["+v.slice(0,100).map(x=>S(x,d+1)).join(", ")+(v.length>100?", …":"")+"]";return "{ "+Object.entries(v).slice(0,60).map(([k,x])=>k+": "+S(x,d+1)).join(", ")+" }"}return String(v)};const P=(t,a)=>parent.postMessage({kit:1,t,s:a.map(x=>S(x)).join(" ")},"*");for(const t of["log","info","warn","error","debug"]){const o=console[t].bind(console);console[t]=(...a)=>{P(t,a);o(...a)}}console.table=(r)=>{try{const L=Array.isArray(r)?r:Object.values(r),K=[...new Set(L.flatMap(x=>x&&typeof x==="object"?Object.keys(x):["value"]))],R=[K,...L.map(x=>K.map(k=>S(x&&typeof x==="object"?x[k]:x)))],W=K.map((_,i)=>Math.max(...R.map(z=>String(z[i]).length)));P("log",[R.map(z=>z.map((c,i)=>String(c).padEnd(W[i])).join("  ")).join("\\n")])}catch{P("log",[r])}};console.clear=()=>P("clear",[]);addEventListener("error",e=>P("error",[e.message+(e.lineno?" (line "+Math.max(1,e.lineno-(window.__L||0))+")":"")]));addEventListener("unhandledrejection",e=>P("error",["Unhandled: "+S(e.reason)]))})()`;
const pageOf = (s: Src, hook: boolean) => {
  const js = s.js.replace(/<\/script/gi, "<\\/script");
  const head = `<!doctype html>\n<html>\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>My page</title>\n${hook ? `<script>${HOOK}</script>\n` : ""}<style>\n${s.css}\n</style>\n</head>\n<body>\n${s.html}\n`;
  const shift = head.split("\n").length;
  return `${head}<script>${hook ? `window.__L=${shift};` : ""}\n${js}\n</script>\n</body>\n</html>`;
};

function Play_({ id, start, only }: { id: string; start: Src; only?: "css" | "js" }) {
  const [s, setS] = usePersist<Src>(id, start);
  const [tab, setTab] = useState<keyof Src>(only ?? "html");
  const [doc, setDoc] = useState("");
  const [n, setN] = useState(0);
  const [logs, setLogs] = useState<Log[]>([]);
  const [auto, setAuto] = useState(true);
  const [wide, setWide] = useState("100%");
  const f = useRef<HTMLIFrameElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const run = () => (setLogs([]), setDoc(pageOf(s, true)), setN((x) => x + 1));
  const now = useRef(run);
  now.current = run;
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => now.current(), 450);
    return () => clearTimeout(t);
  }, [s, auto]);
  useEffect(() => {
    const m = (e: MessageEvent) => {
      if (e.source !== f.current?.contentWindow || !e.data?.kit) return;
      if (e.data.t === "clear") return setLogs([]);
      setLogs((l) => { const last = l.at(-1); return last && last.s === e.data.s && last.t === e.data.t ? [...l.slice(0, -1), { ...last, n: last.n + 1 }] : [...l.slice(-299), { t: e.data.t, s: String(e.data.s), n: 1 }]; });
    };
    addEventListener("message", m);
    return () => removeEventListener("message", m);
  }, []);
  useEffect(() => {
    const b = end.current?.parentElement;
    if (b) b.scrollTop = b.scrollHeight;
  }, [logs]);
  const tabs = only === "js" ? ([["js", "JavaScript"]] as const) : ([["html", "HTML"], ["css", "CSS"], ...(only ? [] : ([["js", "JavaScript"]] as const))] as const);
  const out = (
    <div className={cx("flex min-h-0 flex-col", only === "js" && "h-full")}>
      <div className="flex items-center gap-2 border-b border-line px-3 py-2 text-[13px] font-semibold">
        Console <span className="flex-1" />
        <button aria-label="Clear the console" onClick={() => setLogs([])} className="text-muted hover:text-fg"><Trash2 className="size-4" /></button>
      </div>
      <div className={cx("overflow-auto font-mono text-[13px]", only === "js" ? "flex-1" : "h-36")}>
        {logs.map((l, i) => <div key={i} className={cx("flex gap-2 whitespace-pre-wrap border-b border-line px-3 py-1.5", l.t === "error" && "bg-[var(--bad)]/10 text-[var(--bad)]", l.t === "warn" && "bg-[var(--warn)]/10")}><span className="min-w-0 flex-1 break-words">{l.s}</span>{l.n > 1 && <span className="self-start rounded-full bg-surface px-1.5 text-xs text-muted">{l.n}</span>}</div>)}
        {!logs.length && <p className="p-3 font-sans text-muted">Messages from console.log and any errors show up here.</p>}
        <div ref={end} />
      </div>
    </div>
  );
  const frame = <iframe key={n} ref={f} title="Preview" sandbox="allow-scripts allow-modals allow-forms allow-pointer-lock" srcDoc={doc} className={cx("bg-white transition-[width]", only === "js" ? "hidden" : "h-full max-w-full")} style={{ width: wide }} />;
  return (
    <div className="glass overflow-hidden rounded-3xl" onKeyDown={(e) => (e.ctrlKey || e.metaKey) && e.key === "Enter" && (e.preventDefault(), run())}>
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-2.5">
        <Button size="sm" variant="primary" onClick={run}><Play className="size-4" /> Run</Button>
        <label className="flex cursor-pointer items-center gap-1.5 text-[13px] text-muted"><input type="checkbox" checked={auto} onChange={(e) => setAuto(e.target.checked)} className="accent-brand-500" /> Run as I type</label>
        <span className="flex-1" />
        {!only && Object.entries(START).map(([k, v]) => <Button key={k} size="sm" variant="soft" onClick={() => setS(v)}>{k}</Button>)}
        {only && <Button size="sm" variant="soft" onClick={() => setS(start)}><RotateCcw className="size-4" /> Reset</Button>}
        {only !== "js" && <Chips value={wide} onChange={setWide} options={[["100%", "Desktop"], ["768px", "Tablet"], ["375px", "Phone"]]} />}
        <Button size="sm" variant="soft" onClick={() => (only === "js" ? saveBlob(new Blob([s.js], { type: "text/javascript" }), "script.js") : saveBlob(new Blob([pageOf(s, false)], { type: "text/html" }), "page.html"))}><Download className="size-4" /> Save</Button>
      </div>
      <div className="grid lg:h-[68vh] lg:grid-cols-2">
        <div className="flex h-[52vh] min-w-0 flex-col lg:h-auto">
          <div className="flex gap-1 border-b border-line p-1.5">
            {tabs.map(([k, l]) => <button key={k} onClick={() => setTab(k)} aria-pressed={tab === k} className={cx("rounded-lg px-3 py-1.5 text-[13px] font-semibold", tab === k ? "bg-surface text-fg" : "text-muted hover:text-fg")}>{l}</button>)}
          </div>
          <CodeBox key={tab} value={s[tab]} onChange={(v) => setS({ ...s, [tab]: v })} lang={tab} label={`${tab} code`} className="flex-1 !rounded-none !border-0" />
        </div>
        <div className="flex h-[60vh] min-w-0 flex-col border-t border-line lg:h-auto lg:border-l lg:border-t-0">
          {only !== "js" && <div className="grid min-h-0 flex-1 justify-items-center bg-surface">{frame}</div>}
          {only === "js" && frame}
          {only !== "css" && <div className={cx(only === "js" ? "min-h-0 flex-1" : "border-t border-line")} translate="no">{out}</div>}
        </div>
      </div>
    </div>
  );
}
export const Playground = () => <Play_ id="playground" start={START["Click counter"]} />;
export const CssPlayground = () => <Play_ id="css-playground" start={CSS_START} only="css" />;
export const JsPlayground = () => <Play_ id="js-playground" start={JS_START} only="js" />;
