"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ChevronsLeft, ChevronsRight, Sparkles, X } from "lucide-react";
import { brand, navigation } from "@herbal/config";
import { cn } from "@/lib/utils";
import { useCrm } from "@/lib/crm-store";
import { LeafMark, NavGlyph } from "@/components/icons";
import { Avatar } from "@/components/ui/avatar";

interface SidebarProps {
  collapsed: boolean;
  onToggle: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ collapsed, onToggle, mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const { state, user: account } = useCrm();
  const isAdmin = account?.role === "admin";
  const dashboard = isAdmin ? "/admin" : "/dashboard";

  const openLeads = state.leads.filter((lead) => !["won", "lost"].includes(lead.stage)).length;
  const openOrders = state.orders.filter((order) => !["delivered", "cancelled"].includes(order.status)).length;
  const lowStock = state.products.filter((product) => product.stock <= product.reorderLevel).length;

  const badges = { leads: openLeads, orders: openOrders, stock: lowStock };

  const accountFooter = (mobile: boolean) => {
    const accountClass = cn(
      "flex items-center gap-2.5 rounded-2xl border border-white/10 bg-white/[0.04] p-2",
      collapsed && !mobile && "justify-center border-transparent bg-transparent p-0",
    );
    const accountDetails = (
      <>
        <Avatar
          initials={account?.initials ?? "—"}
          name={account?.name}
          accent={account?.avatarColor || "#c9a24b"}
          size="sm"
        />
        {!collapsed || mobile ? (
          <div className="min-w-0 flex-1">
            <p className="truncate text-[12px] font-bold text-cream">{account?.name ?? "Loading…"}</p>
            <p className="truncate text-[10px] text-cream/40">
              {account
                ? `${account.role.charAt(0).toUpperCase()}${account.role.slice(1)} · ${account.email}`
                : "Workspace team"}
            </p>
          </div>
        ) : null}
      </>
    );

    return isAdmin ? (
      <Link
        href="/admin"
        onClick={onCloseMobile}
        aria-label="Open admin dashboard"
        className={cn(accountClass, "transition hover:bg-white/10")}
      >
        {accountDetails}
      </Link>
    ) : <div className={accountClass}>{accountDetails}</div>;
  };

  const content = (mobile = false) => (
    <div className="flex h-full flex-col">
      <div
        className={cn(
          "flex items-center gap-3 px-4 pt-5 pb-6",
          collapsed && !mobile && "justify-center px-0",
        )}
      >
        <Link href={dashboard} className="group flex items-center gap-3" onClick={onCloseMobile}>
          <span className="relative flex size-10 items-center justify-center rounded-[14px] bg-gold text-forest-deep shadow-[0_8px_20px_-10px_rgba(201,162,75,0.9)] transition-transform duration-300 group-hover:-rotate-3">
            <LeafMark className="size-7" />
          </span>
          {!collapsed || mobile ? (
            <span className="min-w-0">
              <span className="display block whitespace-nowrap text-[17px] leading-none text-cream">
                {brand.name}
              </span>
              <span className="mt-1 block text-[9.5px] font-bold uppercase tracking-[0.24em] text-cream/40">
                {brand.product}
              </span>
            </span>
          ) : null}
        </Link>
        {mobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            className="ml-auto flex size-9 items-center justify-center rounded-full text-cream/60 transition hover:bg-white/10 hover:text-cream"
            aria-label="Close menu"
          >
            <X className="size-4" />
          </button>
        ) : null}
      </div>

      <nav className={cn("scroll-thin flex-1 overflow-y-auto px-3", collapsed && !mobile && "px-2")}>
        {navigation.map((section) => (
          <div key={section.label} className="mb-5">
            {!collapsed || mobile ? (
              <p className="mb-1.5 px-3 text-[9px] font-bold uppercase tracking-[0.2em] text-cream/30">
                {section.label}
              </p>
            ) : (
              <div className="mx-auto mb-2 h-px w-6 bg-white/10" />
            )}
            <ul className="space-y-1">
              {section.items.map((item) => {
                const href = item.href === "/dashboard" ? dashboard : item.href;
                const label = href === "/admin" ? "Admin dashboard" : item.label;
                const active = pathname === href || pathname.startsWith(`${href}/`);
                const badge = item.badge ? badges[item.badge] : 0;
                return (
                  <li key={item.href}>
                    <Link
                      href={href}
                      onClick={onCloseMobile}
                      title={collapsed && !mobile ? label : undefined}
                      aria-label={collapsed && !mobile ? label : undefined}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "sidebar-link",
                        active && "sidebar-link-active",
                        collapsed && !mobile && "justify-center px-0",
                      )}
                    >
                      {active ? (
                        <motion.span
                          layoutId={mobile ? "sidebar-active-mobile" : "sidebar-active"}
                          className="absolute inset-0 rounded-2xl bg-mint shadow-[0_8px_20px_-14px_rgba(0,0,0,0.7)]"
                          transition={{ type: "spring", stiffness: 380, damping: 34 }}
                        />
                      ) : null}
                      <span className="relative flex size-5 items-center justify-center">
                        <NavGlyph name={item.icon} className="size-[18px]" />
                      </span>
                      {!collapsed || mobile ? (
                        <>
                          <span className="relative flex-1 whitespace-nowrap">{label}</span>
                          {badge > 0 ? (
                            <span
                              className={cn(
                                "relative rounded-full px-1.5 py-0.5 text-[9.5px] font-bold tabular",
                                active ? "bg-forest/10 text-forest" : "bg-white/10 text-cream/60",
                              )}
                            >
                              {badge}
                            </span>
                          ) : null}
                        </>
                      ) : badge > 0 ? (
                        <span className="absolute right-2 top-2 size-1.5 rounded-full bg-gold" />
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className={cn("px-3 pb-3", collapsed && !mobile && "px-2")}>
        {!collapsed || mobile ? (
          <div className="relative mb-3 overflow-hidden rounded-2xl border border-white/10 bg-white/[0.055] p-3.5">
            <div className="absolute -right-5 -top-6 size-20 rounded-full bg-gold/20 blur-2xl" />
            <div className="relative flex items-center gap-2 text-gold">
              <Sparkles className="size-3.5" />
              <span className="text-[9.5px] font-bold uppercase tracking-[0.16em]">Harvest note</span>
            </div>
            <p className="relative mt-1.5 text-[11.5px] leading-snug text-cream/70">
              {lowStock > 0
                ? `${lowStock} ${lowStock === 1 ? "product needs" : "products need"} restocking.`
                : "No low-stock products right now."}
            </p>
            <Link
              href="/inventory"
              onClick={onCloseMobile}
              className="relative mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-gold transition hover:gap-2"
            >
              View inventory <span aria-hidden>→</span>
            </Link>
          </div>
        ) : null}

        {accountFooter(mobile)}

        {!mobile ? (
          <button
            type="button"
            onClick={onToggle}
            className={cn(
              "mt-2 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-[11px] font-semibold text-cream/40 transition hover:bg-white/5 hover:text-cream/80",
              collapsed && "justify-center px-0",
            )}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {collapsed ? <ChevronsRight className="size-4" /> : <ChevronsLeft className="size-4" />}
            {!collapsed ? <span>Collapse</span> : null}
          </button>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      <aside
        className={cn(
          "app-sidebar sticky top-0 z-30 h-dvh shrink-0 self-start overflow-hidden border-r border-white/5 bg-forest-deep text-cream transition-[width] duration-300 ease-out",
          collapsed ? "w-[var(--sidebar-width-collapsed)]" : "w-[var(--sidebar-width)]",
        )}
      >
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(63,125,91,0.35),transparent_45%),radial-gradient(circle_at_90%_100%,rgba(201,162,75,0.16),transparent_40%)]" />
        <div className="leaf-grid absolute inset-0 opacity-20" />
        <div className="relative h-full">{content()}</div>
      </aside>

      <AnimatePresence>
        {mobileOpen ? (
          <div className="app-mobile-overlay fixed inset-0 z-[70]">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-forest-deep/50 backdrop-blur-[2px]"
              onClick={onCloseMobile}
            />
            <motion.aside
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: "spring", stiffness: 340, damping: 34 }}
              className="relative h-full w-[var(--sidebar-width)] overflow-hidden bg-forest-deep text-cream shadow-2xl"
            >
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_20%_0%,rgba(63,125,91,0.35),transparent_45%),radial-gradient(circle_at_90%_100%,rgba(201,162,75,0.16),transparent_40%)]" />
              <div className="leaf-grid absolute inset-0 opacity-20" />
              <div className="relative h-full">{content(true)}</div>
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
