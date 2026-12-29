"use client";

// Installing Kitnuvo as an app, and what this device can do with it.
import { useSyncExternalStore } from "react";

type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
export type Device = "iphone" | "android" | "mac-safari" | "firefox" | "desktop";
let ask: BIP | null = null, installed = false, wired = false;
const subs = new Set<() => void>(), tell = () => subs.forEach((f) => f());

export const device = (): Device => {
  if (typeof navigator === "undefined") return "desktop";
  const u = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(u) || (/Macintosh/.test(u) && navigator.maxTouchPoints > 1)) return "iphone";
  if (/Firefox/.test(u) && !/Android/.test(u)) return "firefox";
  if (/Android/.test(u)) return "android";
  return /Macintosh/.test(u) && /Safari/.test(u) && !/Chrome|Chromium|Edg/.test(u) ? "mac-safari" : "desktop";
};
/** Called once, early: the browser offers its install question only a moment after loading. */
export function watchInstall() {
  if (wired || typeof window === "undefined") return;
  wired = true;
  const mq = matchMedia("(display-mode: standalone)");
  installed = mq.matches || (navigator as { standalone?: boolean }).standalone === true;
  mq.addEventListener("change", () => ((installed = mq.matches), tell()));
  addEventListener("beforeinstallprompt", (e) => (e.preventDefault(), (ask = e as BIP), tell()));
  addEventListener("appinstalled", () => ((ask = null), (installed = true), tell()));
  tell();
}
const sub = (f: () => void) => (subs.add(f), () => void subs.delete(f));
export const useInstall = () => useSyncExternalStore(sub, () => (installed ? "in" : ask ? "ready" : "ask"), () => "ask") as "in" | "ready" | "ask";

const OPEN = "kit:install";
/** Shows the browser's own install question when it has one, and otherwise how to do it by hand. */
export async function install() {
  if (!ask) return void dispatchEvent(new Event(OPEN));
  const a = ask;
  ask = null;
  try { await a.prompt(); await a.userChoice; } catch { dispatchEvent(new Event(OPEN)); }
  tell();
}
export const onInstallHelp = (f: () => void) => (addEventListener(OPEN, f), () => removeEventListener(OPEN, f));
