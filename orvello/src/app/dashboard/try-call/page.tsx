import { redirect } from "next/navigation";
import { connection } from "next/server";
import { listOrders } from "@/lib/api";
import { requireSession } from "@/lib/session";

// "Try the AI call": opens an order with the call panel in view. From a receipt (?order=NR-…) it opens that
// order, so a visitor takes the call for the order they just placed. Otherwise it picks the best order to
// show a call on: a fresh pending order nobody has called, else a retry that is due.
//
// A page, not a Route Handler: after sign-in the login action redirects here, and Next fetches the target of
// a Server Action redirect with POST, which a GET-only Route Handler answers with 405.
export default async function TryCallPage({ searchParams }: { searchParams: Promise<{ order?: string }> }) {
  await connection(); // render at request time: the session check reads the clock
  const { order = "" } = await searchParams;
  await requireSession();
  redirect(await callTarget(order.trim()));
}

async function callTarget(orderNumber: string): Promise<string> {
  try {
    if (/^[A-Z]{1,5}-\d{1,10}$/.test(orderNumber)) {
      const match = (await listOrders({ q: orderNumber, limit: 5 })).find((o) => o.orderNumber === orderNumber);
      if (match) return `/dashboard/orders/${match.id}#ai-call`;
    }
    const [due, pending] = await Promise.all([
      listOrders({ queue: "due", limit: 1 }),
      listOrders({ status: "pending", limit: 50 }),
    ]);
    const callable = pending.filter((o) => !o.held);
    const order = callable.find((o) => o.callAttempts === 0) ?? due[0] ?? callable[0];
    return order ? `/dashboard/orders/${order.id}#ai-call` : "/dashboard/orders?status=pending";
  } catch {
    return "/dashboard"; // API down: the dashboard shows the error
  }
}
