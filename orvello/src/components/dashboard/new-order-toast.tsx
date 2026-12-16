"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ShoppingBag, X } from "lucide-react";

export interface LatestOrder {
  id: number;
  orderNumber: string;
  customerName: string;
  city: string;
  total: string;
}

/** Pops a toast whenever a newer order shows up after a live refresh. */
export function NewOrderToast({ latest }: { latest: LatestOrder | null }) {
  const [seenId, setSeenId] = useState(latest?.id ?? 0);
  const show = latest !== null && latest.id > seenId;

  useEffect(() => {
    if (!show || !latest) return;
    const t = setTimeout(() => setSeenId(latest.id), 7000);
    return () => clearTimeout(t);
  }, [show, latest]);

  return (
    <div className="pointer-events-none fixed right-5 top-20 z-50">
      <AnimatePresence>
        {show && latest && (
          <motion.div
            key={latest.id}
            initial={{ opacity: 0, x: 60, scale: 0.95 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 60, scale: 0.95 }}
            transition={{ type: "spring", stiffness: 380, damping: 30 }}
            className="pointer-events-auto flex w-80 items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl shadow-slate-900/10"
          >
            <span className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50">
              <ShoppingBag className="h-5 w-5 text-brand-700" />
              <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-brand-500 ring-2 ring-white" />
            </span>
            <Link href={`/dashboard/orders/${latest.id}`} className="min-w-0 flex-1" onClick={() => setSeenId(latest.id)}>
              <p className="text-sm font-semibold text-slate-900">New order {latest.orderNumber}</p>
              <p className="truncate text-xs text-slate-500">
                {latest.customerName} · {latest.city} · {latest.total}
              </p>
              <p className="mt-1 text-xs font-medium text-brand-700">Queued for confirmation →</p>
            </Link>
            <button onClick={() => setSeenId(latest.id)} className="text-slate-400 hover:text-slate-700" aria-label="Dismiss">
              <X className="h-4 w-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
