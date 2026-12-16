"use client";

import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Check, Plus, Star } from "lucide-react";
import { formatPKR } from "@/lib/format";
import { discountPercent } from "@/lib/store";
import type { Product } from "@/lib/types";
import { cart } from "./cart";

const BADGE_STYLE: Record<NonNullable<Product["badge"]>, string> = {
  Bestseller: "bg-ink text-white",
  New: "bg-white text-ink",
  Hot: "bg-gold text-ink",
};

export function ProductCard({
  product,
  categoryName,
  priority,
}: {
  product: Product;
  categoryName?: string;
  priority?: boolean;
}) {
  const [added, setAdded] = useState(false);
  const off = discountPercent(product);

  function add() {
    cart.add(product, 1, false);
    setAdded(true);
    setTimeout(() => setAdded(false), 1400);
  }

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="group flex flex-col"
    >
      <div className="relative aspect-[4/5] overflow-hidden rounded-2xl bg-white">
        <Link href={`/products/${product.id}`} aria-label={product.name} className="absolute inset-0 block">
          <Image
            src={product.image}
            alt={product.name}
            fill
            priority={priority}
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 33vw, 50vw"
            className="object-cover transition-transform duration-700 ease-out group-hover:scale-[1.06]"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
        </Link>

        <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1.5">
          {product.badge && (
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold shadow-sm ${BADGE_STYLE[product.badge]}`}>
              {product.badge}
            </span>
          )}
          {off > 0 && (
            <span className="w-fit rounded-full bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm">
              −{off}%
            </span>
          )}
        </div>

        <button
          onClick={add}
          aria-label={`Add ${product.name} to bag`}
          className={`absolute bottom-3 right-3 flex h-11 items-center gap-2 overflow-hidden rounded-full px-3.5 text-sm font-semibold shadow-lg transition-all duration-300 sm:translate-y-3 sm:opacity-0 sm:group-hover:translate-y-0 sm:group-hover:opacity-100 ${
            added ? "bg-brand-700 text-white !opacity-100 !translate-y-0" : "bg-white text-ink hover:bg-ink hover:text-white"
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
            {added ? (
              <motion.span key="ok" initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} className="flex items-center gap-1.5">
                <Check className="h-4 w-4" /> Added
              </motion.span>
            ) : (
              <motion.span key="add" initial={{ y: 14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -14, opacity: 0 }} className="flex items-center gap-1.5">
                <Plus className="h-4 w-4" /> Add
              </motion.span>
            )}
          </AnimatePresence>
        </button>
      </div>

      <div className="mt-3 flex flex-1 flex-col px-0.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink/40">
          {categoryName ?? product.category}
        </p>
        <Link href={`/products/${product.id}`} className="mt-1 line-clamp-1 font-medium hover:text-brand-700">
          {product.name}
        </Link>
        <div className="mt-1 flex items-center gap-1 text-xs text-ink/50">
          <Star className="h-3.5 w-3.5 fill-gold text-gold" />
          <span className="font-medium text-ink/70">{product.rating.toFixed(1)}</span>
          <span>({product.reviews})</span>
        </div>
        <div className="mt-1.5 flex items-baseline gap-2">
          <span className="font-semibold text-brand-800 tabular-nums">{formatPKR(product.price)}</span>
          {product.compareAt && (
            <span className="text-sm text-ink/35 line-through tabular-nums">{formatPKR(product.compareAt)}</span>
          )}
        </div>
      </div>
    </motion.article>
  );
}
