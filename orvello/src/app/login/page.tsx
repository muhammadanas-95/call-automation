import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Check, PhoneCall } from "lucide-react";
import { demoAccount } from "@/lib/session";
import { LoginForm } from "./login-form";

export const metadata: Metadata = {
  title: "Sign in · Orvello",
  description: "AI-powered COD order confirmation for Pakistani e-commerce.",
};

const POINTS = [
  "An AI agent phones every Cash on Delivery customer and confirms the order",
  "Speaks English and Urdu, and follows whichever the customer answers in",
  "Cancellations and address changes are saved to the order during the call",
  "Repeat cancellers and wrong numbers are held before a parcel is shipped",
];

export default function LoginPage() {
  const account = demoAccount();
  const demo = account.isPublic ? { email: account.email, password: account.password } : null;

  return (
    <div className="grid min-h-screen bg-slate-50 text-slate-900 lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[#0b1411] p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-brand-600/30 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-gold/10 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 shadow-lg shadow-brand-900/50">
            <PhoneCall className="h-4 w-4" />
          </span>
          <span className="text-lg font-semibold tracking-tight">Orvello</span>
        </div>

        <div className="relative">
          <h1 className="max-w-md text-4xl font-semibold leading-tight tracking-tight">
            Confirm every COD order before it ships.
          </h1>
          <ul className="mt-8 max-w-md space-y-3.5">
            {POINTS.map((point) => (
              <li key={point} className="flex gap-3 text-sm leading-relaxed text-white/70">
                <Check className="mt-0.5 h-4 w-4 shrink-0 text-brand-500" />
                {point}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/35">Demo workspace · Noor Lifestyle store</p>
      </aside>

      <main className="flex items-center justify-center px-5 py-12">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 text-white">
              <PhoneCall className="h-4 w-4" />
            </span>
            <span className="text-lg font-semibold tracking-tight">Orvello</span>
          </div>

          <h2 className="text-2xl font-semibold tracking-tight">Sign in to the dashboard</h2>
          <p className="mt-1.5 text-sm text-slate-500">
            {demo
              ? "The demo account is filled in for you. Open the dashboard and start an AI call."
              : "Use the account you were given for this workspace."}
          </p>

          <div className="mt-7">
            <Suspense fallback={<div className="h-64 animate-pulse rounded-2xl bg-slate-100" />}>
              <LoginForm demo={demo} />
            </Suspense>
          </div>

          <p className="mt-8 text-center text-sm text-slate-500">
            <Link href="/" className="font-medium text-brand-700 hover:text-brand-800">
              ← Back to the storefront
            </Link>
          </p>
        </div>
      </main>
    </div>
  );
}
