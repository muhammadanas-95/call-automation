import Link from "next/link";
import { notFound } from "next/navigation";
import { NextSteps, SuccessMark } from "@/components/store/order-success";
import { getReceipt } from "@/lib/api";
import { formatPKR } from "@/lib/format";

export const metadata = { title: "Order placed" };

export default async function OrderPlacedPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ t?: string }>;
}) {
  const [{ id }, { t = "" }] = await Promise.all([params, searchParams]);
  const order = t ? await getReceipt(decodeURIComponent(id), t) : null;
  if (!order) notFound();

  return (
    <div className="mx-auto max-w-5xl px-4 py-14 sm:px-6">
      <div className="text-center">
        <SuccessMark />
        <h1 className="mt-8 font-display text-4xl font-semibold tracking-tight sm:text-5xl">
          Thank you, {order.firstName}!
        </h1>
        <p className="mt-3 text-lg text-ink/60">
          Your order <span className="font-semibold text-ink">{order.orderNumber}</span> has been placed.
        </p>
      </div>

      <div className="mt-12 grid gap-6 md:grid-cols-[1.1fr_1fr]">
        <div className="rounded-3xl bg-white p-8 shadow-sm ring-1 ring-black/5">
          <h2 className="mb-6 font-semibold">What happens next</h2>
          <NextSteps />
        </div>

        <div className="space-y-6">
          <div className="rounded-3xl bg-ink p-8 text-white">
            <p className="text-sm text-white/60">Amount to pay on delivery</p>
            <p className="mt-1 text-4xl font-semibold tabular-nums">{formatPKR(order.total)}</p>
            <div className="mt-6 space-y-3 border-t border-white/10 pt-6 text-sm">
              <div className="flex justify-between">
                <span className="text-white/60">Items</span>
                <span>{order.itemCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/60">Delivery</span>
                <span>{order.shipping ? formatPKR(order.shipping) : "Free"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/60">Deliver to</span>
                <span>{order.city}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-white/60">We&apos;ll call</span>
                <span className="tabular-nums">{order.maskedPhone}</span>
              </div>
            </div>
          </div>
          <Link
            href="/#shop"
            className="flex items-center justify-center rounded-full border border-ink/15 bg-white py-4 text-sm font-semibold transition hover:border-ink/40"
          >
            Continue shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
