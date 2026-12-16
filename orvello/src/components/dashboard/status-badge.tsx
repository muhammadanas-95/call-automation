import { CircleCheck, CircleX, Clock } from "lucide-react";
import type { OrderStatus } from "@/lib/types";

export const STATUS_META: Record<
  OrderStatus,
  { label: string; short: string; cls: string; dot: string; icon: typeof Clock }
> = {
  pending: {
    label: "Pending confirmation",
    short: "Pending",
    cls: "bg-amber-50 text-amber-800 ring-amber-600/20",
    dot: "bg-amber-500",
    icon: Clock,
  },
  confirmed: {
    label: "Confirmed",
    short: "Confirmed",
    cls: "bg-emerald-50 text-emerald-800 ring-emerald-600/20",
    dot: "bg-emerald-600",
    icon: CircleCheck,
  },
  cancelled: {
    label: "Cancelled",
    short: "Cancelled",
    cls: "bg-red-50 text-red-700 ring-red-600/20",
    dot: "bg-red-500",
    icon: CircleX,
  },
};

export function StatusBadge({ status, long }: { status: OrderStatus; long?: boolean }) {
  const s = STATUS_META[status];
  const Icon = s.icon;
  return (
    <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${s.cls}`}>
      <Icon className="h-3.5 w-3.5" />
      {long ? s.label : s.short}
    </span>
  );
}
