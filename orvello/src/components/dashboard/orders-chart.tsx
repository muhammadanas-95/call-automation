"use client";

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DailyPoint } from "@/lib/types";

const STROKE = "#0d8f68";

function ChartTooltip({ active, payload }: { active?: boolean; payload?: { payload: DailyPoint }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0]!.payload;
  const rate = p.orders ? Math.round((p.confirmed / p.orders) * 100) : 0;
  return (
    <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs shadow-xl">
      <p className="font-semibold text-slate-900">{p.label}</p>
      <p className="mt-1.5 flex items-center gap-2 text-slate-600">
        <span className="h-2 w-2 rounded-full" style={{ background: STROKE }} />
        <span className="font-semibold text-slate-900 tabular-nums">{p.orders}</span> orders
      </p>
      <p className="mt-0.5 text-slate-500 tabular-nums">
        {p.confirmed} confirmed · {rate}%
      </p>
    </div>
  );
}

export function OrdersChart({ data }: { data: DailyPoint[] }) {
  return (
    <div className="h-64 w-full xl:h-full xl:min-h-64">
      <ResponsiveContainer width="100%" height="100%" initialDimension={{ width: 600, height: 256 }}>
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
          <defs>
            <linearGradient id="ordersFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={STROKE} stopOpacity={0.22} />
              <stop offset="100%" stopColor={STROKE} stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#e2e8f0" strokeDasharray="0" />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "#64748b" }}
            interval="preserveStartEnd"
            minTickGap={24}
          />
          <YAxis
            allowDecimals={false}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "#64748b" }}
            width={40}
          />
          <Tooltip
            content={<ChartTooltip />}
            cursor={{ stroke: "#94a3b8", strokeWidth: 1, strokeDasharray: "4 4" }}
          />
          <Area
            type="monotone"
            dataKey="orders"
            stroke={STROKE}
            strokeWidth={2}
            fill="url(#ordersFill)"
            activeDot={{ r: 5, stroke: "#fff", strokeWidth: 2, fill: STROKE }}
            animationDuration={1100}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
