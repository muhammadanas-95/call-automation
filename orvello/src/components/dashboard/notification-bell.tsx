"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bell,
  BellRing,
  CircleCheck,
  CircleX,
  MessageCircle,
  MessageCircleWarning,
  PhoneCall,
  PhoneMissed,
  ShieldAlert,
  ShoppingBag,
  TimerOff,
  TriangleAlert,
} from "lucide-react";
import { loadNotifications } from "@/app/dashboard/actions";
import { formatPKR, timeAgo } from "@/lib/format";
import type { CallOutcome, DashboardNotification, WhatsAppAction } from "@/lib/types";

const POLL_MS = 15_000;
const SEEN_KEY = "orvello-notifications-seen";
/** Fired by the call panel when a call ends, so the bell updates right away. */
export const REFRESH_EVENT = "orvello:notifications";

const CALL: Record<CallOutcome, { title: string; icon: typeof CircleCheck; cls: string }> = {
  confirmed: { title: "confirmed the order", icon: CircleCheck, cls: "bg-emerald-100 text-emerald-700" },
  cancelled: { title: "cancelled the order", icon: CircleX, cls: "bg-red-100 text-red-700" },
  callback: { title: "asked for a call back", icon: PhoneCall, cls: "bg-amber-100 text-amber-700" },
  wrong_number: { title: "— wrong number", icon: TriangleAlert, cls: "bg-amber-100 text-amber-700" },
  unreachable: { title: "couldn't be understood", icon: PhoneMissed, cls: "bg-amber-100 text-amber-700" },
};

const WHATSAPP: Record<WhatsAppAction, { title: string; icon: typeof CircleCheck; cls: string }> = {
  confirmed: { title: "confirmed the order", icon: CircleCheck, cls: "bg-emerald-100 text-emerald-700" },
  cancelled: { title: "cancelled the order", icon: CircleX, cls: "bg-red-100 text-red-700" },
  updated: { title: "updated their delivery details", icon: MessageCircle, cls: "bg-sky-100 text-sky-700" },
  update_rejected: { title: "sent an update in the wrong format", icon: MessageCircleWarning, cls: "bg-amber-100 text-amber-700" },
  not_understood: { title: "sent a message", icon: MessageCircle, cls: "bg-slate-100 text-slate-600" },
  ignored: { title: "sent a message", icon: MessageCircle, cls: "bg-slate-100 text-slate-600" },
};

function describe(n: DashboardNotification) {
  if (n.kind === "order") {
    return { title: `New order from ${n.customerName}`, icon: ShoppingBag, cls: "bg-indigo-100 text-indigo-700" };
  }
  if (n.kind === "held") {
    return { title: `On hold: order from ${n.customerName}`, icon: ShieldAlert, cls: "bg-red-100 text-red-700" };
  }
  if (n.kind === "exhausted") {
    return { title: `No decision after 3 calls: ${n.customerName}`, icon: TimerOff, cls: "bg-amber-100 text-amber-700" };
  }
  if (n.kind === "whatsapp") {
    const w = WHATSAPP[(n.outcome as WhatsAppAction | null) ?? "ignored"] ?? WHATSAPP.ignored;
    return { ...w, title: `WhatsApp: ${n.customerName} ${w.title}` };
  }
  const c = n.outcome ? CALL[n.outcome as CallOutcome] : null;
  return c
    ? { ...c, title: `AI call: ${n.customerName} ${c.title}` }
    : { title: `AI call with ${n.customerName} ended`, icon: PhoneMissed, cls: "bg-slate-100 text-slate-600" };
}

function readSeen(): number {
  try {
    return Number(localStorage.getItem(SEEN_KEY)) || 0;
  } catch {
    return 0;
  }
}

function writeSeen(id: number) {
  try {
    localStorage.setItem(SEEN_KEY, String(id));
  } catch {
    /* private mode: unread state just isn't remembered */
  }
}

export function NotificationBell() {
  const router = useRouter();
  const [items, setItems] = useState<DashboardNotification[]>([]);
  // Lazy initialisers: the first render has no items, so server and client markup still match.
  const [seen, setSeen] = useState(() => (typeof window === "undefined" ? 0 : readSeen()));
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(0);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(() =>
    typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported",
  );
  const newest = useRef<number | null>(null); // newest id we've already shown; null until the first load
  const box = useRef<HTMLDivElement>(null);

  const poll = useCallback(async () => {
    const list = await loadNotifications();
    if (!list) return;
    setItems(list);
    setNow(Date.now());

    const top = list[0]?.id ?? 0;
    if (newest.current !== null && top > newest.current && "Notification" in window && Notification.permission === "granted") {
      // Desktop alert for each call that finished and each WhatsApp reply since the last check.
      for (const n of list.filter((x) => x.id > newest.current! && (x.kind === "call" || x.kind === "whatsapp")).reverse()) {
        const alert = new Notification(describe(n).title, {
          body: `${n.orderNumber} · ${formatPKR(n.total)}`,
          tag: `orvello-${n.id}`,
        });
        alert.onclick = () => {
          window.focus();
          router.push(`/dashboard/orders/${n.orderId}`);
        };
      }
    }
    newest.current = Math.max(newest.current ?? 0, top);
  }, [router]);

  useEffect(() => {
    const first = setTimeout(poll, 0);
    const timer = setInterval(poll, POLL_MS);
    const onFocus = () => poll();
    window.addEventListener("focus", onFocus);
    window.addEventListener(REFRESH_EVENT, onFocus);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener(REFRESH_EVENT, onFocus);
    };
  }, [poll]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const unread = items.filter((n) => n.id > seen).length;

  function toggle() {
    const next = !open;
    setOpen(next);
    if (next && items[0]) {
      setSeen(items[0].id);
      writeSeen(items[0].id);
    }
  }

  async function enableAlerts() {
    if (!("Notification" in window)) return;
    setPermission(await Notification.requestPermission());
  }

  return (
    <div ref={box} className="relative">
      <button
        onClick={toggle}
        className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-500 shadow-sm hover:text-slate-900"
        aria-label={unread ? `${unread} new notifications` : "Notifications"}
        aria-expanded={open}
      >
        {unread ? <BellRing className="h-4 w-4 text-slate-900" /> : <Bell className="h-4 w-4" />}
        {unread > 0 && (
          <span className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white ring-2 ring-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={{ duration: 0.15 }}
            className="absolute right-0 top-12 z-50 w-[22rem] max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
              <p className="text-sm font-semibold text-slate-900">Notifications</p>
              {permission === "default" && (
                <button onClick={enableAlerts} className="text-xs font-medium text-brand-700 hover:text-brand-800">
                  Turn on desktop alerts
                </button>
              )}
              {permission === "granted" && <span className="text-[11px] text-slate-400">Desktop alerts on</span>}
            </div>
            {items.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-slate-500">No calls or orders yet.</p>
            ) : (
              <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
                {items.map((n) => {
                  const d = describe(n);
                  return (
                    <li key={n.id}>
                      <Link
                        href={`/dashboard/orders/${n.orderId}`}
                        onClick={() => setOpen(false)}
                        className="flex gap-3 px-4 py-3 hover:bg-slate-50"
                      >
                        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${d.cls}`}>
                          <d.icon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-sm font-medium text-slate-900">{d.title}</span>
                          <span className="block text-xs text-slate-500">
                            {n.orderNumber} · {formatPKR(n.total)} · {timeAgo(n.createdAt, now)}
                          </span>
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
