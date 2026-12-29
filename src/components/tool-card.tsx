"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight, PanelsTopLeft, Star } from "lucide-react";
import { toolHref } from "@/lib/paths";
import { CATEGORY } from "@/lib/categories";
import { SOLO, TINTED } from "@/lib/glyph-names";
import { GLYPHS } from "@/lib/glyphs";
import { favorites, toggleFavorite } from "@/lib/store";
import type { Tool } from "@/lib/types";
import { stagger } from "@/lib/motion";
import { worksWith } from "@/lib/meta";
import { openInWorkspace } from "@/lib/workspace";
import { Badge, cx } from "./ui";

type Size = "sm" | "md" | "lg" | "xl";
const BOX: Record<Size, string> = { sm: "size-7", md: "size-11", lg: "size-14", xl: "size-20" };

/** The second colour inside each section's icons. */
const ACCENT: Record<string, string> = {
  "#15784a": "#ffd84d",
  "#c9431c": "#ffd9a0",
  "#00807b": "#ffc24b",
  "#0b8577": "#ffc24b",
  "#c22a33": "#ffcfae",
  "#5d7a12": "#ffe37a",
  "#156b86": "#8df0d0",
  "#a86a00": "#fff0b8",
  "#b8327c": "#ffc93d",
  "#3f7d2c": "#d9f28a",
  "#c45a00": "#ffe08a",
  "#8a4f1d": "#ffc774",
  "#c22a55": "#ffcf5c",
  "#0f6650": "#9af0c4",
  "#6a45a8": "#ffb84d",
  "#3f56a0": "#ffb8a0",
  "#8a3c93": "#7ce7d2",
  "#2b6c9c": "#ffe07a",
};

/** Same id, same block shape, so a tool always looks the same. */
const shapeOf = (seed: string) => [...seed].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7) % 6;

const SHAPES: Record<string, string> = { squircle: "30%", circle: "50%", square: "10%", leaf: "50% 50% 50% 14%", drop: "14% 46% 14% 46%" };

/**
 * The icon tile. Colours come from CSS (`.ico` in globals.css), so the icon style
 * picked in Settings applies everywhere at once. `look` forces one style (previews).
 */
export function HueIcon({ hue, size = "md", className, seed, look, shape, children }: { hue: string; size?: Size; className?: string; seed?: string; look?: string; shape?: string; children: React.ReactNode }) {
  return (
    <span data-s={look} data-b={shapeOf(seed ?? hue)} className={cx("ico", BOX[size], className)} style={{ "--ih": hue, "--ia": ACCENT[hue] ?? "#ffd84d", ...(shape && { borderRadius: SHAPES[shape], cornerShape: "round" }) } as React.CSSProperties}>
      {children}
    </span>
  );
}

/** A two-colour icon: tinted shape underneath, outline on top. */
export function Duo({ name, className }: { name: string; className?: string }) {
  const tint = TINTED.has(name) || !SOLO.has(name), n = tint && !TINTED.has(name) ? "sparkle" : name;
  return (
    <svg viewBox="0 0 256 256" aria-hidden className={cx("ico-svg", className)}>
      {tint && <use href={`#g-${n}-t`} className="ico-tint" />}
      <use href={`#g-${n}`} className={tint ? "ico-line" : "ico-solo"} />
    </svg>
  );
}

export function CatIcon({ id, size = "md", className, look, shape }: { id: keyof typeof CATEGORY; size?: Size; className?: string; look?: string; shape?: string }) {
  const c = CATEGORY[id];
  return (
    <HueIcon hue={c.hue} size={size} className={className} seed={id} look={look} shape={shape}>
      <Duo name={c.glyph} />
    </HueIcon>
  );
}

/** px of text for a label of n characters inside a box of `box` px. */
const fit = (box: number, n: number, max: number) => Math.min(max, (box * 1.24) / Math.max(1, n));
const PX: Record<Size, number> = { sm: 28, md: 44, lg: 56, xl: 80 };

/** The tool's own logo: an icon, a lettermark, or a FROM → TO conversion mark. */
export function Glyph({ id, size = "md" }: { id: string; size?: Size }) {
  const spec = GLYPHS[id] ?? "sparkle";
  const box = PX[size];
  if (spec.startsWith("'")) {
    const t = spec.slice(1);
    return (
      <span className="ico-word" style={{ fontSize: fit(box, [...t].length, box * 0.54) }}>
        {t}
      </span>
    );
  }
  if (spec.includes(">")) {
    const [a, b] = spec.split(">");
    if (size === "sm") return <span className="ico-word" style={{ fontSize: Math.min(11, 30 / b.length) }}>{b.slice(0, 4)}</span>;
    return (
      <span className="ico-pair">
        <span style={{ fontSize: fit(box, a.length, box * 0.21) }}>{a}</span>
        <b style={{ fontSize: fit(box, b.length, box * 0.33) }}>{b}</b>
      </span>
    );
  }
  return <Duo name={spec} />;
}

export function ToolIcon({ t, size = "md", className, look, shape }: { t: Tool; size?: Size; className?: string; look?: string; shape?: string }) {
  return (
    <HueIcon hue={CATEGORY[t.category].hue} size={size} className={className} seed={t.id} look={look} shape={shape}>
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

export { toolHref };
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

function PaneButton({ t, className }: { t: Tool; className?: string }) {
  return (
    <button aria-label={`Open ${t.name} in the workspace`} title="Open in workspace" onClick={() => openInWorkspace(t.id)} className={cx("rounded-lg p-1.5 text-muted opacity-0 transition hover:text-fg focus:opacity-100 group-hover:opacity-100 [@media(hover:none)]:opacity-60", className)}>
      <PanelsTopLeft className="size-4" />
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
      <PaneButton t={t} className="absolute bottom-1.5 right-1.5" />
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
          <span className="mr-13 rounded-md bg-surface px-1.5 py-0.5 font-mono text-[10px] font-medium text-muted">{worksWith(t)}</span>
        </div>
        <div className="relative mt-3.5 flex flex-wrap items-center gap-1.5">
          <span className="font-display text-[16px] font-semibold leading-tight">{t.name}</span>
          <ToolBadge t={t} />
        </div>
        <p className="relative mt-1 pr-4 text-[13px] leading-snug text-muted">{t.blurb}</p>
        <ArrowUpRight className="absolute bottom-3 right-3 size-4 -translate-x-1 translate-y-1 text-hue opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:translate-y-0 group-hover:opacity-100" />
      </Link>
      <PaneButton t={t} className="absolute right-9 top-3" />
      <FavButton id={t.id} className="absolute right-2.5 top-3" />
    </motion.div>
  );
}
