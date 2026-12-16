import { Search } from "lucide-react";
import { AutoRefresh } from "./auto-refresh";
import { NotificationBell } from "./notification-bell";

export function Topbar({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-slate-50/80 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-4 px-5 sm:px-8">
        <div className="min-w-0">
          <h1 className="truncate text-lg font-semibold tracking-tight text-slate-900">{title}</h1>
          {subtitle && <p className="hidden truncate text-xs text-slate-500 sm:block">{subtitle}</p>}
        </div>

        <form action="/dashboard/orders" className="ml-auto hidden md:block">
          <label className="flex w-72 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm shadow-sm focus-within:border-brand-600 focus-within:ring-4 focus-within:ring-brand-100">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              name="q"
              placeholder="Search orders, customers, phone…"
              className="w-full bg-transparent outline-none placeholder:text-slate-400"
            />
          </label>
        </form>

        <div className="ml-auto flex items-center gap-3 md:ml-0">
          <AutoRefresh />
          <NotificationBell />
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-slate-800 to-slate-950 text-xs font-semibold text-white">
              NL
            </span>
            <span className="hidden text-sm leading-tight xl:block">
              <span className="block font-medium text-slate-900">Noor Lifestyle</span>
              <span className="block text-xs text-slate-500">Owner</span>
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
