import "server-only";

import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { DEMO } from "./demo/script";

/**
 * Demo sign-in for the merchant dashboard: one account from the environment and a signed, http-only cookie.
 * It keeps a hosted demo from being open to everyone; it is not a user system (see README → roadmap).
 */

export const SESSION_COOKIE = "orvello_session";
const MAX_AGE = 60 * 60 * 12; // seconds

const DEFAULT_EMAIL = "orvello";
const DEFAULT_PASSWORD = "orvello123";

export function demoAccount() {
  const custom = Boolean(process.env.DEMO_PASSWORD);
  return {
    email: process.env.DEMO_EMAIL ?? DEFAULT_EMAIL,
    password: process.env.DEMO_PASSWORD ?? DEFAULT_PASSWORD,
    /** The built-in demo password is shown on the login page; one you set yourself is not. */
    isPublic: !custom,
  };
}

function secret(): string {
  const value = process.env.SESSION_SECRET ?? process.env.VOICE_CALL_SECRET ?? process.env.ORVELLO_DASHBOARD_TOKEN;
  // The hosted demo shows its password on the login page and holds only sample data, so its cookie guards nothing.
  if (!value && DEMO) return "orvello-public-demo";
  if (!value) throw new Error("SESSION_SECRET is not configured");
  return value;
}

function sign(payload: string): string {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

export function checkCredentials(email: string, password: string): boolean {
  const account = demoAccount();
  // Compare both, always, so a wrong email takes as long as a wrong password.
  const emailOk = same(email.trim().toLowerCase(), account.email.toLowerCase());
  const passwordOk = same(password, account.password);
  return emailOk && passwordOk;
}

export function signSession(email: string): string {
  const payload = Buffer.from(JSON.stringify({ email, exp: Math.floor(Date.now() / 1000) + MAX_AGE })).toString("base64url");
  return `${payload}.${sign(payload)}`;
}

/** The signed-in email, or null for a missing, forged or expired cookie. */
export function verifySession(token: string | undefined): string | null {
  if (!token) return null;
  const [payload, signature] = token.split(".");
  if (!payload || !signature || !same(signature, sign(payload))) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, "base64url").toString()) as { email?: unknown; exp?: unknown };
    if (typeof data.email !== "string" || typeof data.exp !== "number" || data.exp * 1000 < Date.now()) return null;
    return data.email;
  } catch {
    return null;
  }
}

export async function createSession(email: string) {
  (await cookies()).set(SESSION_COOKIE, signSession(email), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: MAX_AGE,
    path: "/",
  });
}

export async function deleteSession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function getSession(): Promise<string | null> {
  return verifySession((await cookies()).get(SESSION_COOKIE)?.value);
}

/** For Server Actions and Route Handlers: they are reachable without the page, so each checks for itself. */
export async function requireSession(): Promise<string> {
  const email = await getSession();
  if (!email) redirect("/login");
  return email;
}

/** Only ever send people back into the dashboard after signing in. */
export function safeNext(next: unknown): string {
  return typeof next === "string" && /^\/dashboard(\/|\?|$)/.test(next) && !next.includes("//") ? next : "/dashboard";
}
