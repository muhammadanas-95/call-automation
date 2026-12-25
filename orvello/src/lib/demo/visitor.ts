import "server-only";

import { deflateRawSync, inflateRawSync } from "node:zlib";
import { cookies } from "next/headers";
import type { OrderStatus } from "../types";
import type { Lang } from "./script";

// What this visitor changed, kept in their own cookie: the demo has no database, and visitors
// never see each other's orders. The sample data is replayed with these changes on every request.

export type Change =
  | ["order", number, number, string, string, string, string, string, string, [string, number][]] // id, at, token, name, phone, city, address, notes, items
  | ["status", number, number, OrderStatus, string]
  | ["release", number, number]
  | ["block", string, number, string]
  | ["unblock", string]
  | ["call", number, number, number, Lang, string[]]; // order, started at, seconds, language, customer replies

const COOKIE = "orvello_demo";
const MAX_CHARS = 3600; // browsers drop cookies over 4 KB

export async function readChanges(): Promise<Change[]> {
  const value = (await cookies()).get(COOKIE)?.value;
  if (!value) return [];
  try {
    const json = inflateRawSync(Buffer.from(value, "base64url"), { maxOutputLength: 200_000 }).toString();
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? (parsed as Change[]) : [];
  } catch {
    return [];
  }
}

export async function addChange(change: Change) {
  const changes = [...(await readChanges()), change];
  const pack = () => deflateRawSync(JSON.stringify(changes)).toString("base64url");
  let value = pack();
  while (value.length > MAX_CHARS && changes.length > 1) {
    changes.shift();
    value = pack();
  }
  (await cookies()).set(COOKIE, value, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: 60 * 60 * 24,
    path: "/",
  });
}
