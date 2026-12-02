"use client";

import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { motion, useReducedMotion } from "motion/react";
import { Sidebar } from "./sidebar";
import { Topbar } from "./topbar";
import { MobileNav } from "./mobile-nav";
import { CommandPalette } from "./command-palette";
import { ChatWidget } from "@/components/chatbot/chat-widget";

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [commandOpen, setCommandOpen] = useState(false);
  const pathname = usePathname();
  const reduced = useReducedMotion();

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

  // Keep the 1024px layout decision stable while browser zoom changes CSS
  // pixels. Browser zoom changes innerWidth and devicePixelRatio together, so
  // normalizing against the DPR captured at load keeps the chosen layout (and
  // the sidebar) from flipping as the user zooms in or out.
  useEffect(() => {
    const root = document.documentElement;

    const updateLayoutMode = () => {
      const dpr = window.devicePixelRatio || 1;
      const baseDpr = Number(root.dataset.baseDpr) || dpr;
      const width = window.innerWidth * (dpr / baseDpr);

      const mode = width >= 1024 ? "desktop" : "compact";
      if (root.dataset.layout !== mode) root.dataset.layout = mode;
      if (mode === "desktop") setMobileOpen(false);
    };

    updateLayoutMode();
    window.addEventListener("resize", updateLayoutMode);
    return () => window.removeEventListener("resize", updateLayoutMode);
  }, []);

  return (
    <div
      className="app-shell relative z-10 flex min-h-dvh"
      onClickCapture={() => {
        if (mobileOpen) setMobileOpen(false);
      }}
    >
      <Sidebar
        collapsed={collapsed}
        onToggle={() => setCollapsed((value) => !value)}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onOpenMenu={() => setMobileOpen(true)} onOpenCommand={() => setCommandOpen(true)} />
        <main className="app-main w-full flex-1">
          <motion.div
            key={pathname}
            initial={reduced ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
          >
            {children}
          </motion.div>
        </main>
      </div>
      <MobileNav />
      <CommandPalette open={commandOpen} onOpenChange={setCommandOpen} />
      <ChatWidget />
    </div>
  );
}
