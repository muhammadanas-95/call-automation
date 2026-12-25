"use client";

import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import {
  AudioLines,
  Brain,
  CircleCheck,
  CircleX,
  Headphones,
  Loader2,
  MessageCircle,
  Mic,
  PhoneCall,
  PhoneOff,
  Sparkles,
  Timer,
  TriangleAlert,
} from "lucide-react";
import { refreshOrder } from "@/app/dashboard/actions";
import { DEMO } from "@/lib/demo/script";
import { REFRESH_EVENT } from "../notification-bell";
import { useDemoCall } from "./use-demo-call";
import {
  type Analysis,
  type CallChannel,
  type CallPhase,
  type Metrics,
  type Outcome,
  useVoiceCall,
} from "./use-voice-call";

const useCall: (orderId: number) => ReturnType<typeof useVoiceCall> & Partial<ReturnType<typeof useDemoCall>> = DEMO
  ? useDemoCall
  : useVoiceCall;

const PHASE_LABEL: Record<CallPhase, string> = {
  idle: "Ready to call",
  connecting: "Connecting…",
  ringing: "Ringing on WhatsApp…",
  listening: "Listening",
  thinking: "Thinking…",
  speaking: "Agent speaking",
  ended: "Call ended",
  error: "Call failed",
};

const OUTCOME: Record<Outcome, { label: string; tone: string; icon: typeof CircleCheck }> = {
  confirmed: { label: "Customer confirmed the order", tone: "bg-emerald-500/15 text-emerald-300", icon: CircleCheck },
  cancelled: { label: "Customer cancelled the order", tone: "bg-red-500/15 text-red-300", icon: CircleX },
  callback: { label: "Customer asked for a call back", tone: "bg-amber-500/15 text-amber-200", icon: PhoneCall },
  wrong_number: { label: "Wrong number", tone: "bg-amber-500/15 text-amber-200", icon: TriangleAlert },
  unreachable: { label: "Couldn't understand the customer", tone: "bg-amber-500/15 text-amber-200", icon: TriangleAlert },
};

function Orb({ phase, level }: { phase: CallPhase; level: number }) {
  const active = phase === "listening" || phase === "speaking" || phase === "thinking";
  return (
    <div className="relative mx-auto flex h-28 w-28 items-center justify-center">
      {active && (
        <motion.span
          className={`absolute inset-0 rounded-full ${phase === "speaking" ? "bg-gold/25" : "bg-brand-500/25"}`}
          animate={{ scale: phase === "listening" ? 1 + level * 0.6 : [1, 1.25, 1], opacity: [0.6, 0.25, 0.6] }}
          transition={phase === "listening" ? { duration: 0.12 } : { duration: 1.6, repeat: Infinity }}
        />
      )}
      <motion.div
        className={`relative flex h-20 w-20 items-center justify-center rounded-full shadow-2xl ${
          phase === "speaking"
            ? "bg-gradient-to-br from-gold to-amber-600 shadow-amber-900/50"
            : phase === "error"
              ? "bg-red-600"
              : "bg-gradient-to-br from-brand-500 to-brand-800 shadow-brand-900/60"
        }`}
        animate={phase === "thinking" ? { rotate: 360 } : { rotate: 0 }}
        transition={phase === "thinking" ? { duration: 2, repeat: Infinity, ease: "linear" } : { duration: 0.3 }}
      >
        {phase === "thinking" ? (
          <Brain className="h-8 w-8 text-white" />
        ) : phase === "speaking" ? (
          <AudioLines className="h-8 w-8 text-ink" />
        ) : phase === "connecting" || phase === "ringing" ? (
          <Loader2 className="h-8 w-8 animate-spin text-white" />
        ) : phase === "listening" ? (
          <Mic className="h-8 w-8 text-white" />
        ) : (
          <PhoneCall className="h-8 w-8 text-white" />
        )}
      </motion.div>
    </div>
  );
}

const INTENT_LABEL: Record<string, string> = {
  confirm: "Agreed",
  cancel: "Wants to cancel",
  change_address: "New address",
  change_phone: "New phone number",
  question: "Asked a question",
  callback_later: "Call back later",
  wrong_person: "Wrong person",
  hold: "Asked to wait",
  filler: "Just listening (hmm)",
  off_topic: "Off topic",
  unclear: "Not understood",
};

const STAGE_LABEL: Record<string, string> = {
  confirm_order: "Confirming the order",
  clarify_no: "Cancel or change?",
  collect_address: "Taking the new address",
  confirm_address: "Checking the new address",
  verify: "Double-checking",
  done: "Decision made",
};

/** What the agent made of the last reply: the part of the call a viewer can't otherwise see. */
function Understanding({ a }: { a: Analysis | null }) {
  if (!a?.intent) return null;
  const cells = [
    ["Understood", INTENT_LABEL[a.intent] ?? a.intent],
    ["Next step", (a.stage && STAGE_LABEL[a.stage]) ?? "—"],
    ["Language", a.language === "ur" ? "Urdu" : a.language === "en" ? "English" : "—"],
  ];
  return (
    <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-xl bg-white/10 text-center" aria-live="polite">
      {cells.map(([label, value]) => (
        <div key={label} className="bg-[#0b1411] px-1.5 py-2">
          <dt className="text-[10px] font-semibold uppercase tracking-wider text-white/35">{label}</dt>
          <dd className="mt-0.5 text-xs font-medium text-white/85">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** How fast the agent answered the last reply, split by pipeline stage. Hidden until a measurement arrives. */
function ResponseTime({ m }: { m: Metrics | null }) {
  if (typeof m?.stt_ms !== "number" || typeof m.llm_ms !== "number") return null;
  // No voice figure in text-only mode (or when the customer interrupted before audio started).
  const parts: [string, number][] = [
    ["Hearing", m.stt_ms],
    ["Understanding", m.llm_ms],
  ];
  if (typeof m.tts_first_audio_ms === "number") parts.push(["Voice", m.tts_first_audio_ms]);
  const total = parts.reduce((n, [, ms]) => n + ms, 0);
  return (
    <div className="text-xs text-white/45">
      <p className="flex items-center justify-center gap-1.5">
        <Timer className="h-3.5 w-3.5" />
        Agent replied in{" "}
        <span className={`font-semibold tabular-nums ${total <= 2000 ? "text-emerald-300" : "text-amber-300"}`}>
          {(total / 1000).toFixed(1)} s
        </span>
      </p>
      <p className="mt-1 text-center text-[11px] tabular-nums text-white/35">
        {parts.map(([label, ms]) => `${label} ${ms} ms`).join(" · ")}
      </p>
    </div>
  );
}

export function AiCallPanel({
  orderId,
  firstName,
  pending,
  held = false,
  whatsAppCalls = false,
  phone,
}: {
  orderId: number;
  firstName: string;
  pending: boolean;
  held?: boolean;
  /** GREEN-API Calls is configured, so the agent can ring the customer on WhatsApp. */
  whatsAppCalls?: boolean;
  phone?: string;
}) {
  const call = useCall(orderId);
  const [lang, setLang] = useState<"en" | "ur">("en");
  const [channel, setChannel] = useState<CallChannel>(whatsAppCalls ? "whatsapp" : "browser");
  const scroller = useRef<HTMLDivElement>(null);
  const live = call.phase !== "idle" && call.phase !== "ended" && call.phase !== "error";

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: "smooth" });
  }, [call.transcript.length]);

  // Links that say "take the call" end in #ai-call. The browser doesn't jump there after a redirect into a
  // streamed page, and on a phone this panel sits below the order, so bring it into view ourselves.
  useEffect(() => {
    if (window.location.hash === "#ai-call") {
      document.getElementById("ai-call")?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, []);

  // As soon as the result is saved (not after the goodbye finishes playing), pull the new status from Laravel;
  // once more when the call has ended so the call log shows up too.
  const saved = call.outcome?.saved ?? false;
  useEffect(() => {
    if (saved || call.phase === "ended") {
      // revalidatePath in the action sends the fresh page back with its response — no extra router.refresh().
      refreshOrder(orderId);
    }
    if (call.phase === "ended") window.dispatchEvent(new Event(REFRESH_EVENT)); // update the bell now
  }, [saved, call.phase, orderId]);

  const result = call.outcome ? OUTCOME[call.outcome.outcome] : null;

  return (
    <section id="ai-call" className="relative scroll-mt-24 overflow-hidden rounded-2xl bg-[#0b1411] p-5 text-white shadow-sm">
      <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-brand-600/30 blur-3xl" />

      <div className="relative flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-gold" />
          <h3 className="truncate whitespace-nowrap font-semibold">AI confirmation call</h3>
        </div>
        {call.modes && (
          <span
            className="shrink-0 rounded-md bg-gold/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-gold"
            title={`Speech: ${call.modes.stt} · Brain: ${call.modes.llm} · Voice: ${call.modes.tts ? "on" : "text only"}`}
          >
            English · اردو
          </span>
        )}
      </div>

      {call.phase === "idle" ? (
        <div className="relative">
          {whatsAppCalls && (
            <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl bg-white/[0.06] p-1" role="radiogroup" aria-label="Call by">
              {(
                [
                  ["whatsapp", "WhatsApp call", MessageCircle],
                  ["browser", "Browser test", Mic],
                ] as const
              ).map(([value, label, Icon]) => (
                <button
                  key={value}
                  role="radio"
                  aria-checked={channel === value}
                  onClick={() => setChannel(value)}
                  className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-sm font-medium transition ${
                    channel === value ? "bg-white text-slate-900 shadow" : "text-white/60 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" /> {label}
                </button>
              ))}
            </div>
          )}
          {channel === "whatsapp" ? (
            <p className="mt-3 text-sm text-white/55">
              The agent rings {firstName} on WhatsApp{phone ? ` (${phone})` : ""}, confirms the order and address, then
              updates this order automatically. You hear both sides here; keep this tab open until the call ends.
            </p>
          ) : DEMO ? (
            <p className="mt-1 text-sm text-white/55">
              A scripted demo of the call. You play {firstName}: pick what to say, and the agent answers and updates this
              order automatically. In the full product, customers simply talk to the AI in English, Urdu or Roman Urdu.
            </p>
          ) : (
            <p className="mt-1 text-sm text-white/55">
              Test the voice agent in your browser. You play {firstName}: speak into your mic and the agent confirms the
              order and address, then updates this order automatically. Answer in English, Urdu or Roman Urdu.
            </p>
          )}
          <div className="mt-4">
            <p className="mb-1.5 text-xs text-white/45">Open the call in</p>
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-white/[0.06] p-1" role="radiogroup" aria-label="Call language">
              {(
                [
                  ["en", "English"],
                  ["ur", "اردو · Urdu"],
                ] as const
              ).map(([value, label]) => (
                <button
                  key={value}
                  role="radio"
                  aria-checked={lang === value}
                  onClick={() => setLang(value)}
                  className={`rounded-lg py-1.5 text-sm font-medium transition ${
                    lang === value ? "bg-white text-slate-900 shadow" : "text-white/60 hover:text-white"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {!DEMO && <p className="mt-1.5 text-[11px] text-white/35">The agent switches if the customer answers in the other language.</p>}
          </div>
          {held && (
            <p className="mt-3 rounded-lg bg-red-500/15 px-3 py-2 text-xs text-red-200">
              This order is on hold. Release it above before calling.
            </p>
          )}
          {!pending && (
            <p className="mt-3 rounded-lg bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              This order is already decided — a call will still update it.
            </p>
          )}
          {channel === "browser" && !DEMO && (
            <p className="mt-3 flex items-center gap-2 text-xs text-white/40">
              <Headphones className="h-3.5 w-3.5" /> Use headphones so the agent doesn&apos;t hear itself.
            </p>
          )}
          <motion.button
            whileTap={{ scale: 0.98 }}
            onClick={() => call.start(lang, channel)}
            disabled={held}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand-600 to-brand-700 py-2.5 text-sm font-semibold shadow-lg shadow-brand-900/50 hover:from-brand-500 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <PhoneCall className="h-4 w-4" /> {channel === "whatsapp" ? "Call on WhatsApp" : "Start AI call"}
          </motion.button>
        </div>
      ) : (
        <div className="relative mt-4 space-y-4">
          <Orb phase={call.phase} level={call.level} />
          <p className="text-center text-sm font-medium text-white/80">
            {call.customerSpeaking && call.phase === "listening"
              ? channel === "whatsapp"
                ? `${firstName} is speaking…`
                : "You're speaking…"
              : PHASE_LABEL[call.phase]}
          </p>

          <div ref={scroller} className="max-h-64 space-y-2 overflow-y-auto pr-1">
            <AnimatePresence initial={false}>
              {call.transcript.map((line) => (
                <motion.div
                  key={line.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  className={`flex ${line.role === "agent" ? "justify-start" : "justify-end"}`}
                >
                  <p
                    dir="auto"
                    className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm leading-relaxed ${
                      line.role === "agent" ? "rounded-tl-sm bg-white/10 text-white" : "rounded-tr-sm bg-brand-600 text-white"
                    }`}
                  >
                    {line.text}
                  </p>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>

          {call.replies && call.replies.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs text-white/45">Reply as {firstName}</p>
              {call.replies.map((r) => (
                <button
                  key={r.key}
                  dir="auto"
                  onClick={() => call.reply?.(r.key)}
                  className="block w-full rounded-xl bg-white/[0.06] px-3 py-2 text-start text-sm text-white/85 ring-1 ring-inset ring-white/10 hover:bg-white/15"
                >
                  {r.text}
                </button>
              ))}
            </div>
          )}

          <Understanding a={call.analysis} />
          <ResponseTime m={call.metrics} />

          {call.error && (
            <p className="flex gap-2 rounded-lg bg-red-500/15 px-3 py-2 text-xs text-red-200">
              <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {call.error}
            </p>
          )}

          {result && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              className={`flex items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-medium ${result.tone}`}
            >
              <result.icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{result.label}</span>
              {call.outcome?.saved && <span className="text-[11px] opacity-70">Saved to order</span>}
            </motion.div>
          )}

          {live ? (
            <button
              onClick={call.hangup}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-600 py-2.5 text-sm font-semibold hover:bg-red-700"
            >
              <PhoneOff className="h-4 w-4" /> End call
            </button>
          ) : (
            <button
              onClick={() => call.start(lang, channel)}
              disabled={held}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-white/10 py-2.5 text-sm font-semibold hover:bg-white/15"
            >
              <PhoneCall className="h-4 w-4" /> Call again
            </button>
          )}
        </div>
      )}
    </section>
  );
}
