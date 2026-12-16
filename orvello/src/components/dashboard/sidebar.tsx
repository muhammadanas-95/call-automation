"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useState } from "react";
import { BarChart3, LayoutDashboard, LogOut, Menu, Package, PhoneCall, Store, Users, X } from "lucide-react";
import { logout } from "@/app/login/actions";

// Only pages that exist. New sections are added here when they ship.
const NAV = [
  {
    section: "Workspace",
    items: [
      { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
      { href: "/dashboard/orders", label: "Orders", icon: Package },
      { href: "/dashboard/customers", label: "Customers", icon: Users },
      { href: "/dashboard/analytics", label: "Analytics", icon: BarChart3 },
    ],
  },
] as const;

function isActive(pathname: string | null, href: string) {
  if (!pathname) return false;
  return href === "/dashboard" ? pathname === href : pathname.startsWith(href);
}

function NavList({ pathname, onNavigate }: { pathname: string | null; onNavigate?: () => void }) {
  return (
    <nav className="flex-1 space-y-7 overflow-y-auto px-3 py-2">
      {NAV.map((group) => (
        <div key={group.section}>
          <p className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-white/30">
            {group.section}
          </p>
          <ul className="space-y-0.5">
            {group.items.map(({ href, label, icon: Icon }) => {
              const active = isActive(pathname, href);
              return (
                <li key={label}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    className={`relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                      active ? "text-white" : "text-white/60 hover:bg-white/5 hover:text-white"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="sidebar-active"
                        className="absolute inset-0 rounded-xl bg-gradient-to-r from-brand-600/90 to-brand-700/70 shadow-lg shadow-brand-900/40"
                        transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      />
                    )}
                    <Icon className="relative h-[18px] w-[18px]" />
                    <span className="relative">{label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function LiveNavList({ onNavigate }: { onNavigate?: () => void }) {
  return <NavList pathname={usePathname()} onNavigate={onNavigate} />;
}

function SidebarBody({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <div className="flex h-full flex-col bg-[#0b1411] text-white">
      <div className="flex items-center gap-3 px-6 py-6">
        <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-800 shadow-lg shadow-brand-900/50">
          <PhoneCall className="h-4 w-4" />
        </div>
        <div>
          <p className="text-base font-semibold tracking-tight">Orvello</p>
          <p className="text-[11px] text-white/40">Order confirmation</p>
        </div>
      </div>

      <Suspense fallback={<NavList pathname={null} />}>
        <LiveNavList onNavigate={onNavigate} />
      </Suspense>

      <div className="m-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-white/10">
            <Store className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">Noor Lifestyle</p>
            <p className="flex items-center gap-1.5 text-[11px] text-white/45">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-500" /> Storefront connected
            </p>
          </div>
        </div>
        <Link
          href="/"
          target="_blank"
          className="mt-3 block rounded-lg bg-white/5 py-1.5 text-center text-xs font-medium text-white/70 transition hover:bg-white/10 hover:text-white"
        >
          View storefront ↗
        </Link>
        <form action={logout}>
          <button className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium text-white/45 transition hover:bg-white/5 hover:text-white">
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </form>
      </div>
    </div>
  );
}

export function Sidebar() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 lg:block">
        <SidebarBody />
      </aside>

      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-5 left-5 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-[#0b1411] text-white shadow-xl lg:hidden"
        aria-label="Open navigation"
      >
        <Menu className="h-5 w-5" />
      </button>

      <AnimatePresence>
        {open && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <motion.button
              className="absolute inset-0 bg-black/50"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
              aria-label="Close navigation"
            />
            <motion.div
              className="absolute inset-y-0 left-0 w-72"
              initial={{ x: "-100%" }}
              animate={{ x: 0 }}
              exit={{ x: "-100%" }}
              transition={{ type: "spring", stiffness: 320, damping: 34 }}
            >
              <SidebarBody onNavigate={() => setOpen(false)} />
              <button
                onClick={() => setOpen(false)}
                className="absolute right-3 top-6 rounded-full p-1.5 text-white/60 hover:text-white"
                aria-label="Close navigation"
              >
                <X className="h-5 w-5" />
              </button>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
