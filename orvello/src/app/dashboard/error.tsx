"use client";

import { RefreshCw, ServerCrash } from "lucide-react";

export default function DashboardError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50">
        <ServerCrash className="h-6 w-6 text-red-600" />
      </div>
      <h1 className="mt-5 text-lg font-semibold text-slate-900">We couldn&apos;t load your dashboard</h1>
      <p className="mt-1 max-w-sm text-sm text-slate-500">
        The Orvello API didn&apos;t respond. Check that the backend is running, then try again.
      </p>
      <button
        onClick={reset}
        className="mt-6 inline-flex items-center gap-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
      >
        <RefreshCw className="h-4 w-4" /> Try again
      </button>
    </div>
  );
}
