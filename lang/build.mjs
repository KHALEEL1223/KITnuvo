// Joins the word lists in this folder into the files the site loads: node lang/build.mjs
// Each list is "number|text"; the number points at the English line with the same number.
import fs from "fs";
const D = new URL(".", import.meta.url), read = (f) => (fs.existsSync(new URL(f, D)) ? fs.readFileSync(new URL(f, D), "utf8").split(/\r?\n/).filter(Boolean) : []);
const rows = (f, n) => Object.fromEntries(read(f).map((l) => { const p = l.split("|"); return [p[0], n ? [p[1], p.slice(2).join("|")] : p.slice(1).join("|")]; }));
const en = rows("tools.en.txt", true);
const U = { cm: ["सेमी", "செ.மீ"], in: ["इंच", "அங்குலம்"], kg: ["किलो", "கிலோ"], lb: ["पाउंड", "பவுண்டு"], km: ["किमी", "கி.மீ"], mi: ["मील", "மைல்"], ft: ["फ़ुट", "அடி"], m: ["मीटर", "மீட்டர்"], "°C": ["सेल्सियस", "செல்சியஸ்"], "°F": ["फ़ारेनहाइट", "ஃபாரன்ஹீட்"], acre: ["एकड़", "ஏக்கர்"], cent: ["सेंट", "சென்ட்"], "sq ft": ["वर्ग फ़ुट", "சதுர அடி"], "m²": ["वर्ग मीटर", "சதுர மீட்டர்"], ha: ["हेक्टेयर", "ஹெக்டேர்"], gaj: ["गज", "கஜம்"], L: ["लीटर", "லிட்டர்"], gal: ["गैलन (US)", "கேலன் (US)"], ml: ["मिली", "மி.லி"], cups: ["कप", "கப்"], g: ["ग्राम", "கிராம்"], oz: ["औंस", "அவுன்ஸ்"], MB: ["MB", "MB"], GB: ["GB", "GB"], "km/h": ["किमी/घंटा", "கி.மீ/மணி"], mph: ["मील/घंटा", "மைல்/மணி"] };
const F = { Bold: ["बोल्ड", "தடித்த"], Italic: ["तिरछे", "சாய்ந்த"], "Bold Italic": ["बोल्ड तिरछे", "தடித்த சாய்ந்த"], "Sans Bold": ["सैन्स बोल्ड", "சான்ஸ் தடித்த"], "Cursive Script": ["घुमावदार", "கூட்டெழுத்து"], "Gothic (Fraktur)": ["गोथिक", "கோதிக்"], "Double-Struck": ["दोहरी रेखा वाले", "இரட்டைக் கோட்டு"], Monospace: ["बराबर चौड़ाई वाले", "சம அகல"], Bubble: ["गोले वाले", "வட்ட"], Squared: ["चौकोर", "சதுர"], "Black Squared": ["काले चौकोर", "கருப்புச் சதுர"], "Small Caps": ["छोटे कैपिटल", "சிறிய பெரிய"], "Upside Down": ["उलटे", "தலைகீழ்"], Strikethrough: ["कटे हुए", "அடித்த"], Underline: ["रेखांकित", "அடிக்கோடிட்ட"], "Vaporwave (Wide)": ["चौड़े", "அகலமான"] };
const S = { "YouTube Thumbnail": ["YouTube थंबनेल", "YouTube சிறுபடம்"], "Instagram Post (4:5)": ["Instagram पोस्ट (4:5)", "Instagram பதிவு (4:5)"], "Instagram / WhatsApp Story": ["Instagram / WhatsApp स्टोरी", "Instagram / WhatsApp ஸ்டோரி"], "WhatsApp DP (No Crop)": ["WhatsApp DP (बिना काटे)", "WhatsApp DP (வெட்டாமல்)"], "LinkedIn Banner": ["LinkedIn बैनर", "LinkedIn பேனர்"], "X / Twitter Header": ["X / Twitter हेडर", "X / Twitter ஹெடர்"], "Facebook Cover": ["Facebook कवर", "Facebook கவர்"], "YouTube Channel Banner": ["YouTube चैनल बैनर", "YouTube சேனல் பேனர்"] };
/** Tools that come in families: 24 unit converters, 18 picture formats and so on. */
function family([name, blurb], i) {
  let m;
  const h = i === 0, to = (a, b) => (h ? `${a} से ${b}` : `${a} → ${b}`);
  if ((m = /^Convert (.+?) to (.+?) instantly, with/.exec(blurb))) { const a = U[m[1]][i], b = U[m[2]][i]; return [to(a, b), h ? `${a} को ${b} में तुरंत बदलें, साथ में काम की तालिका।` : `${a} அளவை ${b} அளவாக உடனே மாற்றுங்கள், அட்டவணையுடன்.`]; }
  if ((m = /^Turn any text into .+ Unicode letters/.exec(blurb))) { const f = F[name.replace(" Text Generator", "")][i]; return h ? [`${f} अक्षर जनरेटर`, `किसी भी टेक्स्ट को ${f} यूनिकोड अक्षरों में बदलें और कहीं भी चिपकाएँ।`] : [`${f} எழுத்து உருவாக்கி`, `எந்த உரையையும் ${f} யூனிகோட் எழுத்துகளாக மாற்றி எங்கும் ஒட்டுங்கள்.`]; }
  if ((m = /^Convert (\S+) images to (\S+) in bulk(.*)\.$/.exec(blurb))) return [to(m[1], m[2]), h ? `एक साथ कई ${m[1]} तस्वीरों को ${m[2]} में बदलें${/white/.test(m[3]) ? "। पारदर्शी हिस्से सफ़ेद हो जाते हैं" : /icon/.test(m[3]) ? " (कई साइज़ वाली आइकन फ़ाइल)" : ""}।` : `பல ${m[1]} படங்களை ஒரே நேரத்தில் ${m[2]} ஆக மாற்றுங்கள்${/white/.test(m[3]) ? ". ஒளிபுகும் பகுதிகள் வெள்ளையாகும்" : /icon/.test(m[3]) ? " (பல அளவுள்ள ஐகான் கோப்பு)" : ""}.`];
  if ((m = /^Resize any photo to (\S+) for (.+), cropped/.exec(blurb))) { const s = S[m[2]][i]; return h ? [`${s} रीसाइज़र`, `किसी भी फ़ोटो को ${s} के लिए ${m[1]} करें, काटकर या धुंधले किनारों के साथ।`] : [`${s} அளவு மாற்றி`, `எந்தப் படத்தையும் ${s} அளவான ${m[1]} ஆக மாற்றுங்கள், வெட்டி அல்லது மங்கிய ஓரங்களுடன்.`]; }
  if ((m = /^Save every PDF page as a (\S+) image/.exec(blurb))) return [to("PDF", m[1]), h ? `PDF का हर पेज ${m[1]} तस्वीर के रूप में सेव करें, जितनी साफ़ चाहिए।` : `PDF-இன் ஒவ்வொரு பக்கத்தையும் ${m[1]} படமாகச் சேமியுங்கள், தேவையான தெளிவில்.`];
  if ((m = /^Combine (\S+) images into one PDF/.exec(blurb))) return [to(m[1], "PDF"), h ? `${m[1]} तस्वीरों को एक PDF में जोड़ें, A4 या हर तस्वीर के साइज़ में।` : `${m[1]} படங்களை ஒரே PDF ஆக இணையுங்கள், A4 அல்லது படத்தின் அளவில்.`];
  if ((m = /^Convert (\S+) audio to (\w+)(.*)\.$/.exec(blurb))) return [to(m[1], m[2]), h ? `${m[1]} ऑडियो को ${/anywhere/.test(m[3]) ? "हर जगह चलने वाले " : ""}${m[2]} में बदलें${/loss/.test(m[3]) ? ", क्वालिटी खोए बिना" : ""}।` : `${m[1]} ஒலியை ${/anywhere/.test(m[3]) ? "எங்கும் இயங்கும் " : ""}${m[2]} ஆக மாற்றுங்கள்${/loss/.test(m[3]) ? ", தரம் குறையாமல்" : ""}.`];
  return null;
}
const FMTS = ["PDF", "JPG", "PNG", "WebP", "MP3", "WAV", "MP4", "GIF", "Word", "Excel", "CSV", "JSON", "YAML", "Markdown", "HTML"];
let bad = 0;
const say = (...a) => (bad++, console.log(...a));
for (const [i, l] of ["hi", "ta"].entries()) {
  if (!fs.existsSync(new URL(`tools.${l}.txt`, D))) continue;
  const words = {}, t = rows(`tools.${l}.txt`, true);
  const put = (k, v, where) => {
    k = k.replace(/&apos;|&rsquo;/g, (x) => (x === "&apos;" ? "'" : "’")).replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    // "~" is for a word the other language doesn't need.
    if (v === "~") return void (words[k] = "");
    if (!v) return say(l, where, "empty:", k);
    const a = (k.match(/\{\}/g) ?? []).length, b = (v.match(/\{\d?\}/g) ?? []).length;
    if (b > a || (b < a && !/\{\d\}/.test(v))) say(l, where, "gaps:", k, "=>", v);
    // "{} card{}" is written for "1 card" and "2 cards", so both are stored.
    const pl = /([a-z])\{\}(?![\w{])/.exec(k);
    if (pl && /\{\d\}/.test(v)) {
      const at = (k.slice(0, pl.index).match(/\{\}/g) ?? []).length + 1;
      if (!v.includes(`{${at}}`)) {
        const w = v.replace(/\{(\d)\}/g, (_, d) => `{${+d > at ? d - 1 : d}}`);
        for (const e of ["", "s"]) put(k.slice(0, pl.index + 1) + e + k.slice(pl.index + 3), w, where);
        return;
      }
    }
    if (k !== v) words[k] = v;
  };
  for (const f of ["options", "rooms", "site", "more"]) {
    const e = rows(`${f}.en.txt`), x = rows(`${f}.${l}.txt`);
    for (const n in x) e[n] === undefined ? say(l, f, "no such line", n) : put(e[n], x[n], `${f} ${n}`);
  }
  for (const x of read("more.txt")) { const p = x.split("=>"); put(p[0], p[i + 1], "more"); }
  for (const n in en) { const v = t[n] ?? family(en[n], i); if (!v || !v[1]) say(l, "tool missing", n, en[n][0]); else put(en[n][0], v[0], `tool ${n}`), put(en[n][1], v[1], `tool ${n}`); }
  const ask = read(`ask.${l}.txt`).flatMap((x) => { const [a, b] = x.split("="); return a.split(",").map((w) => [w.trim(), (b ?? "").trim()]); });
  for (const f of FMTS) for (const s of l === "hi" ? ["{} बनाओ", "{} बनाएँ", "{} बनाएं", "{} बना दो", "{} में बदलो", "{} में बदलें", "{} में बदल दो", "{} में सेव करो", "{} में", "{} की तरह सेव करो"] : ["{} ஆக மாற்று", "{} ஆக மாற்றவும்", "{} ஆக்கு", "{} ஆக", "{}-ஆக", "{}ஆக", "{} ஆகச் சேமி", "{} உருவாக்கு", "{}-க்கு மாற்று", "{} க்கு மாற்று"]) ask.push([s.replace("{}", f), `to ${f.toLowerCase()}`]);
  ask.sort((a, b) => b[0].length - a[0].length);
  fs.mkdirSync(new URL("../public/lang/", D), { recursive: true });
  fs.writeFileSync(new URL(`../public/lang/${l}.json`, D), JSON.stringify({ words, ask }));
  console.log(l, Object.keys(words).length, "phrases,", ask.length, "search words,", Math.round(fs.statSync(new URL(`../public/lang/${l}.json`, D)).size / 1000), "KB");
}
if (bad) console.log(bad, "to fix"), (process.exitCode = 1);
