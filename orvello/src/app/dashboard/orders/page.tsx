import Link from "next/link";
import { Search, X } from "lucide-react";
import { NewOrderToast } from "@/components/dashboard/new-order-toast";
import { OrdersTable } from "@/components/dashboard/orders-table";
import { Topbar } from "@/components/dashboard/topbar";
import { formatPKR } from "@/lib/format";
import { getOverview, listOrders } from "@/lib/api";
import { requestTime } from "@/lib/time";
import { isOrderStatus } from "@/lib/types";

export const metadata = { title: "Orders" };

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string }>;
}) {
  const { status = "", q = "" } = await searchParams;
  // "due" and "held" are work queues rather than statuses.
  const queue = status === "due" || status === "held" ? status : undefined;
  const filter = isOrderStatus(status) ? status : undefined;
  const [orders, { stats }, newest] = await Promise.all([
    listOrders({ status: filter, queue, q, limit: 200 }),
    getOverview(1),
    listOrders({ limit: 1 }),
  ]);
  const latest = newest[0];

  const tabs = [
    { key: "", label: "All orders", count: stats.total },
    { key: "pending", label: "Pending", count: stats.pending },
    { key: "confirmed", label: "Confirmed", count: stats.confirmed },
    { key: "cancelled", label: "Cancelled", count: stats.cancelled },
    { key: "due", label: "Calls due", count: stats.callsDue },
    { key: "held", label: "On hold", count: stats.held },
  ];
  const activeTab = queue ?? filter ?? "";

  const href = (s: string) => {
    const p = new URLSearchParams();
    if (s) p.set("status", s);
    if (q) p.set("q", q);
    const qs = p.toString();
    return qs ? `/dashboard/orders?${qs}` : "/dashboard/orders";
  };

  return (
    <>
      <Topbar title="Orders" subtitle="Every COD order from your storefront" />
      <NewOrderToast
        latest={
          latest
            ? {
                id: latest.id,
                orderNumber: latest.orderNumber,
                customerName: latest.customerName,
                city: latest.city,
                total: formatPKR(latest.total),
              }
            : null
        }
      />

      <main className="px-5 py-6 sm:px-8">
        <section className="rounded-2xl border border-slate-200/70 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-100 px-5 pt-4 lg:flex-row lg:items-end lg:justify-between">
            <nav className="-mb-px flex gap-1 overflow-x-auto">
              {tabs.map((t) => {
                const active = t.key === activeTab;
                return (
                  <Link
                    key={t.key}
                    href={href(t.key)}
                    className={`flex shrink-0 items-center gap-2 border-b-2 px-3 py-3 text-sm font-medium transition-colors ${
                      active ? "border-brand-600 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {t.label}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                        active ? "bg-brand-50 text-brand-800" : "bg-slate-100 text-slate-500"
                      }`}
                    >
                      {t.count}
                    </span>
                  </Link>
                );
              })}
            </nav>

            <form action="/dashboard/orders" className="pb-3">
              {activeTab && <input type="hidden" name="status" value={activeTab} />}
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm focus-within:border-brand-600 focus-within:ring-4 focus-within:ring-brand-100 lg:w-80">
                <Search className="h-4 w-4 text-slate-400" />
                <input
                  name="q"
                  defaultValue={q}
                  placeholder="Name, phone, city or order #"
                  className="w-full bg-transparent outline-none placeholder:text-slate-400"
                />
                {q && (
                  <Link href={activeTab ? `/dashboard/orders?status=${activeTab}` : "/dashboard/orders"} aria-label="Clear search">
                    <X className="h-4 w-4 text-slate-400 hover:text-slate-700" />
                  </Link>
                )}
              </label>
            </form>
          </div>

          {q && (
            <p className="px-5 pt-4 text-sm text-slate-500">
              {orders.length} result{orders.length === 1 ? "" : "s"} for <span className="font-medium text-slate-900">&ldquo;{q}&rdquo;</span>
            </p>
          )}

          <OrdersTable orders={orders} now={requestTime()} />
        </section>
      </main>
    </>
  );
}
