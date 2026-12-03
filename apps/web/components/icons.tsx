import {
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  ClipboardCheck,
  FileText,
  Sparkles,
  LayoutDashboard,
  Mail,
  Megaphone,
  Package,
  Phone,
  Receipt,
  Settings,
  Target,
  TrendingUp,
  Users,
  Wallet,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import type { NavIcon } from "@herbal/config";

const icons: Record<NavIcon, LucideIcon> = {
  "layout-dashboard": LayoutDashboard,
  users: Users,
  building: Building2,
  briefcase: Briefcase,
  "trending-up": TrendingUp,
  "file-text": FileText,
  "clipboard-check": ClipboardCheck,
  "calendar-days": CalendarDays,
  phone: Phone,
  mail: Mail,
  target: Target,
  megaphone: Megaphone,
  package: Package,
  warehouse: Warehouse,
  receipt: Receipt,
  wallet: Wallet,
  chart: BarChart3,
  sparkles: Sparkles,
  settings: Settings,
};

export function NavGlyph({ name, className }: { name: NavIcon; className?: string }) {
  const Icon = icons[name];
  return <Icon className={className} strokeWidth={1.8} />;
}

export function LeafMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" fill="none" className={className} aria-hidden="true">
      <path
        d="M31.5 8.5C22 8.8 12.6 12.4 9.4 20.2c-2.2 5.2.7 10.4 6 11.2 7.2 1.1 13-4.8 14.8-11.4.6-2.3.8-6.3 1.3-11.5Z"
        fill="currentColor"
        opacity="0.92"
      />
      <path
        d="M11 32.5c2.8-9.3 8.7-15.8 17.4-20"
        stroke="#0e3527"
        strokeWidth="1.8"
        strokeLinecap="round"
        opacity="0.55"
      />
      <path
        d="M17.8 22.2c-1.6-2.4-3.9-3.6-7-3.8M21.6 17.4c-.5-2.3.1-4.4 1.8-6.3"
        stroke="#0e3527"
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.4"
      />
    </svg>
  );
}
