// Outlines for shapes and picture frames, drawn on a 100 × 100 square and stretched to fit.
const poly = (n: number, inner = 1, turn = -90) => {
  const p: string[] = [];
  const m = inner === 1 ? n : n * 2;
  for (let i = 0; i < m; i++) {
    const a = ((turn + (i * 360) / m) * Math.PI) / 180, r = i % 2 && inner !== 1 ? 50 * inner : 50;
    p.push(`${(50 + Math.cos(a) * r).toFixed(2)} ${(50 + Math.sin(a) * r).toFixed(2)}`);
  }
  return `M${p.join("L")}Z`;
};
const scallop = (n: number, depth: number) => {
  let d = "";
  for (let i = 0; i <= 240; i++) {
    const a = (i / 240) * Math.PI * 2, r = 50 - depth + Math.cos(a * n) * depth;
    d += `${i ? "L" : "M"}${(50 + Math.cos(a) * r).toFixed(2)} ${(50 + Math.sin(a) * r).toFixed(2)}`;
  }
  return d + "Z";
};
export const SHAPES: Record<string, { name: string; d: string; frame?: boolean }> = {
  rect: { name: "Rectangle", d: "M0 0H100V100H0Z", frame: true },
  ellipse: { name: "Circle", d: "M50 0A50 50 0 1 1 50 100A50 50 0 1 1 50 0Z", frame: true },
  triangle: { name: "Triangle", d: "M50 0L100 100H0Z", frame: true },
  corner: { name: "Corner", d: "M0 0L100 100H0Z" },
  diamond: { name: "Diamond", d: "M50 0L100 50L50 100L0 50Z", frame: true },
  pentagon: { name: "Pentagon", d: poly(5) },
  hexagon: { name: "Hexagon", d: "M25 0H75L100 50L75 100H25L0 50Z", frame: true },
  octagon: { name: "Octagon", d: poly(8, 1, -67.5) },
  star: { name: "Star", d: poly(5, 0.45), frame: true },
  star4: { name: "Sparkle", d: "M50 0C53 34 66 47 100 50C66 53 53 66 50 100C47 66 34 53 0 50C34 47 47 34 50 0Z", frame: true },
  burst: { name: "Burst", d: poly(16, 0.8) },
  badge: { name: "Badge", d: scallop(12, 3.5), frame: true },
  flower: { name: "Flower", d: scallop(6, 11), frame: true },
  heart: { name: "Heart", d: "M50 96C18 70 0 50 0 28C0 12 12 3 25 3C36 3 45 9 50 19C55 9 64 3 75 3C88 3 100 12 100 28C100 50 82 70 50 96Z", frame: true },
  arch: { name: "Arch", d: "M0 100V50A50 50 0 0 1 100 50V100Z", frame: true },
  leaf: { name: "Leaf", d: "M0 0H50A50 50 0 0 1 100 50V100H50A50 50 0 0 1 0 50Z", frame: true },
  blob: { name: "Blob", d: "M62 3C82 8 99 26 98 50C97 72 84 92 62 97C42 101 20 95 8 78C-4 60 1 38 13 22C25 6 43 -2 62 3Z", frame: true },
  blob2: { name: "Pebble", d: "M36 6C58 -4 88 4 96 28C104 54 92 70 74 86C56 102 26 102 10 82C-5 62 0 46 8 32C14 20 22 12 36 6Z", frame: true },
  half: { name: "Half circle", d: "M0 100A50 100 0 0 1 100 100Z", frame: true },
  quarter: { name: "Quarter", d: "M0 0A100 100 0 0 1 100 100H0Z", frame: true },
  ring: { name: "Ring", d: "M50 0A50 50 0 1 1 50 100A50 50 0 1 1 50 0ZM50 22A28 28 0 1 0 50 78A28 28 0 1 0 50 22Z" },
  plus: { name: "Plus", d: "M34 0H66V34H100V66H66V100H34V66H0V34H34Z" },
  chevron: { name: "Chevron", d: "M0 0H70L100 50L70 100H0L30 50Z" },
  pointer: { name: "Arrow", d: "M0 28H58V0L100 50L58 100V72H0Z" },
  tag: { name: "Tag", d: "M0 0H78L100 50L78 100H0Z" },
  ribbon: { name: "Ribbon", d: "M0 0H100L86 50L100 100H0L14 50Z" },
  slant: { name: "Slant", d: "M18 0H100L82 100H0Z", frame: true },
  ticket: { name: "Ticket", d: "M0 0H100V34A16 16 0 0 0 100 66V100H0V66A16 16 0 0 0 0 34Z" },
  speech: { name: "Speech", d: "M12 0H88Q100 0 100 14V62Q100 76 88 76H46L24 100V76H12Q0 76 0 62V14Q0 0 12 0Z" },
  cloud: { name: "Cloud", d: "M26 88A24 24 0 0 1 16 42A27 27 0 0 1 62 24A22 22 0 0 1 86 48A20 20 0 0 1 80 88Z" },
  wave: { name: "Wave", d: "M0 30C17 0 33 0 50 30C67 60 83 60 100 30V100H0Z" },
  hill: { name: "Hill", d: "M0 60C22 20 42 24 58 48C72 68 84 52 100 22V100H0Z" },
  brush: { name: "Brush", d: "M2 30C20 12 60 22 98 8C100 24 92 34 99 50C93 66 99 78 92 92C62 84 32 98 4 88C10 72 -2 62 5 48C0 42 4 36 2 30Z", frame: true },
  torn: { name: "Torn paper", d: "M0 6L8 2L19 7L30 1L42 6L55 2L66 7L78 1L89 6L100 2V95L91 99L80 93L69 98L57 94L46 99L34 93L22 98L11 94L0 98Z", frame: true },
};
export const FRAMES = Object.entries(SHAPES).filter(([, s]) => s.frame).map(([k]) => k);
