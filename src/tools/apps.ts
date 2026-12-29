// Interactive tools that have their own screen (src/apps).
import type { Tool } from "@/lib/types";

type AppDef = Omit<Tool, "run" | "input" | "output"> & { app: NonNullable<Tool["app"]> };
const app = (t: AppDef): Tool => t;
const calc = (name: keyof typeof import("@/apps/calculators")) => () => import("@/apps/calculators").then((m) => ({ default: m[name] as React.ComponentType }));
const stu = (name: keyof typeof import("@/apps/student")) => () => import("@/apps/student").then((m) => ({ default: m[name] as React.ComponentType }));
const dev = (name: keyof typeof import("@/apps/dev")) => () => import("@/apps/dev").then((m) => ({ default: m[name] as React.ComponentType }));

export const APPS: Tool[] = [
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
  app({ id: "text-to-sql", name: "Text-to-SQL Assistant", category: "data", blurb: "Load a MySQL dump, CSV or Excel file, ask questions in English, get SQL, tables and charts.", keywords: ["sql", "text to sql", "query", "mysql", "database", "ask data", "natural language query", "chart"], badge: "star", app: () => import("@/apps/sql") }),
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
