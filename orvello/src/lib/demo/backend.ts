import "server-only";

import { randomBytes } from "node:crypto";
import { connection } from "next/server";
import { CITIES, shippingFor } from "../store";
import { MAX_CALL_ATTEMPTS } from "../calls";
import {
  isOrderStatus,
  type Analytics,
  type CallOutcome,
  type CallRecord,
  type Category,
  type CustomerProfile,
  type CustomerRow,
  type CustomerSummary,
  type DashboardNotification,
  type Order,
  type OrderEvent,
  type OrderStatus,
  type Overview,
  type Product,
} from "../types";
import data from "./data.json";
import { followScript, greeting, SAY, type Lang } from "./script";
import { addChange, readChanges, type Change } from "./visitor";

// Stands in for the Laravel API (../backend) in the public demo. data.json is an export of DemoSeeder;
// the rules below mirror OrderService, CallService, CustomerService and AnalyticsService.

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const OFFSET = 5 * 60 * MINUTE; // Pakistan time, for daily totals
const RETRY_AFTER_MINUTES = [30, 120];
const FAILED_ORDERS_TO_FLAG = 3;
const RETURN_COST_PER_PARCEL = 500;
const MAX_QUANTITY = 20;

const LABEL: Record<OrderStatus, string> = { pending: "Pending confirmation", confirmed: "Confirmed", cancelled: "Cancelled" };
const OUTCOME_TEXT: Record<CallOutcome, string> = {
  confirmed: "confirmed the order",
  cancelled: "cancelled the order",
  callback: "asked to be called back later",
  wrong_number: "said it was a wrong number",
  unreachable: "could not be understood",
};
const isFinal = (o: CallOutcome | null) => o === "confirmed" || o === "cancelled" || o === "wrong_number";
const isDecisive = (o: CallOutcome | null) => o === "confirmed" || o === "cancelled";

type DemoOrder = Order & { events: OrderEvent[]; calls: CallRecord[]; token?: string };
interface World {
  now: number;
  orders: DemoOrder[];
  blocked: Map<string, string>;
  eventId: number;
  callId: number;
}

const iso = (ms: number) => new Date(ms).toISOString();
const localDay = (ms: number) => Math.floor((ms + OFFSET) / DAY);
const dayKey = (day: number) => iso(day * DAY).slice(0, 10);
const percent = (part: number, whole: number) => Math.round((part / whole) * 100);
const products = data.products as Product[];

/* ------------------------------ Sample data, moved to today ------------------------------ */

function sampleOrders(now: number): DemoOrder[] {
  const exported = Date.parse(data.exportedAt);
  const days = (localDay(now) - localDay(exported)) * DAY;
  return (data.orders as unknown as DemoOrder[]).map((source) => {
    // The last few hours keep their distance from now; older orders keep their time of day.
    const shift = exported - Date.parse(source.createdAt) < DAY / 4 ? now - exported : days;
    const move = <T extends string | null>(at: T) => (at ? iso(Date.parse(at) + shift) : at) as T;
    return {
      ...source,
      createdAt: move(source.createdAt),
      updatedAt: move(source.updatedAt),
      statusChangedAt: move(source.statusChangedAt),
      lastCallAt: move(source.lastCallAt),
      nextCallAt: move(source.nextCallAt),
      events: source.events.map((e) => ({ ...e, createdAt: move(e.createdAt) })),
      calls: source.calls.map((c) => ({ ...c, startedAt: move(c.startedAt) })),
    };
  });
}

async function loadWorld(): Promise<World> {
  await connection(); // the clock below must be read at request time, not while prerendering
  const changes = await readChanges();
  const now = Date.now();
  const orders = sampleOrders(now);
  const world: World = {
    now,
    orders,
    blocked: new Map(Object.entries(data.blocked)),
    eventId: Math.max(...orders.flatMap((o) => o.events.map((e) => e.id))),
    callId: Math.max(...orders.flatMap((o) => o.calls.map((c) => c.id))),
  };
  for (const change of changes) {
    try {
      apply(world, change);
    } catch {
      // A change that no longer fits (an edited cookie) is skipped.
    }
  }
  return world;
}

/* ------------------------------------------ Rules ------------------------------------------ */

const find = (w: World, id: number) => w.orders.find((o) => o.id === id);

function log(w: World, order: DemoOrder, type: string, message: string, at: number) {
  order.events.push({ id: ++w.eventId, type, message, createdAt: iso(at) });
}

function hold(w: World, order: DemoOrder, reason: string, at: number, message = `On hold — ${reason}`) {
  Object.assign(order, { held: true, holdReason: reason, nextCallAt: null });
  log(w, order, "held", message, at);
}

function setStatus(w: World, order: DemoOrder, status: OrderStatus, reason: string, at: number) {
  if (order.status === status) return;
  Object.assign(order, { status, statusChangedAt: iso(at), updatedAt: iso(at) });
  if (status !== "pending") Object.assign(order, { nextCallAt: null, held: false });
  log(w, order, `status:${status}`, `Marked ${LABEL[status]} — ${reason}`, at);
}

function apply(w: World, change: Change) {
  switch (change[0]) {
    case "order": {
      const [, id, at, token, customerName, phone, city, address, notes, lines] = change;
      const items = lines.map(([slug, quantity]) => {
        const p = products.find((x) => x.id === slug)!;
        return { productId: p.id, name: p.name, image: p.image, price: p.price, quantity };
      });
      const subtotal = items.reduce((n, i) => n + i.price * i.quantity, 0);
      const shipping = shippingFor(subtotal);
      const units = items.reduce((n, i) => n + i.quantity, 0);
      const reason = holdReason(w, phone);
      const order: DemoOrder = {
        id, token, customerName, phone, city, address, notes, items, subtotal, shipping,
        orderNumber: `NR-${10240 + id}`, total: subtotal + shipping, paymentMethod: "COD", status: "pending", source: "storefront",
        createdAt: iso(at), updatedAt: iso(at), statusChangedAt: null, callAttempts: 0, lastCallAt: null, nextCallAt: null,
        held: false, holdReason: null, whatsappReminderAt: null, whatsapp: [], events: [], calls: [],
      };
      w.orders.push(order);
      log(w, order, "created", `Order placed via storefront · Cash on Delivery · ${units} item${units > 1 ? "s" : ""}`, at);
      if (reason) hold(w, order, reason, at);
      else log(w, order, "queued", "Added to the confirmation queue", at);
      return;
    }
    case "status": {
      const order = find(w, change[1]);
      if (order) setStatus(w, order, change[3], change[4], change[2]);
      return;
    }
    case "release": {
      const order = find(w, change[1]);
      if (!order?.held) return;
      Object.assign(order, { held: false, holdReason: null });
      log(w, order, "released", "Hold removed — released from the dashboard", change[2]);
      return;
    }
    case "block": {
      const [, phone, at, reason] = change;
      w.blocked.set(phone, reason);
      for (const order of w.orders) {
        if (order.phone === phone && order.status === "pending" && !order.held) {
          hold(w, order, `Customer is blocked: ${reason}`, at, `On hold — customer blocked: ${reason}`);
        }
      }
      return;
    }
    case "unblock":
      w.blocked.delete(change[1]);
      return;
    case "call":
      return recordCall(w, change);
  }
}

function recordCall(w: World, [, orderId, started, duration, language, replies]: Extract<Change, ["call", ...unknown[]]>) {
  const order = find(w, orderId);
  const script = followScript(replies);
  if (!order || !script) return;
  const { outcome, newAddress } = script;
  const ended = started + duration * 1000;
  const transcript: CallRecord["transcript"] = [
    { role: "agent", text: greeting(order, isReturning(w, order), language) },
    ...script.lines.map(({ role, key }) => ({ role, text: SAY[language][key] })),
  ];

  log(w, order, "call:started", "AI confirmation call started (scripted demo)", started);
  if (outcome === "confirmed" || outcome === "cancelled") {
    const reason = `customer ${OUTCOME_TEXT[outcome]} on an AI call${newAddress ? " (new address given)" : ""}`;
    if (newAddress && newAddress !== order.address) {
      order.address = newAddress;
      log(w, order, "address:updated", `Delivery address updated — ${reason}`, ended);
    }
    setStatus(w, order, outcome, reason, ended);
  }
  order.calls.push({ id: ++w.callId, startedAt: iso(started), duration, outcome, language, transcript, hasRecording: false });
  const attempts = order.calls.length;
  const delay = RETRY_AFTER_MINUTES[attempts - 1];
  const open = order.status === "pending" && !isFinal(outcome);
  const retry = open && attempts < MAX_CALL_ATTEMPTS && delay !== undefined;
  Object.assign(order, {
    callAttempts: attempts,
    lastCallAt: iso(ended),
    nextCallAt: retry ? iso(ended + delay * MINUTE) : null,
  });
  log(
    w, order, "call:ended",
    `AI call ended after ${duration}s ${outcome ? `— customer ${OUTCOME_TEXT[outcome]}` : "without a decision"}`, ended,
  );
  if (retry) {
    log(w, order, "call:scheduled", `Next call scheduled — attempt ${attempts + 1} of ${MAX_CALL_ATTEMPTS}`, ended);
  } else if (open) {
    Object.assign(order, { held: true, holdReason: `Not confirmed after ${attempts} calls` });
    log(w, order, "call:exhausted", `No decision after ${attempts} calls — order put on hold`, ended);
  }
}

const isReturning = (w: World, order: Order) =>
  w.orders.some((o) => o.phone === order.phone && o.id !== order.id && o.status === "confirmed");

const hasFailed = (o: DemoOrder) =>
  o.status === "cancelled" ||
  o.calls.some((c) => c.outcome === "wrong_number") ||
  (o.status === "pending" && o.callAttempts >= MAX_CALL_ATTEMPTS);

function totals(orders: DemoOrder[]) {
  const by = (s: OrderStatus) => orders.filter((o) => o.status === s);
  const confirmed = by("confirmed");
  return {
    orders: orders.length,
    confirmed: confirmed.length,
    cancelled: by("cancelled").length,
    pending: by("pending").length,
    failed: orders.filter(hasFailed).length,
    confirmedValue: confirmed.reduce((n, o) => n + o.total, 0),
  };
}

function summary(w: World, phone: string, exceptId?: number): CustomerSummary {
  const t = totals(w.orders.filter((o) => o.phone === phone && o.id !== exceptId));
  return {
    ...t,
    blocked: w.blocked.has(phone),
    blockReason: w.blocked.get(phone) ?? null,
    risky: t.failed >= FAILED_ORDERS_TO_FLAG,
  };
}

function holdReason(w: World, phone: string): string | null {
  const s = summary(w, phone);
  if (s.blocked) return `Customer is blocked: ${s.blockReason}`;
  if (s.risky) return `Customer flagged: ${s.failed} earlier orders failed (cancelled, wrong number or no answer)`;
  return null;
}

/* ----------------------------------------- Reports ----------------------------------------- */

const newestFirst = (orders: DemoOrder[]) => [...orders].sort((a, b) => b.id - a.id);
const isDue = (w: World, o: Order) => o.status === "pending" && !o.held && !!o.nextCallAt && Date.parse(o.nextCallAt) <= w.now;

function matches(order: Order, term: string): boolean {
  const q = term.trim().toLowerCase();
  if (!q) return true;
  const digits = q.replace(/\D/g, "");
  return (
    [order.customerName, order.city, order.orderNumber].some((v) => v.toLowerCase().includes(q)) ||
    (digits !== "" && order.phone.includes(digits.replace(/^0+/, "")))
  );
}

function overview(w: World, days: number): Overview {
  const t = totals(w.orders);
  const today = localDay(w.now);
  const sum = (orders: Order[]) => orders.reduce((n, o) => n + o.total, 0);
  const decided = t.confirmed + t.cancelled;
  const cities = new Map<string, number>();
  for (const o of w.orders) cities.set(o.city, (cities.get(o.city) ?? 0) + 1);
  return {
    stats: {
      total: t.orders,
      pending: t.pending,
      confirmed: t.confirmed,
      cancelled: t.cancelled,
      confirmedValue: t.confirmedValue,
      pendingValue: sum(w.orders.filter((o) => o.status === "pending")),
      today: w.orders.filter((o) => localDay(Date.parse(o.createdAt)) === today).length,
      avgOrderValue: Math.round(sum(w.orders) / w.orders.length),
      confirmationRate: decided ? percent(t.confirmed, decided) : 0,
      held: w.orders.filter((o) => o.held).length,
      callsDue: w.orders.filter((o) => isDue(w, o)).length,
    },
    daily: Array.from({ length: days }, (_, i) => {
      const day = today - days + 1 + i;
      const placed = totals(w.orders.filter((o) => localDay(Date.parse(o.createdAt)) === day));
      const label = new Date(day * DAY).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
      return { date: dayKey(day), label, orders: placed.orders, confirmed: placed.confirmed };
    }),
    cities: [...cities].map(([city, orders]) => ({ city, orders })).sort((a, b) => b.orders - a.orders).slice(0, 5),
  };
}

function analytics(w: World, days: number): Analytics {
  const from = localDay(w.now) - days + 1;
  const inRange = (at: string) => localDay(Date.parse(at)) >= from;
  const orders = w.orders.filter((o) => inRange(o.createdAt));
  const t = totals(orders);
  const calls = w.orders
    .flatMap((o) => o.calls.map((c) => ({ ...c, orderId: o.id })))
    .filter((c) => inRange(c.startedAt))
    .sort((a, b) => a.startedAt.localeCompare(b.startedAt));

  const outcomes = { confirmed: 0, cancelled: 0, callback: 0, wrong_number: 0, unreachable: 0, none: 0 };
  const byHour = Array.from({ length: 24 }, (_, hour) => ({ hour, calls: 0, decided: 0 }));
  const perOrder = new Map<number, typeof calls>();
  for (const c of calls) {
    outcomes[c.outcome ?? "none"]++;
    const slot = byHour[new Date(Date.parse(c.startedAt) + OFFSET).getUTCHours()]!;
    slot.calls++;
    if (isDecisive(c.outcome)) slot.decided++;
    perOrder.set(c.orderId, [...(perOrder.get(c.orderId) ?? []), c]);
  }
  const called = [...perOrder.values()];
  const attempts = called.map((list) => list.findIndex((c) => isDecisive(c.outcome)) + 1).filter((n) => n > 0);
  const decidedOrders = t.confirmed + t.cancelled;
  const decidedCalls = outcomes.confirmed + outcomes.cancelled;
  const seconds = calls.reduce((n, c) => n + c.duration, 0);
  const cancelled = orders.filter((o) => o.status === "cancelled");

  return {
    days,
    orders: {
      total: t.orders,
      confirmed: t.confirmed,
      cancelled: t.cancelled,
      pending: t.pending,
      confirmationRate: decidedOrders ? percent(t.confirmed, decidedOrders) : null,
      confirmedValue: t.confirmedValue,
    },
    daily: Array.from({ length: days }, (_, i) => {
      const d = totals(orders.filter((o) => localDay(Date.parse(o.createdAt)) === from + i));
      return { date: dayKey(from + i), orders: d.orders, confirmed: d.confirmed, cancelled: d.cancelled };
    }),
    calls: {
      total: calls.length,
      decided: decidedCalls,
      decisionRate: calls.length ? percent(decidedCalls, calls.length) : null,
      avgDuration: calls.length ? Math.round(seconds / calls.length) : null,
      ordersCalled: called.length,
      firstCallResolution: called.length
        ? percent(called.filter((list) => isDecisive(list[0]!.outcome)).length, called.length)
        : null,
      avgAttemptsToDecide: attempts.length
        ? Math.round((attempts.reduce((n, a) => n + a, 0) / attempts.length) * 10) / 10
        : null,
      outcomes,
      byHour,
    },
    savings: {
      cancelledBeforeShipping: cancelled.length,
      cancelledValue: cancelled.reduce((n, o) => n + o.total, 0),
      returnCostPerParcel: RETURN_COST_PER_PARCEL,
      returnShippingSaved: cancelled.length * RETURN_COST_PER_PARCEL,
      ordersHeld: w.orders.filter((o) => o.events.some((e) => e.type === "held" && inRange(e.createdAt))).length,
      callMinutes: Math.ceil(seconds / 60),
    },
  };
}

function customers(w: World, q: string, filter: string | null): CustomerRow[] {
  const groups = new Map<string, DemoOrder[]>();
  for (const o of newestFirst(w.orders)) {
    if (matches(o, q)) groups.set(o.phone, [...(groups.get(o.phone) ?? []), o]);
  }
  return [...groups]
    .map(([phone, orders]) => {
      const t = totals(orders);
      const last = orders[0]!;
      return {
        phone, name: last.customerName, city: last.city, ...t, lastOrderAt: last.createdAt,
        blocked: w.blocked.has(phone), risky: t.failed >= FAILED_ORDERS_TO_FLAG,
      };
    })
    .filter((c) => (filter === "flagged" ? c.blocked || c.risky : filter === "repeat" ? c.orders > 1 : true));
}

function customer(w: World, phone: string): CustomerProfile | null {
  const orders = newestFirst(w.orders.filter((o) => o.phone === phone));
  const last = orders[0];
  if (!last) return null;
  return {
    phone,
    name: last.customerName,
    city: last.city,
    address: last.address,
    firstOrderAt: orders.at(-1)!.createdAt,
    summary: summary(w, phone),
    orders: orders.map((o) => ({
      id: o.id, orderNumber: o.orderNumber, status: o.status, total: o.total, createdAt: o.createdAt,
      items: o.items.reduce((n, i) => n + i.quantity, 0), callAttempts: o.callAttempts, held: o.held,
    })),
    calls: orders
      .flatMap((o) =>
        o.calls.map(({ id, startedAt, duration, outcome, hasRecording }) => ({
          id, orderId: o.id, orderNumber: o.orderNumber, startedAt, duration, outcome, hasRecording,
        })),
      )
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
  };
}

const KIND: Record<string, DashboardNotification["kind"]> = {
  "call:ended": "call", created: "order", held: "held", "call:exhausted": "exhausted",
};

function notifications(w: World, limit: number): DashboardNotification[] {
  return w.orders
    .flatMap((order) => {
      let call = 0;
      return order.events.flatMap((e) => {
        const kind = KIND[e.type];
        if (!kind) return [];
        return [{
          id: e.id, kind, outcome: kind === "call" ? (order.calls[call++]?.outcome ?? null) : null, message: e.message,
          orderId: order.id, orderNumber: order.orderNumber, customerName: order.customerName, total: order.total,
          status: order.status, createdAt: e.createdAt,
        }];
      });
    })
    .sort((a, b) => b.id - a.id)
    .slice(0, limit);
}

/* ----------------------------------------- Requests ----------------------------------------- */

interface Reply {
  status: number;
  body: { data?: unknown; customer?: CustomerSummary; message?: string; errors?: Record<string, string[]> };
}
const ok = (value: unknown): Reply => ({ status: 200, body: { data: value } });
const NOT_FOUND: Reply = { status: 404, body: { message: "Not found" } };

async function placeOrder(input: Record<string, unknown>): Promise<Reply> {
  const text = (key: string) => (typeof input[key] === "string" ? (input[key] as string).trim() : "");
  const digits = text("phone").replace(/\D/g, "").replace(/^(0092|92|0)/, "");
  const quantities = new Map<string, number>();
  for (const line of (Array.isArray(input.items) ? input.items : []) as { product_id: string; quantity: number }[]) {
    if (Number.isInteger(line.quantity) && line.quantity > 0) {
      quantities.set(line.product_id, Math.min(MAX_QUANTITY, (quantities.get(line.product_id) ?? 0) + line.quantity));
    }
  }

  const errors: Record<string, string[]> = {};
  if (text("name").length < 2) errors.name = ["Please enter your full name"];
  if (!/^3\d{9}$/.test(digits)) errors.phone = ["Enter a valid mobile number (03XX XXXXXXX)"];
  if (!CITIES.includes(text("city"))) errors.city = ["Please select your city"];
  if (text("address").length < 10) errors.address = ["Please enter your complete address (house, street, area)"];
  if (quantities.size === 0) errors.items = ["Your cart is empty"];
  if ([...quantities.keys()].some((id) => !products.some((p) => p.id === id))) {
    errors.items = ["Some items in your cart are no longer available."];
  }
  const first = Object.values(errors)[0]?.[0];
  if (first) return { status: 422, body: { message: first, errors } };

  const w = await loadWorld();
  const id = Math.max(...w.orders.map((o) => o.id)) + 1;
  const token = randomBytes(9).toString("base64url");
  await addChange([
    "order", id, w.now, token, text("name").slice(0, 80), `+92${digits}`, text("city"),
    text("address").slice(0, 200), text("notes").slice(0, 150), [...quantities],
  ]);
  return { status: 201, body: { data: { orderNumber: `NR-${10240 + id}`, token } } };
}

/** Answers a request the way the Laravel API would. */
export async function handle(path: string, init: RequestInit = {}): Promise<Reply> {
  const url = new URL(path, "http://demo");
  const method = init.method ?? "GET";
  const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const [area, resource, key = "", action] = parts;
  const input = (init.body ? JSON.parse(String(init.body)) : {}) as Record<string, unknown>;
  const param = (name: string) => url.searchParams.get(name);

  if (area === "storefront") {
    // The catalogue is cached, so it must not depend on the visitor's cookie.
    if (resource === "categories") return ok(data.categories as Category[]);
    if (resource === "products") {
      if (!key) return ok(products);
      const product = products.find((p) => p.id === key);
      return product ? ok(product) : NOT_FOUND;
    }
    if (resource === "orders" && method === "POST") return placeOrder(input);
    if (resource === "orders") {
      const order = (await loadWorld()).orders.find((o) => o.orderNumber === key && o.token && o.token === param("token"));
      if (!order) return NOT_FOUND;
      const local = order.phone.replace(/^\+92/, "0");
      return ok({
        orderNumber: order.orderNumber, firstName: order.customerName.split(" ")[0], city: order.city,
        maskedPhone: `${local.slice(0, 4)} ••• ${local.slice(-4)}`, itemCount: order.items.reduce((n, i) => n + i.quantity, 0),
        subtotal: order.subtotal, shipping: order.shipping, total: order.total, status: order.status,
      });
    }
    return NOT_FOUND;
  }

  const w = await loadWorld();
  const save = async (change: Change) => {
    await addChange(change);
    apply(w, change);
  };

  if (resource === "overview") return ok(overview(w, Number(param("days")) || 14));
  if (resource === "analytics") return ok(analytics(w, Number(param("days")) || 30));
  if (resource === "notifications") return ok(notifications(w, Number(param("limit")) || 15));

  if (resource === "customers") {
    if (!key) return ok(customers(w, param("q") ?? "", param("filter")));
    const phone = `+${key}`;
    if (action === "block") {
      await save(method === "DELETE" ? ["unblock", phone] : ["block", phone, w.now, String(input.reason).slice(0, 200)]);
      return ok(summary(w, phone));
    }
    const profile = customer(w, phone);
    return profile ? ok(profile) : NOT_FOUND;
  }

  if (resource === "orders" && !key) {
    const queue = param("queue");
    const status = param("status");
    const rows = newestFirst(w.orders)
      .filter((o) => (!status || o.status === status) && matches(o, param("q") ?? ""))
      .filter((o) => (queue === "due" ? isDue(w, o) : queue === "held" ? o.held : true));
    if (queue === "due") rows.sort((a, b) => a.nextCallAt!.localeCompare(b.nextCallAt!));
    return ok(rows.slice(0, Number(param("limit")) || 100));
  }

  if (resource === "orders") {
    const order = find(w, Number(key));
    if (!order) return NOT_FOUND;
    if (action === "release") await save(["release", order.id, w.now]);
    if (action === "status" && isOrderStatus(String(input.status))) {
      await save(["status", order.id, w.now, input.status as OrderStatus, "updated manually from the dashboard"]);
    }
    return { status: 200, body: { data: order, customer: summary(w, order.phone, order.id) } };
  }
  return NOT_FOUND;
}

/* --------------------------------------- Scripted calls --------------------------------------- */

export async function demoGreeting(orderId: number, lang: Lang): Promise<string> {
  const w = await loadWorld();
  const order = find(w, orderId);
  if (!order) throw new Error("Order not found");
  if (order.held) throw new Error("This order is on hold. Release it first.");
  return greeting(order, isReturning(w, order), lang);
}

export async function saveDemoCall(orderId: number, lang: Lang, replies: string[], seconds: number) {
  const w = await loadWorld();
  if (!find(w, orderId) || !followScript(replies)) throw new Error("Invalid call");
  const duration = Math.min(600, Math.max(1, Math.round(seconds) || 1));
  await addChange(["call", orderId, w.now - duration * 1000, duration, lang, replies]);
}
