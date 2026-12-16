"use client";

import { AnimatePresence, LayoutGroup, motion } from "motion/react";
import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import type { Category, Product } from "@/lib/types";
import { ProductCard } from "./product-card";

type Sort = "featured" | "price-asc" | "price-desc" | "rating";

export function ProductGrid({ products: all, categories }: { products: Product[]; categories: Category[] }) {
  const params = useSearchParams();
  const initial = params.get("category");
  const isCategory = (id: string | null) => categories.some((c) => c.id === id);
  const [category, setCategory] = useState<string>(isCategory(initial) ? initial! : "all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("featured");

  // Keep in sync when a header link changes ?category= while we're on the page.
  const [lastParam, setLastParam] = useState(initial);
  if (initial !== lastParam) {
    setLastParam(initial);
    if (isCategory(initial)) setCategory(initial!);
  }

  const names = useMemo(() => Object.fromEntries(categories.map((c) => [c.id, c.name])), [categories]);

  const products = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = all.filter(
      (p) => (category === "all" || p.category === category) && (!q || p.name.toLowerCase().includes(q)),
    );
    if (sort === "price-asc") return [...list].sort((a, b) => a.price - b.price);
    if (sort === "price-desc") return [...list].sort((a, b) => b.price - a.price);
    if (sort === "rating") return [...list].sort((a, b) => b.rating - a.rating);
    return list;
  }, [all, category, query, sort]);

  const tabs = [{ id: "all", name: "All" }, ...categories];

  return (
    <div>
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <LayoutGroup id="category-tabs">
          <div className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            {tabs.map((t) => {
              const active = category === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setCategory(t.id)}
                  className={`relative shrink-0 rounded-full px-4 py-2 text-sm font-medium transition-colors ${
                    active ? "text-white" : "text-ink/60 hover:text-ink"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="active-tab"
                      className="absolute inset-0 rounded-full bg-ink"
                      transition={{ type: "spring", stiffness: 400, damping: 32 }}
                    />
                  )}
                  <span className="relative">{t.name}</span>
                </button>
              );
            })}
          </div>
        </LayoutGroup>

        <div className="flex gap-2">
          <label className="flex flex-1 items-center gap-2 rounded-full border border-black/10 bg-white px-4 py-2 focus-within:border-brand-600 lg:w-64 lg:flex-none">
            <Search className="h-4 w-4 text-ink/40" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products"
              className="w-full bg-transparent text-sm outline-none placeholder:text-ink/40"
            />
          </label>
          <label className="flex items-center gap-2 rounded-full border border-black/10 bg-white px-4 py-2 text-sm">
            <SlidersHorizontal className="h-4 w-4 text-ink/40" />
            <select
              value={sort}
              onChange={(e) => setSort(e.target.value as Sort)}
              className="bg-transparent outline-none"
              aria-label="Sort products"
            >
              <option value="featured">Featured</option>
              <option value="price-asc">Price: Low to high</option>
              <option value="price-desc">Price: High to low</option>
              <option value="rating">Top rated</option>
            </select>
          </label>
        </div>
      </div>

      <motion.div layout className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
        <AnimatePresence mode="popLayout">
          {products.map((p, i) => (
            <ProductCard key={p.id} product={p} categoryName={names[p.category]} priority={i < 4} />
          ))}
        </AnimatePresence>
      </motion.div>

      {products.length === 0 && (
        <p className="py-20 text-center text-ink/50">No products match &ldquo;{query}&rdquo;.</p>
      )}
    </div>
  );
}
