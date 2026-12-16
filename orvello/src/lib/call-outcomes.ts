import { CircleCheck, CircleX, PhoneCall, PhoneMissed, TriangleAlert } from "lucide-react";
import type { CallOutcome } from "./types";

// Shared by server and client components (it must not live in a "use client" file: a server component
// importing a plain object from one gets a client reference, not the object).
export const OUTCOME_STYLE: Record<CallOutcome | "none", { label: string; cls: string; icon: typeof CircleCheck }> = {
  confirmed: { label: "Confirmed", cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/20", icon: CircleCheck },
  cancelled: { label: "Cancelled", cls: "bg-red-50 text-red-700 ring-red-600/20", icon: CircleX },
  callback: { label: "Call back later", cls: "bg-amber-50 text-amber-800 ring-amber-600/20", icon: PhoneCall },
  wrong_number: { label: "Wrong number", cls: "bg-amber-50 text-amber-800 ring-amber-600/20", icon: TriangleAlert },
  unreachable: { label: "Not understood", cls: "bg-amber-50 text-amber-800 ring-amber-600/20", icon: PhoneMissed },
  none: { label: "No decision", cls: "bg-slate-100 text-slate-600 ring-slate-500/20", icon: PhoneMissed },
};

export const OUTCOME_KEYS = Object.keys(OUTCOME_STYLE) as (CallOutcome | "none")[];
