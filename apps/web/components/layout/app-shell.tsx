"use client";

import { Suspense, useEffect, useState, type ReactNode } from "react";
import { useHasHydrated } from "@/lib/use-has-hydrated";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { Sidebar, type SidebarPanel } from "./sidebar";
import { Topbar } from "./topbar";
import { MobileNav } from "./mobile-nav";
import { OptionsProvider } from "@/components/ui/api-options";
import { CommandPalette } from "./command-palette";

function PageTransition({ children, pathname }: { children: ReactNode; pathname: string }) {
  const reduced = useReducedMotion();
  const hydrated = useHasHydrated();

  return (
    <motion.div
      key={pathname}
      initial={!hydrated || reduced ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
    >
      {children}
    </motion.div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [sidebarSelection, setSidebarSelection] = useState<{ panel: SidebarPanel; pathname: string }>();
  const activeSidebarPanel = sidebarSelection?.pathname === pathname ? sidebarSelection.panel : null;
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setCommandOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeDrawerOnDesktop = (event: MediaQueryListEvent) => {
      if (event.matches) setMobileOpen(false);
    };
    desktop.addEventListener("change", closeDrawerOnDesktop);
    return () => desktop.removeEventListener("change", closeDrawerOnDesktop);
  }, []);

  return (
    <div className="app-shell relative z-10 flex min-h-dvh w-full" data-sidebar-collapsed={activeSidebarPanel === null}>
      <Suspense fallback={<div aria-hidden="true" className="app-sidebar w-[var(--workspace-sidebar-width)] shrink-0 workspace-sidebar-surface" />}>
        <Sidebar
          panel={activeSidebarPanel}
          onPanelChange={(panel) => setSidebarSelection({ panel, pathname })}
          mobileOpen={mobileOpen}
          onCloseMobile={() => setMobileOpen(false)}
        />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <Suspense fallback={<div aria-hidden="true" className="app-topbar-inner border-b border-line/60 bg-paper/75" />}>
          <Topbar onOpenMenu={() => setMobileOpen(true)} onOpenCommand={() => setCommandOpen(true)} />
        </Suspense>
        <main className="app-main w-full flex-1">
          <Suspense fallback={<p role="status" className="text-sm text-muted">Loading workspace…</p>}>
            <OptionsProvider>
              <PageTransition pathname={pathname}>{children}</PageTransition>
            </OptionsProvider>
          </Suspense>
        </main>
      </div>
      <Suspense fallback={null}>
        <MobileNav />
      </Suspense>
      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
    </div>
  );
}
