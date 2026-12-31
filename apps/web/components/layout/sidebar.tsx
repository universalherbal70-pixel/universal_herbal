"use client";
import { useOverlayFocus } from "@/components/ui/use-overlay-focus";

import { hasAdminAccess } from "@herbal/types";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { type ReactNode, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Activity, BarChart3, ChevronDown, Cog, House, Megaphone, Package, PanelsTopLeft, ShieldCheck, Sparkles, Store, TrendingUp, Truck, Wallet, Warehouse, X } from "lucide-react";
import { automationNavigation, brand, type NavSection, financeNavigation, inventoryNavigation, logisticsNavigation, navigation, orderInvoicesNavItem, productManagementNavigation, purchasingNavigation, qualityControlNavigation, suppliersNavigation, supportNavigation } from "@herbal/config";
import { businessReportNavigation } from "@/lib/report-navigation";
import { administrationNavigation } from "@/lib/administration-navigation";
import { marketingMenu } from "@/lib/marketing-navigation";
import { cn } from "@/lib/utils";
import { useCrm } from "@/lib/crm-store";
import { useHasHydrated } from "@/lib/use-has-hydrated";
import { SampleMark, NavGlyph } from "@/components/icons";
import { Avatar } from "@/components/ui/avatar";
export type SidebarPanel = "home" | "crm" | "erp" | "marketing" | "finance" | "automation" | "reports" | "administration" | null;

interface SidebarProps {
  panel: SidebarPanel;
  onPanelChange: (panel: SidebarPanel) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const inventoryFolder: NavSection = {
  label: "Inventory",
  items: [
    { label: "Stock", href: "/inventory", icon: "package", badge: "stock" },
    { label: "Warehouses", href: "/inventory/warehouses", icon: "warehouse" },
    { label: "Batches & Expiry", href: "/batch-expiry", icon: "calendar-days" },
  ],
};

function inventoryDestination(path: string) {
  if (path === "/batch-expiry" || path.startsWith("/batch-expiry/")) return "/batch-expiry";
  if (path === "/inventory/warehouses" || path.startsWith("/inventory/warehouses/")) return "/inventory/warehouses";
  if (inventoryNavigation.items.some(({ href }) => path === href || (href !== "/inventory" && path.startsWith(href + "/")))) return "/inventory";
}

const moduleIcons: Record<string, typeof TrendingUp> = {
  Sales: TrendingUp,
  Activity,
  Inventory: Warehouse,
  Purchasing: Package,
  Suppliers: Store,
  "Quality Control": ShieldCheck,
  Logistics: Truck,
  Finance: Wallet,
  Automation: Cog,
  "Reports & Analytics": BarChart3,
  Administration: ShieldCheck,
  Product: Package,
  Marketing: Megaphone,
};

function SidebarLinks<T extends { href: string; label: string }>({
  id, storageKey, expanded, items, children,
}: {
  id: string;
  storageKey?: string;
  expanded: boolean;
  items: T[];
  children: (item: T) => ReactNode;
}) {
  const [order, setOrder] = useState<string[]>(() => {
    if (!storageKey) return [];
    try {
      const saved: unknown = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
      return Array.isArray(saved) ? saved.filter((value) => typeof value === "string") : [];
    } catch {
      return [];
    }
  });
  const drag = useRef<{ pointer: number; href: string; y: number } | null>(null);
  const [moving, setMoving] = useState<string>();
  const links = new Map(items.map((item) => [item.href, item]));
  const ids = [...new Set([...order.filter((href) => links.has(href)), ...links.keys()])];

  function move(from: number, to: number) {
    if (from < 0 || to < 0 || to >= ids.length || from === to) return;
    const next = [...ids];
    next.splice(from, 1);
    next.splice(to, 0, ids[from]);
    setOrder(next);
    try {
      if (storageKey) localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Keep the in-memory order when storage is disabled.
    }
  }

  function finish() {
    drag.current = null;
    setMoving(undefined);
  }

  return (
    <ul id={id} hidden={!expanded} className="ml-2 mt-1 select-none space-y-1 border-l border-mint-deep/15 pl-1"
      onDragStart={(event) => event.preventDefault()}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0 || ids.length < 2) return;
        const target = event.target as Element;
        if (event.pointerType === "touch" && !target.closest("svg")) return;
        const href = target.closest("li")?.dataset.href;
        if (href) drag.current = { pointer: event.pointerId, href, y: event.clientY };
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start || start.pointer !== event.pointerId || !(event.buttons & 1)) return;
        if (!moving && Math.abs(event.clientY - start.y) < 5) return;
        // Capture on the stable list so dropping a moved link cannot navigate.
        const list = event.currentTarget;
        list.setPointerCapture(event.pointerId);
        setMoving(start.href);
        const rows = Array.from(list.children);
        const to = rows.findIndex((row) => {
          const rect = row.getBoundingClientRect();
          return event.clientY >= rect.top && event.clientY <= rect.bottom;
        });
        move(ids.indexOf(start.href), to);
      }}
      onPointerUp={finish} onPointerCancel={finish}
      onLostPointerCapture={(event) => {
        if (event.target === event.currentTarget) finish();
      }}>
      {expanded && ids.map((href, index) => {
        const item = links.get(href)!;
        return (
          <li key={href} data-href={href}
            className={cn("[&_svg]:touch-none", moving === href && "rounded-2xl ring-1 ring-gold")}
            onKeyDown={(event) => {
              if (!event.altKey || (event.key !== "ArrowUp" && event.key !== "ArrowDown")) return;
              event.preventDefault();
              move(index, index + (event.key === "ArrowUp" ? -1 : 1));
            }}>
            {children(item)}
          </li>
        );
      })}
    </ul>
  );
}

export function Sidebar({ panel, onPanelChange, mobileOpen, onCloseMobile }: SidebarProps) {
  const pathname = usePathname();
  const settingsTab = useSearchParams().get("tab");
  const [mobilePanel, setMobilePanel] = useState<SidebarPanel>();
  const [dashboardExpanded, setDashboardExpanded] = useState(true);
  const [closedSections, setClosedSections] = useState<Record<string, string | undefined>>({});
  const { state, user } = useCrm();
  const hasHydrated = useHasHydrated();
  const account = hasHydrated ? user : null;
  const isAdmin = hasAdminAccess(account?.role);
  const dashboard = isAdmin ? "/admin" : "/dashboard";
  const onFinanceRoute = pathname === "/finance" || pathname.startsWith("/finance/");
  const onMarketingRoute = pathname === "/marketing" || pathname.startsWith("/marketing/")
    || pathname === "/sales/campaigns" || pathname.startsWith("/sales/campaigns/");
  const activeMobilePanel = mobilePanel === undefined
    ? pathname === "/settings" && isAdmin ? "administration" : onFinanceRoute ? "finance" : pathname.startsWith("/automation/") ? "automation" : pathname.startsWith("/reports/") ? "reports" : onMarketingRoute ? "marketing" : pathname.startsWith("/support/") ? "crm" : null
    : mobilePanel;
  const sections = [...navigation, ...(account ? [supportNavigation] : [])];
  const navigationPath = pathname === "/leads" || pathname.startsWith("/leads/") ? "/deals"
    : pathname === "/finance/invoices/new" ? orderInvoicesNavItem.href
    : pathname === "/settings" && settingsTab && settingsTab !== "profile"
      ? `/settings?tab=${settingsTab}` : pathname;

  const inventoryPath = inventoryDestination(pathname);
  const openDeals = state.deals.filter((lead) => !["won", "lost"].includes(lead.stage)).length;
  const openOrders = state.orders.filter((order) => !["delivered", "cancelled"].includes(order.status)).length;
  const lowStock = state.products.filter((product) => product.stock <= product.reorderLevel).length;

  const badges = hasHydrated ? { deals: openDeals, orders: openOrders, stock: lowStock } : { deals: 0, orders: 0, stock: 0 };

  const closeDrawer = () => {
    setMobilePanel(undefined);
    onCloseMobile();
  };

  const mobileDialog = useOverlayFocus<HTMLElement>(mobileOpen, closeDrawer);
  const content = (mobile = false) => {
    const closeMenu = mobile ? closeDrawer : () => onPanelChange(null);
    const selectedPanel = mobile ? activeMobilePanel : panel;
    const activePanel = selectedPanel === "administration" && !isAdmin ? null : selectedPanel;
    const panelSections = activePanel === "finance"
      ? [financeNavigation]
      : activePanel === "erp" ? [productManagementNavigation, purchasingNavigation, suppliersNavigation, logisticsNavigation, qualityControlNavigation, inventoryFolder]
        : activePanel === "marketing" ? [marketingMenu]
          : activePanel === "automation" ? [automationNavigation]
            : activePanel === "reports" ? [businessReportNavigation]
              : activePanel === "administration" ? [administrationNavigation]
              : sections.filter((section) => section !== inventoryNavigation && section.label !== "CRM" && section.label !== "Reports & Goals");
    const panelId = mobile ? "workspace-panel-mobile" : "workspace-panel-desktop";
    const dashboardMenuId = mobile ? "dashboard-menu-mobile" : "dashboard-menu-desktop";
    const dashboardLinks = [
      { label: "Sales", href: `${dashboard}#dashboard-sales`, icon: BarChart3 },
      { label: "Inventory", href: "/dashboard/inventory", icon: Warehouse },
      { label: "Activity", href: "/dashboard/activity", icon: Activity },
    ];
    const togglePanel = (next: NonNullable<SidebarPanel>) => {
      const selection = activePanel === next ? null : next;
      if (mobile) setMobilePanel(selection);
      else onPanelChange(selection);
    };
    const railItem = "flex w-full flex-col items-center gap-1 rounded-xl px-1 py-2.5 text-xs font-semibold text-mint-deep transition enabled:hover:bg-forest-soft focus-visible:outline-gold";

    return (
      <div className="flex h-full">
        <nav aria-label="Workspace" className="relative flex w-[var(--sidebar-width-collapsed)] shrink-0 flex-col items-center gap-1 overflow-y-auto bg-forest-deep/70 px-2 py-3">
          {mobile ? (
            <button type="button" onClick={closeDrawer} className={railItem} aria-label="Close menu">
              <X className="size-5" />
            </button>
          ) : null}
          <SampleMark className="mb-3 size-8 shrink-0 text-gold" />
          <button
            type="button"
            aria-expanded={activePanel === "home"}
            aria-controls={panelId}
            onClick={() => togglePanel("home")}
            className={cn(railItem, activePanel === "home" && "bg-forest text-white")}
          >
            <House aria-hidden="true" className="size-5" />
            Home
          </button>
          <button
            type="button"
            aria-expanded={activePanel === "crm"}
            aria-controls={panelId}
            onClick={() => togglePanel("crm")}
            className={cn(railItem, activePanel === "crm" && "bg-forest text-white")}
          >
            <PanelsTopLeft aria-hidden="true" className="size-5" />
            CRM
          </button>
          <button
            type="button"
            aria-expanded={activePanel === "erp"}
            aria-controls={panelId}
            onClick={() => togglePanel("erp")}
            className={cn(railItem, activePanel === "erp" && "bg-forest text-white")}
          >
            <Package aria-hidden="true" className="size-5" />
            ERP
          </button>
          <button
            type="button"
            aria-expanded={activePanel === "marketing"}
            aria-controls={panelId}
            onClick={() => togglePanel("marketing")}
            className={cn(railItem, activePanel === "marketing" && "bg-forest text-white")}
          >
            <Megaphone aria-hidden="true" className="size-5" />
            Marketing
          </button>
          <button
            type="button"
            aria-expanded={activePanel === "finance"}
            aria-controls={panelId}
            onClick={() => togglePanel("finance")}
            className={cn(railItem, activePanel === "finance" && "bg-forest text-white")}
          >
            <Wallet aria-hidden="true" className="size-5" />
            Finance
          </button>
          <button type="button" aria-expanded={activePanel === "automation"} aria-controls={panelId}
            onClick={() => togglePanel("automation")}
            className={cn(railItem, "text-center", activePanel === "automation" && "bg-forest text-white")}>
            <Cog aria-hidden="true" className="size-5" />
            <span className="text-[10px]">Automation</span>
          </button>
          <button type="button" aria-expanded={activePanel === "reports"} aria-controls={panelId}
            onClick={() => togglePanel("reports")}
            className={cn(railItem, "text-center leading-tight", activePanel === "reports" && "bg-forest text-white")}>
            <BarChart3 aria-hidden="true" className="size-5" />
            <span className="text-[10px]">Reports &amp; Analytics</span>
          </button>
          <Link href="/ai-agents" onClick={closeMenu}
            aria-current={pathname === "/ai-agents" ? "page" : undefined}
            className={cn(railItem, "hover:bg-white/10", pathname === "/ai-agents" && "bg-forest text-white")}>
            <Sparkles aria-hidden="true" className="size-5" />
            <span className="text-[10px]">AI Agents</span>
          </Link>
          {isAdmin && (
            <button type="button" aria-expanded={activePanel === "administration"} aria-controls={panelId}
              onClick={() => togglePanel("administration")}
              className={cn(railItem, "text-center", activePanel === "administration" && "bg-forest text-white")}>
              <ShieldCheck aria-hidden="true" className="size-5" />
              <span className="text-[10px]">Administration</span>
            </button>
          )}
        </nav>

        <section id={panelId} hidden={!activePanel} className="min-w-0 flex-1 border-l border-mint-deep/15">
          {activePanel === "home" ? (
            <nav aria-label="Home navigation" className="px-2 pt-3">
              <div className={cn("flex items-center rounded-2xl", pathname === dashboard && "bg-mint")}>
                <Link
                  href={dashboard}
                  onClick={closeMenu}
                  aria-current={pathname === dashboard ? "page" : undefined}
                  className={cn("sidebar-link min-w-0 flex-1", pathname === dashboard && "sidebar-link-active")}
                >
                  <NavGlyph name="layout-dashboard" className="size-[18px] shrink-0" />
                  Dashboard
                </Link>
                {dashboardLinks.length > 0 && <button
                  type="button"
                  aria-label={dashboardExpanded ? "Collapse Dashboard submenu" : "Expand Dashboard submenu"}
                  aria-expanded={dashboardExpanded}
                  aria-controls={dashboardMenuId}
                  onClick={() => setDashboardExpanded((expanded) => !expanded)}
                  className={cn("mr-1 flex size-9 shrink-0 items-center justify-center rounded-xl hover:bg-emerald/15 focus-visible:outline-gold", pathname === dashboard ? "text-forest" : "text-mint-deep")}
                >
                  <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform", !dashboardExpanded && "-rotate-90")} />
                </button>}
              </div>
              <SidebarLinks id={dashboardMenuId} items={dashboardLinks} expanded={dashboardExpanded}
                key={account?.id} storageKey={account ? `sidebar-links:${account.id}:home` : undefined}>
                {({ label, href, icon: Icon }) => (
                  <Link
                    href={href}
                    onClick={closeMenu}
                    aria-current={pathname === href ? "page" : undefined}
                    className={cn("sidebar-link", pathname === href && "bg-mint sidebar-link-active")}
                  >
                    <Icon aria-hidden="true" className="size-4 shrink-0" />
                    {label}
                  </Link>
                )}
              </SidebarLinks>
            </nav>
          ) : activePanel ? (
            <div className="flex h-full flex-col">
              <nav aria-label={activePanel === "administration" ? "Administration menu" : activePanel === "finance" ? "Finance menu" : activePanel === "erp" ? "ERP menu" : activePanel === "marketing" ? "Marketing menu" : activePanel === "automation" ? "Automation menu" : activePanel === "reports" ? "Reports & Analytics menu" : "CRM modules"} className="scroll-thin min-h-0 flex-1 overflow-y-auto px-2 pt-3">
                {panelSections.map((section, index) => {
                  const GroupIcon = moduleIcons[section.label] ?? PanelsTopLeft;
                  const sectionActive = section === inventoryFolder ? Boolean(inventoryPath) : (section === purchasingNavigation && navigationPath === "/purchasing") ||
                    (section === suppliersNavigation && navigationPath === "/suppliers") ||
                    (section === qualityControlNavigation && navigationPath === "/quality-control") ||
                    section.items.some(({ href }) => navigationPath === href || (href !== "/inventory" && navigationPath.startsWith(`${href}/`)));
                  if (section === productManagementNavigation ||
                    section === purchasingNavigation || section === suppliersNavigation ||
                    section === qualityControlNavigation || section === logisticsNavigation) {
                    return <Link
                      key={section.label}
                      href={section === purchasingNavigation ? "/purchasing" : section === suppliersNavigation ? "/suppliers"
                        : section === qualityControlNavigation ? "/quality-control" : section.items[0].href}
                      onClick={closeMenu}
                      aria-current={sectionActive ? "page" : undefined}
                      className={cn("mb-3 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-semibold text-mint-deep transition hover:bg-white/10 focus-visible:outline-gold",
                        sectionActive && "bg-forest text-white")}
                    >
                      <GroupIcon aria-hidden="true" className="size-4 shrink-0 text-gold" />
                      {section.label}
                    </Link>;
                  }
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
                          "mb-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-semibold text-mint-deep transition hover:bg-white/10 focus-visible:outline-gold",
                          sectionActive && "bg-forest text-white",
                        )}
                      >
                        <GroupIcon aria-hidden="true" className="size-4 shrink-0 text-gold" />
                        <span className="flex-1">{section.label}</span>
                        <ChevronDown aria-hidden="true" className={cn("size-4 transition-transform", !expanded && "-rotate-90")} />
                      </button>
                      <SidebarLinks id={sectionId} items={section.items} expanded={expanded}
                        key={`${account?.id}:${activePanel}`} storageKey={account ? `sidebar-links:${account.id}:${activePanel}:${section.label}` : undefined}>
                        {(item) => {
                          const { href } = item;
                          const label = href === "/accounts" ? "Companies" : href === "/customers" ? "Contacts" : item.label;
                          const active = section === inventoryFolder ? inventoryPath === href : navigationPath === href ||
                            (href !== "/inventory" && href !== "/inventory/warehouses" && href !== "/samples" && navigationPath.startsWith(`${href}/`));
                          const badge = item.badge ? badges[item.badge] : 0;
                          return (
                            <Link
                              href={href}
                              onClick={closeMenu}
                              aria-current={active ? "page" : undefined}
                              className={cn(
                                "sidebar-link",
                                active && "sidebar-link-active",
                              )}
                            >
                              {active ? (
                                <motion.span
                                  layoutId={`${sectionId}-active`}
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
                                  active ? "bg-forest/10 text-forest" : "bg-white/10 text-mint-deep",
                                )}>
                                  {badge}
                                </span>
                              ) : null}
                            </Link>
                          );
                        }}
                      </SidebarLinks>
                    </div>
                  );
                })}
              </nav>
              <div className="flex items-center gap-2 border-t border-mint-deep/15 p-3">
                <Avatar initials={account?.initials ?? brand.shortName} name={account?.name} size="sm" />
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
          "app-sidebar sticky top-0 z-30 h-dvh shrink-0 self-start overflow-hidden border-r border-mint-deep/15 workspace-sidebar-surface transition-[width] duration-300 ease-out",
          panel ? "w-[var(--sidebar-width)]" : "w-[var(--sidebar-width-collapsed)]",
        )}
      >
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
            <motion.aside ref={mobileDialog} role="dialog" aria-modal="true" aria-label="Navigation" tabIndex={-1}
              initial={{ x: -300 }}
              animate={{ x: 0 }}
              exit={{ x: -300 }}
              transition={{ type: "spring", stiffness: 340, damping: 34 }}
              className={cn("relative h-full max-w-full overflow-hidden workspace-sidebar-surface shadow-2xl", activeMobilePanel ? "w-[var(--sidebar-width)]" : "w-[var(--sidebar-width-collapsed)]")}
            >
              <div className="relative h-full">{content(true)}</div>
            </motion.aside>
          </div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
