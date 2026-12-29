"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

/** The Ask box grew into the Kit Assistant; old links still work. */
function Forward() {
  const q = useSearchParams().get("q");
  const router = useRouter();
  useEffect(() => router.replace(`/assistant${q ? `?q=${encodeURIComponent(q)}` : ""}`), [q, router]);
  return null;
}
export default function Page() {
  return <Suspense><Forward /></Suspense>;
}
