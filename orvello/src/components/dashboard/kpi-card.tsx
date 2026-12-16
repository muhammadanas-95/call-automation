"use client";

import { animate, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";

type Format = "number" | "currency" | "percent";

function fmt(value: number, format: Format) {
  const n = Math.round(value);
  if (format === "currency") {
    if (n >= 1_000_000) return `Rs ${(n / 1_000_000).toFixed(2)}M`;
    return `Rs ${n.toLocaleString("en-PK")}`;
  }
  if (format === "percent") return `${n}%`;
  return n.toLocaleString("en-PK");
}

function useCountUp(target: number) {
  const [display, setDisplay] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const controls = animate(from.current, target, {
      duration: 1.1,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (v) => setDisplay(v),
    });
    from.current = target;
    return () => controls.stop();
  }, [target]);
  return display;
}

export function KpiCard({
  label,
  value,
  format = "number",
  hint,
  icon,
  tone = "slate",
  index = 0,
}: {
  label: string;
  value: number;
  format?: Format;
  hint?: string;
  icon: React.ReactNode;
  tone?: "slate" | "brand" | "amber" | "indigo";
  index?: number;
}) {
  const display = useCountUp(value);
  const tones = {
    slate: "bg-slate-100 text-slate-700",
    brand: "bg-brand-50 text-brand-700",
    amber: "bg-amber-50 text-amber-700",
    indigo: "bg-indigo-50 text-indigo-700",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: index * 0.07, ease: [0.22, 1, 0.36, 1] }}
      className="group relative overflow-hidden rounded-2xl border border-slate-200/70 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-slate-200/60"
    >
      <div className="flex items-start justify-between">
        <p className="text-sm font-medium text-slate-500">{label}</p>
        <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tones[tone]}`}>{icon}</span>
      </div>
      <p className="mt-3 text-[28px] font-semibold leading-none tracking-tight text-slate-900 tabular-nums">
        {fmt(display, format)}
      </p>
      {hint && <p className="mt-2 text-xs text-slate-500">{hint}</p>}
    </motion.div>
  );
}
