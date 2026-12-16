"use client";

import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Check, Minus, Plus, ShoppingBag, Zap } from "lucide-react";
import type { Product } from "@/lib/types";
import { cart } from "./cart";

export function ProductActions({ product }: { product: Product }) {
  const router = useRouter();
  const [qty, setQty] = useState(1);
  const [added, setAdded] = useState(false);

  return (
    <div className="space-y-3">
      <div className="flex gap-3">
        <div className="inline-flex items-center rounded-full border border-black/10 bg-white">
          <button className="p-3.5 text-ink/60 hover:text-ink" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease quantity">
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-8 text-center font-semibold tabular-nums">{qty}</span>
          <button className="p-3.5 text-ink/60 hover:text-ink" onClick={() => setQty((q) => Math.min(20, q + 1))} aria-label="Increase quantity">
            <Plus className="h-4 w-4" />
          </button>
        </div>
        <motion.button
          whileTap={{ scale: 0.97 }}
          onClick={() => {
            cart.add(product, qty, true);
            setAdded(true);
            setTimeout(() => setAdded(false), 1600);
          }}
          className={`flex flex-1 items-center justify-center gap-2 rounded-full py-4 font-semibold text-white transition-colors ${
            added ? "bg-brand-600" : "bg-ink hover:bg-brand-800"
          }`}
        >
          {added ? <Check className="h-5 w-5" /> : <ShoppingBag className="h-5 w-5" />}
          {added ? "Added to bag" : "Add to bag"}
        </motion.button>
      </div>
      <motion.button
        whileTap={{ scale: 0.98 }}
        onClick={() => {
          cart.add(product, qty, false);
          router.push("/checkout");
        }}
        className="flex w-full items-center justify-center gap-2 rounded-full border-2 border-brand-700 py-3.5 font-semibold text-brand-800 transition hover:bg-brand-700 hover:text-white"
      >
        <Zap className="h-4 w-4" /> Buy now · Cash on Delivery
      </motion.button>
    </div>
  );
}
