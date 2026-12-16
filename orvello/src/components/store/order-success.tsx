"use client";

import { motion } from "motion/react";
import { Check, PackageCheck, PhoneCall, Truck, Home } from "lucide-react";

const ease = [0.22, 1, 0.36, 1] as const;

export function SuccessMark() {
  return (
    <div className="relative mx-auto h-24 w-24">
      <motion.span
        className="absolute inset-0 rounded-full bg-brand-500/20"
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: [0.6, 1.5], opacity: [0.8, 0] }}
        transition={{ duration: 1.4, delay: 0.5, repeat: 2, ease: "easeOut" }}
      />
      <motion.div
        className="relative flex h-24 w-24 items-center justify-center rounded-full bg-brand-700 shadow-xl shadow-brand-700/30"
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 16 }}
      >
        <svg viewBox="0 0 24 24" className="h-11 w-11" fill="none" stroke="white" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
          <motion.path
            d="M5 12.5l4.5 4.5L19 7.5"
            initial={{ pathLength: 0 }}
            animate={{ pathLength: 1 }}
            transition={{ duration: 0.5, delay: 0.35, ease }}
          />
        </svg>
      </motion.div>
    </div>
  );
}

const NEXT_STEPS = [
  { icon: Check, title: "Order placed", text: "We've received your order.", state: "done" },
  { icon: PhoneCall, title: "Confirmation call", text: "We'll call you shortly to confirm.", state: "active" },
  { icon: PackageCheck, title: "Packed & dispatched", text: "Usually within 24 hours.", state: "todo" },
  { icon: Truck, title: "Out for delivery", text: "2–5 working days.", state: "todo" },
  { icon: Home, title: "Delivered · pay cash", text: "Pay the rider on arrival.", state: "todo" },
] as const;

export function NextSteps() {
  return (
    <ol className="relative space-y-6">
      <span className="absolute bottom-3 left-[19px] top-3 w-0.5 bg-black/5" />
      <motion.span
        className="absolute left-[19px] top-3 w-0.5 origin-top bg-brand-600"
        initial={{ height: 0 }}
        animate={{ height: 56 }}
        transition={{ duration: 0.8, delay: 0.9, ease }}
      />
      {NEXT_STEPS.map(({ icon: Icon, title, text, state }, i) => (
        <motion.li
          key={title}
          className="relative flex items-start gap-4"
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.45, delay: 0.6 + i * 0.1, ease }}
        >
          <span
            className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
              state === "done"
                ? "bg-brand-700 text-white"
                : state === "active"
                  ? "bg-gold text-ink ring-4 ring-gold/20"
                  : "bg-white text-ink/30 ring-1 ring-black/10"
            }`}
          >
            <Icon className="h-4 w-4" />
            {state === "active" && <span className="absolute inset-0 animate-ping rounded-full bg-gold/40" />}
          </span>
          <div className="pt-1">
            <p className={`text-sm font-semibold ${state === "todo" ? "text-ink/50" : ""}`}>{title}</p>
            <p className="text-sm text-ink/50">{text}</p>
          </div>
        </motion.li>
      ))}
    </ol>
  );
}
