// The home page and the full tool list, in English, Hindi (/hi) and Tamil (/ta).
import type { Metadata } from "next";
import { HomePage } from "@/components/home-page";
import { AboutPage } from "@/components/about-page";
import { ToolsPage } from "@/components/tools-page";
import { POPULAR } from "@/lib/meta";
import { ABOUT, SITE } from "@/lib/site";
import { TOOLKITS } from "@/tools/kits";
import { TOTAL, type L } from "./data";
import { Drawings } from "./drawings";
import { Data } from "./page";

const T: Record<L, { home: string; homeDesc: string; all: string; allDesc: string }> = {
  en: { home: "Kitnuvo · Every tool. Zero uploads.", homeDesc: "An offline-first universe of AI, PDF, image, student, developer and finance tools that run entirely in your browser.", all: `All ${TOTAL} free online tools | Kitnuvo`, allDesc: `Browse ${TOTAL} free tools for PDFs, images, video, audio, text, code, study and money. They run in your browser, so your files stay on your device.` },
  hi: { home: "Kitnuvo · हर टूल। कोई अपलोड नहीं।", homeDesc: "PDF, फ़ोटो, AI, पढ़ाई, कोडिंग और पैसों के मुफ़्त टूल, जो पूरी तरह आपके ब्राउज़र में चलते हैं, बिना इंटरनेट के भी।", all: `सभी ${TOTAL} मुफ़्त ऑनलाइन टूल | Kitnuvo`, allDesc: `PDF, फ़ोटो, वीडियो, ऑडियो, टेक्स्ट, कोड, पढ़ाई और पैसों के ${TOTAL} मुफ़्त टूल देखें। ये आपके ब्राउज़र में चलते हैं, इसलिए फ़ाइलें आपके डिवाइस पर रहती हैं।` },
  ta: { home: "Kitnuvo · எல்லாக் கருவிகளும். பதிவேற்றம் இல்லை.", homeDesc: "PDF, படம், AI, படிப்பு, நிரலாக்கம், பணம் ஆகியவற்றுக்கான இலவசக் கருவிகள். எல்லாம் உங்கள் உலாவியிலேயே இயங்கும், இணையம் இல்லாமலும்.", all: `எல்லா ${TOTAL} இலவச ஆன்லைன் கருவிகள் | Kitnuvo`, allDesc: `PDF, படம், வீடியோ, ஒலி, உரை, நிரல், படிப்பு, பணம் ஆகியவற்றுக்கான ${TOTAL} இலவசக் கருவிகள். உங்கள் உலாவியில் இயங்குவதால் கோப்புகள் உங்கள் சாதனத்திலேயே இருக்கும்.` },
};
const url = (l: L, p: string) => (l === "en" ? p || "/" : `/${l}${p}`);
export const both = (p: string) => ({ en: url("en", p), hi: url("hi", p), ta: url("ta", p), "x-default": url("en", p) });
const meta = (l: L, p: string, title: string, description: string, picture = "/share"): Metadata => ({
  title: { absolute: title }, description, alternates: { canonical: url(l, p), languages: both(p) },
  openGraph: { type: "website", siteName: "Kitnuvo", title, description, url: url(l, p), locale: { en: "en_IN", hi: "hi_IN", ta: "ta_IN" }[l], images: [picture] },
});

export const home = (l: L) => ({
  metadata: meta(l, "", T[l].home, T[l].homeDesc),
  Page: () => (
    <>
      <Data of={{ "@context": "https://schema.org", "@type": "WebSite", name: "Kitnuvo", url: SITE, inLanguage: ["en", "hi", "ta"] }} />
      <Drawings tools={[...TOOLKITS.flatMap((k) => k.tools), ...POPULAR.slice(0, 16)]} />
      <HomePage />
    </>
  ),
});
export const allTools = (l: L) => ({ metadata: meta(l, "/tools", T[l].all, T[l].allDesc), Page: () => <><Drawings tools={POPULAR.slice(0, 24)} /><ToolsPage /></> });

const A: Record<L, [string, string]> = {
  en: [`About ${ABOUT.name} | Kitnuvo`, `${ABOUT.name} makes Kitnuvo, free tools that run in your browser. Projects, skills and profiles.`],
  hi: [`${ABOUT.name} के बारे में | Kitnuvo`, `Kitnuvo ${ABOUT.name} ने बनाया है: ब्राउज़र में चलने वाले मुफ़्त टूल। प्रोजेक्ट, कौशल और प्रोफ़ाइल।`],
  ta: [`${ABOUT.name} பற்றி | Kitnuvo`, `உலாவியிலேயே இயங்கும் இலவசக் கருவிகளான Kitnuvo-வை உருவாக்கியவர் ${ABOUT.name}. திட்டங்கள், திறன்கள், சுயவிவரங்கள்.`],
};
export const about = (l: L) => ({
  metadata: meta(l, "/about", ...A[l], "/share?p=about"),
  Page: () => (
    <>
      <Data of={{ "@context": "https://schema.org", "@graph": [{ "@type": "Person", "@id": `${SITE}/about#me`, name: ABOUT.name, url: `${SITE}/about`, sameAs: ABOUT.profiles.map((p) => p.url).filter(Boolean), ...(ABOUT.photo && { image: SITE + ABOUT.photo }), knowsAbout: ABOUT.skills }, ...ABOUT.projects.map((p) => ({ "@type": "CreativeWork", name: p.name, description: p.what, url: p.open === "/" ? SITE : p.open || p.code, author: { "@id": `${SITE}/about#me` } }))] }} />
      <AboutPage />
    </>
  ),
});
