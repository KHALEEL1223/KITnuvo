// Starting points, all drawn for Kitnuvo. Positions are in the template's own size; `refit` moves them to other sizes.
import { fit, readyPage, toObj } from "./draw";
import { readyFonts } from "@/lib/paint";
import { F } from "./fonts";
import { page, uid, type Bg, type Design, type Layer, type Paint } from "./model";

type X = Partial<Layer>;
const T = (x: number, y: number, w: number, size: number, text: string, font: string, color: string, o: X = {}): X => ({ k: "text", x, y, w, h: size, size, text, font, color, lh: 1.15, ...o });
const S = (shape: string, x: number, y: number, w: number, h: number, fill: Paint, o: X = {}): X => ({ k: "shape", shape, x, y, w, h, fill, color: "none", sw: 0, ...o });
const P = (art: string, x: number, y: number, w: number, h: number, o: X = {}): X => ({ k: "pic", art, x, y, w, h, ...o });
const I = (icon: string, x: number, y: number, s: number, color: string, o: X = {}): X => ({ k: "icon", icon, x, y, w: s, h: s, color, ...o });
const L = (x: number, y: number, w: number, color: string, sw = 4, o: X = {}): X => ({ k: "shape", shape: "rect", x, y, w, h: sw, fill: color, color: "none", sw: 0, ...o });
const c = (o: X = {}): X => ({ align: "center", ...o });
const B: X = { bold: true };
const solid = (v: string): Bg => ({ k: "paint", v });
const blend = (a: string, b: string, deg = 60): Bg => ({ k: "paint", v: { a, b, deg } });
const { Montserrat: MO, Poppins: PO, Inter: IN, "DM Sans": DM, "Work Sans": WS, Raleway: RA, Nunito: NU, "Space Grotesk": SG, Syne: SY, "Bebas Neue": BE, Oswald: OS, "Archivo Black": AB, "Playfair Display": PF, "DM Serif Display": DS, Fraunces: FR, Lora: LO, "Cormorant Garamond": CG } = F;
const HAND = "Caveat, cursive", FUN = "Fredoka, sans-serif";

export type Template = { id: string; name: string; cat: string; w: number; h: number; pages: { bg: Bg; l: X[] }[] };
const one = (id: string, name: string, cat: string, w: number, h: number, bg: Bg, l: X[]): Template => ({ id, name, cat, w, h, pages: [{ bg, l }] });

const slide = (title: string, body: string, art: string, flip = false): { bg: Bg; l: X[] } => ({ bg: solid("#fbf7ef"), l: [
  P(art, flip ? 0 : 1080, 0, 840, 1080), S("rect", flip ? 840 : 1064, 0, 16, 1080, "#e2593f"),
  T(flip ? 960 : 120, 250, 800, 92, title, FR, "#1f3a3d", { ...B, lh: 1.05 }), T(flip ? 960 : 120, 520, 780, 38, body, WS, "#4d5f60", { lh: 1.5 }) ] });

export const TEMPLATES: Template[] = [
  /* ---------- social posts ---------- */
  one("weekend-sale", "Weekend sale", "Sale", 1080, 1080, solid("#f2502e"), [
    S("burst", 560, 560, 500, 500, "#ffcf3f", { r: 8 }), T(80, 90, 800, 44, "THIS SATURDAY AND SUNDAY", MO, "#ffe9dc", { ...B, ls: 0.08 }),
    T(66, 170, 950, 330, "SALE", AB, "#ffffff", { lh: 0.95, ls: -0.03 }), T(80, 545, 480, 52, "Everything you kept in your cart, now for less.", MO, "#ffffff", { lh: 1.3 }),
    T(600, 690, 420, 60, "up to", MO, "#8c1d08", { ...B, ...c(), r: 8 }), T(570, 750, 480, 140, "40%", AB, "#8c1d08", { ...c(), r: 8 }), T(80, 930, 460, 40, "yourshop.in", MO, "#ffffff", B) ]),
  one("quiet-quote", "Quiet quote", "Quote", 1080, 1080, solid("#efe6d8"), [
    S("arch", 330, 110, 420, 460, "#d8c3a3"), P("hills", 354, 134, 372, 436, { shape: "arch" }), T(110, 640, 860, 84, "Slow mornings make brave days.", CG, "#3b2c20", { ...c(), lh: 1.1, italic: true }),
    L(490, 850, 100, "#a5784c", 3), T(140, 890, 800, 32, "A NOTE TO SELF", RA, "#7d5c3d", { ...c(), ls: 0.24, ...B }) ]),
  one("bold-quote", "Bold quote", "Quote", 1080, 1080, solid("#18241f"), [
    T(70, 10, 400, 420, "“", DS, "#c8f169", { lh: 1 }), T(84, 330, 912, 104, "Done is a better teacher than perfect.", SG, "#ffffff", { ...B, lh: 1.06, ls: -0.02 }),
    S("ellipse", 84, 890, 84, 84, "#c8f169"), I("quotes", 104, 910, 44, "#18241f"), T(196, 902, 600, 34, "Studio notes", SG, "#c8f169", B), T(196, 942, 600, 28, "No. 12", SG, "#8fa399") ]),
  one("new-drop", "New arrival", "Sale", 1080, 1350, solid("#dfe5dc"), [
    T(60, 60, 960, 230, "NEW IN", BE, "#1f3527", { ...c(), lh: 0.9, ls: 0.02 }), P("leaves", 190, 290, 700, 780, { shape: "blob" }), S("badge", 740, 220, 240, 240, "#e5684f", { r: -10 }),
    T(760, 296, 200, 42, "just\nlanded", FUN, "#ffffff", { ...c(), ...B, r: -10, lh: 1.05 }), T(90, 1110, 900, 62, "The monsoon collection", PF, "#1f3527", c()), T(90, 1210, 900, 34, "Soft cottons, deep greens, made in small batches", MO, "#52695a", c()) ]),
  one("cafe-post", "Café special", "Food", 1080, 1080, solid("#3d2217"), [
    P("plate", 470, 330, 700, 700, { shape: "ellipse" }), T(70, 90, 640, 128, "Today's special", DS, "#ffe3bd", { lh: 0.98 }), L(74, 440, 120, "#e8a04c", 6),
    T(70, 490, 380, 42, "Spiced pumpkin rice bowl with toasted seeds", LO, "#f3d9bd", { lh: 1.35 }), S("badge", 90, 760, 230, 230, "#e8a04c"), T(95, 842, 220, 56, "₹ 180", MO, "#3d2217", { ...c(), ...B }) ]),
  one("hiring", "We're hiring", "Business", 1080, 1080, solid("#2743d6"), [
    S("quarter", 620, 620, 460, 460, "#8fb4ff", { r: 270 }), S("ellipse", 780, 90, 200, 200, "#ffd23f"), T(80, 90, 700, 150, "Come build with us", SG, "#ffffff", { ...B, lh: 0.98, ls: -0.03 }),
    T(84, 620, 620, 44, "Frontend developer\nProduct designer\nCommunity lead", SG, "#dbe5ff", { lh: 1.5 }), T(80, 920, 540, 40, "careers@company.com", SG, "#16267d", { ...B, ...c(), bg: "#ffd23f" }) ]),
  one("tips", "Three tips", "Education", 1080, 1350, solid("#fff6e3"), [
    T(80, 80, 920, 120, "3 ways to study smarter", FUN, "#33251a", { ...B, lh: 1 }),
    ...(["Teach it out loud to someone", "Test yourself before you reread", "Sleep on it, really"].flatMap((t, i) => [S("rect", 80, 400 + i * 270, 920, 230, ["#ffb84d", "#7fcfb4", "#f48c8c"][i], { radius: 44 }), T(120, 436 + i * 270, 160, 140, String(i + 1), FUN, "#ffffff", { ...B, lh: 1.05 }), T(270, 468 + i * 270, 690, 54, t, FUN, "#33251a", { lh: 1.12, ...B })])),
    T(80, 1240, 920, 36, "Save this for exam week", NU, "#8a6f56", { ...c(), ...B }) ]),
  one("before-after", "Before and after", "Photo", 1080, 1080, solid("#ffffff"), [
    P("hills", 0, 0, 534, 860, { look: "Mono" }), P("hills", 546, 0, 534, 860, { look: "Pop" }), T(40, 770, 220, 34, "BEFORE", MO, "#16201b", { ...B, ...c(), bg: "#ffffff" }), T(820, 770, 220, 34, "AFTER", MO, "#ffffff", { ...B, ...c(), bg: "#16201b" }),
    T(60, 900, 960, 82, "One photo, two moods", DM, "#16201b", { ...B, ...c() }), T(60, 1000, 960, 32, "Edited in ten minutes", DM, "#69766f", c()) ]),
  one("photo-grid", "Photo diary", "Photo", 1080, 1350, solid("#f7f3ec"), [
    P("sea", 60, 60, 600, 760, { radius: 26 }), P("petals", 690, 60, 330, 365, { radius: 26 }), P("leaves", 690, 455, 330, 365, { radius: 26 }), P("plate", 60, 850, 330, 330, { radius: 26 }),
    T(430, 850, 590, 128, "June, in pieces", DS, "#26352e", { lh: 0.98 }), T(434, 1130, 590, 32, "Salt air, long lunches, no plans", DM, "#6c7a72"), T(60, 1246, 960, 28, "01  /  06", DM, "#6c7a72", { ls: 0.1 }) ]),
  one("podcast", "Podcast episode", "Business", 1080, 1080, blend("#ff7a59", "#7a2ff2", 50), [
    P("person", 560, 480, 460, 600, { shape: "arch" }), T(70, 80, 700, 32, "EPISODE 24", SY, "#ffe5dc", { ...B, ls: 0.2 }), T(66, 140, 960, 108, "Making time for your own work", SY, "#ffffff", { ...B, lh: 1 }),
    I("microphone-stage", 74, 690, 110, "#ffffff"), T(74, 830, 460, 42, "with your guest's name here", IN, "#ffffff", { ...B, lh: 1.25 }), T(74, 970, 420, 32, "Out this Thursday", IN, "#ffe5dc") ]),
  one("birthday", "Birthday wish", "Celebrate", 1080, 1080, solid("#ffd7e2"), [
    ...[[90, 130, "#ff5d8f"], [900, 110, "#ffb02e"], [90, 950, "#3bb6a6"], [900, 930, "#7b61ff"], [520, 60, "#3bb6a6"], [60, 500, "#ffb02e"], [930, 480, "#ff5d8f"]].map(([x, y, f], i) => S(["star4", "ellipse", "heart", "flower"][i % 4], x as number, y as number, 90, 90, f as string, { r: i * 14 })),
    { k: "emoji", x: 420, y: 170, w: 240, h: 240, text: "🎂" }, T(90, 420, 900, 230, "Happy birthday", HAND, "#a3164c", { ...B, ...c(), lh: 0.86 }), T(190, 850, 700, 42, "Here's to more cake and fewer meetings", NU, "#7d3350", { ...c(), lh: 1.3, ...B }) ]),
  one("thank-you", "Thank you", "Celebrate", 1080, 1080, solid("#1f4a40"), [
    S("badge", 120, 120, 840, 840, "#f3e7cf"), T(190, 320, 700, 160, "Thank you", FR, "#1f4a40", { ...B, ...c(), lh: 0.98 }), T(270, 700, 540, 36, "for 1,000 orders and all the kind notes", WS, "#4c6b60", { ...c(), lh: 1.4 }) ]),
  one("webinar", "Live session", "Education", 1200, 1200, solid("#0e1b3d"), [
    S("ellipse", 700, -160, 700, 700, "#1f3a86"), S("ellipse", 800, -60, 500, 500, "#3f6df0"), P("person", 690, 160, 420, 560, { radius: 210 }),
    T(80, 90, 420, 30, "FREE LIVE SESSION", IN, "#0e1b3d", { ...B, ...c(), bg: "#7ef0c2", ls: 0.06 }), T(80, 220, 580, 104, "Your first portfolio site", IN, "#ffffff", { ...B, lh: 1.02, ls: -0.03 }),
    I("calendar-dots", 80, 800, 64, "#7ef0c2"), T(164, 806, 640, 42, "Sunday 12 January, 5 pm", IN, "#dfe7ff", B), I("clock", 80, 890, 64, "#7ef0c2"), T(164, 896, 640, 42, "45 minutes, with questions", IN, "#dfe7ff", B), T(80, 1050, 1000, 36, "Sign up: yourwebsite.com/live", IN, "#8fa5e8") ]),
  /* ---------- festivals ---------- */
  one("diwali", "Diwali wishes", "Festival", 1080, 1080, blend("#3a0f3f", "#8f1f3f", 90), [
    ...[0, 1, 2, 3, 4, 5, 6, 7].map((i) => S("leaf", 540 - 62 + Math.cos(i * 0.785) * 200, 300 - 62 + Math.sin(i * 0.785) * 200, 124, 124, i % 2 ? "#ffb02e" : "#ff6b3d", { r: i * 45 - 45 })), S("flower", 420, 180, 240, 240, "#ffe08a"), S("ellipse", 485, 245, 110, 110, "#c22a5a"),
    T(30, 610, 1020, 150, "Happy Diwali", DS, "#ffe9b8", { ...c(), lh: 1 }), T(160, 800, 760, 40, "May your year be bright, warm and full of good food", PO, "#ffd2c2", { ...c(), lh: 1.4 }), T(160, 970, 760, 30, "FROM ALL OF US", PO, "#ffb02e", { ...c(), ls: 0.2, ...B }) ]),
  one("eid", "Eid greetings", "Festival", 1080, 1350, blend("#0c3b3a", "#0a1f33", 90), [
    S("arch", 140, 120, 800, 1110, "#135a55"), S("arch", 170, 150, 740, 1080, "#0d3436", { color: "#e9c46a", sw: 5 }), S("ellipse", 390, 250, 300, 300, "#f3dc9b"), S("ellipse", 455, 225, 280, 280, "#0d3436"), S("star4", 610, 330, 90, 90, "#f3dc9b"),
    T(180, 640, 720, 176, "Eid Mubarak", CG, "#fdf3d6", { ...B, ...c(), lh: 0.9 }), T(240, 1060, 600, 34, "Peace, blessings and a table full of family", RA, "#b9d6cd", { ...c(), lh: 1.45 }) ]),
  one("christmas", "Merry Christmas", "Festival", 1080, 1080, solid("#b3202c"), [
    S("rect", 60, 60, 960, 960, "none", { color: "#ffe9d6", sw: 5 }), S("triangle", 420, 170, 240, 170, "#f7e7d2"), S("triangle", 385, 260, 310, 190, "#f7e7d2"), S("triangle", 350, 360, 380, 210, "#f7e7d2"), S("rect", 515, 570, 50, 50, "#6f121b"), S("star", 502, 118, 76, 76, "#ffcf5c"),
    T(70, 680, 940, 122, "Merry Christmas", PF, "#ffffff", { ...c(), italic: true, lh: 1 }), T(140, 880, 800, 36, "and a very cosy new year", LO, "#ffd9d2", c()) ]),
  one("new-year", "New year", "Festival", 1080, 1920, { k: "pic", art: "night", dim: 15 }, [
    T(60, 380, 960, 60, "HELLO,", RA, "#ffd98a", { ...c(), ls: 0.4, ...B }), T(40, 460, 1000, 440, "2027", BE, "#ffffff", { ...c(), lh: 0.95, effect: "neon", ecol: "#ff9e5c", eamt: 40 }), T(150, 1000, 780, 48, "Twelve new pages. Write something you'd want to read again.", LO, "#ffffff", { ...c(), lh: 1.4 }) ]),
  one("pongal", "Harvest festival", "Festival", 1080, 1080, solid("#ffc93c"), [
    S("ellipse", 290, 80, 500, 500, "#ff8c1a"), S("half", 330, 400, 420, 300, "#a63f14", { r: 180 }), S("rect", 310, 380, 460, 46, "#7c2c0c", { radius: 23 }), { k: "emoji", x: 430, y: 165, w: 220, h: 220, text: "🌾" }, S("wave", 0, 860, 1080, 220, "#2f7d4f"),
    T(60, 710, 960, 140, "Happy Pongal", FUN, "#7c2c0c", { ...B, ...c() }), T(140, 965, 800, 38, "Sweet rice, sugarcane and full hearts", NU, "#ffffff", { ...c(), ...B }) ]),
  /* ---------- stories ---------- */
  one("story-travel", "Travel story", "Story", 1080, 1920, { k: "pic", art: "sea", dim: 12 }, [
    T(80, 220, 920, 34, "WEEKEND NOTES", MO, "#ffffff", { ...B, ls: 0.24 }), T(70, 280, 940, 210, "Two days by the sea", DS, "#ffffff", { lh: 0.95, effect: "lift", eamt: 40 }), S("rect", 80, 1500, 920, 220, "#ffffff", { radius: 48, o: 0.94 }),
    I("image", 120, 1550, 120, "#1f6f86"), T(270, 1550, 700, 52, "Tap for the full album", MO, "#173b47", { ...B }), T(270, 1622, 700, 34, "24 photos, one very good crab", MO, "#5c7680") ]),
  one("story-poll", "This or that", "Story", 1080, 1920, solid("#7a5cff"), [
    S("slant", -200, 760, 1500, 1300, "#ff7ab8", { r: -12 }), T(70, 180, 940, 190, "This or that?", SY, "#ffffff", { ...B, ...c(), lh: 0.95 }), T(100, 680, 880, 150, "Tea", SY, "#ffffff", { ...B }), T(100, 1400, 880, 150, "Coffee", SY, "#ffffff", { ...B, align: "right" }), { k: "emoji", x: 620, y: 600, w: 300, h: 300, text: "🍵" }, { k: "emoji", x: 90, y: 1500, w: 300, h: 300, text: "☕" },
    S("ellipse", 440, 990, 200, 200, "#ffffff"), T(440, 1048, 200, 72, "or", SY, "#7a5cff", { ...B, ...c() }) ]),
  one("story-quote", "Paper note", "Story", 1080, 1920, { k: "mesh", v: "Sand" }, [
    S("torn", 120, 480, 840, 900, "#fffdf6", { shadow: true, r: -2 }), T(200, 640, 680, 110, "Reminder: rest is part of the plan", HAND, "#2c2a26", { ...B, r: -2, lh: 1.05 }), S("heart", 760, 1200, 90, 82, "#e2593f", { r: 10 }), T(100, 1500, 880, 36, "Share with someone who needs it", WS, "#7d5c3d", { ...c(), ...B }) ]),
  one("story-menu", "Offer story", "Story", 1080, 1920, solid("#113c2b"), [
    P("plate", 90, 700, 900, 900, { shape: "ellipse" }), T(60, 180, 960, 300, "2 FOR 1", BE, "#ffd35c", { ...c(), lh: 0.9 }), T(120, 500, 840, 60, "every Tuesday, all evening", PO, "#ffffff", { ...c(), ...B }), T(240, 1680, 600, 44, "Book a table", PO, "#113c2b", { ...B, ...c(), bg: "#ffd35c" }) ]),
  /* ---------- video covers ---------- */
  one("yt-build", "Big claim", "Thumbnail", 1280, 720, blend("#14102e", "#4b1fa8", 20), [
    P("desk", 640, 70, 600, 580, { radius: 36, r: 3, color: "#ffffff", sw: 10 }), T(56, 60, 640, 150, "I built this in 7 days", AB, "#ffffff", { lh: 0.95, effect: "outline", ecol: "#14102e", eamt: 40 }), T(60, 590, 440, 50, "NO BUDGET", AB, "#14102e", { ...c(), bg: "#c8f169", r: -3 }) ]),
  one("yt-vs", "Versus", "Thumbnail", 1280, 720, solid("#101418"), [
    P("sea", 0, 0, 640, 720), P("city", 640, 0, 640, 720), S("rect", 632, 0, 16, 720, "#ffffff"), S("burst", 500, 220, 280, 280, "#f5333f"), T(500, 290, 280, 130, "VS", AB, "#ffffff", c()), T(20, 560, 600, 110, "BEACH", BE, "#ffffff", { ...c(), effect: "block", ecol: "#0b5d74", eamt: 40 }), T(660, 560, 600, 110, "CITY", BE, "#ffffff", { ...c(), effect: "block", ecol: "#5b2a86", eamt: 40 }) ]),
  one("yt-tutorial", "Clean lesson", "Thumbnail", 1280, 720, solid("#f4f1ea"), [
    S("ellipse", 760, 90, 540, 540, "#ffb84d"), P("person", 800, 70, 440, 650, { shape: "arch" }), T(60, 80, 300, 34, "LESSON 01", IN, "#ffffff", { ...B, ...c(), bg: "#1f6f5c", ls: 0.08 }), T(56, 170, 720, 132, "Learn git in one sitting", IN, "#17241f", { ...B, lh: 0.98, ls: -0.04 }), T(60, 620, 600, 38, "Beginner friendly", IN, "#6c7a72", B) ]),
  one("yt-vlog", "Vlog", "Thumbnail", 1280, 720, { k: "pic", art: "hills" }, [
    T(40, 230, 1200, 230, "one quiet week", HAND, "#ffffff", { ...B, ...c(), lh: 0.9, effect: "lift", eamt: 60 }), T(440, 520, 400, 34, "VLOG 08", MO, "#ffffff", { ...B, ...c(), ls: 0.3 }) ]),
  /* ---------- posters and flyers ---------- */
  one("concert", "Live music", "Poster", 1754, 2480, solid("#f3e9d2"), [
    S("ellipse", 227, 520, 1300, 1300, "#e2452f"), S("rect", 0, 1500, 1754, 90, "#1c2b39"), S("rect", 0, 1650, 1754, 60, "#1c2b39"), S("rect", 0, 1770, 1754, 36, "#1c2b39"), I("music-notes", 577, 830, 600, "#f3e9d2"),
    T(100, 110, 1554, 330, "LIVE & LOUD", BE, "#1c2b39", { ...c(), lh: 0.95, ls: 0.01 }), T(120, 1900, 1000, 78, "Friday 14 March, 7 pm", OS, "#1c2b39", B), T(120, 2010, 1000, 58, "The Old Mill, Lake Road", OS, "#1c2b39"), T(120, 2280, 1514, 46, "Four bands. One stage. Free entry for students.", OS, "#1c2b39"), S("ticket", 1200, 1910, 420, 230, "#e2452f", { r: -6 }), T(1200, 1968, 420, 100, "₹ 250", BE, "#ffffff", { ...c(), r: -6 }) ]),
  one("science-fair", "Science fair", "Poster", 1240, 1754, solid("#0f2f4a"), [
    ...[[90, 720, 300, "#38c6b4"], [820, 640, 330, "#ffb02e"], [430, 900, 380, "#ff6b57"]].map(([x, y, s, f]) => S("ellipse", x as number, y as number, s as number, s as number, f as string)), I("flask", 150, 780, 180, "#0f2f4a"), I("planet", 895, 715, 180, "#0f2f4a"), I("atom", 510, 980, 220, "#0f2f4a"),
    T(90, 110, 1060, 230, "Science fair", FUN, "#ffffff", { ...B, lh: 0.92 }), T(96, 1370, 1050, 60, "Saturday 8 February, 10 am to 3 pm", NU, "#ffffff", B), T(96, 1460, 1050, 44, "School hall. Build it, break it, explain it. Families welcome.", NU, "#a9c7dd", { lh: 1.35 }) ]),
  one("lost-pet", "Lost pet", "Poster", 1240, 1754, solid("#ffffff"), [
    S("rect", 0, 0, 1240, 340, "#d3202d"), T(40, 60, 1160, 190, "LOST CAT", AB, "#ffffff", { ...c(), lh: 1 }), P("shapes", 170, 400, 900, 760, { radius: 20 }), T(90, 1200, 1060, 76, "Answers to “Biscuit”", IN, "#16201b", { ...B, ...c() }), T(120, 1310, 1000, 44, "Orange, white paws, green collar. Last seen near the park on Monday evening.", IN, "#3e4a44", { ...c(), lh: 1.35 }), T(170, 1540, 900, 90, "98765 43210", IN, "#ffffff", { ...B, ...c(), bg: "#d3202d" }) ]),
  one("yoga", "Class flyer", "Poster", 1240, 1754, solid("#f0e3da"), [
    S("arch", 290, 330, 660, 860, "#d99a7c"), P("person", 330, 370, 580, 820, { shape: "arch" }), T(40, 130, 1160, 138, "Breathe & stretch", CG, "#5a3325", { ...B, ...c(), lh: 0.95 }), T(120, 1260, 1000, 60, "Morning yoga for beginners", RA, "#5a3325", { ...c(), ...B }), T(120, 1360, 1000, 40, "Tuesdays and Thursdays, 6:30 am\nCommunity hall, first floor", RA, "#855a48", { ...c(), lh: 1.5 }), T(370, 1560, 500, 42, "First class free", RA, "#ffffff", { ...B, ...c(), bg: "#5a3325" }) ]),
  one("menu", "Café menu", "Food", 1240, 1754, solid("#fbf4e6"), [
    S("rect", 50, 50, 1140, 1654, "none", { color: "#6b3f22", sw: 5 }), T(80, 140, 1080, 122, "The Corner Cup", DS, "#6b3f22", { ...c(), lh: 1 }), T(100, 300, 1040, 32, "COFFEE, CAKES AND GOOD COMPANY", RA, "#a5784c", { ...c(), ls: 0.2, ...B }),
    ...([["Coffee", ["Filter coffee", "60"], ["Cappuccino", "120"], ["Cold brew", "150"]], ["Bakes", ["Banana bread", "90"], ["Lemon tart", "140"], ["Butter biscuit", "40"]], ["Plates", ["Masala toast", "110"], ["Garden bowl", "180"], ["Soup of the day", "130"]]] as [string, ...[string, string][]][]).flatMap(([h, ...r], i) => [T(150, 420 + i * 390, 940, 70, h, DS, "#c0562b"), ...r.flatMap(([n, p], j) => [T(150, 525 + i * 390 + j * 72, 700, 42, n, LO, "#3f2a1c"), T(890, 525 + i * 390 + j * 72, 200, 42, p, LO, "#3f2a1c", { align: "right", ...B })])]) ]),
  /* ---------- cards, papers ---------- */
  one("card-clean", "Business card", "Business", 1050, 600, solid("#163a2f"), [
    S("quarter", 700, 250, 350, 350, "#c8f169", { r: 270 }), S("quarter", 860, 410, 190, 190, "#163a2f", { r: 270 }), T(70, 80, 640, 78, "Your Name", FR, "#ffffff", B), T(72, 180, 600, 32, "Interior designer", WS, "#c8f169"), T(72, 400, 640, 28, "98765 43210\nhello@yourstudio.in\nyourstudio.in", WS, "#d5e3dc", { lh: 1.6 }) ]),
  one("wedding", "Wedding invitation", "Invite", 1500, 2100, solid("#fbf6ee"), [
    S("flower", 1080, -240, 680, 680, "#e9c9bd"), S("flower", 1230, -120, 460, 460, "#d99a8a"), S("flower", -260, 1660, 680, 680, "#c9d3bd"), S("flower", -160, 1780, 460, 460, "#8fa583"), S("rect", 90, 90, 1320, 1920, "none", { color: "#b98d5a", sw: 4 }),
    T(200, 420, 1100, 44, "TOGETHER WITH THEIR FAMILIES", RA, "#8c6a43", { ...c(), ls: 0.2, ...B }), T(150, 570, 1200, 240, "Meera", CG, "#4b3524", { ...c(), lh: 0.95, italic: true }), T(150, 800, 1200, 110, "&", CG, "#b98d5a", { ...c(), italic: true }), T(150, 920, 1200, 240, "Arjun", CG, "#4b3524", { ...c(), lh: 0.95, italic: true }),
    L(650, 1230, 200, "#b98d5a", 3), T(200, 1300, 1100, 60, "Saturday, 21 February 2027\nat half past six in the evening", CG, "#4b3524", { ...c(), lh: 1.4 }), T(200, 1520, 1100, 46, "The Garden Court, Coimbatore", RA, "#8c6a43", c()) ]),
  one("party", "Party invitation", "Invite", 1500, 2100, solid("#1c1440"), [
    ...Array.from({ length: 34 }, (_, i) => S(["rect", "ellipse", "triangle", "star4"][i % 4], (i * 397) % 1450, (i * i * 53 + i * 131) % 740, 34 + (i % 3) * 16, 34 + (i % 3) * 16, ["#ff5d8f", "#ffd23f", "#3bd6c6", "#8f7bff"][(i * 3) % 4], { r: i * 37 })),
    T(100, 800, 1300, 300, "You're invited!", FUN, "#ffffff", { ...B, ...c(), lh: 0.95 }), T(200, 1430, 1100, 74, "Zoya turns ten", FUN, "#ffd23f", { ...c(), ...B }), T(200, 1560, 1100, 52, "Sunday 4 May, 4 pm\n12 Lake Road", NU, "#d9d2ff", { ...c(), lh: 1.45 }), T(450, 1830, 600, 54, "Bring a dance move", NU, "#1c1440", { ...B, ...c(), bg: "#3bd6c6" }) ]),
  one("certificate", "Certificate", "Education", 1754, 1240, solid("#ffffff"), [
    S("corner", 0, 0, 430, 430, "#17456b", { r: 90 }), S("corner", 1324, 810, 430, 430, "#17456b", { r: 270 }), S("rect", 60, 60, 1634, 1120, "none", { color: "#d9a441", sw: 6 }), T(200, 230, 1354, 104, "Certificate of achievement", PF, "#17456b", { ...c(), ...B, lh: 1 }), T(300, 460, 1154, 38, "This is presented to", LO, "#55656f", c()),
    T(200, 530, 1354, 150, "Student Name", CG, "#1d2b34", { ...c(), italic: true, ...B }), L(527, 705, 700, "#d9a441", 3), T(350, 740, 1054, 38, "for finishing the course with care, curiosity and excellent questions", LO, "#55656f", { ...c(), lh: 1.4 }),
    L(330, 1010, 360, "#1d2b34", 2), T(330, 1026, 360, 30, "Date", LO, "#55656f", c()), L(1064, 1010, 360, "#1d2b34", 2), T(1064, 1026, 360, 30, "Signature", LO, "#55656f", c()), S("badge", 782, 900, 190, 190, "#d9a441"), I("seal-check", 822, 940, 110, "#ffffff") ]),
  one("resume-clean", "Clean resume", "Resume", 1240, 1754, solid("#ffffff"), [
    S("rect", 0, 0, 410, 1754, "#1f3a3d"), P("person", 85, 90, 240, 240, { shape: "ellipse" }), ...([["CONTACT", "98765 43210\nyou@email.com\nyourwebsite.com\nChennai"], ["SKILLS", "JavaScript, React\nPython, SQL\nFigma\nPublic speaking"], ["LANGUAGES", "English\nTamil\nHindi"]] as const).flatMap(([h, b], i) => [T(70, 420 + i * 340, 290, 26, h, IN, "#f0b99a", { ...B, ls: 0.14 }), T(70, 470 + i * 340, 290, 26, b, IN, "#e4ecea", { lh: 1.65 })]),
    T(480, 100, 700, 96, "Your Name", IN, "#1f3a3d", { ...B, ls: -0.03, lh: 1 }), T(484, 215, 680, 36, "Computer science student", IN, "#c0623b"), ...([["Profile", "Second-year student who likes building small, useful things and explaining them clearly."], ["Projects", "Campus map app, used by 400 students a week\nAttendance planner that works offline\nOpen-source fixes in two popular libraries"], ["Experience", "Web intern, Sunrise Labs, summer 2026\nTutor for first-year programming, 2025 to now"], ["Education", "B.E. Computer Science, 2025 to 2029\nCGPA 8.7"]] as const).flatMap(([h, b], i) => { const y = [330, 590, 930, 1210][i]; return [T(484, y, 680, 40, h, IN, "#1f3a3d", B), L(484, y + 58, 680, "#d9dfdd", 3), T(484, y + 84, 680, 30, b, IN, "#42504c", { lh: 1.6 })]; }) ]),
  one("logo-badge", "Badge logo", "Logo", 1000, 1000, { k: "none" }, [
    S("ellipse", 100, 100, 800, 800, "#1f4a40"), S("ellipse", 140, 140, 720, 720, "none", { color: "#f3e7cf", sw: 6 }), T(200, 200, 600, 78, "WILD FERN BAKERY", OS, "#f3e7cf", { ...B, ...c(), curve: 48, ls: 0.06 }), I("plant", 330, 340, 340, "#f3e7cf"), T(250, 700, 500, 60, "since 2019", HAND, "#f3e7cf", { ...c(), ...B }) ]),
  one("logo-mono", "Letter logo", "Logo", 1000, 1000, { k: "none" }, [
    S("leaf", 180, 130, 520, 520, { a: "#ff7a59", b: "#e02f74", deg: 45 }), T(180, 190, 520, 380, "K", SY, "#ffffff", { ...B, ...c(), lh: 1 }), T(100, 700, 800, 130, "koru & co", SY, "#1d1a2b", { ...B, ...c() }) ]),
  { id: "deck", name: "Story deck", cat: "Presentation", w: 1920, h: 1080, pages: [
    { bg: solid("#1f3a3d"), l: [P("hills", 960, 0, 960, 1080), S("quarter", 960, 0, 420, 420, "#e2593f", { r: 90 }), T(120, 330, 760, 150, "A clear, bold title", FR, "#ffffff", { ...B, lh: 1 }), T(124, 820, 700, 40, "Your name, today's date", WS, "#c9dad7")] },
    slide("The problem", "Say what isn't working, in one sentence people will remember. Then show who feels it.", "city"),
    slide("The idea", "One idea per slide. If you need a second sentence, make sure it earns its place.", "leaves", true),
    { bg: solid("#e2593f"), l: [T(140, 230, 1640, 330, "84%", FR, "#ffffff", { ...B, ...c(), lh: 1 }), T(360, 620, 1200, 54, "of people remember one big number better than a chart", WS, "#ffe5dc", { ...c(), lh: 1.35 })] },
    { bg: solid("#1f3a3d"), l: [T(120, 360, 1680, 190, "Thank you", FR, "#ffffff", { ...B, ...c() }), T(120, 620, 1680, 44, "you@email.com", WS, "#f0b99a", c())] } ] },
  { id: "carousel", name: "Swipe carousel", cat: "Education", w: 1080, h: 1350, pages: [
    { bg: solid("#ffd23f"), l: [T(80, 330, 920, 190, "How to read faster", AB, "#1c1a14", { lh: 0.98 }), T(84, 1180, 600, 44, "Swipe", SG, "#1c1a14", B), S("pointer", 260, 1186, 100, 50, "#1c1a14")] },
    ...([["1", "Preview first", "Read the headings and the last paragraph. Now you know where you're going.", "#7fd1c1"], ["2", "Use a pointer", "A finger or a pen under the line keeps your eyes from jumping back.", "#ff9b85"], ["3", "Stop to retell", "After each section, say it in one sentence. If you can't, read it again.", "#b9a7ff"]] as const).map(([n, h, b, f]) => ({ bg: solid(f), l: [T(70, 40, 500, 420, n, AB, "#ffffff", { lh: 1 }), T(80, 560, 920, 120, h, AB, "#1c1a14", { lh: 1 }), T(84, 850, 880, 54, b, SG, "#1c1a14", { lh: 1.35 })] })),
    { bg: solid("#1c1a14"), l: [T(80, 430, 920, 150, "Save it, try it tonight", AB, "#ffd23f", { lh: 1 }), T(84, 1180, 900, 44, "@yourname", SG, "#ffffff", B)] } ] },
];
export const CATS = [...new Set(TEMPLATES.map((t) => t.cat))];

/** A template as real, editable pages. Text boxes get their height once the fonts are in. */
export async function build(t: Template): Promise<Design> {
  const pages = t.pages.map((p) => page(p.bg, p.l.map((l) => ({ ...l, id: uid() }) as Layer)));
  await readyFonts(pages.flatMap((p) => p.layers.filter((l) => l.k === "text").map(toObj)));
  for (const p of pages) p.layers = p.layers.map((l) => (l.curve ? { ...fit(l), y: l.y } : fit(l)));
  await Promise.all(pages.map(readyPage));
  return { w: t.w, h: t.h, pages };
}
