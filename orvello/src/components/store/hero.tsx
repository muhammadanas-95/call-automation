"use client";

import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Banknote, Star } from "lucide-react";

const ease = [0.22, 1, 0.36, 1] as const;

export function Hero() {
  return (
    <section className="relative overflow-hidden">
      <div className="pointer-events-none absolute -left-40 top-10 h-96 w-96 rounded-full bg-brand-100/70 blur-3xl" />
      <div className="pointer-events-none absolute right-0 top-40 h-72 w-72 rounded-full bg-gold/20 blur-3xl" />

      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-10 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pb-24 lg:pt-16">
        <div>
          <motion.span
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, ease }}
            className="inline-flex items-center gap-2 rounded-full border border-brand-700/15 bg-white/70 px-3 py-1.5 text-xs font-semibold text-brand-800 backdrop-blur"
          >
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-500 opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-600" />
            </span>
            Winter Collection 2026 is live
          </motion.span>

          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.08, ease }}
            className="mt-6 font-display text-5xl font-semibold leading-[1.02] tracking-tight text-ink sm:text-6xl lg:text-7xl"
          >
            Style that <em className="font-normal text-brand-700">arrives</em>
            <br />
            at your door.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.16, ease }}
            className="mt-6 max-w-md text-lg leading-relaxed text-ink/60"
          >
            Curated fashion, gadgets and home essentials. Order today and pay in cash when it&apos;s delivered —
            anywhere in Pakistan.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.24, ease }}
            className="mt-9 flex flex-wrap items-center gap-3"
          >
            <Link
              href="#shop"
              className="group inline-flex items-center gap-2 rounded-full bg-ink px-7 py-4 text-sm font-semibold text-white shadow-xl shadow-ink/20 transition hover:bg-brand-800"
            >
              Shop the collection
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" />
            </Link>
            <Link
              href="/?category=electronics#shop"
              className="inline-flex items-center gap-2 rounded-full border border-ink/15 bg-white/60 px-7 py-4 text-sm font-semibold backdrop-blur transition hover:border-ink/30"
            >
              Explore gadgets
            </Link>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.45 }}
            className="mt-12 flex items-center gap-8"
          >
            <div>
              <p className="text-2xl font-semibold">48k+</p>
              <p className="text-xs text-ink/50">Happy customers</p>
            </div>
            <div className="h-10 w-px bg-ink/10" />
            <div>
              <p className="flex items-center gap-1 text-2xl font-semibold">
                4.8 <Star className="h-5 w-5 fill-gold text-gold" />
              </p>
              <p className="text-xs text-ink/50">Average rating</p>
            </div>
            <div className="h-10 w-px bg-ink/10" />
            <div>
              <p className="text-2xl font-semibold">120+</p>
              <p className="text-xs text-ink/50">Cities served</p>
            </div>
          </motion.div>
        </div>

        <div className="relative h-[460px] sm:h-[540px]">
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 30 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.1, ease }}
            className="absolute right-0 top-0 h-[82%] w-[68%] overflow-hidden rounded-[2rem] shadow-2xl shadow-ink/20"
          >
            <Image src="/img/products/suit.jpg" alt="Slim fit navy suit" fill priority sizes="40vw" className="object-cover" />
          </motion.div>
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 40 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.9, delay: 0.25, ease }}
            className="absolute bottom-0 left-0 h-[52%] w-[46%] overflow-hidden rounded-[1.75rem] border-[6px] border-cream shadow-2xl shadow-ink/20"
          >
            <Image src="/img/products/saree.jpg" alt="Embroidered silk saree" fill sizes="25vw" className="object-cover" />
          </motion.div>
          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.45, ease }}
            className="absolute left-[6%] top-[14%] h-28 w-28 overflow-hidden rounded-3xl border-[5px] border-cream shadow-xl sm:h-32 sm:w-32"
          >
            <Image src="/img/products/headphones.jpg" alt="Wireless headphones" fill sizes="128px" className="object-cover" />
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 30 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.7, delay: 0.7, ease }}
            className="absolute bottom-[12%] right-[4%] animate-float rounded-2xl bg-white/95 p-4 shadow-2xl backdrop-blur"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50">
                <Banknote className="h-5 w-5 text-brand-700" />
              </div>
              <div>
                <p className="text-sm font-semibold">Pay on delivery</p>
                <p className="text-xs text-ink/50">No card needed</p>
              </div>
            </div>
          </motion.div>
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.85, ease }}
            className="absolute right-[52%] top-[2%] hidden rounded-full bg-ink px-4 py-2 text-xs font-semibold text-white shadow-xl sm:flex sm:items-center sm:gap-1.5"
          >
            <BadgeCheck className="h-4 w-4 text-gold" /> 100% original products
          </motion.div>
        </div>
      </div>
    </section>
  );
}
