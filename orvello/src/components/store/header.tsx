"use client";

import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "motion/react";
import Link from "next/link";
import { useState } from "react";
import { Menu, Search, ShoppingBag, Truck, User, X } from "lucide-react";
import { FREE_SHIPPING_FROM, STORE } from "@/lib/store";
import type { Category } from "@/lib/types";
import { formatPKR } from "@/lib/format";
import { cart, useCart } from "./cart";

const ANNOUNCEMENTS = [
  "Cash on Delivery available nationwide",
  `Free delivery on orders over ${formatPKR(FREE_SHIPPING_FROM)}`,
  "7-day easy returns & exchanges",
  "Winter Sale — up to 40% off",
];

export function StoreHeader({ categories }: { categories: Category[] }) {
  const { count } = useCart();
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 12));

  return (
    <>
      <div className="shrink-0 overflow-hidden bg-brand-900 py-2 text-[12px] font-medium tracking-wide text-brand-50">
        <div className="flex w-max animate-marquee gap-12 whitespace-nowrap">
          {[...ANNOUNCEMENTS, ...ANNOUNCEMENTS].map((a, i) => (
            <span key={i} className="inline-flex items-center gap-2">
              <Truck className="h-3.5 w-3.5 text-gold" aria-hidden />
              {a}
            </span>
          ))}
        </div>
      </div>

      <header
        className={`sticky top-0 z-40 transition-all duration-300 ${
          scrolled ? "bg-white/85 shadow-[0_8px_30px_-12px_rgba(0,0,0,0.15)] backdrop-blur-xl" : "bg-cream"
        }`}
      >
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-4 sm:px-6">
          <button
            className="-ml-2 rounded-full p-2 hover:bg-black/5 lg:hidden"
            onClick={() => setMenuOpen(true)}
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Link href="/" className="flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-semibold tracking-tight text-brand-800">{STORE.name}</span>
            <span className="text-[10px] font-semibold uppercase tracking-[0.25em] text-ink/50">Lifestyle</span>
          </Link>

          <nav className="hidden items-center gap-7 text-sm font-medium text-ink/70 lg:flex">
            {categories.map((c) => (
              <Link key={c.id} href={`/?category=${c.id}#shop`} className="group relative py-1 hover:text-ink">
                {c.name}
                <span className="absolute inset-x-0 -bottom-0.5 h-0.5 origin-left scale-x-0 rounded-full bg-brand-600 transition-transform duration-300 group-hover:scale-x-100" />
              </Link>
            ))}
          </nav>

          <div className="ml-auto flex items-center gap-1">
            <Link
              href="/#shop"
              className="hidden items-center gap-2 rounded-full border border-black/10 bg-white px-4 py-2 text-sm text-ink/50 transition hover:border-black/20 md:flex"
            >
              <Search className="h-4 w-4" />
              <span className="w-40">Search products…</span>
            </Link>
            <button className="hidden rounded-full p-2.5 hover:bg-black/5 sm:block" aria-label="Account">
              <User className="h-5 w-5" />
            </button>
            <button
              onClick={() => cart.setOpen(true)}
              className="relative rounded-full p-2.5 hover:bg-black/5"
              aria-label={`Open cart, ${count} items`}
            >
              <ShoppingBag className="h-5 w-5" />
              <AnimatePresence>
                {count > 0 && (
                  <motion.span
                    key={count}
                    initial={{ scale: 0.4, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.4, opacity: 0 }}
                    transition={{ type: "spring", stiffness: 500, damping: 18 }}
                    className="absolute right-0.5 top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand-700 px-1 text-[10px] font-bold text-white"
                  >
                    {count}
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.button
              aria-label="Close menu"
              className="absolute inset-0 bg-black/40"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMenuOpen(false)}
            />
            <motion.nav
              className="absolute inset-y-0 left-0 w-72 bg-white p-6 shadow-2xl"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 34 }}
            >
              <div className="mb-8 flex items-center justify-between">
                <span className="font-display text-2xl font-semibold text-brand-800">{STORE.name}</span>
                <button onClick={() => setMenuOpen(false)} aria-label="Close menu">
                  <X className="h-5 w-5" />
                </button>
              </div>
              <ul className="space-y-1">
                {categories.map((c) => (
                  <li key={c.id}>
                    <Link
                      href={`/?category=${c.id}#shop`}
                      onClick={() => setMenuOpen(false)}
                      className="block rounded-lg px-3 py-2.5 font-medium hover:bg-brand-50"
                    >
                      {c.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </motion.nav>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
