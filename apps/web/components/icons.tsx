import {
  BarChart3,
  Briefcase,
  Building2,
  CalendarDays,
  ClipboardCheck,
  FileText,
  FlaskConical,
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
  "flask-conical": FlaskConical,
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

export function SampleMark({ className }: { className?: string }) {
  return <FlaskConical className={className} strokeWidth={1.75} aria-hidden="true" />;
}
