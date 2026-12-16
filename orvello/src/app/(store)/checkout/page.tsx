"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ArrowLeft,
  Banknote,
  Check,
  Loader2,
  Lock,
  MapPin,
  PhoneCall,
  ShoppingBag,
  StickyNote,
  User,
} from "lucide-react";
import { cart, useCart } from "@/components/store/cart";
import { formatPKR } from "@/lib/format";
import { CITIES } from "@/lib/store";

type Fields = Partial<Record<"name" | "phone" | "city" | "address" | "items", string>>;

const STEPS = ["Bag", "Delivery details", "Confirmation"];

export default function CheckoutPage() {
  const router = useRouter();
  const { lines, subtotal, savings, shipping, total } = useCart();
  const [errors, setErrors] = useState<Fields>({});
  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState("");
  const [placed, setPlaced] = useState(false);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setSubmitting(true);
    setErrors({});
    setServerError("");
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customer: {
            name: form.get("name"),
            phone: form.get("phone"),
            city: form.get("city"),
            address: form.get("address"),
            notes: form.get("notes"),
          },
          items: lines.map((l) => ({ productId: l.productId, quantity: l.quantity })),
        }),
      });
      const data = await res.json();
      if (res.status === 422) {
        setErrors(data.fields ?? {});
        return;
      }
      if (!res.ok) throw new Error(data.error ?? "We couldn't place your order");
      setPlaced(true);
      cart.clear();
      router.push(`/order/${encodeURIComponent(data.order.orderNumber)}?t=${encodeURIComponent(data.order.token)}`);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  if (placed) {
    return (
      <div className="flex flex-col items-center gap-4 py-40 text-ink/60">
        <Loader2 className="h-8 w-8 animate-spin text-brand-700" />
        Confirming your order…
      </div>
    );
  }

  if (lines.length === 0 && !submitting) {
    return (
      <div className="mx-auto flex max-w-md flex-col items-center px-4 py-28 text-center">
        <div className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-50">
          <ShoppingBag className="h-9 w-9 text-brand-700" />
        </div>
        <h1 className="mt-6 font-display text-3xl font-semibold">Your bag is empty</h1>
        <p className="mt-2 text-ink/50">Add a few things you love and come back to check out.</p>
        <Link href="/#shop" className="mt-8 rounded-full bg-ink px-7 py-3.5 text-sm font-semibold text-white hover:bg-brand-800">
          Continue shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <Link href="/#shop" className="inline-flex items-center gap-1.5 text-sm text-ink/50 hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Continue shopping
      </Link>

      <ol className="mt-6 flex items-center gap-3 text-sm">
        {STEPS.map((s, i) => (
          <li key={s} className="flex items-center gap-3">
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold ${
                i === 0 ? "bg-brand-700 text-white" : i === 1 ? "bg-ink text-white" : "bg-black/5 text-ink/40"
              }`}
            >
              {i === 0 ? <Check className="h-3.5 w-3.5" /> : i + 1}
            </span>
            <span className={i === 1 ? "font-semibold" : "text-ink/50"}>{s}</span>
            {i < STEPS.length - 1 && <span className="h-px w-8 bg-ink/15 sm:w-16" />}
          </li>
        ))}
      </ol>

      <div className="mt-8 grid gap-8 lg:grid-cols-[1fr_400px]">
        <motion.form
          onSubmit={onSubmit}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="space-y-6 rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5 sm:p-8"
          noValidate
        >
          <div>
            <h1 className="font-display text-3xl font-semibold">Delivery details</h1>
            <p className="mt-1 text-sm text-ink/50">Where should we deliver your order?</p>
          </div>

          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name" icon={User} error={errors.name}>
              <input name="name" autoComplete="name" className={input(errors.name)} placeholder="e.g. Ahmed Khan" />
            </Field>
            <Field label="Mobile number" icon={PhoneCall} error={errors.phone}>
              <input
                name="phone"
                inputMode="tel"
                autoComplete="tel"
                className={input(errors.phone)}
                placeholder="0300 1234567"
              />
            </Field>
          </div>

          <Field label="City" icon={MapPin} error={errors.city}>
            <select name="city" defaultValue="" className={input(errors.city)}>
              <option value="" disabled>
                Select your city
              </option>
              {CITIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          </Field>

          <Field label="Complete address" icon={MapPin} error={errors.address}>
            <textarea
              name="address"
              rows={3}
              autoComplete="street-address"
              className={input(errors.address)}
              placeholder="House #, street, area / sector, nearby landmark"
            />
          </Field>

          <Field label="Order notes (optional)" icon={StickyNote}>
            <input name="notes" className={input()} placeholder="e.g. Please deliver after 5 pm" />
          </Field>

          <div>
            <p className="mb-3 text-sm font-semibold">Payment method</p>
            <div className="flex items-center gap-4 rounded-2xl border-2 border-brand-600 bg-brand-50/60 p-4">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white shadow-sm">
                <Banknote className="h-5 w-5 text-brand-700" />
              </div>
              <div className="flex-1">
                <p className="font-semibold">Cash on Delivery</p>
                <p className="text-sm text-ink/60">Pay the rider in cash when your order arrives.</p>
              </div>
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-700">
                <Check className="h-3 w-3 text-white" />
              </span>
            </div>
          </div>

          <div className="flex gap-3 rounded-2xl bg-gold/10 p-4 text-sm">
            <PhoneCall className="mt-0.5 h-4 w-4 shrink-0 text-gold" />
            <p className="text-ink/70">
              To keep deliveries reliable, our team will give you a short call to confirm your order before it ships.
            </p>
          </div>

          <AnimatePresence>
            {(serverError || errors.items) && (
              <motion.p
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {serverError || errors.items}
              </motion.p>
            )}
          </AnimatePresence>

          <motion.button
            whileTap={{ scale: 0.98 }}
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-brand-700 py-4 font-semibold text-white shadow-lg shadow-brand-700/25 transition hover:bg-brand-800 disabled:opacity-70"
          >
            {submitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" /> Placing your order…
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" /> Place order · {formatPKR(total)}
              </>
            )}
          </motion.button>
        </motion.form>

        <motion.aside
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="h-fit rounded-3xl bg-white p-6 shadow-sm ring-1 ring-black/5 lg:sticky lg:top-24"
        >
          <h2 className="font-semibold">Order summary</h2>
          <ul className="mt-4 space-y-4">
            {lines.map(({ product, quantity }) => (
              <li key={product.id} className="flex items-center gap-3">
                <div className="relative h-16 w-14 shrink-0 overflow-hidden rounded-xl bg-cream">
                  <Image src={product.image} alt={product.name} fill sizes="56px" className="object-cover" />
                  <span className="absolute -right-0 -top-0 flex h-5 min-w-5 items-center justify-center rounded-bl-lg bg-ink px-1 text-[10px] font-bold text-white">
                    {quantity}
                  </span>
                </div>
                <p className="flex-1 text-sm font-medium leading-snug">{product.name}</p>
                <p className="text-sm font-semibold tabular-nums">{formatPKR(product.price * quantity)}</p>
              </li>
            ))}
          </ul>
          <div className="mt-6 space-y-2 border-t border-black/5 pt-4 text-sm">
            <div className="flex justify-between text-ink/60">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatPKR(subtotal)}</span>
            </div>
            {savings > 0 && (
              <div className="flex justify-between font-medium text-brand-700">
                <span>You save</span>
                <span className="tabular-nums">− {formatPKR(savings)}</span>
              </div>
            )}
            <div className="flex justify-between text-ink/60">
              <span>Delivery</span>
              <span>{shipping === 0 ? "Free" : formatPKR(shipping)}</span>
            </div>
            <div className="flex justify-between border-t border-black/5 pt-3 text-lg font-semibold">
              <span>Total</span>
              <span className="tabular-nums">{formatPKR(total)}</span>
            </div>
          </div>
        </motion.aside>
      </div>
    </div>
  );
}

function input(error?: string) {
  return `w-full rounded-xl border bg-cream/40 px-4 py-3 text-sm outline-none transition placeholder:text-ink/35 focus:bg-white focus:ring-4 ${
    error
      ? "border-red-300 focus:border-red-500 focus:ring-red-100"
      : "border-black/10 focus:border-brand-600 focus:ring-brand-100"
  }`;
}

function Field({
  label,
  icon: Icon,
  error,
  children,
}: {
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 flex items-center gap-1.5 text-sm font-medium">
        <Icon className="h-3.5 w-3.5 text-ink/40" />
        {label}
      </span>
      {children}
      <AnimatePresence>
        {error && (
          <motion.span
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-1.5 block text-xs font-medium text-red-600"
          >
            {error}
          </motion.span>
        )}
      </AnimatePresence>
    </label>
  );
}
