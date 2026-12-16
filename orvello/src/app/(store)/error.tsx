"use client";

import { RefreshCw } from "lucide-react";

export default function StoreError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-4 py-32 text-center">
      <p className="font-display text-4xl font-semibold">Something went wrong</p>
      <p className="mt-3 text-ink/60">We&apos;re having trouble loading the store right now. Please try again in a moment.</p>
      <button
        onClick={reset}
        className="mt-8 inline-flex items-center gap-2 rounded-full bg-ink px-7 py-3.5 text-sm font-semibold text-white hover:bg-brand-800"
      >
        <RefreshCw className="h-4 w-4" /> Try again
      </button>
    </div>
  );
}
