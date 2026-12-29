// Kitnuvo opening: the K draws itself in fine lines, fills with colour, then glides to its place in the menu
// while the dark screen lifts. Quiet on purpose. Plain JavaScript, because it runs before the app has loaded.
(() => {
  const SMOOTH = "cubic-bezier(.4,0,.1,1)", GLIDE = "cubic-bezier(.7,0,.2,1)";
  const HOLD = 1850, LEAVE = 850; // ms

  // Same drawing as Logo in components/shell.tsx.
  const MARK = `
    <defs><linearGradient id="kin-g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="var(--color-brand-500)"/><stop offset=".6" stop-color="var(--color-cyan-glow)"/><stop offset="1" stop-color="var(--color-lime-spark)"/>
    </linearGradient></defs>
    <rect class="kin-fill" x="2" y="2" width="36" height="36" rx="11" fill="url(#kin-g)"/>
    <rect class="kin-edge" x="2.2" y="2.2" width="35.6" height="35.6" rx="10.8" fill="none" stroke="url(#kin-g)" stroke-width=".4" pathLength="1"/>
    <g fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round">
      <path class="kin-stem" d="M14.5 12v16" pathLength="1"/><path class="kin-arm" d="M25 12.5l-7.5 7.5 7.5 7.5" pathLength="1"/>
    </g>
    <path class="kin-spark" d="M30 9.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" fill="#fff"/>`;

  function play(speed = 1) {
    const html = document.documentElement, root = document.getElementById("intro");
    if (!root || root.dataset.on) return;
    root.dataset.on = "1";
    html.classList.add("intro-on");
    html.classList.remove("intro-out");
    const size = Math.round(Math.max(96, Math.min(148, Math.min(innerWidth, innerHeight) * 0.2)));
    root.innerHTML = `<div class="kin-bg"><div class="kin-glow"></div></div><svg class="kin-logo" viewBox="0 0 40 40" width="${size}" height="${size}">${MARK}</svg>`;
    const $ = (c) => root.querySelector(".kin-" + c);
    const move = (c, frames, delay, duration, easing = SMOOTH) => $(c).animate(frames, { delay: delay / speed, duration: duration / speed, easing, fill: "both" });
    const draw = (c, delay, duration) => {
      move(c, [{ strokeDasharray: "1 1", strokeDashoffset: 1 }, { strokeDasharray: "1 1", strokeDashoffset: 0 }], delay, duration);
      move(c, [{ opacity: 0 }, { opacity: 1 }], delay, 90, "linear"); // hides the round tip before its line starts
    };

    move("glow", [{ opacity: 0, transform: "scale(.8)" }, { opacity: 1, transform: "scale(1)" }], 0, 1500);
    move("logo", [{ transform: "scale(.94)" }, { transform: "scale(1)" }], 0, 1600);
    draw("edge", 60, 950);
    draw("stem", 380, 480);
    draw("arm", 600, 620);
    move("fill", [{ opacity: 0 }, { opacity: 1 }], 820, 720);
    move("spark", [{ opacity: 0, transform: "rotate(-60deg) scale(.2)" }, { opacity: 1, transform: "none" }], 1150, 600);

    let leaving = false, waited = 0, timer = 0;
    const finish = () => {
      removeEventListener("pointerdown", skip, true);
      removeEventListener("keydown", skip, true);
      html.classList.remove("intro-on", "intro-out");
      root.innerHTML = "";
      delete root.dataset.on;
    };
    const home = () => [...document.querySelectorAll("[data-logo]")].map((e) => e.getBoundingClientRect()).find((r) => r.width > 0 && r.bottom > 0 && r.top < innerHeight);
    const leave = () => {
      if (leaving) return;
      const to = home();
      if (!to && waited < 5000) return (waited += 60), (timer = setTimeout(leave, 60)); // the app is still loading
      leaving = true;
      clearTimeout(timer);
      html.classList.add("intro-out");
      const opts = { duration: LEAVE / speed, easing: GLIDE, fill: "forwards" };
      $("glow").animate({ opacity: 0 }, { duration: 300 / speed, fill: "forwards" });
      $("bg").animate({ transform: ["none", "translateY(-101%)"] }, opts);
      const end = to ? { transform: `translate(${to.left + to.width / 2 - innerWidth / 2}px, ${to.top + to.height / 2 - innerHeight / 2}px) scale(${to.width / size})` } : { transform: "translateY(-30vh)", opacity: 0 };
      $("logo").animate([{ transform: "none" }, end], opts).onfinish = finish;
    };
    const skip = (e) => {
      e.preventDefault();
      e.stopPropagation();
      leave();
    };
    addEventListener("pointerdown", skip, true);
    addEventListener("keydown", skip, true);
    timer = setTimeout(leave, HOLD / speed);
  }

  window.kitIntro = play;
  if (document.documentElement.classList.contains("intro-on")) play(document.documentElement.dataset.intro === "quick" ? 1.7 : 1);
})();
