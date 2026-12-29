// Where each family of tools lives. Nothing here is loaded until one of its tools is used.
import type { Tool } from "@/lib/types";

export const MODULES: Record<string, () => Promise<Tool[]>> = {
  "ai": () => import("./ai").then((m) => m.AI_TOOLS),
  "g-ai2": () => import("./gen/ai2").then((m) => m.AI2_TOOLS),
  "pdf": () => import("./pdf").then((m) => m.PDF_TOOLS),
  "image": () => import("./image").then((m) => m.IMAGE_TOOLS),
  "basic": () => import("./basic").then((m) => m.BASIC_TOOLS),
  "batch2": () => import("./batch2").then((m) => m.BATCH2_TOOLS),
  "g-text": () => import("./gen/text").then((m) => m.TEXT_GEN_TOOLS),
  "g-dev": () => import("./gen/dev").then((m) => m.DEV_GEN_TOOLS),
  "g-data": () => import("./gen/data").then((m) => m.DATA_GEN_TOOLS),
  "g-calc": () => import("./gen/calc").then((m) => m.CALC_GEN_TOOLS),
  "g-image": () => import("./gen/image").then((m) => m.IMAGE_GEN_TOOLS),
  "g-design": () => import("./gen/design").then((m) => m.DESIGN_GEN_TOOLS),
  "g-pdf": () => import("./gen/pdf").then((m) => m.PDF_GEN_TOOLS),
  "g-av": () => import("./gen/av").then((m) => m.AV_TOOLS),
  "g-secfiles": () => import("./gen/secfiles").then((m) => m.SECFILE_TOOLS),
  "g-anyfile": () => import("./gen/anyfile").then((m) => m.ANYFILE_TOOLS),
  "g-voice": () => import("./gen/voice").then((m) => m.VOICE_TOOLS),
  "g-studios": () => import("./gen/studios").then((m) => m.STUDIO_TOOLS),
  "g-more-images": () => import("./gen/more-images").then((m) => m.MORE_IMAGE_TOOLS),
  "g-more-pdf": () => import("./gen/more-pdf").then((m) => m.MORE_PDF_TOOLS),
  "g-more-tools": () => import("./gen/more-tools").then((m) => m.MORE_TOOLS),
  "apps": () => import("./apps").then((m) => m.APPS),
};
