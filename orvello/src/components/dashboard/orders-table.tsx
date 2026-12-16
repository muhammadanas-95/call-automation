"use client";

import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Inbox } from "lucide-react";
import { displayPhone, formatDateTime, formatPKR, formatTime, initials, timeAgo } from "@/lib/format";
import type { Order } from "@/lib/types";
import { StatusBadge } from "./status-badge";

const AVATAR_TONES = [
  "bg-emerald-100 text-emerald-800",
  "bg-sky-100 text-sky-800",
  "bg-violet-100 text-violet-800",
  "bg-amber-100 text-amber-800",
  "bg-rose-100 text-rose-800",
  "bg-teal-100 text-teal-800",
];

export function Avatar({ name, size = "md" }: { name: string; size?: "md" | "lg" }) {
  const tone = AVATAR_TONES[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % AVATAR_TONES.length];
  return (
    <span
      className={`flex shrink-0 items-center justify-center rounded-full font-semibold ${tone} ${
        size === "lg" ? "h-12 w-12 text-base" : "h-9 w-9 text-xs"
      }`}
    >
      {initials(name)}
    </span>
  );
}

function ItemThumbs({ order }: { order: Order }) {
  const shown = order.items.slice(0, 3);
  return (
    <div className="flex -space-x-2">
      {shown.map((i) => (
        <span key={i.productId} className="relative h-8 w-8 overflow-hidden rounded-lg bg-slate-100 ring-2 ring-white">
          {i.image && <Image src={i.image} alt={i.name} fill sizes="32px" className="object-cover" />}
        </span>
      ))}
    </div>
  );
}

export function OrdersTable({ orders, now, compact }: { orders: Order[]; now: number; compact?: boolean }) {
  const router = useRouter();

  if (orders.length === 0) {
    return (
      <div className="flex flex-col items-center px-6 py-20 text-center">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100">
          <Inbox className="h-6 w-6 text-slate-400" />
        </div>
        <p className="mt-4 font-medium text-slate-900">No orders found</p>
        <p className="mt-1 text-sm text-slate-500">New storefront orders will appear here instantly.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-slate-100 text-left text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <th className="px-5 py-3">Order</th>
            <th className="px-5 py-3">Customer</th>
            {!compact && <th className="px-5 py-3">Items</th>}
            {!compact && <th className="px-5 py-3">City</th>}
            <th className="px-5 py-3 text-right">Amount</th>
            <th className="px-5 py-3">Status</th>
            <th className="px-5 py-3">Placed</th>
            <th className="w-8" />
          </tr>
        </thead>
        <tbody>
          {orders.map((o, i) => (
            <motion.tr
              key={o.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: Math.min(i, 12) * 0.03 }}
              onClick={() => router.push(`/dashboard/orders/${o.id}`)}
              className="group cursor-pointer border-b border-slate-100 transition-colors last:border-0 hover:bg-slate-50/80"
            >
              <td className="px-5 py-3.5">
                <Link href={`/dashboard/orders/${o.id}`} className="font-semibold text-slate-900 group-hover:text-brand-700">
                  {o.orderNumber}
                </Link>
                <p className="text-xs text-slate-400">COD</p>
              </td>
              <td className="px-5 py-3.5">
                <div className="flex items-center gap-3">
                  <Avatar name={o.customerName} />
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900">{o.customerName}</p>
                    <p className="text-xs text-slate-500 tabular-nums">{displayPhone(o.phone)}</p>
                  </div>
                </div>
              </td>
              {!compact && (
                <td className="px-5 py-3.5">
                  <ItemThumbs order={o} />
                </td>
              )}
              {!compact && <td className="px-5 py-3.5 text-slate-600">{o.city}</td>}
              <td className="px-5 py-3.5 text-right font-semibold text-slate-900 tabular-nums">{formatPKR(o.total)}</td>
              <td className="px-5 py-3.5">
                <div className="flex flex-col items-start gap-1">
                  <StatusBadge status={o.status} />
                  {o.held ? (
                    <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-inset ring-red-600/20">
                      On hold
                    </span>
                  ) : o.status === "pending" && o.nextCallAt ? (
                    <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-medium text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
                      {new Date(o.nextCallAt).getTime() <= now ? "Call due" : `Call ${o.callAttempts + 1} at ${formatTime(o.nextCallAt)}`}
                    </span>
                  ) : null}
                </div>
              </td>
              <td className="whitespace-nowrap px-5 py-3.5">
                <p className="text-slate-700">{timeAgo(o.createdAt, now)}</p>
                <p className="text-xs text-slate-400">{formatDateTime(o.createdAt)}</p>
              </td>
              <td className="pr-4">
                <ChevronRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-slate-500" />
              </td>
            </motion.tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
