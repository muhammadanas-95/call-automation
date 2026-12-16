import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Banknote, Check, ChevronRight, PhoneCall, RotateCcw, Star, Truck } from "lucide-react";
import { Reveal } from "@/components/reveal";
import { ProductActions } from "@/components/store/product-actions";
import { ProductCard } from "@/components/store/product-card";
import { getCategories, getProduct, getProducts } from "@/lib/api";
import { formatPKR } from "@/lib/format";
import { discountPercent, FREE_SHIPPING_FROM } from "@/lib/store";

export async function generateStaticParams() {
  const products = await getProducts();
  return products.map((p) => ({ id: p.id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const product = await getProduct(id);
  return { title: product?.name ?? "Product not found", description: product?.description };
}

export default async function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [product, categories, products] = await Promise.all([getProduct(id), getCategories(), getProducts()]);
  if (!product) notFound();

  const category = categories.find((c) => c.id === product.category);
  const categoryName = category?.name ?? product.category;
  const off = discountPercent(product);
  const related = products.filter((p) => p.category === product.category && p.id !== product.id).slice(0, 4);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <nav className="flex items-center gap-1.5 text-sm text-ink/50">
        <Link href="/" className="hover:text-ink">Home</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <Link href={`/?category=${product.category}#shop`} className="hover:text-ink">{categoryName}</Link>
        <ChevronRight className="h-3.5 w-3.5" />
        <span className="truncate text-ink">{product.name}</span>
      </nav>

      <div className="mt-6 grid gap-10 lg:grid-cols-2 lg:gap-16">
        <Reveal y={16}>
          <div className="group relative aspect-square overflow-hidden rounded-[2rem] bg-white">
            <Image
              src={product.image}
              alt={product.name}
              fill
              priority
              sizes="(min-width: 1024px) 50vw, 100vw"
              className="object-cover transition-transform duration-[1.2s] ease-out group-hover:scale-110"
            />
            {off > 0 && (
              <span className="absolute left-5 top-5 rounded-full bg-red-600 px-3 py-1.5 text-sm font-semibold text-white">
                Save {off}%
              </span>
            )}
          </div>
        </Reveal>

        <Reveal delay={0.1} y={16}>
          <div className="lg:py-4">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-700">{categoryName}</p>
            <h1 className="mt-3 font-display text-4xl font-semibold tracking-tight sm:text-5xl">{product.name}</h1>

            <div className="mt-4 flex items-center gap-2 text-sm">
              <div className="flex">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Star
                    key={i}
                    className={`h-4 w-4 ${i < Math.round(product.rating) ? "fill-gold text-gold" : "text-ink/20"}`}
                  />
                ))}
              </div>
              <span className="font-medium">{product.rating.toFixed(1)}</span>
              <span className="text-ink/50">· {product.reviews} reviews</span>
            </div>

            <div className="mt-6 flex items-baseline gap-3">
              <span className="text-3xl font-semibold text-brand-800 tabular-nums">{formatPKR(product.price)}</span>
              {product.compareAt && (
                <span className="text-lg text-ink/35 line-through tabular-nums">{formatPKR(product.compareAt)}</span>
              )}
            </div>
            <p className="mt-1 text-sm text-ink/50">Inclusive of all taxes</p>

            <p className="mt-6 leading-relaxed text-ink/70">{product.description}</p>

            <ul className="mt-6 grid grid-cols-2 gap-3">
              {product.highlights.map((h) => (
                <li key={h} className="flex items-center gap-2 text-sm">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-50">
                    <Check className="h-3 w-3 text-brand-700" />
                  </span>
                  {h}
                </li>
              ))}
            </ul>

            <div className="mt-8">
              <ProductActions product={product} />
            </div>

            <div className="mt-8 divide-y divide-black/5 rounded-2xl border border-black/5 bg-white">
              {[
                { icon: Banknote, title: "Cash on Delivery", text: "Pay in cash when your order arrives." },
                { icon: PhoneCall, title: "Quick order confirmation", text: "We'll call to confirm your order and address." },
                { icon: Truck, title: "Delivery in 2–5 working days", text: `Free delivery on orders over ${formatPKR(FREE_SHIPPING_FROM)}.` },
                { icon: RotateCcw, title: "7-day easy returns", text: "Not happy? Exchange or return within 7 days." },
              ].map(({ icon: Icon, title, text }) => (
                <div key={title} className="flex gap-4 p-4">
                  <Icon className="mt-0.5 h-5 w-5 shrink-0 text-brand-700" />
                  <div>
                    <p className="text-sm font-semibold">{title}</p>
                    <p className="text-sm text-ink/50">{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </Reveal>
      </div>

      {related.length > 0 && (
        <section className="mt-24 pb-12">
          <h2 className="font-display text-3xl font-semibold tracking-tight">You may also like</h2>
          <div className="mt-8 grid grid-cols-2 gap-x-4 gap-y-10 sm:grid-cols-3 lg:grid-cols-4 lg:gap-x-6">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} categoryName={categoryName} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
