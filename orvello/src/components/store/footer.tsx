import Link from "next/link";
import { Mail, MapPin, Phone } from "lucide-react";
import { STORE } from "@/lib/store";
import type { Category } from "@/lib/types";

export function StoreFooter({ categories }: { categories: Category[] }) {
  return (
    <footer className="bg-ink text-white/70">
      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-16 sm:px-6 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
        <div>
          <p className="font-display text-3xl font-semibold text-white">{STORE.name}</p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed">{STORE.tagline}</p>
          <div className="mt-6 flex gap-2">
            {["COD", "Easy returns", "Secure"].map((t) => (
              <span key={t} className="rounded-full border border-white/15 px-3 py-1 text-xs">
                {t}
              </span>
            ))}
          </div>
        </div>

        <div>
          <p className="mb-4 text-sm font-semibold text-white">Shop</p>
          <ul className="space-y-2.5 text-sm">
            {categories.map((c) => (
              <li key={c.id}>
                <Link href={`/?category=${c.id}#shop`} className="hover:text-white">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="mb-4 text-sm font-semibold text-white">Help</p>
          <ul className="space-y-2.5 text-sm">
            {["Track your order", "Delivery information", "Returns & exchanges", "Size guide", "FAQs"].map((t) => (
              <li key={t}>
                <span className="cursor-pointer hover:text-white">{t}</span>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <p className="mb-4 text-sm font-semibold text-white">Contact us</p>
          <ul className="space-y-3 text-sm">
            <li className="flex items-center gap-3">
              <Phone className="h-4 w-4 text-gold" /> {STORE.supportPhone}
            </li>
            <li className="flex items-center gap-3">
              <Mail className="h-4 w-4 text-gold" /> {STORE.supportEmail}
            </li>
            <li className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gold" /> Office 12, Gulberg III, Lahore
            </li>
          </ul>
          <p className="mt-4 text-xs text-white/40">Mon–Sat, 10am – 8pm</p>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 py-5 text-xs text-white/40 sm:flex-row sm:px-6">
          <p>© 2026 {STORE.fullName}. All rights reserved.</p>
          <p>Prices in PKR · Cash on Delivery nationwide</p>
        </div>
      </div>
    </footer>
  );
}
