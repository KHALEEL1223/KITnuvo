import {
  MonitorPlay,
  Braces,
  Briefcase,
  Clapperboard,
  Database,
  FileText,
  FolderArchive,
  GraduationCap,
  Image as ImageIcon,
  Megaphone,
  Music,
  Palette,
  ShieldCheck,
  Sparkles,
  Type,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import type { CategoryId } from "./types";

export type Category = {
  id: CategoryId;
  name: string;
  blurb: string;
  icon: LucideIcon;
  /** Accent colour (works on light and dark). */
  hue: string;
  /** Roadmap size. Batches add tools until each category reaches this. */
  planned: number;
};

export const CATEGORIES: Category[] = [
  { id: "ai", name: "AI", blurb: "On-device models: OCR, cut-outs, summaries, speech", icon: Sparkles, hue: "#3f7a4e", planned: 29 },
  { id: "images", name: "Images", blurb: "Compress, resize, convert and edit photos", icon: ImageIcon, hue: "#4a8a7c", planned: 56 },
  { id: "pdf", name: "PDF", blurb: "Merge, split, convert and secure PDFs", icon: FileText, hue: "#c0583f", planned: 55 },
  { id: "data", name: "Data", blurb: "CSV, JSON, Excel and tables", icon: Database, hue: "#6f8f3a", planned: 32 },
  { id: "developer", name: "Developer", blurb: "Formatters, encoders and decoders", icon: Braces, hue: "#2f6b55", planned: 56 },
  { id: "text", name: "Text", blurb: "Count, clean, convert and compare text", icon: Type, hue: "#b08a2e", planned: 44 },
  { id: "design", name: "Design", blurb: "Colours, palettes and gradients", icon: Palette, hue: "#b5617a", planned: 32 },
  { id: "files", name: "Files", blurb: "Zip, unzip, checksum and rename", icon: FolderArchive, hue: "#5d8a6a", planned: 24 },
  { id: "utilities", name: "Utilities", blurb: "QR codes, IDs, converters and timers", icon: Wrench, hue: "#c27a3a", planned: 59 },
  { id: "business", name: "Business", blurb: "Calculators, invoices and finance", icon: Briefcase, hue: "#8a6a3d", planned: 39 },
  { id: "social", name: "Social", blurb: "Post sizes, hashtags and captions", icon: Megaphone, hue: "#a8506a", planned: 38 },
  { id: "security", name: "Security", blurb: "Passwords, hashes, encryption, privacy", icon: ShieldCheck, hue: "#2d6a6a", planned: 25 },
  { id: "media", name: "Media", blurb: "Inspect and convert any media file", icon: MonitorPlay, hue: "#7a6aa0", planned: 27 },
  { id: "video", name: "Video", blurb: "Frames, GIFs, trims and conversions", icon: Clapperboard, hue: "#556b8a", planned: 42 },
  { id: "audio", name: "Audio", blurb: "Trim, convert and clean audio", icon: Music, hue: "#4f8a5b", planned: 49 },
  { id: "student", name: "Student", blurb: "Study helpers: flashcards, notes, citations", icon: GraduationCap, hue: "#5b7f9a", planned: 35 },
];

export const CATEGORY = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<CategoryId, Category>;
export const PLANNED_TOTAL = CATEGORIES.reduce((s, c) => s + c.planned, 0);

