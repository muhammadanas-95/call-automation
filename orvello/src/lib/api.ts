import "server-only";

import { cacheLife, cacheTag } from "next/cache";
import { DEMO } from "./demo/script";
import type {
  Analytics,
  Category,
  CustomerProfile,
  CustomerRow,
  CustomerSummary,
  DashboardNotification,
  Order,
  OrderStatus,
  Overview,
  Product,
  Receipt,
} from "./types";

/**
 * Server-side client for the Laravel API (../backend).
 * Only Server Components, Route Handlers and Server Actions import this file,
 * so the dashboard token never reaches the browser.
 */

const BASE_URL = (process.env.ORVELLO_API_URL ?? "http://127.0.0.1:8000/api").replace(/\/$/, "");

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors: Record<string, string[]> = {},
  ) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit & { dashboard?: boolean } = {}): Promise<T> {
  return (await send(path, init)).data as T;
}

/** The whole JSON body (for endpoints that return more than `data`). */
async function send(path: string, init: RequestInit & { dashboard?: boolean } = {}) {
  if (DEMO) {
    const { status, body } = await (await import("./demo/backend")).handle(path, init);
    if (status >= 400) throw new ApiError(status, body.message ?? "Request failed", body.errors);
    return body;
  }

  const headers = new Headers(init.headers);
  headers.set("Accept", "application/json");
  if (init.body) headers.set("Content-Type", "application/json");
  if (init.dashboard) {
    const token = process.env.ORVELLO_DASHBOARD_TOKEN;
    if (!token) throw new ApiError(500, "ORVELLO_DASHBOARD_TOKEN is not configured");
    headers.set("Authorization", `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(`${BASE_URL}${path}`, { ...init, headers });
  } catch {
    throw new ApiError(503, "The Orvello API is unreachable");
  }

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(res.status, body?.message ?? res.statusText, body?.errors ?? {});
  }
  return body;
}

/* ---------------------------- Storefront (public) --------------------------- */

export async function getCategories(): Promise<Category[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");
  return request<Category[]>("/storefront/categories");
}

export async function getProducts(): Promise<Product[]> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");
  return request<Product[]>("/storefront/products");
}

export async function getProduct(slug: string): Promise<Product | null> {
  "use cache";
  cacheLife("minutes");
  cacheTag("catalog");
  try {
    return await request<Product>(`/storefront/products/${encodeURIComponent(slug)}`);
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export interface NewOrder {
  name: string;
  phone: string;
  city: string;
  address: string;
  notes?: string;
  items: { product_id: string; quantity: number }[];
}

export function placeOrder(order: NewOrder, clientIp?: string) {
  return request<{ orderNumber: string; token: string }>("/storefront/orders", {
    method: "POST",
    body: JSON.stringify(order),
    headers: clientIp ? { "X-Forwarded-For": clientIp } : undefined,
  });
}

export async function getReceipt(orderNumber: string, token: string): Promise<Receipt | null> {
  try {
    return await request<Receipt>(
      `/storefront/orders/${encodeURIComponent(orderNumber)}?token=${encodeURIComponent(token)}`,
    );
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

/* ------------------------------ Dashboard (private) ------------------------------ */

export function getOverview(days = 14) {
  return request<Overview>(`/dashboard/overview?days=${days}`, { dashboard: true });
}

export function getNotifications(limit = 15) {
  return request<DashboardNotification[]>(`/dashboard/notifications?limit=${limit}`, { dashboard: true });
}

export function listOrders(
  filter: { status?: OrderStatus; q?: string; limit?: number; queue?: "due" | "held" } = {},
) {
  const params = new URLSearchParams();
  if (filter.queue) params.set("queue", filter.queue);
  if (filter.status) params.set("status", filter.status);
  if (filter.q) params.set("q", filter.q);
  if (filter.limit) params.set("limit", String(filter.limit));
  const qs = params.toString();
  return request<Order[]>(`/dashboard/orders${qs ? `?${qs}` : ""}`, { dashboard: true });
}

export async function getOrder(id: number): Promise<Order | null> {
  return (await getOrderDetail(id))?.order ?? null;
}

/** The order (with its calls) plus the customer's record from their other orders. */
export async function getOrderDetail(id: number): Promise<{ order: Order; customer: CustomerSummary } | null> {
  if (!Number.isInteger(id) || id < 1) return null;
  try {
    const body = await send(`/dashboard/orders/${id}`, { dashboard: true });
    return { order: body.data as Order, customer: body.customer as CustomerSummary };
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export function releaseOrder(id: number) {
  return request<Order>(`/dashboard/orders/${id}/release`, { method: "POST", dashboard: true });
}

export function getAnalytics(days: 7 | 30 | 90) {
  return request<Analytics>(`/dashboard/analytics?days=${days}`, { dashboard: true });
}

export function listCustomers(filter: { q?: string; filter?: "flagged" | "repeat" } = {}) {
  const params = new URLSearchParams();
  if (filter.q) params.set("q", filter.q);
  if (filter.filter) params.set("filter", filter.filter);
  const qs = params.toString();
  return request<CustomerRow[]>(`/dashboard/customers${qs ? `?${qs}` : ""}`, { dashboard: true });
}

/** `key` is the phone's digits, e.g. "923001234567". */
export async function getCustomer(key: string): Promise<CustomerProfile | null> {
  if (!/^923\d{9}$/.test(key)) return null;
  try {
    return await request<CustomerProfile>(`/dashboard/customers/${key}`, { dashboard: true });
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return null;
    throw err;
  }
}

export function blockCustomer(key: string, reason: string) {
  return request<CustomerSummary>(`/dashboard/customers/${key}/block`, {
    method: "POST",
    body: JSON.stringify({ reason }),
    dashboard: true,
  });
}

export function unblockCustomer(key: string) {
  return request<CustomerSummary>(`/dashboard/customers/${key}/block`, { method: "DELETE", dashboard: true });
}

/** Raw recording response from Laravel (forwards Range so the audio player can seek). */
export async function fetchRecording(callId: number, range: string | null, signal?: AbortSignal): Promise<Response> {
  const token = process.env.ORVELLO_DASHBOARD_TOKEN;
  if (!token) throw new ApiError(500, "ORVELLO_DASHBOARD_TOKEN is not configured");
  const headers: Record<string, string> = { Authorization: `Bearer ${token}` };
  if (range) headers.Range = range;
  // Pass the browser's abort signal through: if the player stops reading, the upstream download stops too,
  // instead of keeping a (single-threaded, in development) Laravel server busy.
  return fetch(`${BASE_URL}/dashboard/calls/${callId}/recording`, { headers, signal });
}

export function updateOrderStatus(id: number, status: OrderStatus, reason?: string) {
  return request<Order>(`/dashboard/orders/${id}/status`, {
    method: "PATCH",
    body: JSON.stringify({ status, reason }),
    dashboard: true,
  });
}
