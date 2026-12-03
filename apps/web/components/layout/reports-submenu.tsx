import Link from "next/link";
import { BarChart3, ChevronDown } from "lucide-react";
import { reportNavigation } from "@/lib/report-navigation";
import { cn } from "@/lib/utils";

export function ReportsSubmenu({ label, pathname, onNavigate }: {
  label: string;
  pathname: string;
  onNavigate: () => void;
}) {
  const active = pathname === "/reports" || pathname.startsWith("/reports/");
  const links = reportNavigation.map(([slug, title]) => ({
    href: `/reports/${slug}`,
    title,
  }));

  return (
    <details className="group/reports" open={active || undefined}>
      <summary className={cn(
        "sidebar-link cursor-pointer list-none [&::-webkit-details-marker]:hidden",
        active && "text-gold",
      )}>
        <BarChart3 aria-hidden="true" className="size-[18px] shrink-0" />
        <span className="flex-1">{label}</span>
        <ChevronDown aria-hidden="true" className="size-3.5 shrink-0 -rotate-90 transition-transform group-open/reports:rotate-0" />
      </summary>
      <ul className="ml-2 space-y-0.5">
        {links.map(({ href, title }) => (
          <li key={href}>
            <Link
              href={href}
              prefetch={false}
              onClick={onNavigate}
              aria-current={pathname === href ? "page" : undefined}
              className={cn("sidebar-link py-1.5", pathname === href && "bg-mint sidebar-link-active")}
            >
              {title}
            </Link>
          </li>
        ))}
      </ul>
    </details>
  );
}
