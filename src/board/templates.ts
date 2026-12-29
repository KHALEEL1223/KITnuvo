import { fit, fitMind } from "./draw";
import { tidyMind, uid, type End, type It, type Shape } from "./model";

const Y = "#e6b400", G = "#2f8f55", B = "#2f6fdb", R = "#d64545", O = "#e07a1f", P = "#8a4fd3", K = "#d94f8a", T = "#1597a5";
export const note = (x: number, y: number, text = "", c = Y, w = 168, h = 168): It => ({ id: uid(), k: "note", x, y, w, h, c, text });
export const shape = (sh: Shape, x: number, y: number, w: number, h: number, text = "", c = "ink", fill: It["fill"] = "none"): It => fit({ id: uid(), k: "shape", sh, x, y, w, h, text, c, fill, sw: 2 });
export const words = (x: number, y: number, text: string, size = 24, bold = false, c = "ink", w?: number): It => fit({ id: uid(), k: "text", x, y, w: w ?? 10, h: 10, text, size, bold, c, wrap: !!w });
export const frame = (x: number, y: number, w: number, h: number, text: string): It => ({ id: uid(), k: "frame", x, y, w, h, text });
export const link = (a: It, b: It, p: Partial<It> = {}, sa?: End["side"], sb?: End["side"]): It => ({ id: uid(), k: "line", x: 0, y: 0, w: 0, h: 0, c: "ink", sw: 2, route: "elbow", hb: true, a: { x: a.x, y: a.y, id: a.id, side: sa }, b: { x: b.x, y: b.y, id: b.id, side: sb }, ...p });
export const mindNode = (parent: string, text: string, c: string, x = 0, y = 0): It => fitMind(parent ? { ...shape("round", x, y, 150, 44, text, c, "tint"), mind: parent } : { ...shape("pill", x, y, 220, 76, text, c, "solid"), size: 20, bold: true, mind: "" });
export const mindLine = (a: It, b: It): It => link(a, b, { route: "curve", hb: false, c: b.c, sw: 2.5 }, "r", "l");
export const BRANCH = [B, G, O, P, K, T, R];

export function mindMap(): It[] {
  const root = mindNode("", "Main idea", B, -110, -38), out: It[] = [root];
  for (const [n, [t, ...sub]] of [["Why it matters", "Who needs it", "What changes"], ["What I know"], ["Questions", "Ask the teacher", "Look up"], ["Next steps", "This week"]].entries()) {
    const k = mindNode(root.id, t, BRANCH[n]);
    out.push(k, mindLine(root, k));
    for (const s of sub) { const c = mindNode(k.id, s, BRANCH[n]); out.push(c, mindLine(k, c)); }
  }
  // Two branches start on each side.
  const r = out.map((i) => (i.mind === root.id ? { ...i, x: ["Why it matters", "Questions"].includes(i.text!) ? 300 : -600, y: i.text === "Why it matters" || i.text === "What I know" ? -100 : 100 } : i));
  return tidyMind(r, root.id);
}
function flow(): It[] {
  const a = shape("pill", -80, 0, 160, 56, "Start", G, "tint"), b = shape("slant", -100, 110, 200, 64, "Get the details", B, "tint"), c = shape("diamond", -100, 230, 200, 130, "All there?", Y, "tint"), d = shape("round", -90, 430, 180, 64, "Do the work", "ink", "none"), e = shape("round", 200, 263, 180, 64, "Ask for what is missing", O, "tint"), f = shape("pill", -80, 550, 160, 56, "Finish", R, "tint");
  return [a, b, c, d, e, f, link(a, b, {}, "b", "t"), link(b, c, {}, "b", "t"), link(c, d, { text: "Yes" }, "b", "t"), link(c, e, { text: "No" }, "r", "l"), link(e, b, {}, "t", "r"), link(d, f, {}, "b", "t")];
}
const cols = (names: [string, string, string[]][], w = 220, h = 620): It[] => names.flatMap(([n, c, notes], i) => { const x = i * (w + 24); return [frame(x, 0, w, h, n), ...notes.map((t, k) => note(x + 20, 20 + k * 132, t, c, w - 40, 116))]; });
const quad = (names: [string, string, string][]): It[] => names.flatMap(([n, c, hint], i) => { const x = (i % 2) * 424, y = Math.floor(i / 2) * 344; return [{ ...frame(x, y, 400, 300, n) }, note(x + 20, y + 24, hint, c, 150, 130)]; });

export type Template = { id: string; name: string; blurb: string; make: () => It[] };
export const TEMPLATES: Template[] = [
  { id: "mind", name: "Mind map", blurb: "One idea and its branches", make: mindMap },
  { id: "flow", name: "Flowchart", blurb: "Steps and choices", make: flow },
  { id: "brain", name: "Brainstorm", blurb: "Collect notes, then sort them", make: () => [words(0, -70, "What could we do about …?", 36, true), ...Array.from({ length: 10 }, (_, i) => note((i % 5) * 188, Math.floor(i / 5) * 188, i ? "" : "Write one idea on each note", [Y, K, B, G, O][i % 5])), frame(0, 440, 454, 260, "Try first"), frame(478, 440, 442, 260, "Maybe later")] },
  { id: "kanban", name: "To do board", blurb: "To do, doing, done", make: () => cols([["To do", Y, ["First task", "Second task"]], ["Doing", B, ["What I'm on now"]], ["Done", G, []]]) },
  { id: "swot", name: "SWOT", blurb: "Strengths, weaknesses and more", make: () => quad([["Strengths", G, "What goes well?"], ["Weaknesses", R, "What is hard?"], ["Opportunities", B, "What could help?"], ["Threats", O, "What could go wrong?"]]) },
  { id: "week", name: "Week plan", blurb: "A column for each day", make: () => cols([["Monday", Y, [""]], ["Tuesday", Y, []], ["Wednesday", Y, []], ["Thursday", Y, []], ["Friday", Y, []], ["Weekend", G, []]], 190, 520) },
  { id: "study", name: "Study page", blurb: "Questions, notes and a summary", make: () => [words(0, -60, "Topic and date", 32, true), frame(0, 0, 260, 560, "Questions"), frame(280, 0, 560, 560, "Notes"), frame(0, 610, 840, 170, "Summary in my own words"), note(20, 24, "What do I need to be able to explain?", Y, 220, 110), words(304, 28, "Write or draw here", 20, false, "#7a8580")] },
  { id: "time", name: "Timeline", blurb: "Events in order", make: () => { const n = ["First event", "Second event", "Third event", "Fourth event", "Fifth event"], dots = n.map((_, i) => shape("ellipse", i * 220 + 72, -9, 18, 18, "", B, "solid")), t: It[] = []; dots.forEach((d, i) => { if (i) t.push(link(dots[i - 1], d, { route: "straight", hb: false, sw: 4, c: B }, "r", "l")); const up = i % 2 === 0; t.push({ ...note(i * 220, up ? -190 : 60, n[i], [Y, G, O, P, K][i], 162, 120) }, words(i * 220 + 46, up ? 24 : -46, `${2000 + i * 5}`, 20, true)); }); return [...t, ...dots]; } },
];
