// Example text for tools that don't bring their own, so every page shows what the tool does.
const P = "The river festival starts on Friday at 6 pm. More than 2,000 people came last year, and the food stalls ran out by nine. This year there will be 40 stalls, two stages and a boat race for children.";
const LIST = "mango\nbanana\napple\nbanana\nwatermelon\nfig";
const JSON1 = '{\n  "name": "Asha",\n  "age": 21,\n  "city": "Chennai",\n  "skills": ["Python", "SQL"],\n  "active": true\n}';
const MIX = "Write to asha@example.com or ravi.k@example.org.\nCall +91 98765 00000 or 044 2345 6789.\nSee https://example.com/book?id=7 before 15 August. Seats: 120, price ₹499.50.";
const put = (t: string, ...ids: string[]) => ids.map((i) => [i, t] as const);
export const SAMPLES: Record<string, string> = Object.fromEntries([
  ...put(P, "text-to-pdf", "word-counter", "case-converter", "url-encode", "hash-generator", "reverse-text", "word-frequency", "character-frequency", "readability-score", "wrap-text", "character-limit-checker", "split-to-lines", "find-replace", "pig-latin"),
  ...put(LIST, "sort-by-length", "shuffle-lines", "join-lines", "add-line-numbers", "add-prefix-suffix", "bullet-list-maker"),
  ...put("  mango \nbanana\n\nbanana\n   apple\n\n\nfig  ", "clean-lines"),
  ...put("Too   many    spaces,   and  tabs\there.   \n  All   tidied   up.", "remove-extra-spaces", "tabs-spaces"),
  ...put("This text was copied\nfrom a PDF, so every\nline is broken in\nthe middle.\n\nThe next paragraph\nstays separate.", "remove-line-breaks"),
  ...put(MIX, "extract-emails", "extract-urls", "extract-numbers", "extract-phone-numbers", "remove-numbers", "remove-punctuation"),
  ...put("Café in São Paulo, crème brûlée, naïve résumé, Zoë", "remove-accents"),
  ...put("Great match today 🏏🔥 See you all on Sunday 👋🏽 Bring snacks 🍿", "remove-emojis"),
  ...put('<h2>Hello</h2><p>This is <b>bold</b> &amp; <a href="#">linked</a>.</p>', "remove-html-tags"),
  ...put("Hid\u200bden\u200c char\u200dacters\ufeff break search", "remove-zero-width"),
  ...put('“It’s ready,” she said – “at last…”', "smart-quotes"),
  ...put("This is is the the plan. We will will meet at noon.", "duplicate-words"),
  ...put("Kitnuvo", "text-repeater", "rot13", "text-to-binary", "text-to-hex", "nato-phonetic", "base64", "base32", "base58"),
  ...put("Hello ₹ नमस्ते 👋", "text-to-unicode-escape"),
  ...put('5 > 3 & "quotes" <b>bold</b> ©', "html-entities"),
  ...put("Two days in the hills.\n\nNo signal, no plans.\n\nBest coffee of my life.", "instagram-line-breaks"),
  ...put("Sunrise at the lake #travel #ooty #sunrise. Back again soon #travel", "extract-hashtags"),
  ...put(Array(4).fill(P).join(" "), "thread-splitter"),
  ...put(JSON1, "json-minify", "json-validator", "json-to-xml", "json-sort-keys"),
  ...put('<order id="7"><item qty="2">Tea</item><item qty="1">Cake</item></order>', "xml-formatter"),
  ...put('<!-- card -->\n<div class="card">\n  <h2>Tea</h2>\n  <p>  Fresh and hot  </p>\n</div>', "html-minifier"),
  ...put("// add two numbers\nfunction add(first, second) {\n  const total = first + second;\n  return total;\n}", "js-minifier"),
  ...put(".card{color:#123;padding:8px 12px}.card:hover{color:#456;transform:scale(1.02)}@media(max-width:600px){.card{padding:4px}}", "css-beautifier"),
  ...put('She said "hi"\nand left\\ quickly', "string-escaper"),
  ...put("Mozilla/5.0 (Linux; Android 15; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Mobile Safari/537.36", "user-agent-parser"),
  ...put("first line\r\nsecond line\nthird line", "line-endings"),
  ...put("-- active users\nSELECT id, name\nFROM users\nWHERE active = 1\nORDER BY name;", "sql-minify"),
  ...put("Price (in ₹): 5.00 + 18%?", "regex-escape"),
  ...put('<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">\n  <!-- a tick -->\n  <path d="M4.00000 12.50000 L9.50000 18.00000 L20.00000 6.50000" fill="none" stroke="#2f7a4f" stroke-width="2.00000"/>\n</svg>', "svg-optimizer"),
]);
