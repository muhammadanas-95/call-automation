import Link from "next/link";
import { ChevronRight, Search, ShieldAlert, X } from "lucide-react";
import { Avatar } from "@/components/dashboard/orders-table";
import { Topbar } from "@/components/dashboard/topbar";
import { displayPhone, formatPKR, phoneKey, timeAgo } from "@/lib/format";
import { listCustomers } from "@/lib/api";
import { requestTime } from "@/lib/time";

export const metadata = { title: "Customers" };

const TABS = [
  { key: "", label: "All customers" },
  { key: "repeat", label: "Repeat" },
  { key: "flagged", label: "Flagged & blocked" },
] as const;

export default async function CustomersPage({ searchParams }: { searchParams: Promise<{ filter?: string; q?: string }> }) {
  const { filter: raw = "", q = "" } = await searchParams;
  const filter = raw === "repeat" || raw === "flagged" ? raw : undefined;
  const customers = await listCustomers({ q, filter });
  const now = requestTime();

  const href = (key: string) => {
    const p = new URLSearchParams();
    if (key) p.set("filter", key);
    if (q) p.set("q", q);
    const qs = p.toString();
    return qs ? `/dashboard/customers?${qs}` : "/dashboard/customers";
  };

  return (
    <>
      <Topbar title="Customers" subtitle="Everyone who has ordered, with their confirmation record" />
      <main className="px-5 py-6 sm:px-8">
        <section className="rounded-2xl border border-slate-200/70 bg-white shadow-sm">
          <div className="flex flex-col gap-4 border-b border-slate-100 px-5 pt-4 lg:flex-row lg:items-end lg:justify-between">
            <nav className="-mb-px flex gap-1 overflow-x-auto">
              {TABS.map((t) => {
                const active = t.key === (filter ?? "");
                return (
                  <Link
                    key={t.key}
                    href={href(t.key)}
                    className={`shrink-0 border-b-2 px-3 py-3 text-sm font-medium transition-colors ${
                      active ? "border-brand-600 text-slate-900" : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                  >
                    {t.label}
                  </Link>
                );
              })}
            </nav>
            <form action="/dashboard/customers" className="pb-3">
              {filter && <input type="hidden" name="filter" value={filter} />}
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm focus-within:border-brand-600 focus-within:ring-4 focus-within:ring-brand-100 lg:w-80">
                <Search className="h-4 w-4 text-slate-400" />
                <input name="q" defaultValue={q} placeholder="Name, phone or city" className="w-full bg-transparent outline-none placeholder:text-slate-400" />
                {q && (
                  <Link href={filter ? `/dashboard/customers?filter=${filter}` : "/dashboard/customers"} aria-label="Clear search">
                    <X className="h-4 w-4 text-slate-400 hover:text-slate-700" />
                  </Link>
                )}
              </label>
            </form>
          </div>

          {customers.length === 0 ? (
            <p className="px-5 py-12 text-center text-sm text-slate-500">
              {filter === "flagged" ? "No flagged or blocked customers." : "No customers found."}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-left text-xs font-medium uppercase tracking-wider text-slate-400">
                    <th className="px-5 py-3">Customer</th>
                    <th className="px-5 py-3">City</th>
                    <th className="px-5 py-3 text-right">Orders</th>
                    <th className="px-5 py-3">Record</th>
                    <th className="px-5 py-3 text-right">Confirmed value</th>
                    <th className="px-5 py-3">Last order</th>
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customers.map((c) => {
                    const decided = c.confirmed + c.cancelled;
                    return (
                      <tr key={c.phone} className="group relative hover:bg-slate-50/80">
                        <td className="px-5 py-3.5">
                          <Link href={`/dashboard/customers/${phoneKey(c.phone)}`} className="flex items-center gap-3 after:absolute after:inset-0">
                            <Avatar name={c.name} />
                            <span>
                              <span className="flex items-center gap-1.5 font-medium text-slate-900">
                                {c.name}
                                {(c.blocked || c.risky) && (
                                  <span className="inline-flex items-center gap-0.5 rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700">
                                    <ShieldAlert className="h-3 w-3" /> {c.blocked ? "Blocked" : "Flagged"}
                                  </span>
                                )}
                              </span>
                              <span className="block text-xs text-slate-500 tabular-nums">{displayPhone(c.phone)}</span>
                            </span>
                          </Link>
                        </td>
                        <td className="px-5 py-3.5 text-slate-600">{c.city}</td>
                        <td className="px-5 py-3.5 text-right font-semibold tabular-nums">{c.orders}</td>
                        <td className="px-5 py-3.5">
                          <span className="text-xs text-slate-600 tabular-nums">
                            {c.confirmed} confirmed · {c.cancelled} cancelled
                            {c.failed > 0 && <span className="text-amber-700"> · {c.failed} failed</span>}
                          </span>
                          {decided > 0 && (
                            <span className="mt-1 block h-1.5 w-28 overflow-hidden rounded-full bg-red-100" aria-hidden>
                              <span className="block h-full bg-emerald-500" style={{ width: `${(c.confirmed / decided) * 100}%` }} />
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right tabular-nums">{formatPKR(c.confirmedValue)}</td>
                        <td className="whitespace-nowrap px-5 py-3.5 text-slate-600">{c.lastOrderAt ? timeAgo(c.lastOrderAt, now) : "—"}</td>
                        <td className="pr-4">
                          <ChevronRight className="h-4 w-4 text-slate-300 group-hover:text-slate-500" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
        <p className="mt-3 text-xs text-slate-400">
          A customer is flagged after 3 failed orders (cancelled, wrong number, or 3 calls without a decision). New orders
          from flagged or blocked customers go on hold until you release them.
        </p>
      </main>
    </>
  );
}
