"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, Minus, Plus, ShoppingBag, Trash2, Truck, X } from "lucide-react";
import { formatPKR } from "@/lib/format";
import { FREE_SHIPPING_FROM } from "@/lib/store";
import { cart, useCart } from "./cart";

export function CartDrawer() {
  const { lines, open, subtotal, savings, shipping, total, count } = useCart();
  const progress = Math.min(100, (subtotal / FREE_SHIPPING_FROM) * 100);
  const remaining = FREE_SHIPPING_FROM - subtotal;

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <motion.button
            aria-label="Close cart"
            className="absolute inset-0 bg-ink/40 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => cart.setOpen(false)}
          />
          <motion.aside
            role="dialog"
            aria-label="Shopping cart"
            className="relative flex h-full w-full max-w-[420px] flex-col bg-white shadow-2xl"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 34 }}
          >
            <div className="flex items-center justify-between border-b border-black/5 px-6 py-5">
              <h2 className="text-lg font-semibold">
                Your bag <span className="text-ink/40">({count})</span>
              </h2>
              <button
                onClick={() => cart.setOpen(false)}
                className="rounded-full p-1.5 text-ink/50 hover:bg-black/5 hover:text-ink"
                aria-label="Close cart"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {lines.length > 0 && (
              <div className="border-b border-black/5 px-6 py-4">
                <p className="mb-2 flex items-center gap-2 text-sm">
                  <Truck className="h-4 w-4 text-brand-700" />
                  {remaining > 0 ? (
                    <span>
                      Add <b>{formatPKR(remaining)}</b> more for <b>free delivery</b>
                    </span>
                  ) : (
                    <span className="font-medium text-brand-700">You&apos;ve unlocked free delivery!</span>
                  )}
                </p>
                <div className="h-1.5 overflow-hidden rounded-full bg-black/5">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-brand-600 to-brand-500"
                    initial={false}
                    animate={{ width: `${progress}%` }}
                    transition={{ type: "spring", stiffness: 120, damping: 20 }}
                  />
                </div>
              </div>
            )}

            {lines.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
                <div className="flex h-20 w-20 items-center justify-center rounded-full bg-brand-50">
                  <ShoppingBag className="h-9 w-9 text-brand-700" />
                </div>
                <div>
                  <p className="font-semibold">Your bag is empty</p>
                  <p className="text-sm text-ink/50">Looks like you haven&apos;t added anything yet.</p>
                </div>
                <button
                  onClick={() => cart.setOpen(false)}
                  className="rounded-full bg-ink px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-800"
                >
                  Start shopping
                </button>
              </div>
            ) : (
              <>
                <ul className="flex-1 overflow-y-auto px-6">
                  <AnimatePresence initial={false}>
                    {lines.map(({ product, quantity }) => (
                      <motion.li
                        key={product.id}
                        layout
                        initial={{ opacity: 0, x: 30 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: 30, height: 0, paddingTop: 0, paddingBottom: 0 }}
                        className="flex gap-4 border-b border-black/5 py-5 last:border-0"
                      >
                        <Link
                          href={`/products/${product.id}`}
                          onClick={() => cart.setOpen(false)}
                          className="relative h-24 w-20 shrink-0 overflow-hidden rounded-xl bg-cream"
                        >
                          <Image src={product.image} alt={product.name} fill sizes="80px" className="object-cover" />
                        </Link>
                        <div className="flex min-w-0 flex-1 flex-col">
                          <div className="flex justify-between gap-3">
                            <p className="text-sm font-medium leading-snug">{product.name}</p>
                            <button
                              onClick={() => cart.remove(product.id)}
                              className="h-fit text-ink/30 hover:text-red-600"
                              aria-label={`Remove ${product.name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                          <p className="mt-0.5 text-sm text-ink/50">{formatPKR(product.price)}</p>
                          <div className="mt-auto flex items-center justify-between">
                            <div className="inline-flex items-center rounded-full border border-black/10">
                              <button
                                className="p-1.5 text-ink/60 hover:text-ink"
                                onClick={() => cart.setQuantity(product.id, quantity - 1)}
                                aria-label="Decrease quantity"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-7 text-center text-sm font-medium tabular-nums">{quantity}</span>
                              <button
                                className="p-1.5 text-ink/60 hover:text-ink"
                                onClick={() => cart.setQuantity(product.id, quantity + 1)}
                                aria-label="Increase quantity"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <p className="text-sm font-semibold tabular-nums">{formatPKR(product.price * quantity)}</p>
                          </div>
                        </div>
                      </motion.li>
                    ))}
                  </AnimatePresence>
                </ul>

                <div className="space-y-2.5 border-t border-black/5 bg-cream/60 px-6 py-5 text-sm">
                  <Row label="Subtotal" value={formatPKR(subtotal)} />
                  {savings > 0 && <Row label="You save" value={`− ${formatPKR(savings)}`} accent />}
                  <Row label="Delivery" value={shipping === 0 ? "Free" : formatPKR(shipping)} />
                  <div className="flex justify-between border-t border-black/5 pt-3 text-base font-semibold">
                    <span>Total</span>
                    <span className="tabular-nums">{formatPKR(total)}</span>
                  </div>
                  <Link
                    href="/checkout"
                    onClick={() => cart.setOpen(false)}
                    className="group mt-2 flex items-center justify-center gap-2 rounded-full bg-brand-700 py-3.5 font-semibold text-white transition hover:bg-brand-800"
                  >
                    Checkout · Cash on Delivery
                    <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
                  </Link>
                  <p className="text-center text-xs text-ink/40">No advance payment. Pay when you receive.</p>
                </div>
              </>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
}

function Row({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`flex justify-between ${accent ? "font-medium text-brand-700" : "text-ink/60"}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
