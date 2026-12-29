// Page changes: the page fades across, and a tool's logo glides from its card to the top of the tool page.
// The browser does the drawing (View Transitions). Where it can't, pages simply change.
import { look } from "./look";
import { toolAt } from "./paths";

type Doc = Document & { startViewTransition?: (f: () => Promise<void>) => { finished: Promise<void>; ready: Promise<void> } };
const NAME = "kit-logo";
/** True while a page is being swapped in, so its own entrance animation can stay out of the way. */
export let gliding = false;

export function installGlide(push: (href: string) => void) {
  const doc = document as Doc;
  if (!doc.startViewTransition) return () => {};
  const click = (e: MouseEvent) => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || gliding) return;
    const a = (e.target as Element).closest?.<HTMLAnchorElement>(".kit-main a[href], aside.kit-side a[href]");
    if (!a || a.target || a.hasAttribute("download") || a.origin !== location.origin || a.hash || a.href === location.href) return;
    if (look.get().motion === "calm" || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (a.pathname === "/workspace" || location.pathname === "/workspace") return; // panes would flash
    e.preventDefault();
    e.stopPropagation();
    const to = a.pathname + a.search;
    const id = toolAt(a.pathname, a.search), logo = id ? a.querySelector<HTMLElement>(".ico") : null;
    logo?.style.setProperty("view-transition-name", NAME);
    gliding = true;
    let landed: HTMLElement | null = null;
    const t = doc.startViewTransition!(async () => {
      push(to);
      // Nothing is drawn meanwhile, so never wait long.
      for (let i = 0; i < 45; i++) {
        await new Promise((r) => setTimeout(r, 12));
        if (location.pathname + location.search !== to) continue;
        if (!id) break;
        landed = document.querySelector<HTMLElement>(`[data-tool-logo="${CSS.escape(id)}"] .ico`);
        if (landed) break;
      }
      logo?.style.removeProperty("view-transition-name");
      if (logo) landed?.style.setProperty("view-transition-name", NAME);
    });
    const end = () => {
      gliding = false;
      landed?.style.removeProperty("view-transition-name");
      logo?.style.removeProperty("view-transition-name");
    };
    t.ready.catch(() => {});
    t.finished.then(end, end);
  };
  document.addEventListener("click", click, true);
  return () => document.removeEventListener("click", click, true);
}
