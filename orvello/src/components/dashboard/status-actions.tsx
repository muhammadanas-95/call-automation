"use client";

import { useFormStatus } from "react-dom";
import { CircleCheck, CircleX, Loader2, RotateCcw } from "lucide-react";
import { setOrderStatus } from "@/app/dashboard/actions";
import type { OrderStatus } from "@/lib/types";

function SubmitButton({ children, className }: { children: React.ReactNode; className: string }) {
  const { pending } = useFormStatus();
  return (
    <button disabled={pending} className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${className}`}>
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
      {children}
    </button>
  );
}

function StatusForm({ id, status, children, className }: { id: number; status: OrderStatus; children: React.ReactNode; className: string }) {
  return (
    <form action={setOrderStatus}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="status" value={status} />
      <SubmitButton className={className}>{children}</SubmitButton>
    </form>
  );
}

export function StatusActions({ id, status }: { id: number; status: OrderStatus }) {
  if (status !== "pending") {
    return (
      <StatusForm id={id} status="pending" className="border border-slate-200 bg-white text-slate-700 shadow-sm hover:bg-slate-50">
        <RotateCcw className="h-4 w-4" /> Move back to pending
      </StatusForm>
    );
  }
  return (
    <div className="flex gap-2">
      <StatusForm id={id} status="cancelled" className="border border-slate-200 bg-white text-red-600 shadow-sm hover:border-red-200 hover:bg-red-50">
        <CircleX className="h-4 w-4" /> Cancel order
      </StatusForm>
      <StatusForm id={id} status="confirmed" className="bg-brand-700 text-white shadow-sm shadow-brand-700/30 hover:bg-brand-800">
        <CircleCheck className="h-4 w-4" /> Mark confirmed
      </StatusForm>
    </div>
  );
}
