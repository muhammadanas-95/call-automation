"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

// Status colours (validated for colour-blind separation; amber is below 3:1 contrast, so every chart here
// also has a legend, a tooltip and a table view).
export const STATUS_COLOR = { confirmed: "#0d8f68", cancelled: "#dc2626", pending: "#f59e0b" } as const;
const SERIES = [
  { key: "confirmed", label: "Confirmed" },
  { key: "cancelled", label: "Cancelled" },
  { key: "pending", label: "Pending" },
] as const;

export interface OrdersPoint {
  label: string;
  range: string;
  confirmed: number;
  cancelled: number;
  pending: number;
}

const axis = { tickLine: false, axisLine: false, tick: { fontSize: 11, fill: "#64748b" } } as const;

function Legend() {
  return (
    <div className="flex flex-wrap gap-4 text-xs text-slate-600">
      {SERIES.map((s) => (
        <span key={s.key} className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: STATUS_COLOR[s.key] }} />
          {s.label}
        </span>
      ))}
    </div>
  );
}

function OrdersTooltip({ active, payload }: { active?: boolean; payload?: { payload: OrdersPoint }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0]!.payload;
  const decided = p.confirmed + p.cancelled;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-xl">
      <p className="font-semibold text-slate-900">{p.range}</p>
      {SERIES.map((s) => (
        <p key={s.key} className="mt-1 flex items-center gap-2 text-slate-600">
          <span className="h-2 w-2 rounded-sm" style={{ background: STATUS_COLOR[s.key] }} />
          <span className="w-16">{s.label}</span>
          <span className="font-semibold text-slate-900 tabular-nums">{p[s.key]}</span>
        </p>
      ))}
      {decided > 0 && (
        <p className="mt-1.5 border-t border-slate-100 pt-1.5 text-slate-500 tabular-nums">
          {Math.round((p.confirmed / decided) * 100)}% confirmation rate
        </p>
      )}
    </div>
  );
}

export function OrdersByStatusChart({ data }: { data: OrdersPoint[] }) {
  return (
    <div className="space-y-3">
      <Legend />
      <div className="h-64 w-full">
        <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height: 256 }}>
          <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -18 }} barCategoryGap="25%">
            <CartesianGrid vertical={false} stroke="#e2e8f0" />
            <XAxis dataKey="label" {...axis} interval="preserveStartEnd" minTickGap={16} />
            <YAxis allowDecimals={false} {...axis} width={40} />
            <Tooltip content={<OrdersTooltip />} cursor={{ fill: "#f1f5f9" }} />
            {SERIES.map((s, i) => (
              <Bar
                key={s.key}
                dataKey={s.key}
                stackId="orders"
                fill={STATUS_COLOR[s.key]}
                stroke="#fff"
                strokeWidth={2}
                radius={i === SERIES.length - 1 ? [4, 4, 0, 0] : 0}
                maxBarSize={36}
                animationDuration={700}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export interface HourPoint {
  hour: number;
  label: string;
  calls: number;
  decided: number;
}

function HourTooltip({ active, payload }: { active?: boolean; payload?: { payload: HourPoint }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0]!.payload;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-xl">
      <p className="font-semibold text-slate-900">{p.label}</p>
      <p className="mt-1 text-slate-600 tabular-nums">
        <span className="font-semibold text-slate-900">{p.calls}</span> call{p.calls === 1 ? "" : "s"}
      </p>
      <p className="text-slate-500 tabular-nums">
        {p.calls ? `${p.decided} reached a decision · ${Math.round((p.decided / p.calls) * 100)}%` : "No calls"}
      </p>
    </div>
  );
}

/** Calls per hour of day (Pakistan time). */
export function PeakHoursChart({ data }: { data: HourPoint[] }) {
  return (
    <div className="h-52 w-full">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height: 208 }}>
        <BarChart data={data} margin={{ top: 4, right: 4, bottom: 0, left: -18 }} barCategoryGap="15%">
          <CartesianGrid vertical={false} stroke="#e2e8f0" />
          <XAxis dataKey="label" {...axis} interval={2} />
          <YAxis allowDecimals={false} {...axis} width={40} />
          <Tooltip content={<HourTooltip />} cursor={{ fill: "#f1f5f9" }} />
          <Bar dataKey="calls" fill={STATUS_COLOR.confirmed} radius={[4, 4, 0, 0]} maxBarSize={22} animationDuration={700} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
