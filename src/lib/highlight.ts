// Small syntax colouring for code boxes and code pictures. Returns safe HTML.
export const LANGS: [string, string][] = [["js", "JavaScript / TypeScript"], ["py", "Python"], ["java", "Java"], ["c", "C / C++"], ["html", "HTML"], ["css", "CSS"], ["json", "JSON"], ["sql", "SQL"], ["sh", "Shell"], ["md", "Markdown"], ["txt", "Plain text"]];
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const KW: Record<string, string> = {
  js: "abstract as async await break case catch class const continue debugger default delete do else enum export extends finally for from function get if implements import in instanceof interface let new of private protected public readonly return set static super switch this throw try type typeof var void while yield",
  py: "and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield match case self",
  java: "abstract boolean break byte case catch char class const continue default do double else enum extends final finally float for if implements import instanceof int interface long new package private protected public return short static super switch synchronized this throw throws try void volatile while var record",
  c: "auto bool break case char class const constexpr continue default delete do double else enum extern float for goto if include define inline int long namespace new nullptr operator private protected public return short signed sizeof static std string struct switch template this throw try typedef typename union unsigned using virtual void volatile while cout cin endl",
  sql: "select from where join left right inner outer full on group by order having limit offset insert into values update set delete create table alter drop primary key foreign references not null default unique index and or in is like between as distinct count sum avg min max case when then else end union all exists int varchar text date decimal",
  sh: "if then else elif fi for in do done while case esac function return exit echo cd ls mkdir rm cp mv cat grep sudo npm npx git python pip export source curl",
};
const LIT = /^(true|false|null|undefined|None|True|False|NaN|Infinity|nullptr|NULL)$/;
const span = (c: string, s: string) => `<span class="hl-${c}">${esc(s)}</span>`;

export function highlight(src: string, lang: string): string {
  if (lang === "txt") return esc(src);
  if (lang === "html") return html(src);
  if (lang === "css") return css(src);
  if (lang === "json") return src.replace(/("(?:\\.|[^"\\\n])*")(\s*:)?|(-?\b\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\b)|\b(true|false|null)\b|([^"\d\-tfn]+|.)/g, (_, s, col, n, l, o) => (s ? (col ? span("fn", s) + esc(col) : span("str", s)) : n ? span("num", n) : l ? span("kw", l) : esc(o)));
  if (lang === "md") return src.split("\n").map((l) => (/^#{1,6}\s/.test(l) ? span("kw", l) : /^\s*(```|~~~)/.test(l) ? span("com", l) : /^\s*>/.test(l) ? span("com", l) : esc(l).replace(/^(\s*)([-*+]|\d+\.)(\s)/, '$1<span class="hl-kw">$2</span>$3').replace(/(`[^`]+`)/g, '<span class="hl-str">$1</span>').replace(/(\*\*[^*]+\*\*)/g, '<span class="hl-num">$1</span>').replace(/(\[[^\]]+\])(\([^)]+\))/g, '<span class="hl-fn">$1</span><span class="hl-com">$2</span>'))).join("\n");
  const kw = new Set((KW[lang] ?? KW.js).split(" "));
  const line = lang === "py" || lang === "sh" ? "#[^\\n]*" : lang === "sql" ? "--[^\\n]*" : "\\/\\/[^\\n]*|^[ \\t]*#(?:include|define|if|ifdef|ifndef|endif|pragma)[^\\n]*";
  const re = new RegExp(`(${line}|\\/\\*[\\s\\S]*?(?:\\*\\/|$))|("""[\\s\\S]*?(?:"""|$)|'''[\\s\\S]*?(?:'''|$)|"(?:\\\\.|[^"\\\\\\n])*"?|'(?:\\\\.|[^'\\\\\\n])*'?|\`(?:\\\\.|[^\`\\\\])*\`?)|(\\b(?:0x[\\da-f]+|\\d+(?:\\.\\d+)?(?:e[+-]?\\d+)?)\\b)|([@$]?[\\p{L}_][\\p{L}\\d_]*)(?=(\\s*\\()?)|([^\\p{L}\\d_@$"'\`/#-]+|.)`, "gimu");
  return src.replace(re, (m, c, s, n, w, call) => {
    if (c) return span("com", m);
    if (s) return span("str", m);
    if (n) return span("num", m);
    if (w) return LIT.test(w) ? span("num", m) : kw.has(lang === "sql" ? w.toLowerCase() : w) ? span("kw", m) : w[0] === "@" ? span("num", m) : call ? span("fn", m) : /^[A-Z][a-z]/.test(w) ? span("type", m) : esc(m);
    return esc(m);
  });
}
function css(s: string) {
  return s.replace(/(\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(#[\da-f]{3,8}\b|-?\b\d+(?:\.\d+)?(?:%|[a-z]+)?\b)|(--?[\w-]+|[\w-]+)(?=\s*:(?!:|hover|focus|active|not|first|last|nth))|(@[\w-]+)|([\w-]+)(?=\()|([.#][\w-]+)|([^\w@.#"'/-]+|.)/gi, (m, c, q, n, prop, at, fn, sel) => (c ? span("com", m) : q ? span("str", m) : n ? span("num", m) : prop ? span("fn", m) : at ? span("kw", m) : fn ? span("type", m) : sel ? span("kw", m) : esc(m)));
}
function html(s: string): string {
  return s.replace(/(<!--[\s\S]*?(?:-->|$))|(<script\b[^>]*>)([\s\S]*?)(<\/script>|$)|(<style\b[^>]*>)([\s\S]*?)(<\/style>|$)|(<\/?[\w-]+)((?:\s+[^\s=>"']+(?:\s*=\s*(?:"[^"]*"?|'[^']*'?|[^\s>]+))?)*)(\s*\/?>?)|([^<]+|.)/gi, (m, c, s1, sb, s2, y1, yb, y2, tag, at, end) => {
    if (c) return span("com", m);
    if (s1) return html(s1.replace("<script", "<scr\u200bipt")).replace(/scr\u200bipt/g, "script") + highlight(sb, "js") + (s2 ? html("</x>").replace(/x/, "script") : "");
    if (y1) return html(y1.replace("<style", "<sty\u200ble")).replace(/sty\u200ble/g, "style") + css(yb) + (y2 ? html("</x>").replace(/x/, "style") : "");
    if (tag) return span("kw", tag) + at.replace(/([^\s=]+)(\s*=\s*)("[^"]*"?|'[^']*'?|[^\s>]+)|(\S+)|(\s+)/g, (_a: string, k: string, e: string, v: string, solo: string, sp: string) => (k ? span("fn", k) + esc(e) + span("str", v) : solo ? span("fn", solo) : sp)) + span("kw", end);
    return esc(m);
  });
}
