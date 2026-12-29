import type { MetadataRoute } from "next";
import { alternates, at, slugs } from "@/guides/page";
import { SITE } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const full = (slug: string) => Object.fromEntries(Object.entries(alternates(slug)).filter(([k]) => k !== "x-default").map(([k, v]) => [k, SITE + v]));
  return [
    ...["", "/tools", "/about", "/guide"].flatMap((p) => ["", "/hi", "/ta"].map((l) => ({ url: `${SITE}${l}${p}` || SITE }))),
    ...slugs().flatMap((s) => (["en", "hi", "ta"] as const).map((l) => ({ url: SITE + at(l, s), alternates: { languages: full(s) } }))),
  ];
}
