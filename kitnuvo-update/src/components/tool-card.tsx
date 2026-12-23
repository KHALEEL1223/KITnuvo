"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight, Star } from "lucide-react";
import { CATEGORY } from "@/lib/categories";
import { ICONS } from "@/lib/glyph-icons";
import { GLYPHS } from "@/lib/glyphs";
import { favorites, toggleFavorite } from "@/lib/store";
import type { Tool } from "@/lib/types";
import { stagger } from "@/lib/motion";
import { worksWith } from "@/lib/meta";
import { Badge, cx } from "./ui";

type Size = "sm" | "md" | "lg" | "xl";
const BOX: Record<Size, string> = { sm: "size-7 rounded-lg", md: "size-11 rounded-xl", lg: "size-14 rounded-2xl", xl: "size-20 rounded-3xl" };

/** A glossy squircle in the section colour. Everything inside is white for strong contrast. */
export function HueIcon({ hue, size = "md", className, children }: { hue: string; size?: Size; className?: string; children: React.ReactNode }) {
  return (
    <span
      className={cx("relative grid shrink-0 place-items-center overflow-hidden text-white", BOX[size], className)}
      style={{
        background: `linear-gradient(155deg, color-mix(in oklab, ${hue} 86%, white), ${hue} 45%, color-mix(in oklab, ${hue} 82%, black))`,
        boxShadow: `inset 0 1px 0 rgb(255 255 255 / 0.35), inset 0 0 0 1px rgb(255 255 255 / 0.1)${size === "sm" ? "" : `, 0 8px 16px -9px ${hue}`}`,
      }}
    >
      {children}
    </span>
  );
}

export function CatIcon({ id, size = "md", className }: { id: keyof typeof CATEGORY; size?: Size; className?: string }) {
  const c = CATEGORY[id];
  const Icon = c.icon;
  return (
    <HueIcon hue={c.hue} size={size} className={className}>
      <Icon className={size === "sm" ? "size-4" : size === "lg" ? "size-7" : size === "xl" ? "size-10" : "size-[22px]"} strokeWidth={2.1} />
    </HueIcon>
  );
}

/** px of text for a label of n characters inside a box of `box` px. */
const fit = (box: number, n: number, max: number) => Math.min(max, (box * 1.42) / Math.max(1, n));
const PX: Record<Size, number> = { sm: 28, md: 44, lg: 56, xl: 80 };

/** The tool's own logo: a Lucide icon, a lettermark, or a FROM → TO conversion mark. */
export function Glyph({ id, size = "md" }: { id: string; size?: Size }) {
  const spec = GLYPHS[id] ?? "Sparkles";
  const box = PX[size];
  if (spec.startsWith("'")) {
    const t = spec.slice(1);
    return (
      <span className="font-grotesk font-extrabold leading-none tracking-tight" style={{ fontSize: fit(box, [...t].length, box * 0.52) }}>
        {t}
      </span>
    );
  }
  if (spec.includes(">")) {
    const [a, b] = spec.split(">");
    if (size === "sm") return <span className="font-grotesk text-[9px] font-extrabold leading-none">{b.slice(0, 4)}</span>;
    return (
      <span className="absolute inset-0 flex flex-col font-grotesk font-extrabold leading-none">
        <span className="grid h-[42%] place-items-center bg-black/20 text-white/85" style={{ fontSize: fit(box, a.length, box * 0.21) }}>
          {a}
        </span>
        <span className="grid flex-1 place-items-center" style={{ fontSize: fit(box, b.length, box * 0.32) }}>
          {b}
        </span>
      </span>
    );
  }
  const Icon = ICONS[spec] ?? ICONS.Sparkles;
  return <Icon className={size === "sm" ? "size-4" : size === "lg" ? "size-7" : size === "xl" ? "size-10" : "size-[22px]"} strokeWidth={2.1} />;
}

export function ToolIcon({ t, size = "md", className }: { t: Tool; size?: Size; className?: string }) {
  return (
    <HueIcon hue={CATEGORY[t.category].hue} size={size} className={className}>
      <Glyph id={t.id} size={size} />
    </HueIcon>
  );
}

export function ToolBadge({ t }: { t: Tool }) {
  if (t.badge === "star") return <Badge>★ Star</Badge>;
  if (t.badge === "india") return <Badge tone="india">India</Badge>;
  if (t.badge === "ai" || t.ai) return <Badge>AI</Badge>;
  if (t.badge === "new") return <Badge tone="ok">New</Badge>;
  return null;
}

export const toolHref = (id: string) => `/tool?id=${id}`;
export const hv = (h: string) => ({ "--h": h }) as React.CSSProperties;

export function FavButton({ id, className }: { id: string; className?: string }) {
  const fav = favorites.use().includes(id);
  return (
    <button
      aria-label={fav ? "Remove from favourites" : "Add to favourites"}
      onClick={() => toggleFavorite(id)}
      className={cx("rounded-lg p-1.5 transition", fav ? "text-amber-400" : "text-muted opacity-0 hover:text-amber-400 focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-60", className)}
    >
      <Star className={cx("size-4", fav && "fill-current")} />
    </button>
  );
}

/** Row card: icon left. Used for recents, popular rows and related tools. */
export function ToolRow({ t, i = 0 }: { t: Tool; i?: number }) {
  return (
    <motion.div {...stagger(i)} className="group relative" style={hv(CATEGORY[t.category].hue)}>
      <Link href={toolHref(t.id)} className="tile lift flex h-full items-center gap-3 rounded-2xl p-3 pr-9">
        <ToolIcon t={t} />
        <span className="min-w-0">
          <span className="block font-display text-[15px] font-semibold leading-tight">{t.name}</span>
          <span className="mt-0.5 line-clamp-2 text-[12.5px] leading-snug text-muted">{t.blurb}</span>
        </span>
      </Link>
      <FavButton id={t.id} className="absolute right-1.5 top-1.5" />
    </motion.div>
  );
}

/** Tall card: icon on top, full description, what it works with. */
export function ToolCard({ t, i = 0 }: { t: Tool; i?: number; compact?: boolean }) {
  return (
    <motion.div {...stagger(i)} className="group relative" style={hv(CATEGORY[t.category].hue)}>
      <Link href={toolHref(t.id)} className="tile lift relative flex h-full flex-col overflow-hidden rounded-2xl p-4">
        <span className="pointer-events-none absolute -right-10 -top-12 size-32 rounded-full opacity-0 blur-2xl transition duration-300 group-hover:opacity-40" style={{ background: "var(--h)" }} />
        <div className="relative flex items-start justify-between gap-2">
          <ToolIcon t={t} className="transition duration-300 group-hover:-rotate-3 group-hover:scale-105" />
          <span className="mr-6 rounded-md bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted">{worksWith(t)}</span>
        </div>
        <div className="relative mt-3.5 flex flex-wrap items-center gap-1.5">
          <span className="font-display text-[16px] font-semibold leading-tight">{t.name}</span>
          <ToolBadge t={t} />
        </div>
        <p className="relative mt-1 pr-4 text-[13px] leading-snug text-muted">{t.blurb}</p>
        <ArrowUpRight className="absolute bottom-3 right-3 size-4 -translate-x-1 translate-y-1 text-hue opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:translate-y-0 group-hover:opacity-100" />
      </Link>
      <FavButton id={t.id} className="absolute right-2.5 top-3" />
    </motion.div>
  );
}
