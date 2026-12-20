"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Toaster } from "sonner";
import { installPrivacyMeter } from "@/lib/privacy";

const ThemeCtx = createContext<{ dark: boolean; toggle: () => void }>({ dark: false, toggle: () => {} });
export const useTheme = () => useContext(ThemeCtx);

if (typeof window !== "undefined") installPrivacyMeter();

export function Providers({ children }: { children: React.ReactNode }) {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains("dark")), []);
  useEffect(() => {
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  const toggle = useCallback(() => {
    setDark((d) => {
      const next = !d;
      document.documentElement.classList.add("theme-anim");
      document.documentElement.classList.toggle("dark", next);
      localStorage.setItem("tv.theme", next ? "dark" : "light");
      return next;
    });
  }, []);
  return (
    <ThemeCtx.Provider value={{ dark, toggle }}>
      {children}
      <Toaster
        position="bottom-center"
        theme={dark ? "dark" : "light"}
        offset={24}
        toastOptions={{ className: "!rounded-2xl !border-[var(--line)] !bg-[var(--glass-strong)] !backdrop-blur-xl !text-[var(--fg)]" }}
      />
    </ThemeCtx.Provider>
  );
}
