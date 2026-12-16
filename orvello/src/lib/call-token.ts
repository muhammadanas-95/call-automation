import "server-only";

import { createHmac } from "node:crypto";

/**
 * Signs a short-lived token the browser presents to the voice service WebSocket.
 * Format matches voice/app/security.py:  base64url(json) "." base64url(hmac_sha256(json_b64))
 */
export function signCallToken(orderId: number, ttlSeconds = 600): string {
  const secret = process.env.VOICE_CALL_SECRET;
  if (!secret) throw new Error("VOICE_CALL_SECRET is not configured");

  const payload = Buffer.from(
    JSON.stringify({ order_id: orderId, exp: Math.floor(Date.now() / 1000) + ttlSeconds }),
  ).toString("base64url");
  const signature = createHmac("sha256", secret).update(payload).digest("base64url");
  return `${payload}.${signature}`;
}

export function voiceSocketUrl(orderId: number, lang: "en" | "ur" = "en"): string {
  const base = process.env.VOICE_WS_URL ?? "ws://127.0.0.1:8001/ws/call";
  return `${base}?token=${encodeURIComponent(signCallToken(orderId))}&lang=${lang}`;
}
