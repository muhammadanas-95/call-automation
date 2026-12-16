import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Banknote,
  BellRing,
  CalendarClock,
  CircleCheck,
  CircleX,
  Clock,
  ListChecks,
  MapPin,
  Phone,
  MapPinned,
  MessageCircle,
  MessageCircleReply,
  PhoneCall,
  PhoneOff,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  Smartphone,
  StickyNote,
  TimerOff,
} from "lucide-react";
import { releaseHold } from "@/app/dashboard/actions";
import { CallHistory } from "@/components/dashboard/call-history";
import { WhatsAppChat } from "@/components/dashboard/whatsapp-chat";
import { AiCallPanel } from "@/components/dashboard/ai-call/ai-call-panel";
import { StatusActions } from "@/components/dashboard/status-actions";
import { StatusBadge } from "@/components/dashboard/status-badge";
import { Topbar } from "@/components/dashboard/topbar";
import { Avatar } from "@/components/dashboard/orders-table";
import { displayPhone, formatDateTime, formatPKR, phoneKey, timeAgo } from "@/lib/format";
import { getOrder, getOrderDetail } from "@/lib/api";
import { MAX_CALL_ATTEMPTS } from "@/lib/calls";
import { requestTime } from "@/lib/time";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await getOrder(Number(id));
  return { title: order ? `Order ${order.orderNumber}` : "Order not found" };
}

function eventIcon(type: string) {
  if (type === "created") return { icon: ShoppingBag, cls: "bg-slate-900 text-white" };
  if (type === "queued") return { icon: ListChecks, cls: "bg-slate-100 text-slate-600" };
  if (type === "status:confirmed") return { icon: CircleCheck, cls: "bg-emerald-100 text-emerald-700" };
  if (type === "status:cancelled") return { icon: CircleX, cls: "bg-red-100 text-red-600" };
  if (type === "call:started") return { icon: PhoneCall, cls: "bg-indigo-100 text-indigo-700" };
  if (type === "call:ended") return { icon: PhoneOff, cls: "bg-indigo-100 text-indigo-700" };
  if (type === "address:updated") return { icon: MapPinned, cls: "bg-sky-100 text-sky-700" };
  if (type === "contact:updated") return { icon: Smartphone, cls: "bg-violet-100 text-violet-700" };
  if (type === "call:scheduled") return { icon: CalendarClock, cls: "bg-indigo-50 text-indigo-600" };
  if (type === "call:exhausted") return { icon: TimerOff, cls: "bg-amber-100 text-amber-700" };
  if (type === "held") return { icon: ShieldAlert, cls: "bg-red-100 text-red-700" };
  if (type === "released") return { icon: ShieldCheck, cls: "bg-emerald-100 text-emerald-700" };
  if (type === "whatsapp:sent") return { icon: MessageCircle, cls: "bg-emerald-100 text-emerald-700" };
  if (type === "whatsapp:reply") return { icon: MessageCircleReply, cls: "bg-emerald-100 text-emerald-700" };
  if (type === "whatsapp:reminder") return { icon: BellRing, cls: "bg-amber-100 text-amber-700" };
  return { icon: Clock, cls: "bg-amber-100 text-amber-700" };
}

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const detail = await getOrderDetail(Number(id));
  if (!detail) notFound();
  const { order, customer } = detail;
  const events = order.events ?? [];
  const calls = order.calls ?? [];
  const now = requestTime();
  const units = order.items.reduce((n, i) => n + i.quantity, 0);

  return (
    <>
      <Topbar title={`Order ${order.orderNumber}`} subtitle={`Placed ${timeAgo(order.createdAt, now)} · ${formatDateTime(order.createdAt)}`} />

      <main className="px-5 py-6 sm:px-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <Link
              href="/dashboard/orders"
              className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 shadow-sm hover:text-slate-900"
              aria-label="Back to orders"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <h2 className="text-2xl font-semibold tracking-tight">{order.orderNumber}</h2>
            <StatusBadge status={order.status} long />
          </div>
          <StatusActions id={order.id} status={order.status} />
        </div>

        {order.held && (
          <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center">
            <ShieldAlert className="h-5 w-5 shrink-0 text-red-600" />
            <div className="flex-1">
              <p className="font-semibold text-red-900">On hold — the AI won&apos;t call this customer</p>
              <p className="text-sm text-red-800/80">{order.holdReason}</p>
            </div>
            <form action={releaseHold}>
              <input type="hidden" name="id" value={order.id} />
              <button className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-red-700 shadow-sm ring-1 ring-red-200 hover:bg-red-100">
                Release hold
              </button>
            </form>
          </div>
        )}

        {!order.held && order.status === "pending" && order.callAttempts > 0 && (
          <div className="mt-5 flex items-center gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/60 p-4 text-sm">
            <CalendarClock className="h-5 w-5 shrink-0 text-indigo-600" />
            <p className="text-indigo-950">
              {order.nextCallAt ? (
                new Date(order.nextCallAt).getTime() <= now ? (
                  <>
                    <span className="font-semibold">Call due now</span> — attempt {order.callAttempts + 1} of {MAX_CALL_ATTEMPTS}.
                  </>
                ) : (
                  <>
                    <span className="font-semibold">Next call {formatDateTime(order.nextCallAt)}</span> — attempt{" "}
                    {order.callAttempts + 1} of {MAX_CALL_ATTEMPTS}. The last call ended without a decision.
                  </>
                )
              ) : (
                <>
                  <span className="font-semibold">No decision after {order.callAttempts} calls.</span> Follow up with the
                  customer yourself, or confirm/cancel the order above.
                </>
              )}
            </p>
          </div>
        )}

        <div className="mt-6 grid gap-6 xl:grid-cols-[1fr_380px]">
          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200/70 bg-white shadow-sm">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <h3 className="font-semibold">Items</h3>
                <span className="text-sm text-slate-500">{units} item{units > 1 ? "s" : ""}</span>
              </div>
              <ul className="divide-y divide-slate-100">
                {order.items.map((i) => {
                  return (
                    <li key={i.productId} className="flex items-center gap-4 px-5 py-4">
                      <span className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-slate-100">
                        {i.image && <Image src={i.image} alt={i.name} fill sizes="56px" className="object-cover" />}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="font-medium text-slate-900">{i.name}</p>
                        <p className="text-sm text-slate-500 tabular-nums">
                          {formatPKR(i.price)} × {i.quantity}
                        </p>
                      </div>
                      <p className="font-semibold tabular-nums">{formatPKR(i.price * i.quantity)}</p>
                    </li>
                  );
                })}
              </ul>
              <div className="space-y-2 border-t border-slate-100 bg-slate-50/60 px-5 py-4 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span className="tabular-nums">{formatPKR(order.subtotal)}</span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Delivery</span>
                  <span className="tabular-nums">{order.shipping ? formatPKR(order.shipping) : "Free"}</span>
                </div>
                <div className="flex items-center justify-between pt-1 text-base font-semibold">
                  <span className="flex items-center gap-2">
                    <Banknote className="h-4 w-4 text-slate-400" /> Collect on delivery
                  </span>
                  <span className="tabular-nums">{formatPKR(order.total)}</span>
                </div>
              </div>
            </section>

            <WhatsAppChat messages={order.whatsapp ?? []} />

            <CallHistory calls={calls} />

            <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
              <h3 className="mb-5 font-semibold">Activity</h3>
              <ol className="relative space-y-5">
                <span className="absolute bottom-4 left-[15px] top-4 w-px bg-slate-200" />
                {events.map((e) => {
                  const { icon: Icon, cls } = eventIcon(e.type);
                  return (
                    <li key={e.id} className="relative flex gap-4">
                      <span className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-white ${cls}`}>
                        <Icon className="h-3.5 w-3.5" />
                      </span>
                      <div className="pt-1">
                        <p className="text-sm text-slate-800">{e.message}</p>
                        <p className="text-xs text-slate-400">
                          {formatDateTime(e.createdAt)} · {timeAgo(e.createdAt, now)}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          </div>

          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm">
              <h3 className="mb-4 font-semibold">Customer</h3>
              <div className="flex items-center gap-3">
                <Avatar name={order.customerName} size="lg" />
                <div>
                  <p className="font-semibold text-slate-900">{order.customerName}</p>
                  <p className="text-sm text-slate-500">
                    {customer.orders === 0
                      ? "First order"
                      : `Returning · ${customer.orders} earlier order${customer.orders > 1 ? "s" : ""}`}
                  </p>
                </div>
              </div>
              {customer.orders > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5 text-xs">
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                    {customer.confirmed} confirmed
                  </span>
                  {customer.cancelled > 0 && (
                    <span className="rounded-full bg-red-50 px-2 py-0.5 font-medium text-red-700">{customer.cancelled} cancelled</span>
                  )}
                  {customer.failed > 0 && (
                    <span className="rounded-full bg-amber-50 px-2 py-0.5 font-medium text-amber-800">{customer.failed} failed</span>
                  )}
                  {(customer.blocked || customer.risky) && (
                    <span className="rounded-full bg-red-600 px-2 py-0.5 font-semibold text-white">
                      {customer.blocked ? "Blocked" : "Flagged"}
                    </span>
                  )}
                </div>
              )}
              <dl className="mt-5 space-y-3 text-sm">
                <div className="flex gap-3">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <a href={`tel:${order.phone}`} className="font-medium text-slate-900 tabular-nums hover:text-brand-700">
                    {displayPhone(order.phone)}
                  </a>
                </div>
                <div className="flex gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <p className="text-slate-700">
                    {order.address}
                    <br />
                    <span className="font-medium text-slate-900">{order.city}</span>
                  </p>
                </div>
                <Link
                  href={`/dashboard/customers/${phoneKey(order.phone)}`}
                  className="inline-flex items-center gap-1 text-sm font-medium text-brand-700 hover:text-brand-800"
                >
                  Customer profile <ArrowRight className="h-3.5 w-3.5" />
                </Link>
                {order.notes && (
                  <div className="flex gap-3 rounded-xl bg-amber-50 p-3">
                    <StickyNote className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    <p className="text-amber-900">{order.notes}</p>
                  </div>
                )}
              </dl>
            </section>

            <AiCallPanel
              orderId={order.id}
              firstName={order.customerName.split(" ")[0] ?? order.customerName}
              pending={order.status === "pending"}
              held={order.held}
              whatsAppCalls={Boolean(
                process.env.GREEN_API_URL && process.env.GREEN_API_INSTANCE_ID && process.env.GREEN_API_TOKEN,
              )}
              phone={order.phone}
            />
          </div>
        </div>
      </main>
    </>
  );
}
