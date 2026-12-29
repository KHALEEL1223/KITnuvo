# Kitnuvo — Every tool. Zero uploads.

An offline-first kit of **832 browser tools** across 17 categories, built by **Khaleel** (B.Tech AI & DS).
Everything runs on your device: PDFs, photos, audio and data never leave the browser. There are no API keys and no servers.

## What makes it different

| Feature | What it does |
|---|---|
| **Ask in plain English** | Type “read my handwritten notes, summarise them and save as PDF”. An on-device intent engine plans the tool chain for you. |
| **Smart Drop** | Drop any file anywhere. Kitnuvo detects it from its bytes (PDF, image, audio, CSV, SQL…) and suggests the best tools and workflows. |
| **Privacy meter** | A live counter of bytes sent out of the page. It stays at **0 B**. |
| **Workflows** | Chain tools: the output of one step feeds the next. Presets are included, and you can save your own. |
| **On-device AI** | Handwriting OCR (TrOCR), background removal (RMBG‑1.4), speech-to-text (Whisper), AI upscaling (Swin2SR), summarising (DistilBART), Text-to-SQL and an offline writing assistant (Qwen2.5), translation (Opus-MT), sentiment/emotion/NER/QA, captions, object detection, depth maps, auto subtitles and Ask-your-PDF. |
| **Real studios** | Photo Editor (looks, crop, object eraser, cut-out), Screenshot Studio, Social Image Maker, PDF Studio, CSV and JSON Studios, Markdown and LaTeX editors, Code Playground, GST Invoice Maker. |
| **Voice Studio** | 28 natural English voices plus Hindi, Spanish and Italian (Kokoro 82M), audiobooks, podcasts and dictation. |
| **Offline video & audio engine** | ffmpeg.wasm runs in a worker: 100+ converters, trimmers, GIF makers, voice changer, karaoke, 8D audio and more. |
| **Command palette** | `Ctrl K` to search every tool or plan a request. `?` shows all shortcuts. |
| **Settings** | 18 themes plus your own colour, accent, 7 icon styles, icon shapes, fonts, text size, corners, spacing, menu side, home page sections, opening animation, and a settings file you can move between devices. |
| **Installable & offline** | A PWA with a service worker. AI models are cached after first use. |

### Toolkits
- **Photo Studio**, **Voice Studio** and **PDF Desk**: the big editors in one place
- **AI Studio**: handwritten notes → text ★, image OCR, background remover, summariser, speech-to-text, upscaler
- **Student**: CGPA/GPA (Anna University R2021, VTU, JNTU‑H, Mumbai, SPPU, AKTU, DU, KTU, VIT, SRM, Amrita, CBSE, UGC), attendance planner, timetable maker, citation generator (APA/MLA/IEEE/Harvard), exam study planner, notes → flashcards
- **India Documents**: exam photo & signature resizer (NEET, JEE, UPSC, SSC, IBPS, passport, US visa), compress PDF to 100 KB, passport photo maker with a 4×6 print sheet
- **Calculator Hub**: EMI, SIP/lump sum, GST, income tax old vs new (FY 2026‑27), FD/RD, salary in-hand, all with animated charts
- **Developer**: JSON formatter, regex tester, cron explainer, JWT decoder, API tester, SQL formatter, Text‑to‑SQL, palette generator
- **Plus**: merge/split/rotate/number PDFs, PDF ↔ Word/images/text, image compress/resize/convert, EXIF remover, password/hash/AES, ZIP, QR (incl. UPI), audio trim/convert, video frames and more

## Run it on Windows (PowerShell)

You need **Node.js 20 or newer** (download the LTS version from https://nodejs.org).

```powershell
# 1. Unzip, then open PowerShell in the project folder
cd "$HOME\Downloads\kitnuvo"

# 2. Install (also copies the offline OCR, PDF, SQL, video and AI engines into public\vendor, about 100 MB)
npm install

# 3a. Development mode
npm run dev
#    then open http://localhost:3000

# 3b. Or the fast production build (enables offline install / PWA)
npm run build
npm start
```

If PowerShell blocks `npm` with an "execution policy" error, run this once and try again:

```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```

**AI tools:** the first time you use one, its model downloads once from Hugging Face (4 MB to 300 MB, with a progress bar). After that it works offline.

## Deploy (free)

Push the folder to GitHub, then import it on https://vercel.com (framework: Next.js). There are no environment variables to set.
Note: the GitHub web uploader skips folders that start with a dot. Nothing in this project needs one.

## Tech

Next.js 15 (App Router) · React 19 · TypeScript · Tailwind CSS 4 · Motion · cmdk · sonner ·
Transformers.js + ONNX Runtime Web (in a Web Worker, WebGPU when available) · Tesseract.js · pdf-lib · pdf.js · sql.js (SQLite in WebAssembly) · fflate · Web Crypto.

### How it's organised
```
src/
  tools/      generic tools (input → run() → output); every tool can chain with any other
  apps/       interactive mini-apps (calculators, planners, Text-to-SQL, passport photo…)
  lib/        ask.ts (English → workflow), detect.ts (Smart Drop), privacy.ts (meter),
              ai.worker.ts (on-device models), sql-engine.ts (English → SQL), run.ts (chains)
  components/ shell, command palette, tool runner, output viewer, workflow runner
```
Adding a tool means adding one object to `src/tools/*.ts`. It then shows up automatically in search, Smart Drop, Ask and Workflows.

## Accuracy notes
Exam photo sizes, CGPA scales and tax slabs follow public notices as of December 2026. Always confirm with the latest official notification.

Icons: [Phosphor](https://phosphoricons.com) (MIT), recoloured by Kitnuvo.
