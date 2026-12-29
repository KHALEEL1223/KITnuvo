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
  /** Two-colour icon name (see glyph-paths.ts). */
  glyph: string;
  /** Accent colour (works on light and dark). */
  hue: string;
};

export const CATEGORIES: Category[] = [
  { id: "ai", name: "AI", blurb: "On-device models for writing, vision and understanding", icon: Sparkles, glyph: "sparkle", hue: "#15784a" },
  { id: "voice", name: "Voice", blurb: "Natural voices, podcasts, audiobooks and voice-overs", icon: Speech, glyph: "user-sound", hue: "#c9431c" },
  { id: "images", name: "Images", blurb: "Compress, resize, convert and edit photos", icon: ImageIcon, glyph: "image", hue: "#00807b" },
  { id: "pdf", name: "PDF", blurb: "Merge, split, convert and secure PDFs", icon: FileText, glyph: "file-text", hue: "#c22a33" },
  { id: "data", name: "Data", blurb: "CSV, JSON, Excel and tables", icon: Database, glyph: "database", hue: "#5d7a12" },
  { id: "developer", name: "Developer", blurb: "Formatters, encoders and decoders", icon: Braces, glyph: "brackets-curly", hue: "#156b86" },
  { id: "text", name: "Text", blurb: "Count, clean, convert and compare text", icon: Type, glyph: "text-t", hue: "#a86a00" },
  { id: "design", name: "Design", blurb: "Colours, palettes and gradients", icon: Palette, glyph: "palette", hue: "#b8327c" },
  { id: "files", name: "Files", blurb: "Zip, unzip, checksum and rename", icon: FolderArchive, glyph: "folder-open", hue: "#3f7d2c" },
  { id: "utilities", name: "Utilities", blurb: "QR codes, IDs, converters and timers", icon: Wrench, glyph: "wrench", hue: "#c45a00" },
  { id: "business", name: "Business", blurb: "Calculators, invoices and finance", icon: Briefcase, glyph: "briefcase", hue: "#8a4f1d" },
  { id: "social", name: "Social", blurb: "Post sizes, hashtags and captions", icon: Megaphone, glyph: "megaphone", hue: "#c22a55" },
  { id: "security", name: "Security", blurb: "Passwords, hashes, encryption, privacy", icon: ShieldCheck, glyph: "shield-check", hue: "#0f6650" },
  { id: "media", name: "Media", blurb: "Inspect and convert any media file", icon: MonitorPlay, glyph: "monitor-play", hue: "#6a45a8" },
  { id: "video", name: "Video", blurb: "Frames, GIFs, trims and conversions", icon: Clapperboard, glyph: "film-slate", hue: "#3f56a0" },
  { id: "audio", name: "Audio", blurb: "Trim, convert and clean audio", icon: Music, glyph: "music-notes", hue: "#8a3c93" },
  { id: "student", name: "Student", blurb: "Study helpers: flashcards, notes, citations", icon: GraduationCap, glyph: "graduation-cap", hue: "#2b6c9c" },
];

export const CATEGORY = Object.fromEntries(CATEGORIES.map((c) => [c.id, c])) as Record<CategoryId, Category>;

