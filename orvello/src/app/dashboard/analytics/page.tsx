import Link from "next/link";
import { OrdersByStatusChart, type OrdersPoint, PeakHoursChart, STATUS_COLOR } from "@/components/dashboard/analytics-charts";
import { OrdersChart } from "@/components/dashboard/orders-chart";
import { Topbar } from "@/components/dashboard/topbar";
import { formatDuration, formatPKR } from "@/lib/format";
import { getAnalytics } from "@/lib/api";
import { OUTCOME_KEYS, OUTCOME_STYLE } from "@/lib/call-outcomes";
import type { Analytics } from "@/lib/types";

export const metadata = { title: "Analytics" };

const RANGES = [7, 30, 90] as const;
type Range = (typeof RANGES)[number];

const day = (iso: string, opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-PK", { timeZone: "UTC", ...opts }).format(new Date(`${iso}T00:00:00Z`));

/** Daily points for 7/30 days; weekly for 90 days so the bars stay readable. */
function ordersSeries(daily: Analytics["daily"], weekly: boolean): OrdersPoint[] {
  const points = daily.map((d) => ({
    label: day(d.date, { day: "numeric", month: "short" }),
    range: day(d.date, { weekday: "short", day: "numeric", month: "short" }),
    confirmed: d.confirmed,
    cancelled: d.cancelled,
    pending: d.orders - d.confirmed - d.cancelled,
    date: d.date,
  }));
  if (!weekly) return points;
  const weeks: OrdersPoint[] = [];
  for (let i = 0; i < points.length; i += 7) {
    const chunk = points.slice(i, i + 7);
    const first = chunk[0]!;
    const last = chunk[chunk.length - 1]!;
    weeks.push({
      label: first.label,
      range: `${first.label} – ${last.label}`,
      confirmed: chunk.reduce((n, p) => n + p.confirmed, 0),
      cancelled: chunk.reduce((n, p) => n + p.cancelled, 0),
      pending: chunk.reduce((n, p) => n + p.pending, 0),
    });
  }
  return weeks;
}

const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? "am" : "pm"}`;

function Tile({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="rounded-2xl border border-slate-200/70 bg-white p-4 shadow-sm">
      <p className="text-sm text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900 tabular-nums">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </div>
  );
}

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ days?: string }> }) {
  const requested = Number((await searchParams).days);
  const days: Range = (RANGES as readonly number[]).includes(requested) ? (requested as Range) : 30;
  const a = await getAnalytics(days);
  const o = a.orders;
  const c = a.calls;
  const s = a.savings;
  const series = ordersSeries(a.daily, days === 90);
  const perDay = a.daily.map((d) => ({
    date: d.date,
    // "Nov 22", as on the overview chart
    label: new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" }).format(
      new Date(`${d.date}T00:00:00Z`),
    ),
    orders: d.orders,
    confirmed: d.confirmed,
  }));
  const hours = c.byHour.map((h) => ({ ...h, label: hourLabel(h.hour) }));
  const busiest = [...hours].filter((h) => h.decided > 0).sort((x, y) => y.decided - x.decided || y.calls - x.calls)[0];
  const outcomeTotal = Object.values(c.outcomes).reduce((n, v) => n + v, 0);

  return (
    <>
      <Topbar title="Analytics" subtitle="How your orders and AI calls are doing" />
      <main className="space-y-6 px-5 py-6 sm:px-8">
        <nav className="inline-flex rounded-xl border border-slate-200 bg-white p-1 shadow-sm" aria-label="Date range">
          {RANGES.map((r) => (
            <Link
              key={r}
              href={`/dashboard/analytics?days=${r}`}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-medium ${
                r === days ? "bg-slate-900 text-white" : "text-slate-600 hover:text-slate-900"
              }`}
              aria-current={r === days ? "page" : undefined}
            >
              Last {r} days
            </Link>
          ))}
        </nav>

        <div className="grid gap-6 xl:grid-cols-[340px_1fr]">
          <section className="relative overflow-hidden rounded-2xl bg-[#0b1411] p-6 text-white shadow-sm">
            <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-brand-600/30 blur-3xl" />
            <p className="relative text-sm text-white/60">Confirmation rate</p>
            <p className="relative mt-1 text-6xl font-semibold tracking-tight tabular-nums">
              {o.confirmationRate === null ? "—" : `${o.confirmationRate}%`}
            </p>
            {o.confirmationRate !== null ? (
              <>
                <p className="relative mt-3 text-lg" dir="rtl" lang="ur">
                  آپ کے {o.confirmationRate}٪ آرڈرز کنفرم ہو رہے ہیں
                </p>
                <p className="relative mt-1 text-sm text-white/55">
                  {o.confirmed} confirmed of {o.confirmed + o.cancelled} decided orders in the last {days} days
                </p>
              </>
            ) : (
              <p className="relative mt-3 text-sm text-white/55">No orders were confirmed or cancelled in this period yet.</p>
            )}
            <dl className="relative mt-6 grid grid-cols-2 gap-3 border-t border-white/10 pt-5 text-sm">
              <div>
                <dt className="text-white/50">Orders</dt>
                <dd className="text-lg font-semibold tabular-nums">{o.total}</dd>
              </div>
              <div>
                <dt className="text-white/50">Confirmed value</dt>
                <dd className="text-lg font-semibold tabular-nums">{formatPKR(o.confirmedValue)}</dd>
              </div>
            </dl>
          </section>

          <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <div className="mb-4">
              <h2 className="font-semibold text-slate-900">Orders by status</h2>
              <p className="text-sm text-slate-500">
                {days === 90 ? "Per week" : "Per day"} · {o.confirmed} confirmed · {o.cancelled} cancelled · {o.pending} pending
              </p>
            </div>
            <OrdersByStatusChart data={series} />
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer text-xs font-medium text-slate-500 hover:text-slate-800">View as table</summary>
              <div className="mt-2 max-h-64 overflow-y-auto">
                <table className="w-full text-xs tabular-nums">
                  <thead className="text-left text-slate-400">
                    <tr>
                      <th className="py-1">{days === 90 ? "Week" : "Day"}</th>
                      <th className="py-1 text-right">Confirmed</th>
                      <th className="py-1 text-right">Cancelled</th>
                      <th className="py-1 text-right">Pending</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-slate-700">
                    {series.map((p) => (
                      <tr key={p.range}>
                        <td className="py-1">{p.range}</td>
                        <td className="py-1 text-right">{p.confirmed}</td>
                        <td className="py-1 text-right">{p.cancelled}</td>
                        <td className="py-1 text-right">{p.pending}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </section>
        </div>

        <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
          <h2 className="font-semibold text-slate-900">Orders per day</h2>
          <p className="text-sm text-slate-500">
            Last {days} days · {o.total} orders
          </p>
          {/* The chart fills its parent's height on wide screens, so the parent needs a fixed one. */}
          <div className="mt-4 h-72">
            <OrdersChart data={perDay} />
          </div>
        </section>

        <section>
          <h2 className="font-semibold text-slate-900">What confirming by phone saved you</h2>
          <p className="mb-3 text-sm text-slate-500">
            An order cancelled on the call is a parcel you never shipped and never paid to get back.
          </p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Tile
              label="Return shipping avoided"
              value={formatPKR(s.returnShippingSaved)}
              hint={`Estimate: ${s.cancelledBeforeShipping} parcels × ${formatPKR(s.returnCostPerParcel)} each`}
            />
            <Tile
              label="Cancelled before shipping"
              value={String(s.cancelledBeforeShipping)}
              hint={`${formatPKR(s.cancelledValue)} of stock that stayed on your shelf`}
            />
            <Tile
              label="Risky orders held"
              value={String(s.ordersHeld)}
              hint="From blocked customers and repeat cancellers"
            />
            <Tile
              label="Time on the phone"
              value={`${s.callMinutes} min`}
              hint="Calls the agent made so your team didn't"
            />
          </div>
        </section>

        <section>
          <h2 className="mb-3 font-semibold text-slate-900">AI agent performance</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Tile label="AI calls" value={String(c.total)} hint={`${c.ordersCalled} orders called`} />
            <Tile
              label="Average call"
              value={c.avgDuration === null ? "—" : formatDuration(c.avgDuration)}
              hint="From greeting to goodbye"
            />
            <Tile
              label="First-call resolution"
              value={c.firstCallResolution === null ? "—" : `${c.firstCallResolution}%`}
              hint="Orders confirmed or cancelled on the first call"
            />
            <Tile
              label="Calls per decision"
              value={c.avgAttemptsToDecide === null ? "—" : String(c.avgAttemptsToDecide)}
              hint={`${c.decided} of ${c.total} calls reached a decision`}
            />
          </div>
        </section>

        <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
          <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">Calls by hour of day</h2>
            <p className="mb-4 text-sm text-slate-500">
              {busiest
                ? `Most decisions happen around ${busiest.label} (Pakistan time). Hover a bar for its decision rate.`
                : "Pakistan time. Make a few calls to see when customers decide."}
            </p>
            <PeakHoursChart data={hours} />
          </section>

          <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <h2 className="font-semibold text-slate-900">Call outcomes</h2>
            <p className="mb-4 text-sm text-slate-500">{c.total} calls in the last {days} days</p>
            <ul className="space-y-3">
              {OUTCOME_KEYS.map((k) => {
                const n = c.outcomes[k] ?? 0;
                const color = k === "confirmed" ? STATUS_COLOR.confirmed : k === "cancelled" ? STATUS_COLOR.cancelled : "#94a3b8";
                return (
                  <li key={k} className="text-sm">
                    <div className="flex justify-between">
                      <span className="text-slate-600">{OUTCOME_STYLE[k].label}</span>
                      <span className="font-medium text-slate-900 tabular-nums">
                        {n}
                        {outcomeTotal > 0 && <span className="ml-1 text-xs font-normal text-slate-400">{Math.round((n / outcomeTotal) * 100)}%</span>}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 rounded-full bg-slate-100">
                      <div className="h-full rounded-full" style={{ width: outcomeTotal ? `${(n / outcomeTotal) * 100}%` : 0, background: color }} />
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>
      </main>
    </>
  );
}
