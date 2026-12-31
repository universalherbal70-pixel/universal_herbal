"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, Search } from "lucide-react";
import { navigation, orderInvoicesNavItem } from "@herbal/config";
import { PageHeader } from "@/components/ui/page-header";

const destinations = [
  ...navigation.filter(({ label }) => label === "Sales" || label === "Activity").flatMap(({ items }) => items),
  orderInvoicesNavItem,
].map(({ href, label }) => ({
  href,
  label: href === "/accounts" ? "Companies" : href === "/customers" ? "Contacts" : href === "/activity/email" ? "Emails" : label,
})).sort((a, b) => a.label.localeCompare(b.label));

export function CompaniesHeader({ compactMobile, actions, contacts = false, current = contacts ? "/customers" : "/accounts",
  title = contacts ? "Contacts" : "Companies", titleBadge, description }: {
  compactMobile?: boolean; actions: ReactNode; contacts?: boolean; current?: string; title?: string; titleBadge?: ReactNode; description?: string;
}) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLElement>(null);
  const query = search.trim().toLowerCase();
  const results = destinations.filter(({ label, href }) => href !== current && label.toLowerCase().includes(query));

  useEffect(() => {
    if (!open) return;
    function outside(event: Event) {
      const target = event.target;
      if (target instanceof Node && !trigger.current?.contains(target) && !menu.current?.contains(target)) setOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div className="relative">
      <PageHeader className={compactMobile ? "max-sm:flex-row max-sm:items-center max-sm:justify-between max-sm:gap-2 max-sm:[&_h1]:text-2xl" : undefined} eyebrow="Sales" actions={actions} titleBadge={titleBadge} description={description} title={
        <button ref={trigger} type="button" className="inline-flex cursor-pointer items-center gap-2 rounded-lg focus-visible:outline-emerald"
          aria-expanded={open} aria-controls={open ? "company-navigation" : undefined}
          onClick={() => { setSearch(""); setOpen(!open); }}>
          {title} <ChevronDown aria-hidden="true" className={open ? "size-5 rotate-180" : "size-5"} />
        </button>
      } />
      {open && (
        <nav ref={menu} id="company-navigation" aria-label="CRM shortcuts"
          className="absolute left-0 top-full z-40 mt-3 w-full max-w-sm rounded-2xl border border-line bg-surface shadow-xl">
          <span aria-hidden="true" className="absolute -top-2 left-20 size-4 rotate-45 border-l border-t border-line bg-surface" />
          <div className="relative border-b border-line p-3">
            <input autoFocus aria-label="Search CRM pages" type="search" placeholder="Search" className="input w-full rounded-full pr-10"
              value={search} onChange={(event) => { setSearch(event.target.value); menu.current?.querySelector("ul")?.scrollTo(0, 0); }}
              onKeyDown={(event) => {
                const first = menu.current?.querySelector("a");
                if (event.key === "ArrowDown") { event.preventDefault(); first?.focus(); }
                if (event.key === "Enter") first?.click();
              }} />
            {!search && <Search aria-hidden="true" className="pointer-events-none absolute right-6 top-1/2 size-4 -translate-y-1/2 text-muted" />}
          </div>
          <ul className="scroll-thin max-h-[min(16rem,45dvh)] overflow-y-auto overscroll-contain rounded-b-2xl py-1">
            {results.map(({ href, label }) => (
              <li key={href}>
                <Link href={href} prefetch={false} className="block cursor-pointer px-6 py-3 text-sm font-medium text-ink hover:bg-mint focus-visible:bg-mint">
                  {label}
                </Link>
              </li>
            ))}
            {!results.length && <li className="px-6 py-4 text-sm text-muted">No matching pages.</li>}
          </ul>
        </nav>
      )}
    </div>
  );
}
