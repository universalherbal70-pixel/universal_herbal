"use client";
import { useOverlayFocus } from "@/components/ui/use-overlay-focus";

import { hasAdminAccess } from "@herbal/types";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Briefcase, Building2, CornerDownLeft, Package, Receipt, Search, Users } from "lucide-react";
import { navigation, supportNavigation } from "@herbal/config";
import { currency } from "@herbal/shared";
import { searchWorkspace } from "@/lib/api";
import { useCrm } from "@/lib/crm-store";
import { cn } from "@/lib/utils";
import { NavGlyph } from "@/components/icons";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface Result {
  id: string;
  title: string;
  subtitle?: string;
  href: string;
  group: string;
  icon: React.ReactNode;
}

export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const router = useRouter();
  const { state, user } = useCrm();
  const isAdmin = hasAdminAccess(user?.role);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const panel = useOverlayFocus<HTMLDivElement>(open, () => onOpenChange(false));
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const term = query.trim();
  const [response, setResponse] = useState<{ term: string; data?: Awaited<ReturnType<typeof searchWorkspace>> }>();
  const matches = response?.term === term ? response : undefined;

  useEffect(() => {
    if (!open || !term) return;
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      searchWorkspace(term, controller.signal).then(data => {
        if (!controller.signal.aborted) { setResponse({ term, data }); setActive(0); }
      }, () => {
        if (!controller.signal.aborted) setResponse({ term });
      });
    }, 250);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [open, term]);

  const results = useMemo<Result[]>(() => {
    const pages: Result[] = [...navigation, supportNavigation].flatMap((section) =>
      section.items.map((item) => ({
        id: `page-${item.href}`,
        title: item.href === "/dashboard" && isAdmin ? "Admin dashboard" : item.label,
        subtitle: section.label,
        href: item.href === "/dashboard" && isAdmin ? "/admin" : item.href,
        group: "Pages",
        icon: <NavGlyph name={item.icon} className="size-4" />,
      })),
    );

    const records = matches?.data ?? state;
    const customers: Result[] = records.customers.map((customer) => ({
      id: customer.id,
      title: customer.name,
      subtitle: `${customer.company ?? customer.type} · ${customer.city}`,
      href: `/customers/${customer.id}`,
      group: "Contacts",
      icon: <Users className="size-4" />,
    }));

    const orders: Result[] = records.orders.map((order) => ({
      id: order.id,
      title: `${order.number} · ${currency(order.total, true)}`,
      subtitle: `${order.customerName} · ${order.status}`,
      href: `/orders/${order.id}`,
      group: "Orders",
      icon: <Receipt className="size-4" />,
    }));

    const products: Result[] = records.products.map((product) => ({
      id: product.id,
      title: product.name,
      subtitle: `${product.sku} · ${product.stock} in stock`,
      href: "/products?search=" + encodeURIComponent(product.sku),
      group: "Products",
      icon: <Package className="size-4" />,
    }));

    const accounts: Result[] = (matches?.data?.accounts ?? []).map(account => ({
      id: account.id,
      title: account.name,
      subtitle: account.email ?? account.phone,
      href: "/accounts/" + encodeURIComponent(account.id),
      group: "Companies",
      icon: <Building2 className="size-4" />,
    }));
    const deals: Result[] = records.deals.map(deal => ({
      id: deal.id,
      title: deal.name,
      subtitle: deal.company ?? deal.email,
      href: "/deals/" + encodeURIComponent(deal.id),
      group: "Deals",
      icon: <Briefcase className="size-4" />,
    }));
    const sections = [customers, accounts, deals, orders, products];
    const all = matches?.data ? pages : [...pages, ...sections.flat()];
    const search = query.trim().toLowerCase();
    if (!search) {
      return [...pages, ...orders.slice(0, 4), ...customers.slice(0, 3)];
    }
    return all
      .filter((result) =>
        `${result.title} ${result.subtitle ?? ""} ${result.group}`.toLowerCase().includes(search),
      )
      .concat(matches?.data ? [
        ...sections.flatMap(rows => rows.slice(0, 2)),
        ...sections.flatMap(rows => rows.slice(2)),
      ] : [])
      .slice(0, 14);
  }, [isAdmin, query, matches, state]);

  useEffect(() => {
    if (!open) return;
    // Opening the palette is a fresh external interaction: clear the previous search.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuery("");
    setActive(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 60);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    const node = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const go = (result: Result | undefined) => {
    if (!result) return;
    onOpenChange(false);
    router.push(result.href);
  };

  const groups = results.reduce<Record<string, Result[]>>((accumulator, result) => {
    accumulator[result.group] = [...(accumulator[result.group] ?? []), result];
    return accumulator;
  }, {});
  let index = -1;

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[85] flex items-start justify-center p-4 pt-[12vh] sm:pt-[16vh]">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-forest-deep/35 backdrop-blur-[3px]"
            onClick={() => onOpenChange(false)}
          />
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.985 }}
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            ref={panel} role="dialog" aria-modal="true" aria-label="Search CRM" tabIndex={-1}
            className="relative w-full max-w-xl overflow-hidden rounded-[24px] border border-line bg-surface shadow-lift"
            onKeyDown={(event) => {
              if (event.key === "ArrowDown") {
                event.preventDefault();
                setActive((current) => Math.max(0, Math.min(current + 1, results.length - 1)));
              }
              if (event.key === "ArrowUp") {
                event.preventDefault();
                setActive((current) => Math.max(current - 1, 0));
              }
              if (event.key === "Enter" && event.target === inputRef.current) {
                event.preventDefault();
                go(Object.values(groups).flat()[active] ?? results[0]);
              }

            }}
          >
            <div className="flex items-center gap-3 border-b border-line/80 px-4">
              <Search className="size-4 shrink-0 text-muted" />
              <input
                ref={inputRef}
                value={query}
                onChange={(event) => {
                  setResponse(undefined);
                  setQuery(event.target.value);
                  setActive(0);
                }}
                placeholder="Search CRM records or jump to a page..."
                className="h-14 w-full bg-transparent text-[14px] text-ink outline-none placeholder:text-muted/70"
                aria-label="Search CRM"
              />
              <span className="kbd shrink-0">Esc</span>
            </div>

            <div ref={listRef} className="scroll-thin max-h-[52vh] overflow-y-auto p-2">
              {term && !matches && <p role="status" className="p-2 text-xs">Searching...</p>}
              {matches && !matches.data && <p role="status" className="p-2 text-xs">Search unavailable. Showing local matches.</p>}
              {results.length === 0 && (!term || matches) ? (
                <div className="px-4 py-10 text-center">
                  <p className="text-sm font-semibold text-ink">No matches for “{query}”</p>
                  <p className="mt-1 text-[12px] text-muted">Try a contact name, order number or SKU.</p>
                </div>
              ) : (
                Object.entries(groups).map(([group, items]) => (
                  <div key={group} className="mb-1.5">
                    <p className="px-3 pb-1 pt-2 text-[9.5px] font-bold uppercase tracking-[0.16em] text-muted">
                      {group}
                    </p>
                    {items.map((result) => {
                      index += 1;
                      const itemIndex = index;
                      return (
                        <button
                          key={`${result.group}-${result.id}`}
                          type="button"
                          data-index={itemIndex}
                          onMouseEnter={() => setActive(itemIndex)}
                          onClick={() => go(result)}
                          className={cn(
                            "flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                            active === itemIndex ? "bg-mint/70" : "hover:bg-paper/60",
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-8 shrink-0 items-center justify-center rounded-lg border border-line/70 bg-surface text-forest",
                              active === itemIndex && "border-emerald/20 bg-surface",
                            )}
                          >
                            {result.icon}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[12.5px] font-semibold text-ink">
                              {result.title}
                            </span>
                            {result.subtitle ? (
                              <span className="block truncate text-[11px] capitalize text-muted">
                                {result.subtitle}
                              </span>
                            ) : null}
                          </span>
                          {active === itemIndex ? (
                            <CornerDownLeft className="size-3.5 shrink-0 text-muted" />
                          ) : (
                            <ArrowRight className="size-3.5 shrink-0 text-transparent" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center justify-between border-t border-line/80 bg-paper/40 px-4 py-2.5 text-[10.5px] text-muted">
              <span className="flex items-center gap-1.5">
                <span className="kbd">↑</span>
                <span className="kbd">↓</span>
                to navigate
              </span>
              <span className="flex items-center gap-1.5">
                <span className="kbd">↵</span>
                to open
              </span>
            </div>
          </motion.div>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
