"use client";

import { hasAdminAccess } from "@herbal/types";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import { FlaskConical, FolderKanban, LayoutDashboard, Briefcase, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCrm } from "@/lib/crm-store";
import { useHasHydrated } from "@/lib/use-has-hydrated";

const items = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/projects", label: "Projects", icon: FolderKanban },
  { href: "/customers", label: "Customers", icon: Users },
  { href: "/deals", label: "Deals", icon: Briefcase },
  { href: "/orders", label: "Sales Orders", icon: FlaskConical },
];

export function MobileNav() {
  const pathname = usePathname();
  const { user } = useCrm();
  const isAdmin = useHasHydrated() && hasAdminAccess(user?.role);

  return (
    <nav className="app-mobile-nav fixed inset-x-3 bottom-3 z-50" aria-label="Primary">
      <div className="bg-surface flex items-center justify-between rounded-[22px] border border-line/80 px-1.5 py-1.5 shadow-lift">
        {items.map((item) => {
          const href = item.href === "/dashboard" && isAdmin ? "/admin" : item.href;
          const active = pathname === href || pathname.startsWith(`${href}/`) ||
            (href === "/deals" && (pathname === "/leads" || pathname.startsWith("/leads/")));
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-1 flex-col items-center gap-1 rounded-2xl py-2 text-[9.5px] font-bold transition-colors",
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
              <Icon className="relative size-[18px]" strokeWidth={active ? 2.2 : 1.8} />
              <span className="relative">{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
