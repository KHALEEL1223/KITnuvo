"use client";

import { useMemo, useRef } from "react";
import { highlight } from "@/lib/highlight";
import { cx } from "./ui";

/** Text box with syntax colours and line numbers. Tab indents. */
export function CodeBox({ value, onChange, lang, label, className, wrap, numbers = true, errLine, areaRef, onScroll, readOnly, size = 13.5 }: { value: string; onChange?: (v: string) => void; lang: string; label: string; className?: string; wrap?: boolean; numbers?: boolean; errLine?: number; areaRef?: React.RefObject<HTMLTextAreaElement | null>; onScroll?: (share: number) => void; readOnly?: boolean; size?: number }) {
  const own = useRef<HTMLTextAreaElement>(null);
  const ta = areaRef ?? own;
  const back = useRef<HTMLPreElement>(null);
  const nums = useRef<HTMLDivElement>(null);
  // Very large text skips colouring so typing stays quick.
  const html = useMemo(() => (value.length > 200_000 ? null : highlight(value, lang)), [value, lang]);
  const n = value.split("\n").length;
  const font = { fontSize: size, lineHeight: `${Math.round(size * 1.6)}px`, tabSize: 2 } as const;
  const showNums = numbers && !wrap;
  return (
    <div className={cx("relative flex min-h-0 overflow-hidden rounded-xl border border-line bg-[var(--glass-strong)] font-mono focus-within:border-brand-400", className)}>
      {showNums && (
        <div ref={nums} aria-hidden className="tabular shrink-0 select-none overflow-hidden border-r border-line bg-surface py-3 pl-2 pr-2 text-right text-muted" style={font}>
          {Array.from({ length: n }, (_, i) => (
            <div key={i} className={cx(errLine === i + 1 && "rounded bg-[var(--bad)] px-1 text-white")}>{i + 1}</div>
          ))}
          <div className="h-10" />
        </div>
      )}
      <div className="relative min-w-0 flex-1">
        {html !== null && <pre ref={back} aria-hidden className={cx("pointer-events-none absolute inset-0 overflow-hidden p-3", wrap ? "whitespace-pre-wrap break-words" : "whitespace-pre")} style={font} dangerouslySetInnerHTML={{ __html: html + "\n" }} />}
        <textarea
          ref={ta}
          value={value}
          readOnly={readOnly}
          aria-label={label}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          wrap={wrap ? "soft" : "off"}
          onChange={(e) => onChange?.(e.target.value)}
          onScroll={(e) => {
            const t = e.currentTarget;
            if (back.current) (back.current.scrollTop = t.scrollTop), (back.current.scrollLeft = t.scrollLeft);
            if (nums.current) nums.current.scrollTop = t.scrollTop;
            onScroll?.(t.scrollTop / Math.max(1, t.scrollHeight - t.clientHeight));
          }}
          onKeyDown={(e) => {
            if (e.key !== "Tab" || readOnly) return;
            e.preventDefault();
            const t = e.currentTarget, a = t.selectionStart, b = t.selectionEnd, s = value.lastIndexOf("\n", a - 1) + 1;
            if (a === b && !e.shiftKey) document.execCommand("insertText", false, "  ");
            else {
              const block = value.slice(s, b), next = e.shiftKey ? block.replace(/^ {1,2}/gm, "") : block.replace(/^/gm, "  ");
              t.setSelectionRange(s, b);
              document.execCommand("insertText", false, next);
              t.setSelectionRange(s, s + next.length);
            }
          }}
          className={cx("absolute inset-0 size-full resize-none bg-transparent p-3 outline-none", wrap ? "whitespace-pre-wrap break-words" : "overflow-auto whitespace-pre", html !== null && "text-transparent caret-[var(--fg)] selection:bg-brand-400/35 selection:text-transparent")}
          style={font}
        />
      </div>
    </div>
  );
}
