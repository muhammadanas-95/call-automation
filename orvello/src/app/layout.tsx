import type { Metadata } from "next";
import { Fraunces, Plus_Jakarta_Sans } from "next/font/google";
import { DemoNotice } from "@/components/demo-notice";
import { MotionConfig } from "@/components/motion-config";
import { DEMO } from "@/lib/demo/script";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Absolute base for share links (og:image). Set SITE_URL to the public address when deployed.
  metadataBase: new URL(
    process.env.SITE_URL ??
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : "http://localhost:3000"),
  ),
  title: {
    default: "Noor Lifestyle — Everyday essentials, Cash on Delivery",
    template: "%s · Noor Lifestyle",
  },
  description: "Shop electronics, fashion, accessories and home decor with Cash on Delivery across Pakistan.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${jakarta.variable} ${fraunces.variable} h-full`} suppressHydrationWarning>
      <body className="flex min-h-full flex-col font-sans">
        {DEMO && <DemoNotice />}
        <MotionConfig>{children}</MotionConfig>
      </body>
    </html>
  );
}
