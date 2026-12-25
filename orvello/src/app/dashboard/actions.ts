"use server";

import { revalidatePath } from "next/cache";
import {
  blockCustomer,
  getNotifications,
  getOrder,
  releaseOrder,
  unblockCustomer,
  updateOrderStatus,
} from "@/lib/api";
import { voiceSocketUrl } from "@/lib/call-token";
import { DEMO, type Lang } from "@/lib/demo/script";
import { getSession, requireSession } from "@/lib/session";
import { isOrderStatus } from "@/lib/types";

// Server Actions are reachable without the page, so each one checks the session itself (the proxy is only
// the first line).

// Manual override. The AI voice agent updates statuses through the same Laravel endpoint.
export async function setOrderStatus(formData: FormData) {
  await requireSession();
  const id = Number(formData.get("id"));
  const status = String(formData.get("status"));
  if (!Number.isInteger(id) || !isOrderStatus(status)) throw new Error("Invalid request");

  await updateOrderStatus(id, status, "updated manually from the dashboard");
  revalidatePath("/dashboard", "layout");
}

/** Returns a WebSocket URL with a 10-minute signed token for a browser test call. */
export async function startAiCall(orderId: number, lang: "en" | "ur" = "en"): Promise<{ url: string }> {
  await requireSession();
  if (!Number.isInteger(orderId) || orderId < 1) throw new Error("Invalid order");
  const order = await getOrder(orderId);
  if (!order) throw new Error("Order not found");
  if (order.held) throw new Error("This order is on hold. Release it first.");
  return { url: voiceSocketUrl(order.id, lang === "ur" ? "ur" : "en") };
}

/** Hosted demo only: the opening line of a scripted call. */
export async function startDemoCall(orderId: number, lang: Lang): Promise<{ greeting: string }> {
  await requireSession();
  if (!DEMO) throw new Error("Not available");
  const { demoGreeting } = await import("@/lib/demo/backend");
  return { greeting: await demoGreeting(orderId, lang === "ur" ? "ur" : "en") };
}

/** Hosted demo only: saves a scripted call for this visitor. */
export async function finishDemoCall(orderId: number, lang: Lang, replies: string[], seconds: number) {
  await requireSession();
  if (!DEMO) throw new Error("Not available");
  const { saveDemoCall } = await import("@/lib/demo/backend");
  await saveDemoCall(orderId, lang === "ur" ? "ur" : "en", replies.map(String), Number(seconds));
}

export interface WhatsAppCallSetup {
  /** Voice service WebSocket, as for a browser call. */
  url: string;
  /** Customer to ring, e.g. 923001234567@c.us. */
  chatId: string;
  /** GREEN-API instance. The token reaches only the signed-in merchant's browser, for this call. */
  greenApi: { apiUrl: string; idInstance: string; apiTokenInstance: string };
}

/** Same checks as a browser call, plus what the browser needs to ring the customer on WhatsApp. */
export async function startWhatsAppCall(orderId: number, lang: "en" | "ur" = "en"): Promise<WhatsAppCallSetup> {
  const { url } = await startAiCall(orderId, lang);
  const apiUrl = process.env.GREEN_API_URL;
  const idInstance = process.env.GREEN_API_INSTANCE_ID;
  const apiTokenInstance = process.env.GREEN_API_TOKEN;
  if (!apiUrl || !idInstance || !apiTokenInstance) throw new Error("WhatsApp calls are not configured.");

  const order = await getOrder(orderId);
  const digits = (order?.phone ?? "").replace(/\D/g, "");
  const number = digits.startsWith("0") ? `92${digits.slice(1)}` : digits;
  if (!/^92\d{10}$/.test(number)) throw new Error("This order has no valid Pakistani mobile number.");

  return { url, chatId: `${number}@c.us`, greenApi: { apiUrl: apiUrl.replace(/\/+$/, ""), idInstance, apiTokenInstance } };
}

/** Takes an order off fraud hold so it can be called. */
export async function releaseHold(formData: FormData) {
  await requireSession();
  const id = Number(formData.get("id"));
  if (!Number.isInteger(id) || id < 1) throw new Error("Invalid request");
  await releaseOrder(id);
  revalidatePath("/dashboard", "layout");
}

const PHONE_KEY = /^923\d{9}$/;

/** Blocks a customer: their open orders and any new ones go on hold. */
export async function blockCustomerAction(formData: FormData) {
  await requireSession();
  const key = String(formData.get("phone"));
  const reason = String(formData.get("reason") ?? "").trim() || "Blocked from the dashboard";
  if (!PHONE_KEY.test(key)) throw new Error("Invalid customer");
  await blockCustomer(key, reason.slice(0, 200));
  revalidatePath("/dashboard", "layout");
}

export async function unblockCustomerAction(formData: FormData) {
  await requireSession();
  const key = String(formData.get("phone"));
  if (!PHONE_KEY.test(key)) throw new Error("Invalid customer");
  await unblockCustomer(key);
  revalidatePath("/dashboard", "layout");
}

/** Re-renders the dashboard after a call so the new status and activity show up. */
export async function refreshOrder(orderId: number) {
  await requireSession();
  revalidatePath(`/dashboard/orders/${orderId}`);
  revalidatePath("/dashboard", "layout");
}

/** Finished AI calls and new orders for the notification bell (polled by the client). */
export async function loadNotifications() {
  if (!(await getSession())) return null;
  try {
    return await getNotifications(15);
  } catch {
    return null; // API down: the bell just keeps what it has
  }
}
