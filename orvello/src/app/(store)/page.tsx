import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ArrowUpRight, Headphones, Quote, RotateCcw, ShieldCheck, Star, Truck } from "lucide-react";
import { Reveal } from "@/components/reveal";
import { Hero } from "@/components/store/hero";
import { ProductGrid } from "@/components/store/product-grid";
import { formatPKR } from "@/lib/format";
import { getCategories, getProducts } from "@/lib/api";
import { FREE_SHIPPING_FROM } from "@/lib/store";

const TRUST = [
  { icon: Truck, title: "Nationwide delivery", text: `Free over ${formatPKR(FREE_SHIPPING_FROM)}` },
  { icon: ShieldCheck, title: "Cash on Delivery", text: "Pay when it arrives" },
  { icon: RotateCcw, title: "7-day returns", text: "Hassle-free exchanges" },
  { icon: Headphones, title: "Real support", text: "Mon–Sat, 10am – 8pm" },
];

const REVIEWS = [
  {
    name: "Hira S.",
    city: "Lahore",
    text: "The saree was even more beautiful in person. Got a confirmation call right after ordering and it arrived in 2 days.",
  },
  {
    name: "Usman K.",
    city: "Karachi",
    text: "Ordered the earbuds on COD, the rider was polite and the packaging was perfect. Will definitely order again.",
  },
  {
    name: "Ayesha M.",
    city: "Islamabad",
    text: "Love that I can pay on delivery. The ceramic cups are gorgeous — already bought a second set as a gift.",
  },
];

export default async function StoreHome() {
  const [categories, products] = await Promise.all([getCategories(), getProducts()]);

  return (
    <>
      <Hero />

      <section className="border-y border-black/5 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-6 px-4 py-8 sm:px-6 lg:grid-cols-4">
          {TRUST.map(({ icon: Icon, title, text }, i) => (
            <Reveal key={title} delay={i * 0.06} y={12}>
              <div className="flex items-center gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-50">
                  <Icon className="h-5 w-5 text-brand-700" />
                </div>
                <div>
                  <p className="text-sm font-semibold">{title}</p>
                  <p className="text-xs text-ink/50">{text}</p>
                </div>
              </div>
            </Reveal>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
        <Reveal>
          <div className="flex items-end justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-700">Collections</p>
              <h2 className="mt-2 font-display text-4xl font-semibold tracking-tight">Shop by category</h2>
            </div>
          </div>
        </Reveal>
        <div className="mt-10 grid grid-cols-2 gap-4 md:grid-cols-5">
          {categories.map((c, i) => (
            <Reveal key={c.id} delay={i * 0.07} className={i === 0 ? "col-span-2 md:col-span-1" : ""}>
              <Link
                href={`/?category=${c.id}#shop`}
                className="group relative block aspect-[3/4] overflow-hidden rounded-3xl"
              >
                <Image
                  src={c.image ?? "/img/cat-home.jpg"}
                  alt={c.name}
                  fill
                  sizes="(min-width: 768px) 20vw, 50vw"
                  className="object-cover transition-transform duration-700 group-hover:scale-110"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-ink/80 via-ink/10 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-5 text-white">
                  <div>
                    <p className="text-lg font-semibold">{c.name}</p>
                    <p className="text-xs text-white/70">
                      {c.productCount ?? 0} products · {c.blurb}
                    </p>
                  </div>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white/15 backdrop-blur transition group-hover:bg-white group-hover:text-ink">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            </Reveal>
          ))}
        </div>
      </section>

      <section id="shop" className="mx-auto max-w-7xl scroll-mt-24 px-4 pb-24 sm:px-6">
        <Reveal>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-700">This week</p>
          <h2 className="mb-8 mt-2 font-display text-4xl font-semibold tracking-tight">Trending now</h2>
        </Reveal>
        <Suspense fallback={<div className="h-96 animate-pulse rounded-3xl bg-black/5" />}>
          <ProductGrid products={products} categories={categories} />
        </Suspense>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-24 sm:px-6">
        <Reveal>
          <div className="relative overflow-hidden rounded-[2rem] bg-ink">
            <Image
              src="/img/hero-shopping.jpg"
              alt=""
              fill
              sizes="100vw"
              className="object-cover opacity-60"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-ink via-ink/80 to-transparent" />
            <div className="relative max-w-xl px-8 py-16 text-white sm:px-14 sm:py-20">
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-gold">Limited time</p>
              <h2 className="mt-3 font-display text-4xl font-semibold leading-tight sm:text-5xl">
                Winter Sale.
                <br />
                Up to 40% off.
              </h2>
              <p className="mt-4 text-white/70">
                Our biggest price drop of the season on gadgets, accessories and festive wear.
              </p>
              <Link
                href="#shop"
                className="mt-8 inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-ink transition hover:bg-gold"
              >
                Shop the sale <ArrowUpRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </Reveal>
      </section>

      <section className="bg-white py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <Reveal>
            <div className="text-center">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-brand-700">Reviews</p>
              <h2 className="mt-2 font-display text-4xl font-semibold tracking-tight">Loved across Pakistan</h2>
            </div>
          </Reveal>
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {REVIEWS.map((r, i) => (
              <Reveal key={r.name} delay={i * 0.1}>
                <figure className="h-full rounded-3xl border border-black/5 bg-cream p-8 transition hover:-translate-y-1 hover:shadow-xl hover:shadow-ink/5">
                  <Quote className="h-8 w-8 text-brand-700/20" />
                  <div className="mt-4 flex gap-0.5">
                    {Array.from({ length: 5 }).map((_, k) => (
                      <Star key={k} className="h-4 w-4 fill-gold text-gold" />
                    ))}
                  </div>
                  <blockquote className="mt-4 leading-relaxed text-ink/75">&ldquo;{r.text}&rdquo;</blockquote>
                  <figcaption className="mt-6 flex items-center gap-3">
                    <span className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-700 text-sm font-semibold text-white">
                      {r.name[0]}
                    </span>
                    <span>
                      <span className="block text-sm font-semibold">{r.name}</span>
                      <span className="block text-xs text-ink/50">Verified buyer · {r.city}</span>
                    </span>
                  </figcaption>
                </figure>
              </Reveal>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
