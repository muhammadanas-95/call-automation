import Link from "next/link";
import { ArrowRight, Banknote, CircleCheck, Clock, ShoppingBag } from "lucide-react";
import { KpiCard } from "@/components/dashboard/kpi-card";
import { NewOrderToast } from "@/components/dashboard/new-order-toast";
import { OrdersTable } from "@/components/dashboard/orders-table";
import { StatusBreakdown } from "@/components/dashboard/status-breakdown";
import { Topbar } from "@/components/dashboard/topbar";
import { formatPKR, formatPKRCompact } from "@/lib/format";
import { getOverview, listOrders } from "@/lib/api";
import { requestTime } from "@/lib/time";

export const metadata = { title: "Overview" };

export default async function OverviewPage() {
  const [{ stats, daily, cities }, recent] = await Promise.all([getOverview(14), listOrders({ limit: 6 })]);
  const now = requestTime();
  const confirmRate = stats.confirmationRate;
  const last14 = daily.reduce((n, d) => n + d.orders, 0);
  const topCity = cities[0]?.orders ?? 1;
  const latest = recent[0];

  return (
    <>
      <Topbar title="Overview" subtitle="Your store's order confirmation at a glance" />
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

      <main className="space-y-6 px-5 py-6 sm:px-8">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <KpiCard
            index={0}
            label="Total orders"
            value={stats.total}
            hint={`${stats.today} today · ${last14} in the last 14 days`}
            icon={<ShoppingBag className="h-4 w-4" />}
          />
          <KpiCard
            index={1}
            label="Awaiting confirmation"
            value={stats.pending}
            hint={`${formatPKRCompact(stats.pendingValue)} in pending COD value`}
            tone="amber"
            icon={<Clock className="h-4 w-4" />}
          />
          <KpiCard
            index={2}
            label="Confirmation rate"
            value={confirmRate}
            format="percent"
            hint={`${stats.confirmed} confirmed · ${stats.cancelled} cancelled`}
            tone="brand"
            icon={<CircleCheck className="h-4 w-4" />}
          />
          <KpiCard
            index={3}
            label="Confirmed revenue"
            value={stats.confirmedValue}
            format="currency"
            hint={`Avg. order ${formatPKR(stats.avgOrderValue)}`}
            tone="indigo"
            icon={<Banknote className="h-4 w-4" />}
          />
        </div>

        <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
          <section className="rounded-2xl border border-slate-200/70 bg-white shadow-sm">
            <div className="flex items-center justify-between px-5 pt-5">
              <div>
                <h2 className="font-semibold text-slate-900">Recent orders</h2>
                <p className="text-sm text-slate-500">Latest orders from your storefront</p>
              </div>
              <Link href="/dashboard/orders" className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-800">
                View all <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
            <div className="mt-3">
              <OrdersTable orders={recent} now={now} compact />
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">Confirmation status</h2>
            <p className="mb-5 text-sm text-slate-500">All {stats.total} orders</p>
            <StatusBreakdown counts={{ pending: stats.pending, confirmed: stats.confirmed, cancelled: stats.cancelled }} />

            <h3 className="mb-3 mt-7 text-sm font-semibold text-slate-900">Top cities</h3>
            <ul className="space-y-2.5">
              {cities.map((c) => (
                <li key={c.city} className="text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-600">{c.city}</span>
                    <span className="font-medium text-slate-900 tabular-nums">{c.orders}</span>
                  </div>
                  <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-brand-600" style={{ width: `${(c.orders / topCity) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>
    </>
  );
}
