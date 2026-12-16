"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { ChevronDown, Download } from "lucide-react";
import { OUTCOME_STYLE } from "@/lib/call-outcomes";
import { formatDateTime, formatDuration } from "@/lib/format";
import type { CallOutcome, CallRecord } from "@/lib/types";


export function OutcomeBadge({ outcome }: { outcome: CallOutcome | null }) {
  const s = OUTCOME_STYLE[outcome ?? "none"];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${s.cls}`}>
      <s.icon className="h-3 w-3" />
      {s.label}
    </span>
  );
}

function CallRow({ call, index }: { call: CallRecord; index: number }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="px-5 py-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <p className="text-sm font-medium text-slate-900">Call {index + 1}</p>
        <OutcomeBadge outcome={call.outcome} />
        <p className="text-xs text-slate-500 tabular-nums">
          {formatDateTime(call.startedAt)} · {formatDuration(call.duration)}
          {call.language === "ur" ? " · Urdu" : call.language === "en" ? " · English" : ""}
        </p>
      </div>

      {call.hasRecording ? (
        <div className="mt-3 flex items-center gap-2">
          {/* preload="none": recordings load only when the owner presses play */}
          <audio controls preload="none" src={`/dashboard/recordings/${call.id}`} className="h-9 w-full min-w-0" />
          <a
            href={`/dashboard/recordings/${call.id}`}
            download={`call-${call.id}.wav`}
            className="shrink-0 rounded-lg border border-slate-200 p-2 text-slate-500 hover:text-slate-900"
            aria-label="Download recording"
            title="Download recording"
          >
            <Download className="h-4 w-4" />
          </a>
        </div>
      ) : (
        <p className="mt-2 text-xs text-slate-400">No recording for this call.</p>
      )}

      {call.transcript.length > 0 && (
        <button
          onClick={() => setOpen((v) => !v)}
          className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-brand-700 hover:text-brand-800"
          aria-expanded={open}
        >
          {open ? "Hide transcript" : `Show transcript (${call.transcript.length} lines)`}
          <ChevronDown className={`h-3.5 w-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
      )}
      <AnimatePresence initial={false}>
        {open && (
          <motion.ol
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="mt-3 space-y-2 overflow-hidden"
          >
            {call.transcript.map((line, i) => (
              <li key={i} className={`flex ${line.role === "agent" ? "justify-start" : "justify-end"}`}>
                <p
                  dir="auto"
                  className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed ${
                    line.role === "agent" ? "rounded-tl-sm bg-slate-100 text-slate-800" : "rounded-tr-sm bg-brand-600 text-white"
                  }`}
                >
                  <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider opacity-60">
                    {line.role === "agent" ? "Agent" : "Customer"}
                  </span>
                  {line.text}
                </p>
              </li>
            ))}
          </motion.ol>
        )}
      </AnimatePresence>
    </li>
  );
}

export function CallHistory({ calls }: { calls: CallRecord[] }) {
  return (
    <section className="rounded-2xl border border-slate-200/70 bg-white shadow-sm">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <h3 className="font-semibold">Calls</h3>
        <span className="text-sm text-slate-500">
          {calls.length} call{calls.length === 1 ? "" : "s"} · recordings and transcripts
        </span>
      </div>
      {calls.length === 0 ? (
        <p className="px-5 py-6 text-sm text-slate-500">No calls yet. Start one from the AI confirmation call panel.</p>
      ) : (
        <ol className="divide-y divide-slate-100">
          {[...calls].reverse().map((call) => (
            <CallRow key={call.id} call={call} index={calls.indexOf(call)} />
          ))}
        </ol>
      )}
    </section>
  );
}
