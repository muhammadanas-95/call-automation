import { NextResponse } from "next/server";
import { ApiError, placeOrder } from "@/lib/api";

// Storefront checkout → Laravel. The browser only ever talks to this route;
// it forwards the order (and the shopper's IP, for rate limiting) to the backend.

interface CheckoutBody {
  customer?: { name?: unknown; phone?: unknown; city?: unknown; address?: unknown; notes?: unknown };
  items?: { productId?: unknown; quantity?: unknown }[];
}

const str = (v: unknown) => (typeof v === "string" ? v : "");

/** Laravel's {"items.0.quantity": ["…"]} → {items: "…"} for the checkout form. */
function toFieldErrors(errors: Record<string, string[]>) {
  const fields: Record<string, string> = {};
  for (const [key, messages] of Object.entries(errors)) {
    const field = key.startsWith("items") ? "items" : key;
    fields[field] ??= messages[0] ?? "Invalid value";
  }
  return fields;
}

export async function POST(request: Request) {
  let body: CheckoutBody;
  try {
    body = (await request.json()) as CheckoutBody;
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const c = body.customer ?? {};
  const clientIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? undefined;

  try {
    const order = await placeOrder(
      {
        name: str(c.name),
        phone: str(c.phone),
        city: str(c.city),
        address: str(c.address),
        notes: str(c.notes) || undefined,
        items: (Array.isArray(body.items) ? body.items : []).map((i) => ({
          product_id: str(i?.productId),
          quantity: Number(i?.quantity) || 0,
        })),
      },
      clientIp,
    );
    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    if (err instanceof ApiError && err.status === 422) {
      return NextResponse.json({ error: err.message, fields: toFieldErrors(err.errors) }, { status: 422 });
    }
    if (err instanceof ApiError && err.status === 429) {
      return NextResponse.json({ error: "Too many orders in a short time. Please wait a minute." }, { status: 429 });
    }
    console.error("placeOrder failed", err);
    return NextResponse.json({ error: "We couldn't place your order. Please try again." }, { status: 502 });
  }
}
