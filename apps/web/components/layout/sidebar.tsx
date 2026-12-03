"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Activity, BarChart3, Briefcase, ChevronDown, House, Megaphone, PanelsTopLeft, TrendingUp, Warehouse, X } from "lucide-react";
import { navigation } from "@herbal/config";
import { cn } from "@/lib/utils";
import { useCrm } from "@/lib/crm-store";
import { LeafMark, NavGlyph } from "@/components/icons";
import { Avatar } from "@/components/ui/avatar";
import { MarketingSubmenu } from "./marketing-submenu";
import { ReportsSubmenu } from "./reports-submenu";

export type SidebarPanel = "home" | "crm" | null;

interface SidebarProps {
  panel: SidebarPanel;
  onPanelChange: (panel: SidebarPanel) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const moduleIcons: Record<string, typeof TrendingUp> = {
  Sales: TrendingUp,
  Activity,
  Inventory: Warehouse,
  Marketing: Megaphone,
  "Reports & Goals": BarChart3,
};

export function Sidebar({ panel, onPanelChange, mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const [mobilePanel, setMobilePanel] = useState<SidebarPanel>(null);
  const [dashboardExpanded, setDashboardExpanded] = useState(true);
  const [closedSections, setClosedSections] = useState<Record<string, string | undefined>>({});
  const { state, user: account } = useCrm();
  const isAdmin = account?.role === "admin";
  const dashboard = isAdmin ? "/admin" : "/dashboard";

  const openLeads = state.leads.filter((lead) => !["won", "lost"].includes(lead.stage)).length;
  const openOrders = state.orders.filter((order) => !["delivered", "cancelled"].includes(order.status)).length;
  const lowStock = state.products.filter((product) => product.stock <= product.reorderLevel).length;

  const badges = { leads: openLeads, orders: openOrders, stock: lowStock };

  const closeDrawer = () => {
    setMobilePanel(null);
    onCloseMobile();
  };

  const content = (mobile = false) => {
    const activePanel = mobile ? mobilePanel : panel;
    const panelId = mobile ? "workspace-panel-mobile" : "workspace-panel-desktop";
    const dashboardMenuId = mobile ? "dashboard-menu-mobile" : "dashboard-menu-desktop";
    const dashboardLinks = [
      { label: "Sales", href: `${dashboard}#dashboard-sales`, icon: BarChart3 },
      { label: "Activity", href: "/dashboard/activity", icon: Activity },
      { label: "Marketing", href: "/marketing", icon: Megaphone },
      { label: "Reports & Goals", href: "/reports", icon: BarChart3 },
    ];
    const togglePanel = (next: NonNullable<SidebarPanel>) => {
      const selection = activePanel === next ? null : next;
      if (mobile) setMobilePanel(selection);
      else onPanelChange(selection);
    };
    const railItem = "flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-xs font-semibold text-cream/75 transition enabled:hover:bg-white/10 focus-visible:outline-gold";

    return (
      <div className="flex h-full">
        <nav aria-label="Workspace" className="relative flex w-[var(--sidebar-width-collapsed)] shrink-0 flex-col items-center gap-1 overflow-y-auto bg-forest-deep px-2 py-3">
          {mobile ? (
            <button type="button" onClick={closeDrawer} className={railItem} aria-label="Close menu">
              <X className="size-5" />
            </button>
          ) : null}
          <LeafMark className="mb-3 size-8 shrink-0 text-gold" />
          <button
            type="button"
            aria-expanded={activePanel === "home"}
            aria-controls={panelId}
            onClick={() => togglePanel("home")}
            className={cn(railItem, activePanel === "home" && "bg-white/10 text-gold")}
          >
            <House aria-hidden="true" className="size-5" />
            Home
          </button>
          <button
            type="button"
            aria-expanded={activePanel === "crm"}
            aria-controls={panelId}
            onClick={() => togglePanel("crm")}
            className={cn(railItem, activePanel === "crm" && "bg-white/10 text-gold")}
          >
            <PanelsTopLeft aria-hidden="true" className="size-5" />
            CRM
          </button>
          <button type="button" disabled title="Projects is unavailable" className={cn(railItem, "opacity-45")}>
            <Briefcase aria-hidden="true" className="size-5" />
            Projects
          </button>
        </nav>

        <section id={panelId} hidden={!activePanel} aria-label={activePanel === "home" ? "Home panel" : "CRM panel"} className="min-w-0 flex-1 border-l border-white/10">
          {activePanel === "home" ? (
            <nav aria-label="Home navigation" className="px-2 pt-3">
              <div className={cn("flex items-center rounded-2xl", pathname === dashboard && "bg-mint")}>
                <Link
                  href={dashboard}
                  onClick={mobile ? closeDrawer : undefined}
                  aria-current={pathname === dashboard ? "page" : undefined}
                  className={cn("sidebar-link min-w-0 flex-1", pathname === dashboard && "sidebar-link-active")}
                >
                  <NavGlyph name="layout-dashboard" className="size-[18px] shrink-0" />
                  Dashboard
                </Link>
                <button
                  type="button"
                  aria-label={dashboardExpanded ? "Collapse Dashboard submenu" : "Expand Dashboard submenu"}
                  aria-expanded={dashboardExpanded}
                  aria-controls={dashboardMenuId}
                  onClick={() => setDashboardExpanded((expanded) => !expanded)}
                  className={cn("mr-1 flex size-9 shrink-0 items-center justify-center rounded-xl hover:bg-emerald/15 focus-visible:outline-gold", pathname === dashboard ? "text-forest" : "text-cream/75")}
                >
                  <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform", !dashboardExpanded && "-rotate-90")} />
                </button>
              </div>
              <ul id={dashboardMenuId} hidden={!dashboardExpanded} className="ml-2 mt-1 space-y-1 border-l border-white/10 pl-1">
                {dashboardLinks.map(({ label, href, icon: Icon }) => (
                  <li key={label}>
                    <Link
                      href={href}
                      onClick={mobile ? closeDrawer : undefined}
                      aria-current={pathname === href ? "page" : undefined}
                      className={cn("sidebar-link", pathname === href && "bg-mint sidebar-link-active")}
                    >
                      <Icon aria-hidden="true" className="size-4 shrink-0" />
                      {label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ) : activePanel === "crm" ? (
            <div className="flex h-full flex-col">
              <nav aria-label="CRM modules" className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 pt-3">
                {navigation.filter((section) => section.label !== "CRM").map((section, index) => {
                  const GroupIcon = moduleIcons[section.label] ?? PanelsTopLeft;
                  const isMarketing = section.label === "Marketing";
                  const sectionActive = isMarketing
                    ? pathname === "/marketing" || pathname.startsWith("/marketing/")
                    : section.items.some(({ href }) => pathname === href || pathname.startsWith(`${href}/`));
                  const closedOn = closedSections[section.label];
                  const expanded = closedOn === undefined || (sectionActive && closedOn !== pathname);
                  const sectionId = `crm-modules-${mobile ? "mobile" : "desktop"}-${index}`;

                  return (
                    <div key={section.label} className="mb-2">
                      <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={sectionId}
                        onClick={() => setClosedSections((previous) => ({
                          ...previous,
                          [section.label]: expanded ? pathname : undefined,
                        }))}
                        className={cn(
                          "mb-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-cream/75 transition hover:bg-white/10 focus-visible:outline-gold",
                          sectionActive && "bg-white/10 text-cream",
                        )}
                      >
                        <GroupIcon aria-hidden="true" className="size-4 shrink-0 text-gold" />
                        <span className="flex-1">{section.label}</span>
                        <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform", !expanded && "-rotate-90")} />
                      </button>
                      <ul id={sectionId} hidden={!expanded} className="ml-2 space-y-1 border-l border-white/10 pl-1">
                        {expanded && section.items.map((item) => {
                          const { href, label } = item;
                          if (href === "/reports") {
                            return (
                              <li key={href}>
                                <ReportsSubmenu label={label} pathname={pathname} onNavigate={onCloseMobile} />
                              </li>
                            );
                          }
                          const active = pathname === href || pathname.startsWith(`${href}/`);
                          const badge = item.badge ? badges[item.badge] : 0;
                          return (
                            <li key={item.href}>
                              <Link
                                href={href === "/leads" ? "/leads/new" : href}
                                onClick={onCloseMobile}
                                aria-current={active ? "page" : undefined}
                                className={cn(
                                  "sidebar-link",
                                  active && "sidebar-link-active",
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
                                <span className="relative min-w-0 flex-1 truncate">{label}</span>
                                {badge > 0 ? (
                                  <span className={cn(
                                    "relative rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular",
                                    active ? "bg-forest/10 text-forest" : "bg-white/10 text-cream/60",
                                  )}>
                                    {badge}
                                  </span>
                                ) : null}
                              </Link>
                            </li>
                          );
                        })}
                        {expanded && isMarketing ? (
                          <MarketingSubmenu pathname={pathname} onNavigate={onCloseMobile} />
                        ) : null}
                      </ul>
                    </div>
                  );
                })}
              </nav>
              <div className="flex items-center gap-2 border-t border-white/10 p-3">
                <Avatar initials={account?.initials ?? "UH"} name={account?.name} accent={account?.avatarColor || "#c9a24b"} size="sm" />
                <p className="min-w-0 truncate text-xs font-semibold text-cream">{account?.name ?? "Workspace team"}</p>
              </div>
            </div>
          ) : null}
        </section>
      </div>
    );
  };

  return (
    <>
      <aside
        className={cn(
          "app-sidebar sticky top-0 z-30 h-dvh shrink-0 self-start overflow-hidden border-r border-white/5 bg-forest-deep text-cream transition-[width] duration-300 ease-out",
          panel ? "w-[var(--sidebar-width)]" : "w-[var(--sidebar-width-collapsed)]",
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
              onClick={closeDrawer}
            />
            <motion.aside
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: "spring", stiffness: 340, damping: 34 }}
              className={cn("relative h-full max-w-full overflow-hidden bg-forest-deep text-cream shadow-2xl", mobilePanel ? "w-[var(--sidebar-width)]" : "w-[var(--sidebar-width-collapsed)]")}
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
