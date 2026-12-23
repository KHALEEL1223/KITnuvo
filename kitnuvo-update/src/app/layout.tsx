import type { Metadata, Viewport } from "next";
import { Audiowide, Bricolage_Grotesque, Caveat, Fredoka, Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/providers";
import { Shell } from "@/components/shell";

const geist = Geist({ subsets: ["latin"], variable: "--font-geist" });
const mono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });
const display = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-bricolage" });
const serif = Instrument_Serif({ subsets: ["latin"], weight: "400", style: ["normal", "italic"], variable: "--font-instrument" });
const fun = Fredoka({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-fredoka" });
const future = Audiowide({ subsets: ["latin"], weight: "400", variable: "--font-audiowide" });
const hand = Caveat({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-caveat" });

export const metadata: Metadata = {
  title: "Kitnuvo · Every tool. Zero uploads.",
  description: "An offline-first universe of AI, PDF, image, student, developer and finance tools that run entirely in your browser.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "Kitnuvo", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f6f1" },
    { media: "(prefers-color-scheme: dark)", color: "#1c2520" },
  ],
};

const themeScript = `try{var t=localStorage.getItem('tv.theme');if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}
try{if(!sessionStorage.getItem('tv.intro')){sessionStorage.setItem('tv.intro','1');var d=document.documentElement;d.classList.add('intro-on');d.style.setProperty('--pop','1.12s');setTimeout(function(){d.classList.remove('intro-on')},1550)}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${geist.variable} ${mono.variable} ${display.variable} ${serif.variable} ${hand.variable} ${fun.variable} ${future.variable}`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="font-sans">
        <div id="intro" aria-hidden>
          <div className="w-[min(340px,64vw)]">
            <div className="mb-4 flex items-end justify-between">
              <span className="font-display text-3xl font-bold tracking-tight">
                Kit<span className="font-serif text-[1.12em] font-normal italic text-[#8fb996]">nuvo</span>
              </span>
              <span className="intro-pct font-future text-xl tabular text-[#c9d77a]" />
            </div>
            <div className="intro-bar">
              <i />
            </div>
          </div>
        </div>
        <div className="backdrop" aria-hidden />
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}
