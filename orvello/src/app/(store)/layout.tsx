import { CartDrawer } from "@/components/store/cart-drawer";
import { StoreFooter } from "@/components/store/footer";
import { StoreHeader } from "@/components/store/header";
import { getCategories } from "@/lib/api";

export default async function StoreLayout({ children }: { children: React.ReactNode }) {
  const categories = await getCategories();

  return (
    <div className="flex min-h-full flex-col bg-cream text-ink">
      <StoreHeader categories={categories} />
      <main className="flex-1">{children}</main>
      <StoreFooter categories={categories} />
      <CartDrawer />
    </div>
  );
}
