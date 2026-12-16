import { Fragment, type ReactNode } from "react";
import { AlertCircle, Check, Clock, MessageCircle } from "lucide-react";
import { formatDateTime } from "@/lib/format";
import type { WhatsAppMessage } from "@/lib/types";

const KIND_LABEL: Record<string, string> = {
  summary: "Order details",
  address: "Address · confirm or cancel",
  update_help: "How to change details",
  confirm: "Confirm, cancel or change",
  reminder: "Reminder",
  updated: "Details updated",
  confirmed: "Confirmation",
  cancelled: "Cancellation",
  held: "On hold",
};

/** WhatsApp's own formatting: *bold* and _italic_. Everything else is plain text. */
function formatted(text: string): ReactNode[] {
  return text.split(/(\*[^*\n]+\*|_[^_\n]+_)/g).map((part, i) => {
    if (part.length > 2 && part.startsWith("*") && part.endsWith("*")) return <strong key={i}>{part.slice(1, -1)}</strong>;
    if (part.length > 2 && part.startsWith("_") && part.endsWith("_")) return <em key={i}>{part.slice(1, -1)}</em>;
    return <Fragment key={i}>{part}</Fragment>;
  });
}

function Status({ message }: { message: WhatsAppMessage }) {
  if (message.status === "failed") {
    return (
      <span className="inline-flex items-center gap-1 text-red-600" title={message.error ?? undefined}>
        <AlertCircle className="h-3 w-3" /> Not sent
      </span>
    );
  }
  if (message.status === "queued") {
    return (
      <span className="inline-flex items-center gap-1" title="Waiting for the WhatsApp worker">
        <Clock className="h-3 w-3" /> Sending
      </span>
    );
  }
  return message.direction === "out" ? <Check className="h-3 w-3 text-sky-600" aria-label="Sent" /> : null;
}

/** The order's WhatsApp conversation, as the customer sees it. */
export function WhatsAppChat({ messages }: { messages: WhatsAppMessage[] }) {
  if (messages.length === 0) return null;
  const replies = messages.filter((m) => m.direction === "in").length;
  const failed = messages.find((m) => m.status === "failed");

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-sm">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
        <h2 className="flex items-center gap-2 font-semibold">
          <MessageCircle className="h-4 w-4 text-emerald-600" /> WhatsApp
        </h2>
        <p className="text-xs text-slate-500">
          {messages.length - replies} sent · {replies} {replies === 1 ? "reply" : "replies"}
        </p>
      </div>

      {failed && (
        <p className="flex items-start gap-2 border-b border-red-100 bg-red-50 px-5 py-3 text-xs text-red-700">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>Some messages weren&apos;t delivered: {failed.error ?? "the WhatsApp provider refused them"}.</span>
        </p>
      )}

      {/* Newest last, like WhatsApp. column-reverse keeps the scroll pinned to the newest message. */}
      <div className="flex max-h-[32rem] flex-col-reverse overflow-y-auto bg-[#efeae2]">
        <ol className="space-y-2.5 px-3 py-4 sm:px-5">
          {messages.map((m) => {
            const out = m.direction === "out";
            return (
              <li key={m.id} className={`flex ${out ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[88%] rounded-xl px-3 py-2 text-[13px] leading-relaxed text-slate-900 shadow-sm sm:max-w-[75%] ${
                    out ? "rounded-tr-sm bg-[#d9fdd3]" : "rounded-tl-sm bg-white"
                  }`}
                >
                  {out && KIND_LABEL[m.kind] && (
                    <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-emerald-800/70">{KIND_LABEL[m.kind]}</p>
                  )}
                  <p className="whitespace-pre-wrap break-words">{formatted(m.body)}</p>
                  <p className="mt-1 flex items-center justify-end gap-1.5 text-[10px] text-slate-500 tabular-nums">
                    {formatDateTime(m.sentAt ?? m.createdAt)}
                    <Status message={m} />
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}
