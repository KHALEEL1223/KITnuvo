"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { Assistant } from "@/components/assistant";
import { addToTray, send } from "@/lib/chat";
import { takePending } from "@/lib/store";

function Start() {
  const q = useSearchParams().get("q");
  const router = useRouter();
  useEffect(() => {
    const items = takePending();
    if (items) addToTray(items);
    if (!q) return;
    // Out of the address first, so going back or reloading doesn't ask twice.
    router.replace("/assistant");
    void send(q);
  }, [q, router]);
  return null;
}
export default function Page() {
  return (
    <>
      <Suspense><Start /></Suspense>
      <Assistant page />
    </>
  );
}
