// Text -> phonemes for the Kokoro voice model.
// English uses eSpeak NG (the phonemizer package). Hindi, Spanish and Italian are spelled phonetically,
// so small rule sets are enough. The English clean-up rules follow kokoro-js (Apache-2.0).
export type Lang = "a" | "b" | "h" | "e" | "i"; // American, British, Hindi, Spanish, Italian

const PUNCT = /(\s*[;:,.!?¡¿—…"«»“”(){}[\]।]+\s*)+/g;

const plural = (n: string, one: string, many: string) => (Number(n) === 1 ? one : many);
const CUR: Record<string, [string, string, string, string]> = { $: ["dollar", "dollars", "cent", "cents"], "£": ["pound", "pounds", "penny", "pence"], "€": ["euro", "euros", "cent", "cents"], "₹": ["rupee", "rupees", "paisa", "paise"] };

export function normalizeEnglish(s: string): string {
  return s
    .replace(/[‘’]/g, "'").replace(/[«»“”]/g, '"').replace(/\(/g, ", ").replace(/\)/g, ", ")
    .replace(/https?:\/\/(www\.)?/g, "").replace(/([\w-]+)@([\w-]+)\.(\w+)/g, "$1 at $2 dot $3").replace(/\b([\w-]+)\.(com|org|net|in|io|ai|app|dev)\b/gi, "$1 dot $2")
    .replace(/\bRs\.?\s?(?=\d)/g, "₹")
    .replace(/\bD[Rr]\.(?= [A-Z])/g, "Doctor").replace(/\bMr\.?(?= [A-Z])/g, "Mister").replace(/\bMrs\.?(?= [A-Z])/g, "Missus").replace(/\bMs\.?(?= [A-Z])/g, "Miss").replace(/\bProf\.(?= [A-Z])/g, "Professor").replace(/\bSt\.(?= [A-Z])/g, "Saint")
    .replace(/\be\.g\.,?/gi, "for example,").replace(/\bi\.e\.,?/gi, "that is,").replace(/\betc\.?/gi, "et cetera").replace(/\bvs\.?(?=\s)/gi, "versus").replace(/\bapprox\.?/gi, "approximately")
    .replace(/&/g, " and ").replace(/\s\+\s/g, " plus ").replace(/\s=\s/g, " equals ").replace(/(\d)\s?%/g, "$1 percent").replace(/°\s?C\b/g, " degrees Celsius").replace(/°\s?F\b/g, " degrees Fahrenheit").replace(/#(?=\d)/g, "number ")
    .replace(/([$£€₹])\s?([\d,]+)(?:\.(\d{1,2}))?(\s?(?:hundred|thousand|lakh|lakhs|crore|crores|million|billion|trillion|k|m|bn))?\b/gi, (_, c: string, n: string, d?: string, big?: string) => {
      const [one, many, sub1, subs] = CUR[c];
      n = n.replace(/,/g, "");
      if (big) return `${n}${d ? "." + d : ""} ${({ k: "thousand", m: "million", bn: "billion" })[big.trim().toLowerCase()] ?? big.trim()} ${many}`;
      const cents = d ? parseInt(d.padEnd(2, "0"), 10) : 0;
      return `${n} ${plural(n, one, many)}${cents ? ` and ${cents} ${cents === 1 ? sub1 : subs}` : ""}`;
    })
    .replace(/\b(1[0-2]|0?[1-9]):([0-5]\d)(\s?[ap]\.?m\.?)?\b/gi, (_, h: string, m: string, ap?: string) => `${+h}${m === "00" ? (ap ? "" : " o'clock") : +m < 10 ? ` oh ${+m}` : ` ${m}`}${ap ? (/a/i.test(ap) ? " ay em" : " pee em") : ""}`)
    .replace(/\b(1[1-9]|20)(\d\d)(s?)\b(?!,)/g, (all, a: string, b: string, p: string) => (a === "20" && +b < 10 ? all : b === "00" ? `${a} hundred${p}` : `${a} ${+b < 10 ? `oh ${+b}` : b}${p}`))
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(/(\d*)\.(\d+)/g, (_, a: string, b: string) => `${a || "zero"} point ${b.split("").join(" ")}`)
    .replace(/(\d)\s?[-–]\s?(?=\d)/g, "$1 to ").replace(/(\d)\s?\/\s?(?=\d)/g, "$1 over ")
    .replace(/(?<=\b[A-Z])\.(?=[A-Z]\b)/g, " ")
    .replace(/[*_~`|<>\\^]/g, " ").replace(/ {2,}/g, " ").trim();
}

async function english(s: string, us: boolean): Promise<string> {
  const { phonemize } = await import("phonemizer");
  const text = normalizeEnglish(s);
  const out: string[] = [];
  let at = 0;
  const say = async (t: string) => {
    if (t.trim()) out.push((await phonemize(t, us ? "en-us" : "en")).join(" "));
    else if (t) out.push(" ");
  };
  for (const m of text.matchAll(PUNCT)) {
    await say(text.slice(at, m.index));
    out.push(m[0].replace(/[{}[\]]/g, ""));
    at = m.index + m[0].length;
  }
  await say(text.slice(at));
  let ph = out.join("").replace(/ʲ/g, "j").replace(/r/g, "ɹ").replace(/x/g, "k").replace(/ɬ/g, "l").replace(/(?<=[a-zɹː])(?=hˈʌndɹɪd)/g, " ").replace(/ z(?=[;:,.!?¡¿—…"«»“” ]|$)/g, "z");
  if (us) ph = ph.replace(/(?<=nˈaɪn)ti(?!ː)/g, "di");
  return ph.trim();
}

/* ---------- Hindi ---------- */
const HC: Record<string, string> = { क: "k", ख: "kʰ", ग: "ɡ", घ: "ɡʰ", ङ: "ŋ", च: "tʃ", छ: "tʃʰ", ज: "dʒ", झ: "dʒʰ", ञ: "ɲ", ट: "ʈ", ठ: "ʈʰ", ड: "ɖ", ढ: "ɖʰ", ण: "ɳ", त: "t", थ: "tʰ", द: "d", ध: "dʰ", न: "n", प: "p", फ: "pʰ", ब: "b", भ: "bʰ", म: "m", य: "j", र: "ɾ", ल: "l", व: "ʋ", श: "ʃ", ष: "ʃ", स: "s", ह: "h", ळ: "l", "क़": "k", "ख़": "x", "ग़": "ɡ", "ज़": "z", "ड़": "ɽ", "ढ़": "ɽʰ", "फ़": "f" };
const HV: Record<string, string> = { अ: "ə", आ: "aː", इ: "ɪ", ई: "iː", उ: "ʊ", ऊ: "uː", ऋ: "ɾɪ", ए: "eː", ऐ: "ɛː", ओ: "oː", औ: "ɔː", ऑ: "ɔ", ऍ: "æ" };
const HM: Record<string, string> = { "ा": "aː", "ि": "ɪ", "ी": "iː", "ु": "ʊ", "ू": "uː", "ृ": "ɾɪ", "े": "eː", "ै": "ɛː", "ो": "oː", "ौ": "ɔː", "ॉ": "ɔ", "ॅ": "æ" };
const HNUM = "शून्य एक दो तीन चार पाँच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ इकसठ बासठ तिरसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे".split(" ");
export function hindiNumber(n: number): string {
  if (n < 100) return HNUM[n];
  for (const [v, w] of [[1e7, "करोड़"], [1e5, "लाख"], [1e3, "हज़ार"], [100, "सौ"]] as [number, string][])
    if (n >= v) return `${hindiNumber(Math.floor(n / v))} ${w}${n % v ? " " + hindiNumber(n % v) : ""}`;
  return "";
}
export function hindiWord(w: string): string {
  // Syllables: onset consonants + vowel ("" marks a schwa that may be dropped).
  type U = { c: string; v: string; nasal: boolean; inherent: boolean };
  const u: U[] = [];
  const ch = [...w.normalize("NFC").replace(/([\u0915-\u0939])\u093c/g, (_, c: string) => ({ क: "क़", ख: "ख़", ग: "ग़", ज: "ज़", ड: "ड़", ढ: "ढ़", फ: "फ़" })[c] ?? c)];
  for (let i = 0; i < ch.length; i++) {
    let c = ch[i];
    if (ch[i + 1] === "\u093c") c += ch[++i];
    if (HC[c]) {
      let on = HC[c];
      while (ch[i + 1] === "्" ) {
        let d = ch[i + 2];
        if (!d) { i++; break; }
        i += 2;
        if (ch[i + 1] === "\u093c") d += ch[++i];
        on += HC[d] ?? "";
      }
      on = on.replace("dʒɲ", "ɡj").replace(/(.)\1ʰ/, "$1$1ʰ");
      const m = HM[ch[i + 1]];
      if (m) i++;
      u.push({ c: on, v: m ?? "ə", nasal: false, inherent: !m });
    } else if (HV[c]) u.push({ c: "", v: HV[c], nasal: false, inherent: false });
    else if ((c === "ं" || c === "ँ") && u.length) (u.at(-1)!.nasal = true), (u.at(-1)!.inherent = false);
    else if (c === "ः" && u.length) (u.at(-1)!.v += "h"), (u.at(-1)!.inherent = false);
  }
  if (!u.length) return "";
  // Schwa deletion: always at the end; inside when flanked by vowels (V C ə C V).
  const cluster = (s: string) => s.replace(/tʃ|dʒ/g, "c").replace(/[ʰː]/g, "").length > 1;
  if (u.length > 1 && u.at(-1)!.inherent && !(cluster(u.at(-1)!.c) && /[jɾʋ]$/.test(u.at(-1)!.c))) u.at(-1)!.v = "";
  for (let i = u.length - 2; i > 0; i--) if (u[i].inherent && u[i + 1].v && u[i - 1].v && !cluster(u[i].c) && !cluster(u[i + 1].c)) u[i].v = "";
  // Stress the first heavy syllable.
  let st = u.findIndex((x) => /ː/.test(x.v));
  if (st < 0) st = 0;
  return u.map((x, i) => {
    const next = u[i + 1]?.c ?? "";
    const nasal = !x.nasal ? "" : /^[kɡ]/.test(next) ? "ŋ" : /^[pb]/.test(next) ? "m" : /^(t|d|ʈ|ɖ|s|l|z)/.test(next) ? "n" : "̃";
    const v = nasal === "̃" ? x.v.replace(/^(.)/, "$1̃") : x.v + nasal;
    return x.c + (i === st ? "ˈ" : "") + v;
  }).join("");
}

/* ---------- Spanish / Italian ---------- */
const stress = (syll: string, idx: number) => syll.slice(0, idx) + "ˈ" + syll.slice(idx);
function spanishWord(w: string): string {
  const acc = /[áéíóú]/.test(w);
  let s = w.replace(/qu(?=[eiéí])/g, "k").replace(/gu(?=[eiéí])/g, "ɡ").replace(/güe/g, "ɡwe").replace(/güi/g, "ɡwi").replace(/ch/g, "ʧ").replace(/ll/g, "ʝ").replace(/rr/g, "R").replace(/^r/, "R").replace(/ñ/g, "ɲ")
    .replace(/c(?=[eiéí])/g, "s").replace(/z/g, "s").replace(/c/g, "k").replace(/g(?=[eiéí])/g, "x").replace(/j/g, "x").replace(/g/g, "ɡ").replace(/h/g, "").replace(/v/g, "b").replace(/y(?=[aeiouáéíóú])/g, "ʝ").replace(/y/g, "i").replace(/r/g, "ɾ").replace(/R/g, "r").replace(/x(?=[^aeiouáéíóú])/g, "x");
  s = s.replace(/([^aeiouáéíóú]|^)u(?=[aeoáéó])/g, "$1w").replace(/([^aeiouáéíóú]|^)i(?=[aeoáéó])/g, "$1j");
  if (acc) s = s.replace(/[áéíóú]/, (v) => "ˈ" + v);
  else {
    const v = [...s.matchAll(/[aeiou]+/g)];
    if (v.length) s = stress(s, (/[aeiouns]$/.test(w) && v.length > 1 ? v.at(-2)! : v.at(-1)!).index!);
  }
  return s.replace(/[áéíóú]/g, (v) => ({ á: "a", é: "e", í: "i", ó: "o", ú: "u" })[v]!).replace("ʧ", "tʃ");
}
function italianWord(w: string): string {
  let s = w.replace(/gli(?=[aeou])/g, "ʎ").replace(/gli/g, "ʎi").replace(/gn/g, "ɲ").replace(/sci(?=[aou])/g, "ʃ").replace(/sc(?=[eièéì])/g, "ʃ").replace(/ch/g, "k").replace(/gh/g, "ɡ").replace(/cci(?=[aou])/g, "tːʃ").replace(/ci(?=[aou])/g, "tʃ").replace(/gi(?=[aou])/g, "dʒ").replace(/cc(?=[eièéì])/g, "tːʃ").replace(/c(?=[eièéì])/g, "tʃ").replace(/gg(?=[eièéì])/g, "dːʒ").replace(/g(?=[eièéì])/g, "dʒ")
    .replace(/qu/g, "kw").replace(/c/g, "k").replace(/g/g, "ɡ").replace(/zz/g, "tːs").replace(/z/g, "ts").replace(/h/g, "").replace(/([aeiou])s(?=[aeiou])/g, "$1z").replace(/([bdfklmnprtvɡ])\1/g, "$1ː");
  s = s.replace(/([^aeiouàèéìòù]|^)u(?=[aeo])/g, "$1w").replace(/([^aeiouàèéìòù]|^)i(?=[aeo])/g, "$1j");
  if (/[àèéìòù]/.test(s)) s = s.replace(/[àèéìòù]/, (v) => "ˈ" + v);
  else {
    const v = [...s.matchAll(/[aeiou]+/g)];
    if (v.length) s = stress(s, (v.length > 1 ? v.at(-2)! : v[0]).index!);
  }
  return s.replace(/[àèéìòù]/g, (v) => ({ à: "a", è: "ɛ", é: "e", ì: "i", ò: "ɔ", ù: "u" })[v]!);
}

function byWord(s: string, f: (w: string) => string) {
  return s.replace(/[\p{L}\p{M}]+/gu, f).replace(/[।]/g, ".").replace(/[^\S ]/g, " ");
}

export async function toPhonemes(text: string, lang: string): Promise<string> {
  if (lang === "h") return byWord(text.replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d))).replace(/(\d),(?=\d)/g, "$1").replace(/₹\s?(\d+)/g, "$1 रुपये").replace(/%/g, " प्रतिशत").replace(/\d+/g, (d) => (+d < 1e9 ? hindiNumber(+d) : [...d].map((x) => HNUM[+x]).join(" "))), hindiWord);
  if (lang === "e") return byWord(text.toLowerCase(), spanishWord);
  if (lang === "i") return byWord(text.toLowerCase(), italianWord);
  return english(text, lang !== "b");
}
