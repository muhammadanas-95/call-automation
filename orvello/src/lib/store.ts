import type { Product } from "./types";

// Storefront presentation settings. Catalog data (products, categories, prices) lives in Laravel.

export const STORE = {
  name: "Noor",
  fullName: "Noor Lifestyle",
  tagline: "Everyday essentials, delivered to your door across Pakistan.",
  supportPhone: "0300 111 2233",
  supportEmail: "help@noorlifestyle.pk",
};

// Mirrors backend/config/orvello.php — used only to preview totals in the cart.
// The backend always recalculates the real amount.
export const FREE_SHIPPING_FROM = 3000;
export const SHIPPING_FEE = 250;

export function shippingFor(subtotal: number): number {
  return subtotal === 0 || subtotal >= FREE_SHIPPING_FROM ? 0 : SHIPPING_FEE;
}

export function discountPercent(product: Pick<Product, "price" | "compareAt">): number {
  return product.compareAt ? Math.round((1 - product.price / product.compareAt) * 100) : 0;
}

export const CITIES = [
  "Karachi",
  "Lahore",
  "Islamabad",
  "Rawalpindi",
  "Faisalabad",
  "Multan",
  "Peshawar",
  "Quetta",
  "Hyderabad",
  "Sialkot",
  "Gujranwala",
  "Bahawalpur",
  "Sargodha",
  "Abbottabad",
  "Other",
];
