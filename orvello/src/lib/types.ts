// Shapes returned by the Laravel API (backend/app/Http/Resources).

export const ORDER_STATUSES = ["pending", "confirmed", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export function isOrderStatus(value: string): value is OrderStatus {
  return (ORDER_STATUSES as readonly string[]).includes(value);
}

export interface Category {
  id: string;
  name: string;
  blurb: string | null;
  image: string | null;
  productCount?: number;
}

export interface Product {
  id: string;
  name: string;
  category: string;
  price: number;
  compareAt: number | null;
  image: string;
  rating: number;
  reviews: number;
  badge: "Bestseller" | "New" | "Hot" | null;
  description: string;
  highlights: string[];
}

export interface OrderItem {
  productId: string;
  name: string;
  image: string | null;
  price: number;
  quantity: number;
}

export interface OrderEvent {
  id: number;
  type: string;
  message: string;
  createdAt: string;
}

export interface Order {
  id: number;
  orderNumber: string;
  customerName: string;
  phone: string;
  city: string;
  address: string;
  notes: string;
  items: OrderItem[];
  subtotal: number;
  shipping: number;
  total: number;
  paymentMethod: "COD";
  status: OrderStatus;
  source: string;
  createdAt: string;
  updatedAt: string;
  statusChangedAt: string | null;
  callAttempts: number;
  lastCallAt: string | null;
  /** When the next retry call is due (undecided calls are retried after 30 min, then 2 h). */
  nextCallAt: string | null;
  /** On fraud hold: no calls until the merchant releases it. */
  held: boolean;
  holdReason: string | null;
  /** When the "still waiting for your reply" WhatsApp reminder goes out. */
  whatsappReminderAt: string | null;
  events?: OrderEvent[];
  calls?: CallRecord[];
  whatsapp?: WhatsAppMessage[];
}

/** One message in the order's WhatsApp conversation. */
export interface WhatsAppMessage {
  id: number;
  direction: "out" | "in";
  kind: string;
  body: string;
  status: "queued" | "sent" | "failed" | "received";
  error: string | null;
  createdAt: string;
  sentAt: string | null;
}

/** What a customer's WhatsApp reply did. */
export type WhatsAppAction = "confirmed" | "cancelled" | "updated" | "update_rejected" | "not_understood" | "ignored";

export interface CallRecord {
  id: number;
  startedAt: string;
  duration: number;
  outcome: CallOutcome | null;
  language: "en" | "ur" | null;
  transcript: { role: "agent" | "customer"; text: string }[];
  hasRecording: boolean;
}

/** A customer's track record, keyed by phone. */
export interface CustomerSummary {
  orders: number;
  confirmed: number;
  cancelled: number;
  pending: number;
  failed: number;
  confirmedValue: number;
  blocked: boolean;
  blockReason: string | null;
  risky: boolean;
}

export interface CustomerRow {
  phone: string;
  name: string;
  city: string;
  orders: number;
  confirmed: number;
  cancelled: number;
  pending: number;
  failed: number;
  confirmedValue: number;
  lastOrderAt: string | null;
  blocked: boolean;
  risky: boolean;
}

export interface CustomerProfile {
  phone: string;
  name: string;
  city: string;
  address: string;
  firstOrderAt: string;
  summary: CustomerSummary;
  orders: {
    id: number;
    orderNumber: string;
    status: OrderStatus;
    total: number;
    items: number;
    createdAt: string;
    callAttempts: number;
    held: boolean;
  }[];
  calls: {
    id: number;
    orderId: number;
    orderNumber: string;
    startedAt: string;
    duration: number;
    outcome: CallOutcome | null;
    hasRecording: boolean;
  }[];
}

export interface Analytics {
  days: number;
  orders: {
    total: number;
    confirmed: number;
    cancelled: number;
    pending: number;
    confirmationRate: number | null;
    confirmedValue: number;
  };
  daily: { date: string; orders: number; confirmed: number; cancelled: number }[];
  calls: {
    total: number;
    decided: number;
    decisionRate: number | null;
    avgDuration: number | null;
    ordersCalled: number;
    firstCallResolution: number | null;
    avgAttemptsToDecide: number | null;
    outcomes: Record<CallOutcome | "none", number>;
    byHour: { hour: number; calls: number; decided: number }[];
  };
  /** What confirming by phone saved. `returnShippingSaved` is an estimate: cancelled orders × cost per parcel. */
  savings: {
    cancelledBeforeShipping: number;
    cancelledValue: number;
    returnCostPerParcel: number;
    returnShippingSaved: number;
    ordersHeld: number;
    callMinutes: number;
  };
}

/** What the customer may see on their receipt page. */
export interface Receipt {
  orderNumber: string;
  firstName: string;
  city: string;
  maskedPhone: string;
  itemCount: number;
  subtotal: number;
  shipping: number;
  total: number;
  status: OrderStatus;
}

export interface OrderStats {
  held: number;
  callsDue: number;
  total: number;
  pending: number;
  confirmed: number;
  cancelled: number;
  confirmedValue: number;
  pendingValue: number;
  today: number;
  avgOrderValue: number;
  confirmationRate: number;
}

export interface DailyPoint {
  date: string;
  label: string;
  orders: number;
  confirmed: number;
}

export interface Overview {
  stats: OrderStats;
  daily: DailyPoint[];
  cities: { city: string; orders: number }[];
}

export type CallOutcome = "confirmed" | "cancelled" | "callback" | "wrong_number" | "unreachable";

/** A finished AI call, WhatsApp reply or new order, for the dashboard's notification bell. */
export interface DashboardNotification {
  id: number;
  kind: "call" | "order" | "held" | "exhausted" | "whatsapp";
  /** The call's outcome, or for "whatsapp" what the reply did. */
  outcome: CallOutcome | WhatsAppAction | null;
  message: string;
  orderId: number;
  orderNumber: string;
  customerName: string;
  total: number;
  status: OrderStatus;
  createdAt: string;
}
