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
  Speech,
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
};

export const CATEGORIES: Category[] = [
  { id: "ai", name: "AI", blurb: "On-device models for writing, vision and understanding", icon: Sparkles, hue: "#2a9754" },
  { id: "voice", name: "Voice", blurb: "Natural voices, podcasts, audiobooks and voice-overs", icon: Speech, hue: "#d8582e" },
  { id: "images", name: "Images", blurb: "Compress, resize, convert and edit photos", icon: ImageIcon, hue: "#00948e" },
  { id: "pdf", name: "PDF", blurb: "Merge, split, convert and secure PDFs", icon: FileText, hue: "#d33b36" },
  { id: "data", name: "Data", blurb: "CSV, JSON, Excel and tables", icon: Database, hue: "#738c24" },
  { id: "developer", name: "Developer", blurb: "Formatters, encoders and decoders", icon: Braces, hue: "#247d97" },
  { id: "text", name: "Text", blurb: "Count, clean, convert and compare text", icon: Type, hue: "#c38300" },
  { id: "design", name: "Design", blurb: "Colours, palettes and gradients", icon: Palette, hue: "#c74c8e" },
  { id: "files", name: "Files", blurb: "Zip, unzip, checksum and rename", icon: FolderArchive, hue: "#558b41" },
  { id: "utilities", name: "Utilities", blurb: "QR codes, IDs, converters and timers", icon: Wrench, hue: "#d76f04" },
  { id: "business", name: "Business", blurb: "Calculators, invoices and finance", icon: Briefcase, hue: "#9b632d" },
  { id: "social", name: "Social", blurb: "Post sizes, hashtags and captions", icon: Megaphone, hue: "#cc3e66" },
  { id: "security", name: "Security", blurb: "Passwords, hashes, encryption, privacy", icon: ShieldCheck, hue: "#26795f" },
  { id: "media", name: "Media", blurb: "Inspect and convert any media file", icon: MonitorPlay, hue: "#7d5fad" },
  { id: "video", name: "Video", blurb: "Frames, GIFs, trims and conversions", icon: Clapperboard, hue: "#5b6fa7" },
  { id: "audio", name: "Audio", blurb: "Trim, convert and clean audio", icon: Music, hue: "#a254a7" },
  { id: "student", name: "Student", blurb: "Study helpers: flashcards, notes, citations", icon: GraduationCap, hue: "#4a87b1" },
];

export const CATEGORY = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<CategoryId, Category>;

