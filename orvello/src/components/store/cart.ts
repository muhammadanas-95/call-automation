"use client";

import { useSyncExternalStore } from "react";
import { shippingFor } from "@/lib/store";
import type { Product } from "@/lib/types";

/** A cart line keeps a snapshot of the product for display; the backend re-prices every order. */
export interface CartLine {
  productId: string;
  name: string;
  price: number;
  compareAt: number | null;
  image: string;
  quantity: number;
}

interface CartState {
  lines: CartLine[];
  open: boolean;
}

const KEY = "noor-cart-v2";
const SERVER_STATE: CartState = { lines: [], open: false };
const MAX_QTY = 20;

let state: CartState = SERVER_STATE;
let loaded = false;
const listeners = new Set<() => void>();

function isLine(x: unknown): x is CartLine {
  const l = x as CartLine;
  return !!l && typeof l.productId === "string" && typeof l.price === "number" && typeof l.quantity === "number";
}

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = window.localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    state = { lines: Array.isArray(parsed) ? parsed.filter(isLine) : [], open: false };
  } catch {
    state = { lines: [], open: false };
  }
}

function set(next: CartState) {
  state = next;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next.lines));
  } catch {
    /* storage unavailable — cart lives for this tab only */
  }
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const cart = {
  add(product: Product, quantity = 1, openDrawer = true) {
    load();
    const existing = state.lines.find((l) => l.productId === product.id);
    const snapshot = {
      productId: product.id,
      name: product.name,
      price: product.price,
      compareAt: product.compareAt,
      image: product.image,
    };
    const lines = existing
      ? state.lines.map((l) =>
          l.productId === product.id
            ? { ...l, ...snapshot, quantity: Math.min(MAX_QTY, l.quantity + quantity) }
            : l,
        )
      : [...state.lines, { ...snapshot, quantity: Math.min(MAX_QTY, quantity) }];
    set({ lines, open: openDrawer || state.open });
  },
  setQuantity(productId: string, quantity: number) {
    const lines =
      quantity <= 0
        ? state.lines.filter((l) => l.productId !== productId)
        : state.lines.map((l) =>
            l.productId === productId ? { ...l, quantity: Math.min(MAX_QTY, quantity) } : l,
          );
    set({ ...state, lines });
  },
  remove(productId: string) {
    set({ ...state, lines: state.lines.filter((l) => l.productId !== productId) });
  },
  clear() {
    set({ lines: [], open: false });
  },
  setOpen(open: boolean) {
    set({ ...state, open });
  },
};

export function useCart() {
  const s = useSyncExternalStore(
    subscribe,
    () => {
      load();
      return state;
    },
    () => SERVER_STATE,
  );

  const lines = s.lines.map((l) => ({
    ...l,
    product: { id: l.productId, name: l.name, price: l.price, compareAt: l.compareAt, image: l.image },
  }));
  const subtotal = lines.reduce((sum, l) => sum + l.price * l.quantity, 0);
  const savings = lines.reduce((sum, l) => sum + ((l.compareAt ?? l.price) - l.price) * l.quantity, 0);
  const shipping = shippingFor(subtotal);
  const count = lines.reduce((sum, l) => sum + l.quantity, 0);

  return { lines, open: s.open, count, subtotal, savings, shipping, total: subtotal + shipping };
}
