import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, Phone, ShieldAlert, ShieldCheck } from "lucide-react";
import { blockCustomerAction, unblockCustomerAction } from "@/app/dashboard/actions";
import { OutcomeBadge } from "@/components/dashboard/call-history";
import { Avatar } from "@/components/dashboard/orders-table";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { Topbar } from "@/components/dashboard/topbar";
import { displayPhone, formatDateTime, formatDuration, formatPKR, timeAgo } from "@/lib/format";
import { getCustomer } from "@/lib/api";
import { requestTime } from "@/lib/time";

export async function generateMetadata({ params }: { params: Promise<{ phone: string }> }) {
  const customer = await getCustomer((await params).phone);
  return { title: customer ? customer.name : "Customer not found" };
}

function Stat({ label, value, tone = "text-slate-900" }: { label: string; value: string | number; tone?: string }) {
  return (
    <div className="rounded-xl border border-slate-200/70 bg-white px-4 py-3">
      <p className="text-xs text-slate-500">{label}</p>
      <p className={`mt-0.5 text-xl font-semibold tabular-nums ${tone}`}>{value}</p>
    </div>
  );
}

export default async function CustomerPage({ params }: { params: Promise<{ phone: string }> }) {
  const key = (await params).phone;
  const customer = await getCustomer(key);
  if (!customer) notFound();
  const s = customer.summary;
  const decided = s.confirmed + s.cancelled;
  const now = requestTime();

  return (
    <>
      <Topbar title={customer.name} subtitle={`Customer since ${formatDateTime(customer.firstOrderAt)}`} />
      <main className="space-y-6 px-5 py-6 sm:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard/customers"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm hover:text-slate-900"
              aria-label="Back to customers"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <Avatar name={customer.name} size="lg" />
            <div>
              <h2 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
                {customer.name}
                {s.blocked ? (
                  <span className="rounded-full bg-red-600 px-2 py-0.5 text-xs font-semibold text-white">Blocked</span>
                ) : s.risky ? (
                  <span className="rounded-full bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700 ring-1 ring-red-600/20">Flagged</span>
                ) : s.orders > 1 ? (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700">Repeat customer</span>
                ) : null}
              </h2>
              <p className="flex flex-wrap items-center gap-x-4 text-sm text-slate-500">
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <Phone className="h-3.5 w-3.5" /> {displayPhone(customer.phone)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5" /> {customer.city}
                </span>
              </p>
            </div>
          </div>

          {s.blocked ? (
            <form action={unblockCustomerAction}>
              <input type="hidden" name="phone" value={key} />
              <button className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50">
                <ShieldCheck className="h-4 w-4" /> Unblock
              </button>
            </form>
          ) : (
            <form action={blockCustomerAction} className="flex gap-2">
              <input type="hidden" name="phone" value={key} />
              <input
                name="reason"
                placeholder="Reason (e.g. fake orders)"
                maxLength={200}
                className="w-56 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-red-400 focus:ring-4 focus:ring-red-100"
              />
              <button className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-red-700">
                <ShieldAlert className="h-4 w-4" /> Block
              </button>
            </form>
          )}
        </div>

        {(s.blocked || s.risky) && (
          <p className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
            {s.blocked
              ? `Blocked${s.blockReason ? `: ${s.blockReason}` : ""}. New orders from this number go on hold and the AI won't call them.`
              : `${s.failed} of this customer's orders failed (cancelled, wrong number or 3 calls without a decision), so new orders go on hold until you release them.`}
          </p>
        )}

        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          <Stat label="Orders" value={s.orders} />
          <Stat label="Confirmed" value={s.confirmed} tone="text-emerald-700" />
          <Stat label="Cancelled" value={s.cancelled} tone={s.cancelled ? "text-red-700" : undefined} />
          <Stat label="Confirmation rate" value={decided ? `${Math.round((s.confirmed / decided) * 100)}%` : "—"} />
          <Stat label="Confirmed value" value={formatPKR(s.confirmedValue)} />
        </div>

        <div className="grid gap-6 xl:grid-cols-[1fr_420px]">
          <section className="rounded-2xl border border-slate-200/70 bg-white shadow-sm">
            <h3 className="border-b border-slate-100 px-5 py-4 font-semibold">Orders</h3>
            <ul className="divide-y divide-slate-100">
              {customer.orders.map((o) => (
                <li key={o.id}>
                  <Link href={`/dashboard/orders/${o.id}`} className="flex items-center gap-4 px-5 py-3.5 text-sm hover:bg-slate-50">
                    <span className="w-24 font-medium text-slate-900">{o.orderNumber}</span>
                    <span className="flex flex-1 flex-wrap items-center gap-1.5">
                      <StatusBadge status={o.status} />
                      {o.held && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">On hold</span>}
                    </span>
                    <span className="hidden text-slate-500 sm:block">
                      {o.items} item{o.items > 1 ? "s" : ""} · {o.callAttempts} call{o.callAttempts === 1 ? "" : "s"}
                    </span>
                    <span className="w-24 text-right font-semibold tabular-nums">{formatPKR(o.total)}</span>
                    <span className="hidden w-24 text-right text-slate-500 md:block">{timeAgo(o.createdAt, now)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border border-slate-200/70 bg-white shadow-sm">
            <h3 className="border-b border-slate-100 px-5 py-4 font-semibold">AI calls</h3>
            {customer.calls.length === 0 ? (
              <p className="px-5 py-6 text-sm text-slate-500">No calls yet.</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {customer.calls.map((c) => (
                  <li key={c.id} className="px-5 py-3.5">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <Link href={`/dashboard/orders/${c.orderId}`} className="font-medium text-slate-900 hover:text-brand-700">
                        {c.orderNumber}
                      </Link>
                      <OutcomeBadge outcome={c.outcome} />
                      <span className="text-xs text-slate-500 tabular-nums">
                        {formatDateTime(c.startedAt)} · {formatDuration(c.duration)}
                      </span>
                    </div>
                    {c.hasRecording && (
                      <audio controls preload="none" src={`/dashboard/recordings/${c.id}`} className="mt-2 h-9 w-full" />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </>
  );
}
