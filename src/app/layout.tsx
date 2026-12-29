import type { Metadata, Viewport } from "next";
import { Audiowide, Bricolage_Grotesque, Caveat, Fredoka, Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { GLYPH_FILE } from "@/lib/glyph-names";
import { DEFAULTS, bootOf, themeOf } from "@/lib/look-data";
import { routeLang } from "@/lib/i18n/core";
import { Drawings } from "@/guides/drawings";
import { SITE } from "@/lib/site";
import "@/guides/data";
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
  metadataBase: new URL(SITE),
  openGraph: { type: "website", siteName: "Kitnuvo", images: ["/share"] },
  twitter: { card: "summary_large_image", images: ["/share"] },
  title: "Kitnuvo · Every tool. Zero uploads.",
  description: "An offline-first universe of AI, PDF, image, student, developer and finance tools that run entirely in your browser.",
  manifest: "/manifest.webmanifest",
  icons: { apple: "/apple-icon.png" },
  appleWebApp: { capable: true, title: "Kitnuvo", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: themeOf(DEFAULTS, DEFAULTS.light).bg,
};

// Runs before the first paint: restores the saved look (lib/look.ts writes tv.boot), or paints the default one, and starts the opening animation.
// A copy saved before Notebook became the default counts only if the visitor had picked a style (same rule as `untouched`).
const bootScript = `(function(){try{var g=localStorage.getItem('tv.lang');var P=location.pathname;if(/^[?](id|c)=[a-z0-9-]+$/.test(location.search)&&P!=='/tool'&&P!=='/tools')history.replaceState(null,'',P);var H=document.documentElement,own=/^(hi|ta)$/.test(H.lang)?H.lang:'';window.kitSent=own;var M=/^\\/(hi|ta)(\\/|$)/.exec(P);if(M){g=M[1];localStorage.setItem('tv.lang',g)}else if((g==='hi'||g==='ta')&&/^\\/([a-z0-9-]+)?$/.test(P)&&!/^\\/(ask|assistant|history|open|settings|tool|workflows|workspace)$/.test(P)){location.replace('/'+g+(P==='/'?'':P)+location.search+location.hash)}if(g==='hi'||g==='ta'){H.lang=g;if(own!==g)H.setAttribute('data-lang-wait','');window.kitLang=fetch('/lang/'+g+'.json').then(function(r){return r.ok?r.json():null});window.kitLang.catch(function(){});setTimeout(function(){H.removeAttribute('data-lang-wait')},4000)}}catch(e){}})();
(function(){var d=document.documentElement,D=${JSON.stringify(bootOf(DEFAULTS))},b=null,os=false,t=null;
try{if(window.parent!==window&&/[?&]embed=/.test(location.search)&&window.parent.location.origin===location.origin)d.setAttribute('data-pane','')}catch(e){}
if(/^\\/((hi|ta)\\/)?tools$/.test(location.pathname)&&/[?&](kit|c)=/.test(location.search))d.setAttribute('data-ask','');
try{os=matchMedia('(prefers-color-scheme: dark)').matches;b=JSON.parse(localStorage.getItem('tv.boot')||'null')}catch(e){}
try{if(b&&!(b.l&&b.d&&b.a))b=null;
if(b&&!b.v){var A=b.a,V=b.l.v,W=b.d.v;if(!localStorage.getItem('tv.look')||(b.mode!=='dark'&&V['--bg']==='#f4f6f1'&&W['--bg']==='#1c2520'&&V['--color-brand-500']==='#4f8a5b'&&!V['--font-display']&&!V['--font-sans']&&A.icons==='block'&&A['icon-shape']==='squircle'&&A['icon-colour']==='section'&&A.corners==='soft'&&A.backdrop==='grid')){A=b;b=D;b.intro=A.intro;b.when=A.when;for(var x in A.a)if(!/^(icons|icon-shape|icon-colour|corners|backdrop)$/.test(x))b.a[x]=A.a[x];if(A.l.v['--zoom'])b.l.v['--zoom']=b.d.v['--zoom']=A.l.v['--zoom']}}
if(b&&b.v===2&&b.a.corners==='slight'){var S=function(o){return ['icons','icon-shape','icon-colour','backdrop'].every(function(k){return o.a[k]===D.a[k]})&&['l','d'].every(function(s){return ['--bg','--color-brand-500','--font-display','--font-sans'].every(function(k){return o[s].v[k]===D[s].v[k]})})};if(S(b))b.a.corners='round'}
if(!b){b=D;if(!localStorage.getItem('tv.boot')&&/^(dark|light)$/.test(t=localStorage.getItem('tv.theme')))b.mode=t}}catch(e){b=b||D}
var n=b.mode==='dark'||(b.mode==='auto'&&os)?b.d:b.l;if(n.dark)d.classList.add('dark');for(var k in n.v)d.style.setProperty(k,n.v[k]);for(var a in b.a)d.setAttribute('data-'+a,b.a[a]);
try{var i=window.parent!==window?'off':b.intro,w=b.when;if(i!=='off'&&!matchMedia('(prefers-reduced-motion: reduce)').matches&&(w==='always'||!sessionStorage.getItem('tv.intro'))){sessionStorage.setItem('tv.intro','1');d.dataset.intro=i;d.classList.add('intro-on');setTimeout(function(){if(!window.kitIntro)d.classList.remove('intro-on')},5000)}}catch(e){}})()`;

// Every icon drawing comes in one file, put into the page once and shared by all the icons.
// It is added by hand, outside what React looks after, or a page change would empty it.
const glyphScript = `fetch("${GLYPH_FILE}",{priority:"low"}).then(function(r){return r.ok?r.text():""}).then(function(t){var d=document.createElement("div");d.id="glyphs";d.hidden=true;d.innerHTML=t;document.body.appendChild(d)}).catch(function(){})`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={routeLang() ?? "en"} suppressHydrationWarning className={`${geist.variable} ${mono.variable} ${display.variable} ${serif.variable} ${hand.variable} ${fun.variable} ${future.variable}`}>
      <head>
        {/* The heading font of the default look, asked for early so titles don't change shape. */}
        <link rel="preload" href="/vendor/fonts/fraunces-700.woff2" as="font" type="font/woff2" crossOrigin="" />
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body className="font-sans">
        <div id="intro" aria-hidden suppressHydrationWarning dangerouslySetInnerHTML={{ __html: "" }} />
        <script dangerouslySetInnerHTML={{ __html: glyphScript }} />
        <script src="/intro.js" async />
        <Drawings menu />
        <div className="backdrop" aria-hidden />
        <Providers>
          <Shell>{children}</Shell>
        </Providers>
      </body>
    </html>
  );
}
