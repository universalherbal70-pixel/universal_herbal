"use client";

import { hasAdminAccess } from "@herbal/types";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { FlaskConical, LayoutDashboard, Briefcase, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCrm } from "@/lib/crm-store";
import { useHasHydrated } from "@/lib/use-has-hydrated";

const items = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/deals", label: "Deals", icon: Briefcase },
  { href: "/orders", label: "Sales Orders", icon: FlaskConical },
];

export function MobileNav() {
  const pathname = usePathname();
  const { user } = useCrm();
  const isAdmin = useHasHydrated() && hasAdminAccess(user?.role);

  return (
    <nav className="app-mobile-nav fixed inset-x-0 bottom-0 z-50 border-t border-line bg-surface shadow-lift" aria-label="Primary">
      <div className="mx-auto grid max-w-lg grid-cols-4 px-1 py-1.5">
        {items.map((item) => {
          const href = item.href === "/dashboard" && isAdmin ? "/admin" : item.href;
          const active = pathname === href || pathname.startsWith(`${href}/`) ||
            (item.href === "/dashboard" && pathname.startsWith("/dashboard")) ||
            (href === "/deals" && (pathname === "/leads" || pathname.startsWith("/leads/")));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex min-h-12 min-w-0 flex-col items-center justify-center gap-1 rounded-2xl py-2 text-center text-[11px] font-semibold leading-tight transition-colors min-[360px]:text-xs",
                active ? "text-forest" : "text-muted hover:text-ink",
              )}
            >
              {active ? (
                <motion.span
                  layoutId="mobile-nav-active"
                  className="absolute inset-0 rounded-2xl bg-mint/80"
                  transition={{ type: "spring", stiffness: 400, damping: 34 }}
                />
              ) : null}
              <Icon className="relative size-5" strokeWidth={active ? 2.2 : 1.8} />
              <span className="relative">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
