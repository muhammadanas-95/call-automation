import { NextSteps, SuccessMark } from "@/components/store/order-success";

// Shown while the receipt loads from the API: the parts that don't need order data appear right away,
// so the customer sees their confirmation instead of a blank skeleton.
export default function Loading() {
  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
      <div className="text-center">
        <SuccessMark />
        <h1 className="mt-8 font-display text-4xl font-semibold tracking-tight sm:text-5xl">Thank you!</h1>
        <p className="mt-3 text-lg text-ink/60">Your order has been placed.</p>
      </div>

      <div className="mt-12 grid gap-6 md:grid-cols-[1.1fr_1fr]">
        <div className="rounded-3xl bg-white p-8 shadow-sm ring-1 ring-black/5">
          <h2 className="mb-6 font-semibold">What happens next</h2>
          <NextSteps />
        </div>
        <div className="animate-pulse rounded-3xl bg-ink p-8" aria-label="Loading order details">
          <div className="h-4 w-40 rounded bg-white/10" />
          <div className="mt-3 h-10 w-48 rounded-lg bg-white/15" />
          <div className="mt-8 space-y-4 border-t border-white/10 pt-6">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="flex justify-between">
                <div className="h-3.5 w-20 rounded bg-white/10" />
                <div className="h-3.5 w-24 rounded bg-white/10" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
