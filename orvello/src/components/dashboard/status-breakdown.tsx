"use client";

import { motion } from "motion/react";
import type { OrderStatus } from "@/lib/types";
import { STATUS_META } from "./status-badge";

export function StatusBreakdown({ counts }: { counts: Record<OrderStatus, number> }) {
  const order: OrderStatus[] = ["confirmed", "pending", "cancelled"];
  const total = order.reduce((n, s) => n + counts[s], 0);

  return (
    <div>
      <div className="flex h-3 gap-0.5 overflow-hidden rounded-full bg-slate-100" role="img" aria-label="Order status breakdown">
        {total > 0 &&
          order.map((s, i) =>
            counts[s] > 0 ? (
              <motion.div
                key={s}
                className={`h-full first:rounded-l-full last:rounded-r-full ${STATUS_META[s].dot}`}
                initial={{ width: 0 }}
                animate={{ width: `${(counts[s] / total) * 100}%` }}
                transition={{ duration: 0.9, delay: 0.15 + i * 0.1, ease: [0.22, 1, 0.36, 1] }}
                title={`${STATUS_META[s].label}: ${counts[s]}`}
              />
            ) : null,
          )}
      </div>

      <ul className="mt-5 space-y-3">
        {order.map((s) => {
          const meta = STATUS_META[s];
          const Icon = meta.icon;
          const pct = total ? Math.round((counts[s] / total) * 100) : 0;
          return (
            <li key={s} className="flex items-center gap-3 text-sm">
              <span className={`h-2.5 w-2.5 rounded-full ${meta.dot}`} />
              <Icon className="h-4 w-4 text-slate-400" />
              <span className="flex-1 text-slate-600">{meta.label}</span>
              <span className="font-semibold text-slate-900 tabular-nums">{counts[s]}</span>
              <span className="w-10 text-right text-xs text-slate-500 tabular-nums">{pct}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
