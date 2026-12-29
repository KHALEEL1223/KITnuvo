import { AudioLines, Camera, FileText, GraduationCap, IdCard, IndianRupee, Sparkles, Terminal, type LucideIcon } from "lucide-react";

/** Curated toolkits shown on the home page. */
export const TOOLKITS: { id: string; name: string; blurb: string; icon: LucideIcon; glyph: string; hue: string; tools: string[] }[] = [
  { id: "ai", hue: "#15784a", name: "AI Studio", icon: Sparkles, glyph: "sparkle", blurb: "On-device models, no API keys", tools: ["handwriting-ocr", "remove-background", "summarize", "speech-to-text", "upscale-image", "image-to-text", "text-to-sql"] },
  { id: "student", hue: "#2b6c9c", name: "Student Toolkit", icon: GraduationCap, glyph: "graduation-cap", blurb: "Study Room, CGPA, attendance, timetable, citations", tools: ["study-room", "spreadsheet-studio", "whiteboard", "cgpa-calculator", "attendance-planner", "timetable-maker", "citation-generator", "study-planner", "flashcards"] },
  { id: "india", hue: "#c45a00", name: "India Documents", icon: IdCard, glyph: "identification-card", blurb: "Exam photos, 100 KB PDFs, passport photos", tools: ["exam-photo-resizer", "compress-pdf", "passport-photo", "compress-image", "images-to-pdf"] },
  { id: "money", hue: "#8a4f1d", name: "Calculator Hub", icon: IndianRupee, glyph: "currency-inr", blurb: "EMI, SIP, GST, tax, FD/RD, salary", tools: ["emi-calculator", "sip-calculator", "gst-calculator", "income-tax-calculator", "fd-rd-calculator", "salary-calculator"] },
  { id: "dev", hue: "#156b86", name: "Developer Toolkit", icon: Terminal, glyph: "terminal-window", blurb: "JSON, regex, cron, JWT, API, SQL", tools: ["json-formatter", "regex-tester", "cron-explainer", "jwt-decoder", "api-tester", "sql-formatter", "text-to-sql", "palette-generator"] },
  { id: "photo", hue: "#0b8577", name: "Photo Studio", icon: Camera, glyph: "camera", blurb: "Edit, erase, cut out, frame and resize", tools: ["studio", "whiteboard", "video-editor", "photo-editor", "object-remover", "screenshot-studio", "remove-background", "batch-image-processor", "social-image-maker"] },
  { id: "voice", hue: "#c9431c", name: "Voice Studio", icon: AudioLines, glyph: "waveform", blurb: "Natural voices, audiobooks, dictation", tools: ["voice-studio", "audiobook-maker", "dialogue-maker", "speech-to-text", "dictation-pad", "voice-changer"] },
  { id: "pdf", hue: "#c22a33", name: "PDF Desk", icon: FileText, glyph: "files", blurb: "Edit, sign, organise and convert PDFs", tools: ["pdf-studio", "sign-pdf", "pdf-organizer", "word-to-pdf", "merge-pdf", "pdf-viewer"] },
];
