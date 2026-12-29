"use client";

import { motion } from "motion/react";
import { LockKeyhole } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { embedded, root } from "@/lib/bridge";
import { dur, ease } from "@/lib/motion";
import { Button, Input } from "./ui";

type Ask = (name: string, wrong: boolean) => Promise<string | null>;

/** Asks for the password of a locked file. */
export function useAsk(): [Ask, React.ReactNode] {
  const [q, setQ] = useState<{ name: string; wrong: boolean; done: (v: string | null) => void } | null>(null);
  const [pw, setPw] = useState("");
  const ask = useCallback<Ask>((name, wrong) => new Promise((done) => (setPw(""), setQ({ name, wrong, done }))), []);
  const end = (v: string | null) => (setQ(null), q?.done(v));
  return [
    ask,
    q && (
      <div key="ask" className="fixed inset-0 z-[90] grid place-items-center bg-black/45 p-4 text-left">
        <motion.form role="dialog" aria-label="This PDF is locked" onSubmit={(e) => (e.preventDefault(), end(pw))} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: dur.slow, ease }} className="w-full max-w-sm space-y-4 rounded-3xl border border-line bg-[var(--glass-strong)] p-5 shadow-2xl">
          <h2 className="flex items-center gap-2 font-display text-xl font-semibold"><LockKeyhole className="size-5" /> This PDF is locked</h2>
          <p className="break-words text-sm text-muted">{q.wrong ? "That password didn't open it. Try again." : `Type the password for ${q.name}. It is only used here, on this device.`}</p>
          <Input autoFocus type="password" autoComplete="off" value={pw} onChange={(e) => setPw(e.target.value)} aria-label="Password" />
          <div className="flex justify-end gap-2">
            <Button type="button" onClick={() => end(null)}>Cancel</Button>
            <Button type="submit" variant="primary">Open</Button>
          </div>
        </motion.form>
      </div>
    ),
  ];
}

/** The one dialog every PDF tool uses when a file turns out to be locked. */
export function PassAsker() {
  const [ask, box] = useAsk();
  useEffect(() => void (embedded || (root().kitPass = ask)), [ask]);
  return box;
}
