// More on-device AI: a small chat model for writing tools, plus classic transformers.js pipelines
// (sentiment, NER, QA, translation, captions, detection, depth, TTS, embeddings).
// Every model downloads once from Hugging Face and then runs offline in the browser. No API keys.
import { rgbaToBlob, runAI } from "@/lib/ai";
import { audioToMono, baseName, canvasBlob, encodeWav, file, loadBitmap, makeCanvas, needFiles, needText, openPdf, text } from "@/lib/helpers";
import { sentences } from "@/lib/nlp";
import type { CategoryId, Item, OptionField, Options, RunContext, Tool } from "@/lib/types";
import { sel, statsItem, tog, txt } from "./factory";

const IMG = "image/png,image/jpeg,image/webp,image/bmp";
const CHAT = { model: "Qwen2.5 0.5B Instruct", size: "≈ 490 MB" };
const CODER = { model: "Qwen2.5 Coder 0.5B", size: "≈ 480 MB" };
type Base = { id: string; name: string; category?: CategoryId; blurb: string; keywords: string[] };

const pipe = <T>(task: string, model: string, input: unknown, ctx: RunContext, extra: { args?: unknown[]; opts?: Record<string, unknown>; status?: string } = {}) =>
  runAI<{ out: T }>("pipe", { task, model, input, ...extra }, ctx).then((r) => r.out);
const chat = (system: string, user: string, ctx: RunContext, o: { max?: number; temp?: number; coder?: boolean } = {}) =>
  runAI<{ text: string }>("chat", { system, user, max: o.max, temp: o.temp, model: o.coder ? "coder" : "chat" }, ctx).then((r) => {
    if (!r.text) throw new Error("The model returned nothing. Try again or rephrase.");
    return r.text.replace(/^```\w*\n?|```$/g, "").trim();
  });

/* ---------- LLM writing tools: one prompt each ---------- */
function llm(b: Base & { system: string; prompt: (t: string, o: Options) => string; options?: OptionField[]; sample: string; max?: number; temp?: number; coder?: boolean; format?: "code" | "markdown"; post?: (s: string) => Item }): Tool {
  return {
    id: b.id, name: b.name, category: b.category ?? "ai", blurb: b.blurb, keywords: [...b.keywords, "ai", "offline ai"], badge: "ai",
    ai: b.coder ? CODER : CHAT,
    input: { kind: "text", placeholder: "Type or paste here…", sample: b.sample },
    output: "text",
    options: b.options,
    async run(items, o, ctx) {
      const out = await chat(b.system, b.prompt(needText(items).slice(0, 6000), o), ctx, { max: b.max, temp: b.temp, coder: b.coder });
      return [b.post ? b.post(out) : text(out, b.format ? { format: b.format } : {})];
    },
  };
}
const tone = sel("tone", "Tone", "friendly", ["friendly", "formal", "casual", "confident", "polite", "persuasive", "funny"]);
const W = "You are a careful writing assistant. Reply with only the requested text, no preamble.";

const LLM_TOOLS: Tool[] = [
  llm({ id: "ai-paraphraser", name: "AI Paraphraser", blurb: "Rewrite text in fresh words while keeping the meaning.", keywords: ["paraphrase", "rewrite", "reword", "rephrase", "quillbot"], system: W,
    options: [sel("mode", "Style", "standard", ["standard", "fluent", "simpler", "shorter", "more formal", "creative"])], sample: "Artificial intelligence is changing the way students learn by giving them instant feedback on their work.",
    prompt: (t, o) => `Paraphrase this text in a ${o.mode} style. Keep every fact.\n\n${t}` }),
  llm({ id: "ai-grammar-fixer", name: "AI Grammar & Spelling Fixer", blurb: "Fix grammar, spelling and punctuation without changing your voice.", keywords: ["grammar check", "spell check", "proofread", "grammarly", "correct english"], system: W, temp: 0.2,
    sample: "me and my freind goes to college everyday but yesterday we was late becuase of rain.", prompt: (t) => `Correct the grammar, spelling and punctuation. Keep the wording otherwise the same.\n\n${t}` }),
  llm({ id: "ai-email-writer", name: "AI Email Writer", blurb: "Turn a few notes into a clear, polite email.", keywords: ["email writer", "write email", "leave letter", "mail draft", "formal email"], system: W, options: [tone, txt("to", "To (name/role)", "Professor")],
    sample: "ask for 2 day extension on DBMS assignment, was sick with fever, attach medical certificate", max: 380, prompt: (t, o) => `Write a ${o.tone} email to ${o.to} with a subject line, based on these notes:\n${t}` }),
  llm({ id: "ai-tone-changer", name: "AI Tone Changer", blurb: "Make text more formal, friendly, confident or polite.", keywords: ["tone changer", "make formal", "make polite", "rewrite tone"], system: W, options: [tone],
    sample: "Send me the report by tomorrow. It's late already.", prompt: (t, o) => `Rewrite this in a ${o.tone} tone:\n\n${t}` }),
  llm({ id: "ai-explain-simply", name: "Explain Like I'm 5", blurb: "Explain any topic or paragraph in simple words.", keywords: ["explain simply", "eli5", "simplify", "understand", "explain concept"], category: "student", system: "You explain things simply and accurately for students. Use short sentences and one everyday example.",
    options: [sel("lvl", "Level", "a 10-year-old", ["a 5-year-old", "a 10-year-old", "a first-year college student"])], sample: "What is a neural network?", prompt: (t, o) => `Explain this for ${o.lvl}:\n\n${t}` }),
  llm({ id: "ai-essay-outliner", name: "AI Essay Outliner", blurb: "A structured outline with intro, points and conclusion for any topic.", keywords: ["essay outline", "essay plan", "structure", "assignment outline"], category: "student", system: W, format: "markdown", max: 420,
    options: [sel("n", "Main points", "3", ["3", "4", "5"])], sample: "Impact of social media on student mental health", prompt: (t, o) => `Write a Markdown essay outline with an introduction (with thesis), ${o.n} main sections with 2-3 bullet points each, and a conclusion. Topic: ${t}` }),
  llm({ id: "ai-headline-generator", name: "AI Headline & Title Generator", blurb: "10 catchy titles for a blog, video or project.", keywords: ["headline generator", "title ideas", "blog title", "youtube title"], system: W, temp: 0.9,
    sample: "A free offline toolkit with 600 tools for students", prompt: (t) => `Write 10 different catchy, honest titles (one per line, numbered) for: ${t}` }),
  llm({ id: "ai-caption-writer", name: "AI Social Caption Writer", blurb: "Instagram and LinkedIn captions with emojis and hashtags.", keywords: ["caption generator", "instagram caption", "linkedin post", "social post"], category: "social", system: W, temp: 0.9, options: [sel("p", "Platform", "Instagram", ["Instagram", "LinkedIn", "X (Twitter)", "Facebook", "YouTube description"]), tone],
    sample: "Won first prize at college hackathon with our crop disease detector app", prompt: (t, o) => `Write 3 ${o.tone} ${o.p} captions (numbered) with fitting emojis and 5 hashtags each about: ${t}` }),
  llm({ id: "ai-cover-letter", name: "AI Cover Letter Writer", blurb: "A tailored cover letter from your skills and the job.", keywords: ["cover letter", "job application", "internship letter"], category: "business", system: W, max: 450,
    options: [txt("role", "Role", "Data Analyst Intern"), txt("company", "Company", "Acme Analytics")], sample: "B.Tech AI & DS student. Skills: Python, SQL, Power BI, basic ML. Built a scam-call detector and a MySQL dashboard.",
    prompt: (t, o) => `Write a concise, genuine cover letter (under 250 words) for the ${o.role} role at ${o.company}. About me: ${t}` }),
  llm({ id: "ai-product-description", name: "AI Product Description", blurb: "Short, persuasive product copy for shops and listings.", keywords: ["product description", "listing copy", "ecommerce", "amazon listing", "meesho"], category: "business", system: W, temp: 0.8,
    sample: "Handmade cotton tote bag, 40x35 cm, reusable, block-printed in Jaipur", prompt: (t) => `Write a product title, a 2-sentence description and 4 benefit bullet points for: ${t}` }),
  llm({ id: "ai-story-generator", name: "AI Story Generator", blurb: "Short stories from a prompt, in any genre.", keywords: ["story generator", "short story", "creative writing", "bedtime story"], system: "You are a creative storyteller.", temp: 1, max: 480,
    options: [sel("g", "Genre", "adventure", ["adventure", "mystery", "sci-fi", "fantasy", "funny", "moral (kids)"])], sample: "A robot who wants to learn to cook biryani", prompt: (t, o) => `Write a ${o.g} short story (about 250 words) with a title, based on: ${t}` }),
  llm({ id: "ai-action-items", name: "Meeting Notes → Action Items", blurb: "Pull decisions, tasks and owners out of messy notes.", keywords: ["meeting notes", "action items", "minutes", "todo from notes"], category: "business", system: W, format: "markdown", temp: 0.2,
    sample: "Ravi will finish the UI by Friday. We agreed to use Neon DB. Asha to write tests. Demo moved to Monday. Need budget approval from Prof Kumar.", prompt: (t) => `From these notes, list in Markdown: ## Decisions, ## Action items (task — owner — due date), ## Open questions.\n\n${t}` }),
  llm({ id: "ai-quiz-generator", name: "AI Quiz Generator", blurb: "Multiple-choice questions with answers from your notes.", keywords: ["quiz generator", "mcq", "questions from notes", "test maker", "exam practice"], category: "student", system: W, max: 520, temp: 0.4,
    options: [sel("n", "Questions", "5", ["3", "5", "8"])], sample: "Photosynthesis happens in chloroplasts. It uses sunlight, water and carbon dioxide to make glucose and oxygen. Chlorophyll absorbs mostly blue and red light.",
    prompt: (t, o) => `Write ${o.n} multiple-choice questions from these notes. For each: the question, options A-D, then "Answer: X".\n\n${t}` }),
  {
    ...llm({ id: "ai-flashcards", name: "AI Flashcard Maker", blurb: "Turn notes into question–answer flashcards to revise.", keywords: ["ai flashcards", "anki", "revision cards", "study cards"], category: "student", system: W, max: 500, temp: 0.3,
      sample: "The mitochondria is the powerhouse of the cell. DNA is stored in the nucleus. Ribosomes make proteins.", prompt: (t) => `Make 6 flashcards from these notes. Format each exactly as:\nQ: ...\nA: ...\n\n${t}`,
      post: (s) => {
        const cards = [...s.matchAll(/Q:\s*(.+?)\s*\n\s*A:\s*([\s\S]+?)(?=\n\s*Q:|$)/g)].map((m) => ({ q: m[1].trim(), a: m[2].trim() }));
        return text(s, cards.length ? { view: { type: "flashcards", cards } } : {});
      } }),
  },
  llm({ id: "ai-code-explainer", name: "AI Code Explainer", blurb: "Explain what a piece of code does, line by line.", keywords: ["explain code", "code explainer", "understand code"], category: "developer", system: "You are a patient programming tutor.", coder: true, format: "markdown", max: 450,
    sample: "def fib(n):\n    a, b = 0, 1\n    for _ in range(n):\n        a, b = b, a + b\n    return a", prompt: (t) => `Explain what this code does, step by step, in simple Markdown:\n\n${t}` }),
  llm({ id: "ai-code-commenter", name: "AI Code Commenter", blurb: "Add clear comments and docstrings to your code.", keywords: ["add comments", "docstring", "document code"], category: "developer", system: "You add helpful comments to code. Return only the full commented code.", coder: true, format: "code", temp: 0.2, max: 600,
    sample: "function debounce(fn, ms) {\n  let t;\n  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };\n}", prompt: (t) => t }),
  llm({ id: "ai-regex-generator", name: "AI Regex Generator", blurb: "Describe a pattern in English, get a regular expression.", keywords: ["regex generator", "regular expression", "pattern from english"], category: "developer", system: "You write regular expressions. Reply with the regex on the first line, then a one-line explanation and two examples it matches.", coder: true, temp: 0.1,
    sample: "Indian mobile number starting with 6-9, optional +91", prompt: (t) => `Write a JavaScript regex for: ${t}` }),
  llm({ id: "ai-commit-message", name: "AI Commit Message Writer", blurb: "A conventional commit message from a diff or summary.", keywords: ["commit message", "git commit", "conventional commits"], category: "developer", system: "You write Conventional Commit messages: a type(scope): subject line under 72 chars, a blank line, then short bullet points.", coder: true, temp: 0.2,
    sample: "- added dark mode toggle in navbar\n- fixed overflow on mobile bento grid\n- changed brand colour to green", prompt: (t) => `Write a commit message for these changes:\n${t}` }),
  llm({ id: "ai-sql-explainer", name: "AI SQL Explainer", blurb: "Explain a SQL query in plain English.", keywords: ["explain sql", "sql query meaning", "understand sql"], category: "developer", system: "You explain SQL clearly to beginners.", coder: true, format: "markdown",
    sample: "SELECT dept, AVG(cgpa) AS avg_cgpa FROM students WHERE year = 2 GROUP BY dept HAVING COUNT(*) > 10 ORDER BY avg_cgpa DESC;", prompt: (t) => `Explain this SQL query step by step:\n\n${t}` }),
  llm({ id: "ai-assistant", name: "Offline AI Chat Assistant", blurb: "Ask a small AI anything, fully offline. Good for drafts and ideas.", keywords: ["ai chat", "chatbot", "ask ai", "offline chatgpt", "assistant"], system: "You are a helpful, concise assistant. If you are unsure, say so.", max: 450,
    sample: "Give me 5 mini project ideas using Python and SQL for a second-year student.", prompt: (t) => t }),
];

/* ---------- classic NLP pipelines ---------- */
const textAI = (b: Base & { model: string; ai: { model: string; size: string }; sample: string; options?: OptionField[]; run: (t: string, o: Options, ctx: RunContext) => Promise<Item> }): Tool => ({
  id: b.id, name: b.name, category: b.category ?? "ai", blurb: b.blurb, keywords: [...b.keywords, "ai"], badge: "ai", ai: b.ai,
  input: { kind: "text", sample: b.sample, placeholder: "Type or paste text…" }, output: "text", options: b.options,
  run: async (items, o, ctx) => [await b.run(needText(items), o, ctx)],
});
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const M = {
  sentiment: "Xenova/distilbert-base-uncased-finetuned-sst-2-english",
  emotion: "SamLowe/roberta-base-go_emotions-onnx",
  zeroshot: "Xenova/mobilebert-uncased-mnli",
  ner: "Xenova/bert-base-NER",
  qa: "Xenova/distilbert-base-cased-distilled-squad",
  embed: "Xenova/all-MiniLM-L6-v2",
  caption: "Xenova/vit-gpt2-image-captioning",
  classify: "Xenova/vit-base-patch16-224",
  detect: "Xenova/yolos-tiny",
  depth: "onnx-community/depth-anything-v2-small",
  clip: "Xenova/clip-vit-base-patch32",
  tts: "Xenova/mms-tts-eng",
  sound: "Xenova/ast-finetuned-audioset-10-10-0.4593",
};
async function embed(texts: string[], ctx: RunContext): Promise<Float32Array[]> {
  const r = await pipe<{ data: Float32Array; dims: number[] }>("feature-extraction", M.embed, texts, ctx, { opts: { pooling: "mean", normalize: true }, status: "Understanding the text" });
  const d = r.dims.at(-1)!;
  return texts.map((_, i) => r.data.slice(i * d, (i + 1) * d));
}
const cos = (a: Float32Array, b: Float32Array) => a.reduce((s, x, i) => s + x * b[i], 0);
type Label = { label: string; score: number };
type Ent = { entity: string; word: string; score: number };
const chunksOf = (t: string, size = 60) => {
  const s = sentences(t);
  const out: string[] = [];
  for (let i = 0; i < s.length; i += 3) out.push(s.slice(i, i + 3).join(" "));
  return out.length ? out : t.match(new RegExp(`.{1,${size * 6}}`, "gs")) ?? [t];
};

const PAIRS: [string, string, string][] = [
  ["en-hi", "English → Hindi", "Xenova/opus-mt-en-hi"], ["hi-en", "Hindi → English", "Xenova/opus-mt-hi-en"], ["en-fr", "English → French", "Xenova/opus-mt-en-fr"], ["fr-en", "French → English", "Xenova/opus-mt-fr-en"],
  ["en-de", "English → German", "Xenova/opus-mt-en-de"], ["de-en", "German → English", "Xenova/opus-mt-de-en"], ["en-es", "English → Spanish", "Xenova/opus-mt-en-es"], ["es-en", "Spanish → English", "Xenova/opus-mt-es-en"],
  ["en-ar", "English → Arabic", "Xenova/opus-mt-en-ar"], ["en-zh", "English → Chinese", "Xenova/opus-mt-en-zh"], ["en-ru", "English → Russian", "Xenova/opus-mt-en-ru"], ["en-ja", "English → Japanese", "Xenova/opus-mt-en-jap"],
  ["mul-en", "Any language → English", "Xenova/opus-mt-mul-en"],
];

const NLP_TOOLS: Tool[] = [
  textAI({ id: "ai-translator", name: "AI Translator (Offline)", blurb: "Translate between English and Hindi, French, German, Spanish, Arabic and more, on your device.", keywords: ["translate", "translator", "hindi to english", "english to hindi", "google translate offline"],
    model: "opus-mt", ai: { model: "Opus-MT (per language pair)", size: "≈ 110 MB per pair" }, sample: "Every tool runs on your device, so your files stay private.",
    options: [sel("pair", "Languages", "en-hi", PAIRS.map(([v, l]) => [v, l] as [string, string]))],
    run: async (t, o, ctx) => {
      const model = PAIRS.find((p) => p[0] === o.pair)![2];
      const parts = t.split(/\n+/).filter((l) => l.trim());
      const out: string[] = [];
      for (const [i, p] of parts.entries()) {
        ctx.progress(i / parts.length, `Translating ${i + 1} of ${parts.length}`);
        out.push(...(await pipe<{ translation_text: string }[]>("translation", model, sentences(p).length ? sentences(p) : [p], ctx)).map((r) => r.translation_text));
        out.push("\n");
      }
      return text(out.join(" ").replace(/ ?\n ?/g, "\n").trim());
    } }),
  textAI({ id: "ai-sentiment", name: "Sentiment Analyzer", blurb: "Is each review or comment positive or negative? With a score.", keywords: ["sentiment analysis", "positive negative", "review analysis", "opinion mining"], model: M.sentiment, ai: { model: "DistilBERT SST-2", size: "≈ 65 MB" },
    sample: "The battery life is amazing!\nDelivery was late and the box was damaged.\nIt's okay for the price.",
    run: async (t, _, ctx) => {
      const lines = t.split("\n").map((l) => l.trim()).filter(Boolean).slice(0, 500);
      const r = await pipe<Label[]>("sentiment-analysis", M.sentiment, lines, ctx);
      const rows = lines.map((l, i) => [l.slice(0, 80), r[i].label === "POSITIVE" ? "😊 Positive" : "☹️ Negative", pct(r[i].score)]);
      const pos = r.filter((x) => x.label === "POSITIVE").length;
      return text(`${pos} positive, ${lines.length - pos} negative (${pct(pos / lines.length)} positive)`, { view: { type: "table", head: ["Text", "Sentiment", "Confidence"], rows } });
    } }),
  textAI({ id: "ai-emotion-detector", name: "Emotion Detector", blurb: "Detect joy, anger, sadness, gratitude and 24 more emotions in text.", keywords: ["emotion detection", "feelings", "mood analysis", "go emotions"], model: M.emotion, ai: { model: "RoBERTa GoEmotions", size: "≈ 120 MB" },
    sample: "Thank you so much for helping me with the project, I finally passed!",
    run: async (t, _, ctx) => {
      const r = await pipe<Label[]>("text-classification", M.emotion, t.slice(0, 2000), ctx, { opts: { top_k: 5 } });
      return statsItem(r.map((x) => ({ label: x.label, value: pct(x.score) })));
    } }),
  textAI({ id: "ai-text-classifier", name: "Zero-Shot Text Classifier", blurb: "Sort text into any categories you type, with no training.", keywords: ["text classification", "categorize", "zero shot", "label text", "topic detection"], model: M.zeroshot, ai: { model: "MobileBERT MNLI", size: "≈ 25 MB" },
    sample: "My UPI payment failed but the money was debited from my account.", options: [txt("labels", "Categories", "billing, technical issue, delivery, praise, refund")],
    run: async (t, o, ctx) => {
      const labels = String(o.labels).split(",").map((s) => s.trim()).filter(Boolean);
      if (labels.length < 2) throw new Error("Type at least two categories, separated by commas.");
      const r = await pipe<{ labels: string[]; scores: number[] }>("zero-shot-classification", M.zeroshot, t.slice(0, 1500), ctx, { args: [labels] });
      return statsItem(r.labels.map((l, i) => ({ label: l, value: pct(r.scores[i]) })), `Best match: ${r.labels[0]}`);
    } }),
  textAI({ id: "ai-entity-extractor", name: "Named Entity Extractor", blurb: "Find people, places and organisations in text.", keywords: ["ner", "named entities", "extract names", "people places", "entity recognition"], model: M.ner, ai: { model: "BERT NER", size: "≈ 105 MB" },
    sample: "Sundar Pichai visited the Google office in Bengaluru with officials from Infosys and the Government of Karnataka.",
    run: async (t, _, ctx) => {
      const r = await pipe<Ent[]>("token-classification", M.ner, t.slice(0, 4000), ctx, { opts: { ignore_labels: ["O"] } });
      const groups: { type: string; word: string; score: number }[] = [];
      for (const e of r) {
        const type = e.entity.slice(2), cont = e.entity.startsWith("I-") || e.word.startsWith("##");
        const last = groups.at(-1);
        if (cont && last && last.type === type) last.word += e.word.startsWith("##") ? e.word.slice(2) : " " + e.word;
        else groups.push({ type, word: e.word.replace(/^##/, ""), score: e.score });
      }
      const name = { PER: "Person", ORG: "Organisation", LOC: "Place", MISC: "Other" } as Record<string, string>;
      const uniq = groups.filter((g, i) => groups.findIndex((x) => x.word === g.word) === i);
      return text(uniq.map((g) => `${name[g.type] ?? g.type}: ${g.word}`).join("\n") || "No entities found.", { view: { type: "table", head: ["Entity", "Type", "Confidence"], rows: uniq.map((g) => [g.word, name[g.type] ?? g.type, pct(g.score)]) } });
    } }),
  textAI({ id: "ai-question-answering", name: "Ask a Question About Text", blurb: "Paste a passage, ask a question, get the exact answer from it.", keywords: ["question answering", "ask document", "find answer", "reading comprehension"], model: M.qa, ai: { model: "DistilBERT SQuAD", size: "≈ 62 MB" },
    sample: "Kitnuvo was built in 2026 for B.Tech students. It has more than 600 tools that run offline in the browser, and nothing is uploaded.", options: [txt("q", "Question", "How many tools does it have?")],
    run: async (t, o, ctx) => {
      const best = { answer: "", score: 0 };
      for (const c of chunksOf(t).slice(0, 60)) {
        const r = await pipe<{ answer: string; score: number }>("question-answering", M.qa, String(o.q), ctx, { args: [c] });
        if (r.score > best.score) Object.assign(best, r);
      }
      return statsItem([{ label: "Answer", value: best.answer || "Not found in the text" }, { label: "Confidence", value: pct(best.score) }]);
    } }),
  textAI({ id: "ai-keyword-extractor", name: "AI Keyword Extractor", blurb: "The key phrases that best describe a text, by meaning (KeyBERT-style).", keywords: ["keyword extraction", "key phrases", "seo keywords", "tags from text"], model: M.embed, ai: { model: "MiniLM embeddings", size: "≈ 23 MB" },
    sample: "Crop diseases cause major losses for farmers. Our app uses a lightweight neural network that runs on a phone to detect leaf diseases from a photo, and suggests organic treatments.",
    run: async (t, _, ctx) => {
      const words = t.toLowerCase().match(/[a-z][a-z-]{2,}/g) ?? [];
      const stop = new Set("the and for with that this from are was were has have had our your their its into than then them they you can will not but all any use uses using also more most such very just over".split(" "));
      const cand = new Set<string>();
      for (let i = 0; i < words.length; i++) for (let n = 1; n <= 3; n++) { const g = words.slice(i, i + n); if (g.length === n && !stop.has(g[0]) && !stop.has(g[n - 1])) cand.add(g.join(" ")); }
      const list = [...cand].slice(0, 300);
      const [doc, ...vecs] = await embed([t.slice(0, 2000), ...list], ctx);
      const scored = list.map((c, i) => ({ c, s: cos(doc, vecs[i]) })).sort((a, b) => b.s - a.s);
      const picked: typeof scored = [];
      for (const x of scored) if (picked.length < 10 && !picked.some((p) => p.c.includes(x.c) || x.c.includes(p.c))) picked.push(x);
      return text(picked.map((p) => p.c).join(", "), { view: { type: "table", head: ["Keyword", "Relevance"], rows: picked.map((p) => [p.c, p.s.toFixed(3)]) } });
    } }),
  {
    id: "ai-text-similarity", name: "Text Similarity Checker", category: "ai", badge: "ai", ai: { model: "MiniLM embeddings", size: "≈ 23 MB" },
    blurb: "How similar in meaning are two texts? Separate them with a line of ===.", keywords: ["text similarity", "semantic similarity", "compare meaning", "paraphrase check", "ai"],
    input: { kind: "text", sample: "The cat sat on the mat.\n===\nA kitten was resting on the rug." }, output: "text",
    async run(items, _, ctx) {
      const [a, b] = needText(items).split(/\n=+\n/);
      if (!b) throw new Error("Put a line with === between the two texts.");
      const [x, y] = await embed([a, b], ctx), s = cos(x, y);
      return [statsItem([{ label: "Similarity", value: pct(Math.max(0, s)) }, { label: "Verdict", value: s > 0.8 ? "Same meaning" : s > 0.55 ? "Related" : s > 0.3 ? "Loosely related" : "Different" }])];
    },
  },
  {
    id: "ai-semantic-search", name: "Semantic Search in Text", category: "ai", badge: "ai", ai: { model: "MiniLM embeddings", size: "≈ 23 MB" },
    blurb: "Find the sentences that mean what you're looking for, not just matching words.", keywords: ["semantic search", "search by meaning", "find in notes", "smart search", "ai"],
    input: { kind: "text", sample: "Water boils at 100 degrees Celsius at sea level.\nThe heart pumps blood through the body.\nIce melts when heated above zero.\nLungs take in oxygen." }, output: "text",
    options: [txt("q", "Search for", "temperature changes of water"), sel("k", "Results", "3", ["3", "5", "10"])],
    async run(items, o, ctx) {
      const t = needText(items), units = t.split("\n").filter((l) => l.trim()).length > 3 ? t.split("\n").filter((l) => l.trim()) : sentences(t);
      const [q, ...v] = await embed([String(o.q), ...units.slice(0, 400)], ctx);
      const top = units.map((u, i) => ({ u, s: cos(q, v[i]) })).sort((a, b) => b.s - a.s).slice(0, Number(o.k));
      return [text(top.map((x) => `${pct(x.s)}  ${x.u}`).join("\n"), { view: { type: "table", head: ["Match", "Score"], rows: top.map((x) => [x.u, pct(x.s)]) } })];
    },
  },
];

/* ---------- vision ---------- */
const imgAI = (b: Base & { ai: { model: string; size: string }; options?: OptionField[]; output?: Tool["output"]; run: (f: Blob, name: string, o: Options, ctx: RunContext) => Promise<Item[]> }): Tool => ({
  id: b.id, name: b.name, category: b.category ?? "ai", blurb: b.blurb, keywords: [...b.keywords, "ai"], badge: "ai", ai: b.ai,
  input: { kind: "files", accept: IMG, multiple: true, label: "Images" }, output: b.output ?? "text", options: b.options,
  async run(items, o, ctx) {
    const out: Item[] = [];
    for (const f of needFiles(items, "an image")) out.push(...(await b.run(f.blob, f.name, o, ctx)));
    return out;
  },
});
type Box = { label: string; score: number; box: { xmin: number; ymin: number; xmax: number; ymax: number } };
const PALETTE = ["#4f8a5b", "#c27a3a", "#b5617a", "#2d6a6a", "#b08a2e", "#7a6aa0"];

const VISION_TOOLS: Tool[] = [
  imgAI({ id: "ai-image-caption", name: "AI Image Captioner / Alt Text", blurb: "Describe a photo in a sentence, for alt text and captions.", keywords: ["image caption", "alt text", "describe image", "image description", "accessibility"], ai: { model: "ViT-GPT2 captioning", size: "≈ 235 MB" },
    run: async (f, name, _, ctx) => {
      const r = await pipe<{ generated_text: string }[]>("image-to-text", M.caption, f, ctx, { opts: { max_new_tokens: 30 } });
      const c = r[0].generated_text.trim();
      return [text(c[0].toUpperCase() + c.slice(1) + ".", { name })];
    } }),
  imgAI({ id: "ai-image-to-hashtags", name: "Photo to Hashtags", category: "social", blurb: "Hashtags and a caption idea from what's in your photo.", keywords: ["hashtags from photo", "instagram hashtags", "image tags"], ai: { model: "ViT-GPT2 + ViT", size: "≈ 320 MB" },
    run: async (f, name, _, ctx) => {
      const cap = (await pipe<{ generated_text: string }[]>("image-to-text", M.caption, f, ctx))[0].generated_text.trim();
      const cls = await pipe<Label[]>("image-classification", M.classify, f, ctx, { opts: { top_k: 5 } });
      const stop = new Set("a an the of on in with and is are to at for".split(" "));
      const tags = [...new Set([...cap.toLowerCase().split(/\W+/), ...cls.flatMap((c) => c.label.split(",")[0].toLowerCase().split(/\s+/))].filter((w) => w.length > 2 && !stop.has(w)))];
      return [text(`${cap}\n\n${[...tags, "photography", "instadaily"].slice(0, 15).map((t) => "#" + t).join(" ")}`, { name })];
    } }),
  imgAI({ id: "ai-image-classifier", name: "AI Image Classifier", blurb: "What's in this photo? Top 5 guesses from 1,000 categories.", keywords: ["image classification", "what is this", "identify object", "image recognition"], ai: { model: "ViT base", size: "≈ 85 MB" },
    run: async (f, name, _, ctx) => {
      const r = await pipe<Label[]>("image-classification", M.classify, f, ctx, { opts: { top_k: 5 } });
      return [statsItem(r.map((x) => ({ label: x.label.split(",")[0], value: pct(x.score) })), name)];
    } }),
  imgAI({ id: "ai-object-detection", name: "AI Object Detector", blurb: "Find and box people, cars, animals and 80 everyday objects.", keywords: ["object detection", "detect objects", "count people", "yolo", "bounding box"], ai: { model: "YOLOS tiny", size: "≈ 9 MB" }, output: "image",
    options: [{ key: "min", label: "Min confidence", type: "range", min: 0.2, max: 0.95, step: 0.05, default: 0.6 }],
    run: async (f, name, o, ctx) => {
      const boxes = await pipe<Box[]>("object-detection", M.detect, f, ctx, { opts: { threshold: Number(o.min) } });
      const bmp = await loadBitmap(f), { canvas, ctx: c } = makeCanvas(bmp.width, bmp.height);
      c.drawImage(bmp, 0, 0);
      const lw = Math.max(2, bmp.width / 300), fs = Math.max(12, bmp.width / 45);
      c.font = `600 ${fs}px sans-serif`;
      const labels = [...new Set(boxes.map((b) => b.label))];
      for (const b of boxes) {
        const col = PALETTE[labels.indexOf(b.label) % PALETTE.length], { xmin, ymin, xmax, ymax } = b.box, t = `${b.label} ${Math.round(b.score * 100)}%`;
        c.strokeStyle = c.fillStyle = col;
        c.lineWidth = lw;
        c.strokeRect(xmin, ymin, xmax - xmin, ymax - ymin);
        c.fillRect(xmin, ymin - fs * 1.3, c.measureText(t).width + fs * 0.6, fs * 1.3);
        c.fillStyle = "#fff";
        c.fillText(t, xmin + fs * 0.3, ymin - fs * 0.3);
      }
      const counts = labels.map((l) => `${l}: ${boxes.filter((b) => b.label === l).length}`).join(", ");
      return [file(await canvasBlob(canvas, "image/jpeg", 0.92), `${baseName(name)}-detected.jpg`), text(boxes.length ? `Found ${boxes.length} objects. ${counts}` : "No objects found above this confidence.")];
    } }),
  imgAI({ id: "ai-depth-map", name: "AI Depth Map", category: "images", blurb: "Estimate depth from one photo: a 3D-looking depth map for edits and effects.", keywords: ["depth map", "depth estimation", "3d photo", "z depth"], ai: { model: "Depth Anything V2 small", size: "≈ 27 MB" }, output: "image",
    options: [sel("look", "Style", "gray", [["gray", "Grayscale"], ["green", "Kitnuvo green"]])],
    run: async (f, name, o, ctx) => {
      const r = await pipe<{ depth: { data: Uint8ClampedArray; width: number; height: number } }>("depth-estimation", M.depth, f, ctx);
      const d = r.depth, rgba = new Uint8ClampedArray(d.width * d.height * 4), ch = d.data.length / (d.width * d.height);
      for (let i = 0; i < d.width * d.height; i++) {
        const v = d.data[i * ch];
        const [R, G, B] = o.look === "green" ? [10 + v * 0.75, 15 + v * 0.85, 12 + v * 0.45] : [v, v, v];
        rgba.set([R, G, B, 255], i * 4);
      }
      return [file(await rgbaToBlob({ data: rgba, width: d.width, height: d.height }), `${baseName(name)}-depth.png`)];
    } }),
  imgAI({ id: "ai-image-tagger", name: "AI Photo Sorter (Custom Labels)", blurb: "Score photos against any labels you type, e.g. receipt, selfie, notes, meme.", keywords: ["photo sorter", "zero shot image", "clip", "categorize photos", "tag images"], ai: { model: "CLIP ViT-B/32", size: "≈ 150 MB" },
    options: [txt("labels", "Labels", "a receipt, handwritten notes, a selfie, a screenshot, food, a document")],
    run: async (f, name, o, ctx) => {
      const labels = String(o.labels).split(",").map((s) => s.trim()).filter(Boolean);
      const r = await pipe<Label[]>("zero-shot-image-classification", M.clip, f, ctx, { args: [labels] });
      return [statsItem(r.slice(0, 5).map((x) => ({ label: x.label, value: pct(x.score) })), `${name} → ${r[0].label}`)];
    } }),
];

/* ---------- audio AI ---------- */
const AUDIO_AI: Tool[] = [
  {
    id: "ai-text-to-speech", name: "AI Text to Speech", category: "ai", badge: "ai", ai: { model: "MMS-TTS English", size: "≈ 36 MB" },
    blurb: "Natural-sounding English speech from text, saved as WAV.", keywords: ["text to speech", "tts", "read aloud", "voice over", "speech synthesis", "ai"],
    input: { kind: "text", sample: "Welcome to Kitnuvo. Every tool runs on your device, and nothing is uploaded." }, output: "audio",
    options: [{ key: "speed", label: "Speed", type: "range", min: 0.6, max: 1.6, step: 0.1, default: 1 }],
    async run(items, o, ctx) {
      const parts = sentences(needText(items).slice(0, 4000));
      const pcm: Float32Array[] = [];
      let rate = 16000;
      for (const [i, s] of (parts.length ? parts : [needText(items)]).entries()) {
        ctx.progress(i / parts.length, `Speaking sentence ${i + 1} of ${parts.length}`);
        const r = await pipe<{ audio: Float32Array; sampling_rate: number }>("text-to-speech", M.tts, s, ctx, { opts: { speaking_rate: Number(o.speed) } });
        rate = r.sampling_rate;
        pcm.push(r.audio, new Float32Array(Math.round(rate * 0.25)));
      }
      const all = new Float32Array(pcm.reduce((a, p) => a + p.length, 0));
      let p = 0;
      for (const x of pcm) (all.set(x, p), (p += x.length));
      const buf = new AudioBuffer({ length: all.length, sampleRate: rate, numberOfChannels: 1 });
      buf.copyToChannel(all, 0);
      return [file(encodeWav(buf), "speech.wav")];
    },
  },
  {
    id: "ai-subtitle-generator", name: "AI Subtitle Generator (SRT)", category: "ai", badge: "ai", ai: { model: "Whisper tiny", size: "≈ 75 MB" },
    blurb: "Auto-generate timed SRT subtitles for any video or audio, offline.", keywords: ["subtitle generator", "auto captions", "srt from video", "youtube subtitles", "caption generator", "ai"],
    input: { kind: "files", accept: "audio/*,video/*", label: "Video or audio" }, output: "text",
    options: [sel("language", "Language", "auto", [["auto", "Detect"], ["english", "English"], ["hindi", "Hindi"], ["tamil", "Tamil"], ["urdu", "Urdu"]]), tog("vtt", "WebVTT instead of SRT")],
    async run(items, o, ctx) {
      const [f] = needFiles(items, "a video or audio file");
      ctx.progress(0.05, "Decoding audio");
      const audio = await audioToMono(f.blob, 16000);
      const r = await runAI<{ chunks: { text: string; timestamp: [number, number | null] }[] }>("asr", { audio, language: o.language }, ctx, [audio.buffer]);
      if (!r.chunks.length) throw new Error("No speech was detected.");
      const sep = o.vtt ? "." : ",";
      const t = (s: number) => new Date(Math.max(0, s) * 1000).toISOString().slice(11, 23).replace(".", sep);
      const cues = r.chunks.map((c, i) => `${o.vtt ? "" : `${i + 1}\n`}${t(c.timestamp[0])} --> ${t(c.timestamp[1] ?? c.timestamp[0] + 3)}\n${c.text.trim()}`);
      const body = (o.vtt ? "WEBVTT\n\n" : "") + cues.join("\n\n") + "\n";
      return [text(body, { name: `${baseName(f.name)}.${o.vtt ? "vtt" : "srt"}` }), file(new Blob([body], { type: "text/plain" }), `${baseName(f.name)}.${o.vtt ? "vtt" : "srt"}`)];
    },
  },
  {
    id: "ai-sound-identifier", name: "AI Sound Identifier", category: "ai", badge: "ai", ai: { model: "AST AudioSet", size: "≈ 85 MB" },
    blurb: "What's that sound? Recognises 527 sounds: music, dogs, sirens, speech…", keywords: ["sound recognition", "identify sound", "audio classification", "what sound", "ai"],
    input: { kind: "files", accept: "audio/*,video/*", label: "Audio", record: true }, output: "text",
    async run(items, _, ctx) {
      const [f] = needFiles(items, "an audio file");
      const audio = (await audioToMono(f.blob, 16000)).slice(0, 16000 * 10);
      const r = await pipe<Label[]>("audio-classification", M.sound, audio, ctx, { opts: { top_k: 5 } });
      return [statsItem(r.map((x) => ({ label: x.label, value: pct(x.score) })))];
    },
  },
  {
    id: "ai-lecture-to-notes", name: "Lecture Recording → Notes", category: "student", badge: "ai", ai: { model: "Whisper tiny + DistilBART", size: "≈ 360 MB" },
    blurb: "Transcribe a class recording, then summarise it into revision notes.", keywords: ["lecture notes", "class recording", "audio to notes", "summarize lecture", "ai"],
    input: { kind: "files", accept: "audio/*,video/*", label: "Lecture audio or video", record: true }, output: "text",
    async run(items, _, ctx) {
      const [f] = needFiles(items, "a lecture recording");
      const audio = await audioToMono(f.blob, 16000);
      const r = await runAI<{ text: string }>("asr", { audio, language: "english" }, ctx, [audio.buffer]);
      if (!r.text.trim()) throw new Error("No speech was detected.");
      const words = r.text.split(/\s+/), chunks: string[] = [];
      for (let i = 0; i < words.length; i += 450) chunks.push(words.slice(i, i + 450).join(" "));
      const s = await runAI<{ text: string }>("summarize", { chunks, maxTokens: 110 }, ctx);
      const notes = s.text.split(/\n+/).flatMap((p) => sentences(p)).map((x) => `- ${x}`).join("\n");
      return [text(`## Key notes\n${notes}\n\n## Full transcript\n${r.text}`, { format: "markdown", name: `${baseName(f.name)}-notes.md` })];
    },
  },
  {
    id: "ai-ask-pdf", name: "Ask Your PDF", category: "pdf", badge: "ai", ai: { model: "MiniLM + DistilBERT QA", size: "≈ 85 MB" },
    blurb: "Ask a question about a PDF and get the answer with its page number. Fully offline.", keywords: ["chat with pdf", "ask pdf", "pdf question", "search pdf meaning", "ai"],
    input: { kind: "files", accept: "application/pdf,.pdf", label: "PDF" }, output: "text",
    options: [txt("q", "Question", "What is the main conclusion?")],
    async run(items, o, ctx) {
      const [f] = needFiles(items, "a PDF");
      const doc = await openPdf(f.blob);
      const passages: { page: number; text: string }[] = [];
      for (let p = 1; p <= Math.min(doc.numPages, 150); p++) {
        const c = await (await doc.getPage(p)).getTextContent();
        const t = (c.items as { str?: string }[]).map((i) => i.str ?? "").join(" ").replace(/\s+/g, " ");
        for (const ch of chunksOf(t)) if (ch.trim().length > 40) passages.push({ page: p, text: ch });
      }
      if (!passages.length) throw new Error("This PDF has no selectable text. Run PDF OCR first.");
      const [q, ...v] = await embed([String(o.q), ...passages.map((p) => p.text)], ctx);
      const top = passages.map((p, i) => ({ ...p, s: cos(q, v[i]) })).sort((a, b) => b.s - a.s).slice(0, 4);
      let best = { answer: "", score: 0, page: 0, ctx: "" };
      for (const p of top) {
        const r = await pipe<{ answer: string; score: number }>("question-answering", M.qa, String(o.q), ctx, { args: [p.text] });
        if (r.score > best.score) best = { ...r, page: p.page, ctx: p.text };
      }
      return [statsItem([{ label: "Answer", value: best.answer || "Not found" }, { label: "Page", value: String(best.page) }, { label: "Confidence", value: pct(best.score) }], `From page ${best.page}:\n“${best.ctx}”\n\nOther relevant pages: ${[...new Set(top.map((t) => t.page))].join(", ")}`)];
    },
  },
];

export const AI2_TOOLS: Tool[] = [...LLM_TOOLS, ...NLP_TOOLS, ...VISION_TOOLS, ...AUDIO_AI];
