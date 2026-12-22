"use client";

import Link from "next/link";
import { motion } from "motion/react";
import { ArrowUpRight, Star } from "lucide-react";
import { CATEGORY } from "@/lib/categories";
import { favorites, toggleFavorite } from "@/lib/store";
import type { Tool } from "@/lib/types";
import { stagger } from "@/lib/motion";
import { Badge, cx } from "./ui";

export function HueIcon({ hue, size = "md", className, children }: { hue: string; size?: "sm" | "md" | "lg" | "xl"; className?: string; children: React.ReactNode }) {
  const vivid = size !== "sm";
  return (
    <span
      className={cx(
        "grid shrink-0 place-items-center",
        size === "sm" && "size-7 rounded-lg",
        size === "md" && "size-11 rounded-xl",
        size === "lg" && "size-14 rounded-2xl",
        size === "xl" && "size-20 rounded-3xl",
        className,
      )}
      style={
        vivid
          ? {
              background: hue,
              color: "white",
              boxShadow: `3px 3px 0 0 color-mix(in oklab, ${hue} 28%, transparent)`,
            }
          : { background: `color-mix(in oklab, ${hue} 16%, transparent)`, color: hue, boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${hue} 26%, transparent)` }
      }
    >
      {children}
    </span>
  );
}

export function CatIcon({ id, size = "md", className }: { id: keyof typeof CATEGORY; size?: "sm" | "md" | "lg" | "xl"; className?: string }) {
  const c = CATEGORY[id];
  const Icon = c.icon;
  return (
    <HueIcon hue={c.hue} size={size} className={className}>
      <Icon className={size === "sm" ? "size-3.5" : size === "lg" ? "size-7" : size === "xl" ? "size-9" : "size-5"} strokeWidth={size === "sm" ? 2 : 2.2} />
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

export function ToolCard({ t, i = 0, compact }: { t: Tool; i?: number; compact?: boolean }) {
  const favs = favorites.use();
  const fav = favs.includes(t.id);
  return (
    <motion.div {...stagger(i)} className="group relative" style={{ "--h": CATEGORY[t.category].hue } as React.CSSProperties}>
      <Link
        href={toolHref(t.id)}
        className={cx(
          "tile lift flex h-full gap-3.5 p-4",
          compact ? "items-center" : "items-start",
        )}
      >
        <CatIcon id={t.category} />
        <div className="min-w-0 flex-1 pr-6">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-display text-[15.5px] font-semibold leading-tight">{t.name}</span>
            <ToolBadge t={t} />
          </div>
          {!compact && <p className="mt-1 line-clamp-2 text-[13px] leading-snug text-muted">{t.blurb}</p>}
        </div>
        <ArrowUpRight className="absolute bottom-3 right-3 size-4 -translate-x-1 translate-y-1 text-hue opacity-0 transition duration-200 group-hover:translate-x-0 group-hover:translate-y-0 group-hover:opacity-100" />
      </Link>
      <button
        aria-label={fav ? "Remove from favourites" : "Add to favourites"}
        onClick={() => toggleFavorite(t.id)}
        className={cx("absolute right-3 top-3 rounded-lg p-1 transition", fav ? "text-amber-400" : "text-muted opacity-0 hover:text-amber-400 group-hover:opacity-100 focus:opacity-100")}
      >
        <Star className={cx("size-4", fav && "fill-current")} />
      </button>
    </motion.div>
  );
}
