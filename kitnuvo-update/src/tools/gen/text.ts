// Text and Social families.
import { text } from "@/lib/helpers";
import { sentences, words } from "@/lib/nlp";
import type { Tool } from "@/lib/types";
import { nf, sel, statsItem, textStats, textTool, tog, txt } from "./factory";

const lines = (t: string) => t.split(/\r?\n/);
const T = (id: string, name: string, blurb: string, keywords: string[], fn: (t: string, o: Record<string, unknown>) => string, extra: Partial<Parameters<typeof textTool>[0]> = {}) =>
  textTool({ id, name, category: "text", blurb, keywords, fn: fn as never, ...extra });

/* ---------- Unicode styles (used by Social "fonts") ---------- */
const span = (upper: number, lower: number, digits?: number, ex: Record<string, string> = {}) => (s: string) =>
  [...s]
    .map((c) => {
      if (ex[c]) return ex[c];
      const k = c.charCodeAt(0);
      if (k >= 65 && k <= 90) return String.fromCodePoint(upper + k - 65);
      if (k >= 97 && k <= 122) return String.fromCodePoint(lower + k - 97);
      if (digits !== undefined && k >= 48 && k <= 57) return String.fromCodePoint(digits + k - 48);
      return c;
    })
    .join("");
const combining = (mark: string) => (s: string) => [...s].map((c) => (c.trim() ? c + mark : c)).join("");
const SMALL = "ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀsᴛᴜᴠᴡxʏᴢ";
const smallCaps = (s: string) => s.replace(/[a-z]/gi, (c) => SMALL[c.toLowerCase().charCodeAt(0) - 97]);
const FLIP: Record<string, string> = { a: "ɐ", b: "q", c: "ɔ", d: "p", e: "ǝ", f: "ɟ", g: "ƃ", h: "ɥ", i: "ᴉ", j: "ɾ", k: "ʞ", l: "l", m: "ɯ", n: "u", o: "o", p: "d", q: "b", r: "ɹ", s: "s", t: "ʇ", u: "n", v: "ʌ", w: "ʍ", x: "x", y: "ʎ", z: "z", A: "∀", B: "ᗺ", C: "Ɔ", D: "ᗡ", E: "Ǝ", F: "Ⅎ", G: "⅁", H: "H", I: "I", J: "ſ", K: "ꓘ", L: "˥", M: "W", N: "N", O: "O", P: "Ԁ", Q: "Ό", R: "ᴚ", S: "S", T: "⊥", U: "∩", V: "Λ", W: "M", X: "X", Y: "⅄", Z: "Z", "1": "Ɩ", "2": "ᄅ", "3": "Ɛ", "4": "ㄣ", "5": "ϛ", "6": "9", "7": "ㄥ", "8": "8", "9": "6", "0": "0", ".": "˙", ",": "'", "'": ",", '"': "„", "?": "¿", "!": "¡", "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<", _: "‾", "&": "⅋" };
const upsideDown = (s: string) => [...s].map((c) => FLIP[c] ?? c).reverse().join("");
const circled = (s: string) =>
  [...s].map((c) => {
    const k = c.charCodeAt(0);
    if (k >= 65 && k <= 90) return String.fromCodePoint(0x24b6 + k - 65);
    if (k >= 97 && k <= 122) return String.fromCodePoint(0x24d0 + k - 97);
    if (k === 48) return "⓪";
    if (k >= 49 && k <= 57) return String.fromCodePoint(0x2460 + k - 49);
    return c;
  }).join("");
const squared = (s: string) => s.toUpperCase().replace(/[A-Z]/g, (c) => String.fromCodePoint(0x1f130 + c.charCodeAt(0) - 65));
const negSquared = (s: string) => s.toUpperCase().replace(/[A-Z]/g, (c) => String.fromCodePoint(0x1f170 + c.charCodeAt(0) - 65));
const wide = (s: string) => [...s].map((c) => (c === " " ? "　" : c.charCodeAt(0) >= 33 && c.charCodeAt(0) <= 126 ? String.fromCharCode(c.charCodeAt(0) + 0xfee0) : c)).join("");

export const STYLES: [id: string, name: string, fn: (s: string) => string][] = [
  ["bold", "Bold", span(0x1d400, 0x1d41a, 0x1d7ce)],
  ["italic", "Italic", span(0x1d434, 0x1d44e, undefined, { h: "ℎ" })],
  ["bold-italic", "Bold Italic", span(0x1d468, 0x1d482)],
  ["sans-bold", "Sans Bold", span(0x1d5d4, 0x1d5ee, 0x1d7ec)],
  ["cursive", "Cursive Script", span(0x1d4d0, 0x1d4ea)],
  ["gothic", "Gothic (Fraktur)", span(0x1d56c, 0x1d586)],
  ["double-struck", "Double-Struck", span(0x1d538, 0x1d552, 0x1d7d8, { C: "ℂ", H: "ℍ", N: "ℕ", P: "ℙ", Q: "ℚ", R: "ℝ", Z: "ℤ" })],
  ["monospace", "Monospace", span(0x1d670, 0x1d68a, 0x1d7f6)],
  ["bubble", "Bubble", circled],
  ["squared", "Squared", squared],
  ["black-squared", "Black Squared", negSquared],
  ["small-caps", "Small Caps", smallCaps],
  ["upside-down", "Upside Down", upsideDown],
  ["strikethrough", "Strikethrough", combining("\u0336")],
  ["underline", "Underline", combining("\u0332")],
  ["vaporwave", "Vaporwave (Wide)", wide],
];

const fontTools: Tool[] = [
  textTool({
    id: "fancy-text-generator",
    name: "Fancy Text Generator",
    category: "social",
    blurb: "Your text in 16 copy-paste font styles for Instagram, WhatsApp and bios.",
    keywords: ["fancy text", "instagram fonts", "stylish text", "cool fonts", "font generator", "bio fonts"],
    sample: "Kitnuvo 2026",
    fn: (t) => STYLES.map(([, n, f]) => `${n}: ${f(t)}`).join("\n\n"),
    badge: "star",
  }),
  ...STYLES.map(([id, n, f]) =>
    textTool({ id: `${id}-text`, name: `${n} Text Generator`, category: "social", blurb: `Turn any text into ${n.toLowerCase()} Unicode letters you can paste anywhere.`, keywords: [`${n.toLowerCase()} text`, `${n.toLowerCase()} font`, "instagram font", "copy paste font"], sample: "Hello world", fn: (t) => f(t) }),
  ),
];

/* ---------- Plain text utilities ---------- */
const extract = (re: RegExp, uniq = true) => (t: string) => {
  const m = t.match(re) ?? [];
  const out = uniq ? [...new Set(m)] : m;
  if (!out.length) throw new Error("Nothing found.");
  return out.join("\n");
};
const MORSE: Record<string, string> = { a: ".-", b: "-...", c: "-.-.", d: "-..", e: ".", f: "..-.", g: "--.", h: "....", i: "..", j: ".---", k: "-.-", l: ".-..", m: "--", n: "-.", o: "---", p: ".--.", q: "--.-", r: ".-.", s: "...", t: "-", u: "..-", v: "...-", w: ".--", x: "-..-", y: "-.--", z: "--..", "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-", "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.", ".": ".-.-.-", ",": "--..--", "?": "..--..", "!": "-.-.--", "/": "-..-.", "@": ".--.-.", "&": ".-...", ":": "---...", "=": "-...-", "+": ".-.-.", "-": "-....-", "'": ".----.", '"': ".-..-.", "(": "-.--.", ")": "-.--.-" };
const NATO = "Alfa Bravo Charlie Delta Echo Foxtrot Golf Hotel India Juliett Kilo Lima Mike November Oscar Papa Quebec Romeo Sierra Tango Uniform Victor Whiskey X-ray Yankee Zulu".split(" ");
const syllables = (w: string) => Math.max(1, (w.toLowerCase().replace(/e$/, "").match(/[aeiouy]+/g) ?? []).length);

const textTools: Tool[] = [
  T("reverse-text", "Reverse Text", "Flip text backwards, by characters, words or lines.", ["reverse", "backwards", "mirror text"], (t, o) => (o.by === "words" ? t.split(/(\s+)/).reverse().join("") : o.by === "lines" ? lines(t).reverse().join("\n") : [...t].reverse().join("")), { options: [sel("by", "Reverse by", "chars", [["chars", "Characters"], ["words", "Words"], ["lines", "Lines"]])] }),
  T("remove-accents", "Remove Accents", "café → cafe. Strip diacritics so text is plain ASCII.", ["accents", "diacritics", "ascii", "normalize"], (t) => t.normalize("NFKD").replace(/[\u0300-\u036f]/g, "")),
  T("remove-punctuation", "Remove Punctuation", "Delete commas, full stops, quotes and other symbols.", ["punctuation", "symbols", "clean text"], (t) => t.replace(/[\p{P}\p{S}]/gu, "")),
  T("remove-numbers", "Remove Numbers", "Strip every digit from text.", ["digits", "numbers", "strip numbers"], (t) => t.replace(/\d+/g, "")),
  T("remove-emojis", "Remove Emojis", "Clean emojis out of captions, chats or comments.", ["emoji", "strip emoji", "clean"], (t) => t.replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u200d\ufe0f]/gu, "")),
  T("remove-extra-spaces", "Remove Extra Spaces", "Collapse double spaces and trim every line.", ["spaces", "whitespace", "trim"], (t) => lines(t).map((l) => l.replace(/[ \t]+/g, " ").trim()).join("\n")),
  T("remove-line-breaks", "Remove Line Breaks", "Join broken lines into flowing paragraphs, great for text copied from PDFs.", ["line breaks", "newlines", "pdf copy", "unwrap", "join lines"], (t, o) => (o.keep ? t.split(/\n\s*\n/).map((p) => p.replace(/-\n(\w)/g, "$1").replace(/\s*\n\s*/g, " ")).join("\n\n") : t.replace(/-\n(\w)/g, "$1").replace(/\s*\n\s*/g, " ")), { options: [tog("keep", "Keep paragraph gaps", true)] }),
  T("remove-html-tags", "Remove HTML Tags", "Get just the readable text out of HTML.", ["strip html", "html to text", "tags"], (t) => new DOMParser().parseFromString(t, "text/html").body.textContent?.replace(/\n{3,}/g, "\n\n").trim() ?? ""),
  T("remove-zero-width", "Invisible Character Remover", "Find and delete zero-width spaces and hidden characters.", ["zero width", "invisible characters", "hidden text", "non breaking space"], (t) => {
    const n = (t.match(/[\u200b-\u200f\u2060\ufeff\u00ad]/g) ?? []).length;
    return `${t.replace(/[\u200b-\u200f\u2060\ufeff\u00ad]/g, "").replace(/\u00a0/g, " ")}${n ? "" : ""}`;
  }),
  T("smart-quotes", "Smart ↔ Straight Quotes", "Convert curly quotes and dashes to plain ones, or the other way.", ["curly quotes", "straight quotes", "typography", "apostrophe"], (t, o) => (o.to === "straight" ? t.replace(/[“”„]/g, '"').replace(/[‘’‚]/g, "'").replace(/[–—]/g, "-").replace(/…/g, "...") : t.replace(/(^|[\s(\[])"/g, "$1“").replace(/"/g, "”").replace(/(^|[\s(\[])'/g, "$1‘").replace(/'/g, "’").replace(/ -- | - /g, " — ").replace(/\.\.\./g, "…")), { options: [sel("to", "Convert to", "straight", [["straight", "Straight"], ["smart", "Smart (curly)"]])] }),
  T("add-line-numbers", "Add Line Numbers", "Number every line, with your choice of separator.", ["line numbers", "number lines", "numbering"], (t, o) => lines(t).map((l, i) => `${i + Number(o.start)}${o.sep}${l}`).join("\n"), { options: [{ key: "start", label: "Start at", type: "number", default: 1 }, txt("sep", "Separator", ". ")] }),
  T("add-prefix-suffix", "Add Prefix / Suffix to Lines", "Wrap every line, e.g. quotes for SQL lists or bullets.", ["prefix", "suffix", "wrap lines", "bullet"], (t, o) => lines(t).map((l) => `${o.pre}${l}${o.suf}`).join("\n"), { options: [txt("pre", "Prefix", "• "), txt("suf", "Suffix", "")] }),
  T("sort-by-length", "Sort Lines by Length", "Shortest to longest, or the reverse.", ["sort", "length", "order lines"], (t, o) => lines(t).sort((a, b) => (o.desc ? b.length - a.length : a.length - b.length)).join("\n"), { options: [tog("desc", "Longest first")] }),
  T("shuffle-lines", "Shuffle Lines", "Randomise the order of a list.", ["shuffle", "randomize", "random order"], (t) => {
    const l = lines(t);
    for (let i = l.length - 1; i > 0; i--) {
      const j = crypto.getRandomValues(new Uint32Array(1))[0] % (i + 1);
      [l[i], l[j]] = [l[j], l[i]];
    }
    return l.join("\n");
  }),
  T("random-picker", "Random Name Picker", "Pick winners or volunteers fairly from a list.", ["random picker", "lucky draw", "raffle", "choose random", "giveaway"], (t, o) => {
    const l = lines(t).map((s) => s.trim()).filter(Boolean);
    const k = Math.min(Number(o.n), l.length);
    const out: string[] = [];
    while (out.length < k) {
      const i = crypto.getRandomValues(new Uint32Array(1))[0] % l.length;
      out.push(...l.splice(i, 1));
    }
    return out.map((x, i) => `${i + 1}. ${x}`).join("\n");
  }, { options: [{ key: "n", label: "How many", type: "number", min: 1, default: 1 }], sample: "Asha\nRavi\nMeena\nArjun\nFatima" }),
  T("text-repeater", "Text Repeater", "Repeat a word or line many times.", ["repeat", "duplicate text", "copy many times"], (t, o) => Array(Math.min(10000, Number(o.n))).fill(t).join(o.nl ? "\n" : " "), { options: [{ key: "n", label: "Times", type: "number", min: 1, max: 10000, default: 10 }, tog("nl", "New line each", true)] }),
  T("join-lines", "Lines to Comma List", "Turn a column of items into a, b, c (with optional quotes).", ["comma separated", "join", "list to csv", "lines to comma"], (t, o) => lines(t).map((s) => s.trim()).filter(Boolean).map((s) => (o.q ? `'${s.replace(/'/g, "''")}'` : s)).join(String(o.sep)), { options: [txt("sep", "Separator", ", "), tog("q", "Wrap in quotes")] }),
  T("split-to-lines", "Comma List to Lines", "Split text on commas, semicolons or any delimiter into lines.", ["split", "delimiter", "comma to lines", "explode"], (t, o) => t.split(String(o.sep) === "\\t" ? "\t" : String(o.sep)).map((s) => s.trim()).filter(Boolean).join("\n"), { options: [txt("sep", "Split on", ",")] }),
  T("wrap-text", "Word Wrap", "Wrap long lines at a fixed width without breaking words.", ["wrap", "line width", "column", "hard wrap"], (t, o) => lines(t).map((l) => l.replace(new RegExp(`(?![^\\n]{1,${Number(o.w)}}$)([^\\n]{1,${Number(o.w)}})\\s`, "g"), "$1\n")).join("\n"), { options: [{ key: "w", label: "Width", type: "number", min: 10, default: 60, suffix: "chars" }] }),
  T("tabs-spaces", "Tabs ↔ Spaces", "Convert tabs to spaces or spaces back to tabs.", ["tabs", "spaces", "indent", "indentation"], (t, o) => (o.to === "spaces" ? t.replace(/\t/g, " ".repeat(Number(o.n))) : t.replace(new RegExp(` {${Number(o.n)}}`, "g"), "\t")), { options: [sel("to", "Convert to", "spaces", [["spaces", "Spaces"], ["tabs", "Tabs"]]), { key: "n", label: "Spaces per tab", type: "number", default: 2 }] }),
  T("extract-emails", "Extract Emails", "Pull every email address out of any text, deduplicated.", ["email extractor", "find emails", "scrape emails"], extract(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g)),
  T("extract-urls", "Extract URLs", "List every link found in a block of text.", ["url extractor", "links", "find links"], extract(/https?:\/\/[^\s<>"')\]]*[^\s<>"')\].,;:!?]/g)),
  T("extract-numbers", "Extract Numbers", "Pull every number out of text, with a total.", ["numbers", "digits", "sum numbers"], (t) => {
    const n = (t.match(/-?\d[\d,]*\.?\d*/g) ?? []).map((x) => Number(x.replace(/,/g, ""))).filter((x) => !isNaN(x));
    if (!n.length) throw new Error("No numbers found.");
    return `${n.join("\n")}\n\nCount: ${n.length}\nSum: ${nf(n.reduce((a, b) => a + b, 0))}\nAverage: ${nf(n.reduce((a, b) => a + b, 0) / n.length)}`;
  }),
  T("extract-phone-numbers", "Extract Phone Numbers", "Find Indian and international phone numbers in text.", ["phone numbers", "mobile numbers", "contacts"], extract(/(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{2,5}\)?[\s-]?)?\d{3,5}[\s-]?\d{4,5}/g)),
  textStats({ id: "word-frequency", name: "Word Frequency Counter", category: "text", blurb: "Which words appear most? Great for essays and SEO.", keywords: ["word frequency", "keyword density", "most used words", "count words"], fn: (t, o) => {
    const STOP = new Set("the a an and or but of to in on for with is are was were be it this that as at by from i you he she we they my your".split(" "));
    const m = new Map<string, number>();
    for (const w of words(t)) if (!o.stop || !STOP.has(w)) m.set(w, (m.get(w) ?? 0) + 1);
    const total = [...m.values()].reduce((a, b) => a + b, 0);
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 25).map(([w, n]) => ({ label: w, value: `${n} (${nf((n / total) * 100, 1)}%)` }));
  }, options: [tog("stop", "Ignore common words", true)] }),
  textStats({ id: "character-frequency", name: "Character Frequency", category: "text", blurb: "Count how often each letter or symbol appears.", keywords: ["letter frequency", "character count", "frequency analysis"], fn: (t) => {
    const m = new Map<string, number>();
    for (const c of t.replace(/\s/g, "")) m.set(c, (m.get(c) ?? 0) + 1);
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 40).map(([c, n]) => ({ label: `“${c}”`, value: String(n) }));
  } }),
  textStats({ id: "readability-score", name: "Readability Score", category: "text", blurb: "Flesch reading ease and grade level, so you know who can read it.", keywords: ["readability", "flesch", "grade level", "reading level", "plain english"], fn: (t) => {
    const s = Math.max(1, sentences(t).length), w = t.split(/\s+/).filter(Boolean);
    const syl = w.reduce((a, x) => a + syllables(x.replace(/\W/g, "")), 0);
    const ease = 206.835 - 1.015 * (w.length / s) - 84.6 * (syl / Math.max(1, w.length));
    const grade = 0.39 * (w.length / s) + 11.8 * (syl / Math.max(1, w.length)) - 15.59;
    const label = ease >= 80 ? "Easy (school level)" : ease >= 60 ? "Plain English" : ease >= 40 ? "Fairly hard (college)" : "Hard (academic)";
    return [
      { label: "Reading ease", value: `${nf(ease, 0)} / 100` },
      { label: "Verdict", value: label },
      { label: "Grade level", value: nf(Math.max(0, grade), 1) },
      { label: "Avg words / sentence", value: nf(w.length / s, 1) },
      { label: "Avg syllables / word", value: nf(syl / Math.max(1, w.length), 2) },
      { label: "Long words (3+ syllables)", value: String(w.filter((x) => syllables(x) >= 3).length) },
    ];
  } }),
  T("duplicate-words", "Duplicate Word Finder", "Spot accidentally repeated words like “the the”.", ["repeated words", "duplicate", "proofread", "typo"], (t) => {
    const m = [...t.matchAll(/\b(\w+)\s+\1\b/gi)];
    return m.length ? `${m.length} found:\n${m.map((x) => `• “${x[0]}”`).join("\n")}\n\nFixed text:\n${t.replace(/\b(\w+)(\s+\1\b)+/gi, "$1")}` : "No repeated words found ✓";
  }),
  T("rot13", "ROT13 Encoder", "The classic letter-rotation cipher; run it twice to decode.", ["rot13", "cipher", "spoiler"], (t) => t.replace(/[a-z]/gi, (c) => String.fromCharCode(((c.toLowerCase().charCodeAt(0) - 97 + 13) % 26) + (c < "a" ? 65 : 97)))),
  T("morse-code", "Morse Code Translator", "Text to Morse and Morse back to text.", ["morse", "dots dashes", "telegraph", "sos"], (t) => {
    if (/^[\s.\-/]+$/.test(t.trim())) {
      const inv = Object.fromEntries(Object.entries(MORSE).map(([k, v]) => [v, k]));
      return t.trim().split(/\s*\/\s*|\s{3,}/).map((w) => w.split(/\s+/).map((c) => inv[c] ?? "?").join("")).join(" ");
    }
    return t.toLowerCase().split(/\s+/).map((w) => [...w].map((c) => MORSE[c] ?? "").filter(Boolean).join(" ")).join(" / ");
  }, { sample: "SOS help" }),
  T("text-to-binary", "Text ↔ Binary", "Convert text to 8-bit binary, or binary back to text.", ["binary", "01", "text to binary", "binary to text"], (t) => (/^[01\s]+$/.test(t.trim()) ? new TextDecoder().decode(new Uint8Array(t.trim().split(/\s+/).map((b) => parseInt(b, 2)))) : [...new TextEncoder().encode(t)].map((b) => b.toString(2).padStart(8, "0")).join(" "))),
  T("text-to-hex", "Text ↔ Hex", "UTF-8 text to hex bytes, or hex back to text.", ["hex", "hexadecimal", "bytes", "text to hex"], (t) => (/^(?:[0-9a-f]{2}\s*)+$/i.test(t.trim()) ? new TextDecoder().decode(new Uint8Array((t.replace(/\s/g, "").match(/../g) ?? []).map((h) => parseInt(h, 16)))) : [...new TextEncoder().encode(t)].map((b) => b.toString(16).padStart(2, "0")).join(" "))),
  T("nato-phonetic", "NATO Phonetic Alphabet", "Spell out names and codes: A → Alfa, B → Bravo…", ["phonetic", "nato", "spelling alphabet", "alpha bravo"], (t) => [...t].map((c) => (/[a-z]/i.test(c) ? NATO[c.toLowerCase().charCodeAt(0) - 97] : c === " " ? "(space)" : c)).join(" ")),
  T("pig-latin", "Pig Latin Translator", "Have fun: “hello” → “ellohay”.", ["pig latin", "fun", "language game"], (t) => t.replace(/\b([a-z]+)\b/gi, (w) => (/^[aeiou]/i.test(w) ? w + "way" : w.replace(/^([^aeiou]+)(.*)/i, "$2$1ay")))),
  T("palindrome-checker", "Palindrome Checker", "Is it the same backwards? Checks each line.", ["palindrome", "same backwards", "racecar"], (t) => lines(t).filter((l) => l.trim()).map((l) => {
    const c = l.toLowerCase().replace(/[^a-z0-9]/g, "");
    return `${c === [...c].reverse().join("") ? "✓" : "✗"} ${l}`;
  }).join("\n"), { sample: "Racecar\nNever odd or even\nKitnuvo" }),
  T("anagram-checker", "Anagram Checker", "Are two words anagrams? Put them on two lines.", ["anagram", "same letters", "word game"], (t) => {
    const [a, b] = lines(t).filter((l) => l.trim());
    if (!b) throw new Error("Put the two words or phrases on separate lines.");
    const k = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "").split("").sort().join("");
    return k(a) === k(b) ? `✓ “${a}” and “${b}” are anagrams.` : `✗ Not anagrams.`;
  }, { sample: "listen\nsilent" }),
  T("bullet-list-maker", "Bullet & Numbered List Maker", "Turn lines into •, –, ✓, 1. 2. 3. or a) b) c) lists.", ["bullet points", "numbered list", "list maker", "checklist"], (t, o) => lines(t).filter((l) => l.trim()).map((l, i) => (o.s === "1." ? `${i + 1}. ` : o.s === "a)" ? `${String.fromCharCode(97 + (i % 26))}) ` : `${o.s} `) + l.replace(/^\s*(?:[-*•✓–]|\d+[.)]|[a-z]\))\s*/i, "")).join("\n"), { options: [sel("s", "Style", "•", ["•", "–", "✓", "→", "1.", "a)"])] }),
  T("text-to-unicode-escape", "Unicode Escape / Unescape", "Text to \\u escapes (for JSON/JS), or decode them back.", ["unicode escape", "\\u", "escape sequences"], (t) => (/\\u[0-9a-f]{4}/i.test(t) ? t.replace(/\\u\{?([0-9a-f]{4,6})\}?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))) : [...t].map((c) => (c.charCodeAt(0) < 128 ? c : `\\u{${c.codePointAt(0)!.toString(16)}}`)).join("")), { category: "developer" } as never),
  T("number-to-words", "Number to Words (Indian)", "12,50,000 → “Twelve lakh fifty thousand”, also in English millions.", ["number to words", "amount in words", "cheque", "lakh crore", "rupees in words"], (t, o) => {
    const n = Number(t.replace(/[,₹\s]/g, ""));
    if (!isFinite(n)) throw new Error("Enter a number.");
    return numberWords(Math.floor(Math.abs(n)), o.sys === "intl") + (n % 1 ? ` point ${String(n).split(".")[1].split("").map((d) => ONES[+d] || "zero").join(" ")}` : "") + (o.sys === "rupees" ? " rupees only" : "");
  }, { options: [sel("sys", "Style", "indian", [["indian", "Indian (lakh, crore)"], ["rupees", "Rupees (for cheques)"], ["intl", "International (million)"]])], sample: "1250000" }),
  T("roman-numerals", "Roman Numeral Converter", "2026 ↔ MMXXVI, both ways.", ["roman numerals", "roman numbers", "mmxxvi"], (t) => {
    const s = t.trim().toUpperCase();
    const R: [string, number][] = [["M", 1000], ["CM", 900], ["D", 500], ["CD", 400], ["C", 100], ["XC", 90], ["L", 50], ["XL", 40], ["X", 10], ["IX", 9], ["V", 5], ["IV", 4], ["I", 1]];
    if (/^[MDCLXVI]+$/.test(s)) {
      let i = 0, n = 0;
      for (const [r, v] of R) while (s.startsWith(r, i)) (n += v), (i += r.length);
      return String(n);
    }
    let n = Number(s);
    if (!(n > 0 && n < 4000)) throw new Error("Enter 1–3999 or a Roman numeral.");
    return R.reduce((a, [r, v]) => {
      while (n >= v) (a += r), (n -= v);
      return a;
    }, "");
  }, { sample: "2026" }),
];
// category overrides for a couple of items
textTools.find((t) => t.id === "text-to-unicode-escape")!.category = "developer";
textTools.find((t) => t.id === "number-to-words")!.category = "utilities";
textTools.find((t) => t.id === "roman-numerals")!.category = "utilities";

const ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
export function numberWords(n: number, intl = false): string {
  const two = (x: number) => (x < 20 ? ONES[x] : TENS[Math.floor(x / 10)] + (x % 10 ? "-" + ONES[x % 10] : ""));
  const three = (x: number) => (x >= 100 ? `${ONES[Math.floor(x / 100)]} hundred${x % 100 ? " and " + two(x % 100) : ""}` : two(x));
  if (n === 0) return "Zero";
  const parts: string[] = [];
  if (intl) {
    const units = ["", " thousand", " million", " billion", " trillion"];
    let i = 0;
    while (n > 0) {
      if (n % 1000) parts.unshift(three(n % 1000) + units[i]);
      n = Math.floor(n / 1000);
      i++;
    }
  } else {
    const cr = Math.floor(n / 1e7);
    if (cr) parts.push((cr >= 1000 ? numberWords(cr).toLowerCase() : cr >= 100 ? three(cr) : two(cr)) + " crore");
    const lk = Math.floor((n % 1e7) / 1e5), th = Math.floor((n % 1e5) / 1000), r = n % 1000;
    if (lk) parts.push(two(lk) + " lakh");
    if (th) parts.push(two(th) + " thousand");
    if (r) parts.push(three(r));
  }
  const s = parts.join(" ");
  return s[0].toUpperCase() + s.slice(1);
}

/* ---------- Social ---------- */
const LIMITS: [string, number][] = [["X / Twitter", 280], ["Threads", 500], ["Instagram caption", 2200], ["Instagram bio", 150], ["LinkedIn post", 3000], ["LinkedIn headline", 220], ["YouTube title", 100], ["YouTube description", 5000], ["Facebook post", 63206], ["TikTok caption", 2200], ["Pinterest pin", 500], ["SMS", 160], ["Google meta title", 60], ["Google meta description", 160]];
const S = (id: string, name: string, blurb: string, keywords: string[], fn: (t: string, o: Record<string, unknown>) => string, extra: Partial<Parameters<typeof textTool>[0]> = {}) =>
  textTool({ id, name, category: "social", blurb, keywords, fn: fn as never, ...extra });

const socialTools: Tool[] = [
  textStats({ id: "character-limit-checker", name: "Post Length Checker", category: "social", blurb: "See if your text fits X, Instagram, LinkedIn, YouTube, SMS and SEO limits.", keywords: ["character limit", "tweet length", "caption length", "meta description length", "char count"], fn: (t) => {
    const n = [...t].length;
    return LIMITS.map(([p, l]) => ({ label: p, value: n <= l ? `✓ fits (${l - n} left)` : `✗ ${n - l} over (limit ${l})` }));
  } }),
  S("instagram-line-breaks", "Instagram Line Break Maker", "Keep your blank lines and spacing when you paste a caption into Instagram.", ["instagram spacing", "line break", "caption spacing", "blank line"], (t) => t.replace(/\n[ \t]*(?=\n)/g, "\n\u2800").replace(/ +$/gm, "")),
  S("youtube-tag-generator", "YouTube Tag Generator", "Tags from your video title and description, within the 500-character limit.", ["youtube tags", "video tags", "seo tags", "keywords"], (t) => {
    const ws = words(t).filter((w) => w.length > 2);
    const STOP = new Set("the and for with you your this that from are how what why our out into about".split(" "));
    const k = [...new Set(ws.filter((w) => !STOP.has(w)))];
    const pairs = ws.slice(0, -1).map((w, i) => `${w} ${ws[i + 1]}`).filter((p) => !p.split(" ").some((x) => STOP.has(x)));
    const tags = [...new Set([...pairs.slice(0, 10), ...k.slice(0, 25)])];
    let out = "";
    for (const tag of tags) if ((out + tag + ",").length <= 500) out += (out ? ", " : "") + tag;
    return out;
  }, { sample: "How to calculate CGPA in Anna University | Easy method for engineering students" }),
  S("youtube-chapters", "YouTube Chapters Formatter", "Turn notes like “2m30 Intro” into valid YouTube timestamps starting at 0:00.", ["youtube chapters", "timestamps", "video chapters", "time stamps"], (t) => {
    const out = lines(t).filter((l) => l.trim()).map((l) => {
      const c = /^\W*(?:(\d+):)?(\d+):(\d{1,2})\b\s*[-–:)\]]?\s*(.*)/.exec(l), w = /^\W*(?=\d)(?:(\d+)\s*h(?:rs?|ours?)?\s*)?(?:(\d+)\s*m(?:ins?|inutes?)?(?![a-z])\s*|(\d+)\s*m(?=\d))?(?:(\d+)\s*(?:s(?:ecs?|econds?)?(?![a-z]))?\s*)?[-–:)]?\s*(.*)/i.exec(l);
      const [h, mi, x, title] = c ? [c[1], c[2], c[3], c[4]] : w ? [w[1], w[2] ?? w[3], w[4], w[5]] : [0, 0, 0, l], tot = Number(h ?? 0) * 3600 + Number(mi ?? 0) * 60 + Number(x ?? 0);
      return { tot, title: (title || l).trim() };
    }).sort((a, b) => a.tot - b.tot);
    if (out[0]?.tot !== 0) out.unshift({ tot: 0, title: "Intro" });
    const f = (x: number) => (x >= 3600 ? `${Math.floor(x / 3600)}:${String(Math.floor((x % 3600) / 60)).padStart(2, "0")}` : `${Math.floor(x / 60)}`) + `:${String(x % 60).padStart(2, "0")}`;
    return out.map((c) => `${f(c.tot)} ${c.title}`).join("\n");
  }, { sample: "1m15 What is CGPA\n3:40 Formula\n6m Worked example" }),
  S("whatsapp-link", "WhatsApp Click-to-Chat Link", "Make a wa.me link (with a pre-filled message) for bios, posters and QR codes.", ["whatsapp link", "wa.me", "click to chat", "whatsapp business"], (t, o) => {
    const ph = String(o.phone).replace(/\D/g, "");
    if (ph.length < 10) throw new Error("Enter a phone number with country code, e.g. 919876543210.");
    return `https://wa.me/${ph.length === 10 ? "91" + ph : ph}${t.trim() ? "?text=" + encodeURIComponent(t.trim()) : ""}`;
  }, { options: [txt("phone", "Phone (with country code)", "919876543210")], placeholder: "Optional message", sample: "Hi! I'd like to know more." }),
  S("utm-builder", "UTM Link Builder", "Add utm_source, medium and campaign tags so you can track clicks.", ["utm", "campaign url", "tracking link", "google analytics"], (t, o) => {
    const u = new URL(t.trim().match(/^https?:/) ? t.trim() : "https://" + t.trim());
    for (const k of ["source", "medium", "campaign", "content"]) if (String(o[k]).trim()) u.searchParams.set(`utm_${k}`, String(o[k]).trim());
    return u.toString();
  }, { options: [txt("source", "Source", "instagram"), txt("medium", "Medium", "social"), txt("campaign", "Campaign", "launch"), txt("content", "Content (optional)", "")], placeholder: "https://example.com/page", sample: "https://example.com/offer" }),
  S("extract-hashtags", "Hashtag & Mention Extractor", "Pull all #hashtags and @mentions out of posts or comments.", ["hashtags", "mentions", "extract", "@"], (t) => {
    const h = [...new Set(t.match(/#[\p{L}\p{N}_]+/gu) ?? [])], m = [...new Set(t.match(/@[\w.]+/g) ?? [])];
    return `Hashtags (${h.length}):\n${h.join(" ")}\n\nMentions (${m.length}):\n${m.join(" ")}`;
  }),
  S("bio-generator", "Social Bio Generator", "Five ready-to-use Instagram / LinkedIn bios from a few keywords.", ["bio", "instagram bio", "linkedin about", "profile bio"], (t, o) => {
    const k = t.split(/[,\n]/).map((s) => s.trim()).filter(Boolean);
    const [a = "Student", b = "Builder", c = "Learner"] = k;
    const e = ["✨", "🚀", "📍", "💡", "🎯"];
    return [
      `${a} | ${b} | ${c}\n${e[1]} ${o.goal}\n${e[2]} ${o.city}`,
      `${e[0]} ${a} by day, ${b.toLowerCase()} by night\n${e[3]} ${o.goal}`,
      `${a} • ${b} • ${c}\nBuilding things that matter ${e[1]}`,
      `Hi, I'm a ${a.toLowerCase()} who loves ${b.toLowerCase()} & ${c.toLowerCase()}.\n${e[4]} ${o.goal}`,
      `${e[2]} ${o.city} | ${a}\n“${o.goal}”`,
    ].join("\n\n———\n\n");
  }, { options: [txt("goal", "Goal / tagline", "Turning ideas into code"), txt("city", "City", "Chennai, India")], placeholder: "3 keywords, comma separated", sample: "AI & DS student, Python dev, Tech explorer" }),
];

export const TEXT_GEN_TOOLS: Tool[] = [...fontTools, ...textTools, ...socialTools];
export { text };
