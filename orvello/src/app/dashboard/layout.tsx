import type { Metadata } from "next";
import { Sidebar } from "@/components/dashboard/sidebar";

export const metadata: Metadata = {
  title: { default: "Orvello", template: "%s · Orvello" },
  description: "AI-powered COD order confirmation for Pakistani e-commerce.",
};

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-full bg-slate-50 text-slate-900">
      <Sidebar />
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
