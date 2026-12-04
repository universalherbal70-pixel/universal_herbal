import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { marketingNavigation } from "@/lib/marketing-navigation";
import { cn } from "@/lib/utils";

export function MarketingSubmenu({ pathname, onNavigate }: { pathname: string; onNavigate: () => void }) {
  return marketingNavigation.map(({ label, items }) => {
    const activeGroup = items.some(([slug]) => pathname === `/marketing/${slug}`);

    return (
      <li key={label}>
        <details className="group/marketing" open={activeGroup || undefined}>
          <summary className={cn(
            "flex cursor-pointer list-none items-center justify-between gap-1.5 rounded-lg px-3 py-2 text-[13px] font-semibold hover:bg-white/10 focus-visible:outline-emerald [&::-webkit-details-marker]:hidden",
            activeGroup ? "text-gold" : "text-mint-deep",
          )}>
            {label}
            <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 -rotate-90 transition-transform group-open/marketing:rotate-0" />
          </summary>
          <ul className="ml-2 space-y-0.5">
            {items.map(([slug, title]) => {
              const href = `/marketing/${slug}`;
              const active = pathname === href;
              return (
                <li key={slug}>
                  <Link
                    href={href}
                    onClick={onNavigate}
                    prefetch={false}
                    aria-current={active ? "page" : undefined}
                    className={cn("sidebar-link py-1.5", active && "bg-mint sidebar-link-active")}
                  >
                    {title}
                  </Link>
                </li>
              );
            })}
          </ul>
        </details>
      </li>
    );
  });
}
