import type { Metadata, Viewport } from "next";
import { Fraunces, Manrope } from "next/font/google";
import { brand } from "@herbal/config";
import { CrmProvider } from "@/lib/crm-store";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";
import "./theme.css";
import "./projects.css";

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  display: "swap",
});

const fraunces = Fraunces({
  variable: "--font-fraunces",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: brand.product,
    template: `%s / ${brand.product}`,
  },
  description:
    "Manage chemical samples, inventory, sales opportunities, and customer orders.",
  applicationName: brand.product,
  authors: [{ name: brand.name }],
  keywords: ["CRM", "chemical samples", "sample inventory", "orders", "leads"],
};

export const viewport: Viewport = {
  themeColor: "#07172c",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${manrope.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="relative min-h-full">
        <ToastProvider>
          <CrmProvider>{children}</CrmProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
