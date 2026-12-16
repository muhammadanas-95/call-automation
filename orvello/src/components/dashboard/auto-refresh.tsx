"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Keeps dashboard data live by re-fetching server components every few seconds. */
// 15 s keeps the dashboard live without flooding the API (each refresh re-runs every query on the page).
export function AutoRefresh({ seconds = 15 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);

  return (
    <span className="hidden items-center gap-1.5 rounded-full border border-brand-600/15 bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-800 sm:inline-flex">
      <span className="relative flex h-1.5 w-1.5">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-500 opacity-75" />
        <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand-600" />
      </span>
      Live
    </span>
  );
}
