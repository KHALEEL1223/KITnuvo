"use client";

// LinkedIn and Gmail buttons. The addresses are in src/lib/site.ts.
import { ChevronDown, Code2, Globe, Mail } from "lucide-react";
import { toast } from "sonner";
import { tr } from "@/lib/i18n";
import { EMAIL, LINKEDIN } from "@/lib/site";
import { Menu } from "./menu";
import { cx } from "./ui";

const address = () => EMAIL.join("@");
const face = "group flex h-10 items-center justify-center gap-2 text-[13px] font-semibold transition-colors duration-200 hover:text-brand-600 focus-visible:relative focus-visible:z-10 dark:hover:text-brand-300 pointer-coarse:h-11";
const box = "rounded-xl border border-[var(--line-strong)] bg-[var(--card)] transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-brand-400 motion-reduce:hover:translate-y-0";

const MARKS: Record<string, React.ReactNode> = {
  LinkedIn: <><path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-4 0v7h-4v-7a6 6 0 0 1 6-6zM2 9h4v12H2z" /><circle cx="4" cy="4" r="2" /></>,
  GitHub: <path d="M15 22v-4a4.8 4.8 0 0 0-1-3.5c3 0 6-2 6-5.5.08-1.25-.27-2.48-1-3.5.28-1.15.28-2.35 0-3.5 0 0-1 0-3 1.5-2.64-.5-5.36-.5-8 0C6 2 5 2 5 2c-.3 1.15-.3 2.35 0 3.5A5.4 5.4 0 0 0 4 9c0 3.5 3 5.5 6 5.5-.39.49-.68 1.05-.85 1.65S8.93 17.38 9 18v4M9 18c-4.51 2-5-2-7-2" />,
};
/** A small button to a profile on another site. */
export function Profile({ name, url, small }: { name: string; url: string; small?: boolean }) {
  if (!url) return null;
  const Other = name === "Portfolio" ? Globe : Code2;
  return (
    <a href={url} target="_blank" rel="noopener noreferrer me" aria-label={tr(`${name} (opens in a new tab)`)} title={name} className={cx(face, box, small ? "w-10 sm:w-auto sm:px-3 pointer-coarse:max-sm:w-11" : "px-3")}>
      {MARKS[name] ? <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4 text-brand-500" aria-hidden>{MARKS[name]}</svg> : <Other className="size-4 text-brand-500" />}
      <span translate="no" className={small ? "max-sm:hidden" : ""}>{name}</span>
    </a>
  );
}

const copy = async () => {
  try {
    await navigator.clipboard.writeText(address());
  } catch {
    const t = Object.assign(document.createElement("textarea"), { value: address() });
    document.body.append(t);
    t.select();
    document.execCommand("copy");
    t.remove();
  }
  toast.success(tr("Address copied"));
};
const act: Record<string, () => void> = {
  app: () => void (location.href = `mailto:${address()}`),
  web: () => void window.open(`https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(address())}`, "_blank", "noopener,noreferrer"),
  copy: () => void copy(),
};

/** `small`: only the icons on phones. `mail`: without LinkedIn. */
export function Contact({ small, up, mail, className }: { mail?: boolean; small?: boolean; up?: boolean; className?: string }) {
  const word = small ? "max-sm:hidden" : "";
  return (
    <div data-contact className={cx("flex items-center gap-2", className)}>
      {!mail && <Profile name="LinkedIn" url={LINKEDIN} small={small} />}
      {EMAIL[0] && (
        <div className={cx(box, "flex")}>
          <button type="button" onClick={act.app} aria-label="Write an email" title="Write an email" className={cx(face, "rounded-l-xl", small ? "w-10 sm:w-auto sm:pl-3 sm:pr-2.5 pointer-coarse:max-sm:w-11" : "pl-3 pr-2.5")}>
            <Mail className="size-4 text-brand-500" />
            <span translate="no" className={word}>Gmail</span>
          </button>
          <Menu
            value="" up={up} label={tr("More ways to email")} onPick={(v) => act[v]()} className={cx(face, "w-8 rounded-r-xl border-l border-line pointer-coarse:w-10")}
            items={[["app", "Open my mail app"], ["web", "Open in Gmail"], ["copy", "Copy address"]].map(([value, t]) => ({ value, text: tr(t), face: tr(t) }))}
            face={(open) => <ChevronDown aria-hidden className={cx("size-3.5 text-muted transition-transform duration-200", open && "rotate-180")} />}
          />
        </div>
      )}
    </div>
  );
}
