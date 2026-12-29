// Pictures drawn in code. They fill a template's picture frames until someone adds a photo. Nothing here is a stock photo.
type C = CanvasRenderingContext2D;
const rnd = (s: number) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const sky = (c: C, W: number, H: number, ...s: string[]) => {
  const g = c.createLinearGradient(0, 0, 0, H);
  s.forEach((x, i) => g.addColorStop(i / (s.length - 1), x));
  c.fillStyle = g;
  c.fillRect(0, 0, W, H);
};
const disc = (c: C, x: number, y: number, r: number, f: string) => (c.beginPath(), c.arc(x, y, r, 0, 7), (c.fillStyle = f), c.fill());
const ridge = (c: C, W: number, H: number, y: number, amp: number, f: string, k: number) => {
  c.fillStyle = f;
  c.beginPath();
  c.moveTo(0, H);
  for (let x = 0; x <= W; x += 8) c.lineTo(x, y + Math.sin(x / (130 + k * 40) + k * 2.3) * amp + Math.sin(x / (47 + k * 9) + k) * amp * 0.3);
  c.lineTo(W, H);
  c.fill();
};
export const ART: Record<string, { name: string; draw: (c: C, W: number, H: number) => void }> = {
  hills: { name: "Hills", draw(c, W, H) {
    sky(c, W, H, "#f6d9b8", "#f3a27c", "#c9667a");
    disc(c, W * 0.7, H * 0.36, W * 0.09, "#fff1d0");
    ["#a8567a", "#7c4170", "#51305f", "#2d2148"].forEach((f, i) => ridge(c, W, H, H * (0.5 + i * 0.13), H * 0.07, f, i));
  } },
  sea: { name: "Sea", draw(c, W, H) {
    sky(c, W, H, "#9fd8e6", "#dff1ea", "#f8e9c8");
    disc(c, W * 0.28, H * 0.3, W * 0.07, "#fffbe8");
    ["#5fb6c4", "#3b97ad", "#237a95", "#155c78"].forEach((f, i) => ridge(c, W, H, H * (0.55 + i * 0.12), H * 0.018, f, i));
    c.fillStyle = "#ffffff";
    c.beginPath(), c.moveTo(W * 0.62, H * 0.28), c.lineTo(W * 0.62, H * 0.55), c.lineTo(W * 0.76, H * 0.55), c.fill();
    c.fillStyle = "#f2c14e";
    c.beginPath(), c.moveTo(W * 0.605, H * 0.34), c.lineTo(W * 0.605, H * 0.55), c.lineTo(W * 0.52, H * 0.55), c.fill();
    c.fillStyle = "#7a3b2e";
    c.beginPath(), c.moveTo(W * 0.5, H * 0.565), c.lineTo(W * 0.78, H * 0.565), c.lineTo(W * 0.73, H * 0.62), c.lineTo(W * 0.55, H * 0.62), c.fill();
  } },
  city: { name: "City", draw(c, W, H) {
    sky(c, W, H, "#1d2350", "#5a3f86", "#e58a7a");
    const r = rnd(11);
    ["#3b3170", "#2a2456", "#171539"].forEach((f, k) => {
      for (let x = -20; x < W; ) {
        const w = W * (0.06 + r() * 0.07), h = H * (0.2 + r() * 0.36 - k * 0.05);
        c.fillStyle = f;
        c.fillRect(x, H - h, w, h);
        if (k) for (let yy = H - h + 14; yy < H - 12; yy += 24) for (let xx = x + 9; xx < x + w - 12; xx += 20) if (r() > 0.55) (c.fillStyle = r() > 0.4 ? "#ffd98a" : "#8f7fd0"), c.fillRect(xx, yy, 8, 11);
        x += w + 3;
      }
    });
  } },
  leaves: { name: "Leaves", draw(c, W, H) {
    sky(c, W, H, "#e9f1dc", "#cfe2bd");
    const r = rnd(5);
    for (let i = 0; i < 26; i++) {
      c.save();
      c.translate(r() * W, r() * H);
      c.rotate(r() * 6.3);
      const L = W * (0.13 + r() * 0.17);
      c.fillStyle = ["#2f6b45", "#4e8f5b", "#7db36e", "#1f4d37", "#a9cd8a"][i % 5];
      c.beginPath(), c.moveTo(0, -L / 2), c.quadraticCurveTo(L * 0.42, 0, 0, L / 2), c.quadraticCurveTo(-L * 0.42, 0, 0, -L / 2), c.fill();
      c.strokeStyle = "rgb(255 255 255 / .35)";
      c.lineWidth = 2;
      c.beginPath(), c.moveTo(0, -L / 2), c.lineTo(0, L / 2), c.stroke();
      c.restore();
    }
  } },
  plate: { name: "Food", draw(c, W, H) {
    sky(c, W, H, "#f0c98f", "#e3a868");
    const x = W / 2, y = H / 2, R = Math.min(W, H) * 0.4;
    disc(c, x + 8, y + 14, R, "rgb(90 45 10 / .22)");
    disc(c, x, y, R, "#fffdf8");
    disc(c, x, y, R * 0.78, "#f3ece0");
    disc(c, x, y, R * 0.7, "#f0b429");
    const r = rnd(23);
    for (let i = 0; i < 46; i++) {
      const a = r() * 6.3, d = Math.sqrt(r()) * R * 0.6;
      disc(c, x + Math.cos(a) * d, y + Math.sin(a) * d, R * (0.03 + r() * 0.07), ["#d9402b", "#3f8f4a", "#fff3d6", "#c97b18", "#7a2f1d"][i % 5]);
    }
  } },
  person: { name: "Portrait", draw(c, W, H) {
    sky(c, W, H, "#ffd9b8", "#f2a489");
    disc(c, W * 0.5, H * 0.42, Math.min(W, H) * 0.34, "#ffe9cf");
    const u = Math.min(W, H);
    c.fillStyle = "#2a5a57";
    c.beginPath(), c.ellipse(W * 0.5, H * 0.72 + u * 0.36, u * 0.36, u * 0.36, 0, 0, 7), c.fill();
    c.fillStyle = "#9c5b3c";
    c.fillRect(W * 0.5 - u * 0.055, H * 0.72 - u * 0.12, u * 0.11, u * 0.2);
    c.fillStyle = "#2b1a1c";
    c.beginPath(), c.ellipse(W * 0.5, H * 0.72 - u * 0.3, u * 0.165, u * 0.18, 0, 0, 7), c.fill();
    c.fillStyle = "#b36b46";
    c.beginPath(), c.ellipse(W * 0.5, H * 0.72 - u * 0.245, u * 0.12, u * 0.15, 0, 0, 7), c.fill();
    c.fillStyle = "#2b1a1c";
    c.beginPath(), c.ellipse(W * 0.5, H * 0.72 - u * 0.36, u * 0.13, u * 0.07, -0.15, 0, 7), c.fill();
  } },
  desk: { name: "Desk", draw(c, W, H) {
    sky(c, W, H, "#dfe7ea", "#c7d3d8");
    c.fillStyle = "#b98a5e", c.fillRect(0, H * 0.7, W, H * 0.3);
    c.fillStyle = "#a27650", c.fillRect(0, H * 0.7, W, H * 0.02);
    const R = (x: number, y: number, w: number, h: number, r: number, f: string) => (c.beginPath(), c.roundRect(x * W, y * H, w * W, h * H, r), (c.fillStyle = f), c.fill());
    R(0.24, 0.26, 0.46, 0.38, 14, "#22303a"), R(0.26, 0.285, 0.42, 0.33, 6, "#3f8a8c"), R(0.2, 0.64, 0.54, 0.07, 8, "#3a4954");
    R(0.29, 0.33, 0.2, 0.035, 5, "#d5f0e8"), R(0.29, 0.39, 0.3, 0.025, 5, "#8ccac3"), R(0.29, 0.44, 0.26, 0.025, 5, "#8ccac3");
    R(0.79, 0.53, 0.09, 0.18, 8, "#e5684f"), R(0.08, 0.5, 0.09, 0.21, 6, "#f3eee4");
    for (let i = 0; i < 5; i++) (c.save(), c.translate(W * 0.125, H * 0.51), c.rotate(-0.7 + i * 0.35), (c.fillStyle = i % 2 ? "#4e8f5b" : "#2f6b45"), c.beginPath(), c.ellipse(0, -H * 0.09, W * 0.016, H * 0.1, 0, 0, 7), c.fill(), c.restore());
  } },
  shapes: { name: "Shapes", draw(c, W, H) {
    c.fillStyle = "#f4ead8", c.fillRect(0, 0, W, H);
    disc(c, W * 0.3, H * 0.34, W * 0.24, "#e2593f");
    c.fillStyle = "#1f5f6b", c.fillRect(W * 0.46, H * 0.42, W * 0.42, H * 0.46);
    disc(c, W * 0.67, H * 0.42, W * 0.21, "#f2b632");
    c.fillStyle = "#23323a", c.beginPath(), c.moveTo(W * 0.1, H * 0.92), c.lineTo(W * 0.34, H * 0.56), c.lineTo(W * 0.58, H * 0.92), c.fill();
  } },
  petals: { name: "Flowers", draw(c, W, H) {
    sky(c, W, H, "#fdeef0", "#f7d3d9");
    const r = rnd(7);
    for (let i = 0; i < 15; i++) {
      const x = r() * W, y = r() * H, s = W * (0.05 + r() * 0.08), f = ["#e06a86", "#f4a3b4", "#c94767", "#ffffff", "#f6c56b"][i % 5];
      for (let k = 0; k < 6; k++) disc(c, x + Math.cos(k * 1.047) * s * 0.75, y + Math.sin(k * 1.047) * s * 0.75, s * 0.55, f);
      disc(c, x, y, s * 0.42, "#f2b632");
    }
  } },
  night: { name: "Night sky", draw(c, W, H) {
    sky(c, W, H, "#0b1030", "#1f2a5c", "#51498f");
    const r = rnd(3);
    for (let i = 0; i < 120; i++) disc(c, r() * W, r() * H * 0.8, 0.8 + r() * 2.4, `rgb(255 255 255 / ${0.3 + r() * 0.7})`);
    disc(c, W * 0.72, H * 0.26, W * 0.08, "#fdf3d0"), disc(c, W * 0.69, H * 0.245, W * 0.07, "#141b45");
    ["#1b2050", "#0d1130"].forEach((f, i) => ridge(c, W, H, H * (0.72 + i * 0.12), H * 0.05, f, i + 1));
  } },
};
