import type { CategoryId, Tool, Workflow } from "@/lib/types";
import { AI_TOOLS } from "./ai";
import { BASIC_TOOLS } from "./basic";
import { BATCH2_TOOLS } from "./batch2";
import { TEXT_GEN_TOOLS } from "./gen/text";
import { DEV_GEN_TOOLS } from "./gen/dev";
import { DATA_GEN_TOOLS } from "./gen/data";
import { CALC_GEN_TOOLS } from "./gen/calc";
import { IMAGE_GEN_TOOLS } from "./gen/image";
import { DESIGN_GEN_TOOLS } from "./gen/design";
import { PDF_GEN_TOOLS } from "./gen/pdf";
import { AV_TOOLS } from "./gen/av";
import { SECFILE_TOOLS } from "./gen/secfiles";
import { AI2_TOOLS } from "./gen/ai2";
import { IMAGE_TOOLS } from "./image";
import { PDF_TOOLS } from "./pdf";

type AppDef = Omit<Tool, "run" | "input" | "output"> & { app: NonNullable<Tool["app"]> };
const app = (t: AppDef): Tool => t;
const calc = (name: keyof typeof import("@/apps/calculators")) => () => import("@/apps/calculators").then((m) => ({ default: m[name] as React.ComponentType }));
const stu = (name: keyof typeof import("@/apps/student")) => () => import("@/apps/student").then((m) => ({ default: m[name] as React.ComponentType }));
const dev = (name: keyof typeof import("@/apps/dev")) => () => import("@/apps/dev").then((m) => ({ default: m[name] as React.ComponentType }));

const APPS: Tool[] = [
  // Student
  app({ id: "cgpa-calculator", name: "CGPA / GPA Calculator", category: "student", blurb: "Anna University, VTU, JNTU, Mumbai, DU, VIT, SRM, KTU and more, with % conversion and a target planner.", keywords: ["cgpa", "gpa", "sgpa", "grade points", "anna university", "vtu", "jntu", "percentage from cgpa", "semester result"], badge: "star", app: stu("CgpaCalc") }),
  app({ id: "attendance-planner", name: "Attendance Planner", category: "student", blurb: "Know exactly how many classes you can skip, or must attend, to stay above 75%.", keywords: ["attendance", "75 percent", "bunk", "skip classes", "attendance percentage", "shortage"], app: stu("AttendancePlanner") }),
  app({ id: "timetable-maker", name: "Timetable Maker", category: "student", blurb: "Build a colour-coded class timetable and print it.", keywords: ["timetable", "schedule", "class schedule", "routine", "time table"], app: stu("TimetableMaker") }),
  app({ id: "citation-generator", name: "Citation Generator", category: "student", blurb: "APA 7, MLA 9, IEEE and Harvard references with a saved bibliography.", keywords: ["citation", "reference", "bibliography", "apa", "mla", "ieee", "harvard", "cite"], app: stu("CitationGenerator") }),
  app({ id: "study-planner", name: "Exam Study Planner", category: "student", blurb: "Enter exam dates and get a day-by-day plan weighted by difficulty.", keywords: ["study plan", "exam plan", "revision schedule", "study timetable", "planner"], badge: "new", app: stu("StudyPlanner") }),
  // Developer
  app({ id: "regex-tester", name: "Regex Tester", category: "developer", blurb: "Live match highlighting, groups and replace, with Indian presets (PAN, PIN, mobile).", keywords: ["regex", "regular expression", "pattern", "match", "regexp"], app: dev("RegexTester") }),
  app({ id: "cron-explainer", name: "Cron Expression Explainer", category: "developer", blurb: "Plain-English meaning and the next run times of any cron schedule.", keywords: ["cron", "crontab", "schedule", "cron expression", "job schedule"], app: dev("CronExplainer") }),
  app({ id: "api-tester", name: "API Tester", category: "developer", blurb: "Send GET/POST requests with headers and see status, timing and JSON.", keywords: ["api", "rest", "http", "postman", "request", "fetch", "endpoint"], app: dev("ApiTester") }),
  app({ id: "text-to-sql", name: "Text-to-SQL Assistant", category: "data", blurb: "Load a MySQL dump or CSV, ask questions in English, get SQL, tables and charts.", keywords: ["sql", "text to sql", "query", "mysql", "database", "ask data", "natural language query", "chart"], badge: "star", app: () => import("@/apps/sql") }),
  app({ id: "palette-generator", name: "Colour Palette Generator", category: "design", blurb: "Harmonious palettes from one colour. Lock, shuffle with Space, export CSS.", keywords: ["palette generator", "color scheme", "colour scheme", "harmony", "brand colors"], app: dev("PaletteGenerator") }),
  // India
  app({ id: "passport-photo", name: "Passport Photo Maker", category: "images", blurb: "AI background removal, exact 35×45 mm framing and a printable 4×6 sheet.", keywords: ["passport photo", "passport size", "visa photo", "id photo", "photo sheet", "35x45"], badge: "india", app: () => import("@/apps/passport") }),
  // Calculators
  app({ id: "emi-calculator", name: "EMI Calculator", category: "business", blurb: "Loan EMI, total interest and a yearly breakdown chart.", keywords: ["emi", "loan", "home loan", "car loan", "interest", "monthly installment"], app: calc("EmiCalc") }),
  app({ id: "sip-calculator", name: "SIP & Lump Sum Calculator", category: "business", blurb: "Mutual fund growth with yearly step-up and animated charts.", keywords: ["sip", "mutual fund", "investment", "returns", "lumpsum", "compound"], app: calc("SipCalc") }),
  app({ id: "gst-calculator", name: "GST Calculator", category: "business", blurb: "Add or remove GST with CGST/SGST or IGST split.", keywords: ["gst", "tax", "cgst", "sgst", "igst", "invoice"], app: calc("GstCalc") }),
  app({ id: "income-tax-calculator", name: "Income Tax: Old vs New", category: "business", blurb: "FY 2026-27 slabs, rebate, cess and which regime saves you more.", keywords: ["income tax", "tax regime", "old regime", "new regime", "80c", "tax saving", "itr"], badge: "india", app: calc("TaxCalc") }),
  app({ id: "fd-rd-calculator", name: "FD & RD Calculator", category: "business", blurb: "Maturity value of fixed and recurring deposits, compounding included.", keywords: ["fd", "rd", "fixed deposit", "recurring deposit", "maturity", "bank interest"], app: calc("FdRdCalc") }),
  app({ id: "salary-calculator", name: "Salary In-Hand Calculator", category: "business", blurb: "CTC to monthly take-home with PF, professional tax and income tax.", keywords: ["salary", "ctc", "in hand", "take home", "pf", "payslip"], app: calc("SalaryCalc") }),
];

export const TOOLS: Tool[] = [...AI_TOOLS, ...AI2_TOOLS, ...PDF_TOOLS, ...IMAGE_TOOLS, ...BASIC_TOOLS, ...BATCH2_TOOLS, ...TEXT_GEN_TOOLS, ...DEV_GEN_TOOLS, ...DATA_GEN_TOOLS, ...CALC_GEN_TOOLS, ...IMAGE_GEN_TOOLS, ...DESIGN_GEN_TOOLS, ...PDF_GEN_TOOLS, ...AV_TOOLS, ...SECFILE_TOOLS, ...APPS];
export const TOOL = Object.fromEntries(TOOLS.map((t) => [t.id, t])) as Record<string, Tool>;
export const toolsIn = (c: CategoryId) => TOOLS.filter((t) => t.category === c);

/** Curated toolkits shown on the home page. */
export const TOOLKITS: { id: string; name: string; blurb: string; emoji: string; hue: string; tools: string[] }[] = [
  { id: "ai", hue: "#3f7a4e", name: "AI Studio", emoji: "✨", blurb: "On-device models, no API keys", tools: ["handwriting-ocr", "remove-background", "summarize", "speech-to-text", "upscale-image", "image-to-text", "text-to-sql"] },
  { id: "student", hue: "#4a7c74", name: "Student Toolkit", emoji: "🎓", blurb: "CGPA, attendance, timetable, citations, planner", tools: ["cgpa-calculator", "attendance-planner", "timetable-maker", "citation-generator", "study-planner", "flashcards"] },
  { id: "india", hue: "#c27a3a", name: "India Documents", emoji: "🇮🇳", blurb: "Exam photos, 100 KB PDFs, passport photos", tools: ["exam-photo-resizer", "compress-pdf", "passport-photo", "compress-image", "images-to-pdf"] },
  { id: "money", hue: "#6f8f3a", name: "Calculator Hub", emoji: "₹", blurb: "EMI, SIP, GST, tax, FD/RD, salary", tools: ["emi-calculator", "sip-calculator", "gst-calculator", "income-tax-calculator", "fd-rd-calculator", "salary-calculator"] },
  { id: "dev", hue: "#2f6b55", name: "Developer Toolkit", emoji: "⌘", blurb: "JSON, regex, cron, JWT, API, SQL", tools: ["json-formatter", "regex-tester", "cron-explainer", "jwt-decoder", "api-tester", "sql-formatter", "text-to-sql", "palette-generator"] },
];

export const BUILTIN_WORKFLOWS: Workflow[] = [
  { id: "wf-notes-pdf", name: "Handwritten notes → summary PDF", builtin: true, steps: [{ toolId: "handwriting-ocr" }, { toolId: "summarize" }, { toolId: "text-to-pdf", options: { title: "Notes summary" } }] },
  { id: "wf-notes-cards", name: "Notes photo → flashcards", builtin: true, steps: [{ toolId: "handwriting-ocr" }, { toolId: "flashcards" }] },
  { id: "wf-lecture", name: "Lecture recording → key points", builtin: true, steps: [{ toolId: "speech-to-text" }, { toolId: "summarize" }] },
  { id: "wf-scan-pdf", name: "Phone photos → one small PDF", builtin: true, steps: [{ toolId: "compress-image", options: { mode: "quality", quality: 60 } }, { toolId: "images-to-pdf" }] },
  { id: "wf-pdf-ocr", name: "Scanned PDF → text", builtin: true, steps: [{ toolId: "pdf-to-images" }, { toolId: "image-to-text" }] },
  { id: "wf-product", name: "Product photo → clean listing image", builtin: true, steps: [{ toolId: "remove-background", options: { bg: "#ffffff" } }, { toolId: "social-image-resizer", options: { size: "ig-post", fit: "white" } }] },
];

// Guard: every tool id must be unique (catches factory collisions early).
{
  const seen = new Set<string>();
  for (const t of TOOLS) {
    if (seen.has(t.id)) throw new Error(`Duplicate tool id: ${t.id}`);
    seen.add(t.id);
  }
}
