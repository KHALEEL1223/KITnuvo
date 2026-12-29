"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { AppSkeleton, ToolPage } from "@/components/tool-page";
import { toolAt } from "@/lib/paths";

// Workspace panes use this address. Offline, it also stands in for any tool's own page (see public/sw.js).
function Any() {
  const q = useSearchParams();
  return <ToolPage id={q.get("id") ?? toolAt(location.pathname) ?? ""} pane={q.get("embed")} />;
}
export default function Page() {
  return <Suspense fallback={<AppSkeleton />}><Any /></Suspense>;
}
