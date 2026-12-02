import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { Fraunces, Manrope } from "next/font/google";
import { CrmProvider } from "@/lib/crm-store";
import { ToastProvider } from "@/components/ui/toast";
import "./globals.css";

const layoutModeScript = `
(function () {
  var root = document.documentElement;
  var dpr = window.devicePixelRatio || 1;
  root.dataset.baseDpr = String(dpr);
  root.dataset.layout = window.innerWidth >= 1024 ? "desktop" : "compact";
})();
`;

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
    default: "Universal Herbal CRM",
    template: "%s · Universal Herbal CRM",
  },
  description:
    "A calm, modern CRM for herbal brands — customers, leads, inventory, orders and insight in one place.",
  applicationName: "Universal Herbal CRM",
  authors: [{ name: "Universal Herbal" }],
  keywords: ["CRM", "herbal", "ayurveda", "inventory", "orders", "leads"],
};

export const viewport: Viewport = {
  themeColor: "#0e3527",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      suppressHydrationWarning
      className={`${manrope.variable} ${fraunces.variable} h-full antialiased`}
    >
      <body className="relative min-h-full">
        <Script
          id="app-layout-mode"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: layoutModeScript }}
        />
        <ToastProvider>
          <CrmProvider>{children}</CrmProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
