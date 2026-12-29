"use client";

import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg space-y-4 py-24 text-center">
      <h1 className="font-display text-3xl font-bold">This page doesn't exist</h1>
      <p className="text-muted">The address may have a typing mistake. Every tool is one press away.</p>
      <Link href="/tools" className="inline-block rounded-2xl bg-[var(--btn)] px-5 py-3 font-semibold text-[var(--on-btn)]">Browse all tools</Link>
    </div>
  );
}
