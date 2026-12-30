// Kitnuvo's own mouse pointer: real CSS cursors drawn as SVG, so nothing follows the mouse and nothing lags.
// globals.css decides when they are used (mouse only, never in high-contrast mode).
const wrap = (body: string, x: number, y: number, spare: string) =>
  `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32"><defs><filter id="s" x="-20%" y="-20%" width="150%" height="150%"><feDropShadow dx="0" dy="1.6" stdDeviation="1.1" flood-color="#1e1002" flood-opacity=".4"/></filter></defs><g filter="url(#s)" stroke-linecap="round" stroke-linejoin="round">${body}</g></svg>`).replace(/%20/g, " ").replace(/%3D/g, "=").replace(/%2F/g, "/").replace(/%3A/g, ":").replace(/%22/g, "'")}") ${x} ${y}, ${spare}`;

/** A hand made of thick round lines: once in the outline colour, once in the fill, then thin lines between the fingers. */
const hand = (fill: string, edge: string, fingers: string, palm: string, gaps: string) =>
  [[edge, 6.9, 2.9], [fill, 4, 0]].map(([c, w, p]) => `<path d="${fingers}" fill="none" stroke="${c}" stroke-width="${w}"/><path d="${palm}" fill="${c}"${p ? ` stroke="${c}" stroke-width="${p}"` : ""}/>`).join("") + `<path d="${gaps}" fill="none" stroke="${edge}" stroke-width=".9" opacity=".75"/>`;

const PALM = "M8.6 16h15.6v4.6c0 4-2.6 7-6.6 7h-2.2c-2 0-3.6-.8-4.8-2.4L6.8 20z";
export function cursorVars(fill: string, edge: string): Record<string, string> {
  return {
    "--kc-arrow": wrap(`<path transform="translate(.5 .5) scale(1.13)" d="M4 2.6 20.2 11c.9.5.8 1.8-.2 2.1l-6.5 1.9-3.3 6c-.5.9-1.9.7-2.1-.4L2.6 4c-.2-1 .6-1.8 1.4-1.4z" fill="${fill}" stroke="${edge}" stroke-width="1.7"/>`, 3, 3, "auto"),
    "--kc-hand": wrap(hand(fill, edge, "M10.6 5.4V18M14.9 12.4V18M18.9 13.2V18M22.4 14.6V19M5.9 16.6 9 21", PALM, "M12.8 14.6V19M16.9 14.8V19M20.7 15.4V19"), 11, 2, "pointer"),
    "--kc-grab": wrap(hand(fill, edge, "M10.6 8V18M14.7 6V18M18.8 6.9V18M22.4 9.8V19M5.7 15.6 9 21", PALM, "M12.7 11V18M16.8 11V18M20.7 12V18"), 15, 15, "grab"),
    "--kc-grabbing": wrap(hand(fill, edge, "M10.6 13V18M14.7 12.2V18M18.8 12.6V18M22.4 14.2V19M7.4 18.4 9 21", PALM, "M12.7 13.6V17.6M16.8 13.6V17.6M20.7 14.4V17.8"), 15, 15, "grabbing"),
  };
}

/** A soft ring where the mouse was pressed, as in the video. Only where Kitnuvo's own cursor shows, so never over a drawing tool. */
export function installRipple() {
  const on = (e: PointerEvent) => {
    const d = document.documentElement;
    if (e.pointerType !== "mouse" || e.button || d.dataset.motion === "calm" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!(e.target instanceof Element) || !getComputedStyle(e.target).cursor.startsWith("url(")) return;
    const r = document.createElement("i");
    r.className = "kit-ripple";
    r.setAttribute("aria-hidden", "true");
    r.style.left = `${e.clientX}px`;
    r.style.top = `${e.clientY}px`;
    d.append(r); // beside <body>, so the page's own size setting doesn't move it
    r.animate([{ transform: "translate(-50%,-50%) scale(.3)", opacity: 0.6 }, { transform: "translate(-50%,-50%) scale(1)", opacity: 0 }], { duration: 230, easing: "ease-out" }).finished.catch(() => {}).then(() => r.remove());
  };
  addEventListener("pointerdown", on, { capture: true, passive: true });
  return () => removeEventListener("pointerdown", on, { capture: true });
}
