"use client";

import { hasAdminAccess } from "@herbal/types";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Bell,
  ChevronDown,
  CircleUserRound,
  Command,
  LogOut,
  UserPlus,
  Menu,
  Search,
} from "lucide-react";
import type { Notification } from "@herbal/types";
import { navigation } from "@herbal/config";
import { useCrm } from "@/lib/crm-store";
import { useHasHydrated } from "@/lib/use-has-hydrated";
import {
  listNotifications,
  logoutWithApi,
  markAllNotificationsRead,
  markNotificationRead,
  notificationsChanged,
} from "@/lib/api";
import { notificationDestination } from "@/lib/notification-destination";
import { useToast } from "@/components/ui/toast";
import { Avatar } from "@/components/ui/avatar";
import { SampleMark } from "@/components/icons";
import { cn, formatOptionalDateTime } from "@/lib/utils";

interface TopbarProps {
  onOpenMenu: () => void;
  onOpenCommand: () => void;
}

export function Topbar({ onOpenMenu, onOpenCommand }: TopbarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useCrm();
  const account = useHasHydrated() ? user : null;
  const { toast } = useToast();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [{ items: notifications, count: unreadCount }, setUnread] = useState<{ items: Notification[]; count: number }>({
    items: [],
    count: 0,
  });
  const [notificationStatus, setNotificationStatus] = useState<"loading" | "ready" | "error">("loading");
  const [markingAll, setMarkingAll] = useState(false);
  const notificationRequest = useRef(0);
  const openingNotification = useRef(false);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    const request = ++notificationRequest.current;
    try {
      const list = await listNotifications({ pageSize: 8, unread: true });
      if (request !== notificationRequest.current) return;
      setUnread({ items: list.data, count: list.total });
      setNotificationStatus("ready");
    } catch {
      if (request === notificationRequest.current) setNotificationStatus("error");
    }
  }, []);

  useEffect(() => {
    // Seed the badge from the API, then keep it fresh on a timer.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadNotifications();
    const timer = window.setInterval(() => void loadNotifications(), 30_000);
    window.addEventListener(notificationsChanged, loadNotifications);
    return () => {
      notificationRequest.current += 1;
      window.clearInterval(timer);
      window.removeEventListener(notificationsChanged, loadNotifications);
    };
  }, [loadNotifications]);

  useEffect(() => {
    const closePopoversOnOutsideClick = (event: PointerEvent) => {
      const target = event.target;
      if (!(target instanceof Node)) return;

      if (notificationsOpen && !notificationsRef.current?.contains(target)) {
        setNotificationsOpen(false);
      }
      if (userOpen && !userRef.current?.contains(target)) {
        setUserOpen(false);
      }
    };

    const closePopoversOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (userOpen) userRef.current?.querySelector("button")?.focus();
      setNotificationsOpen(false);
      setUserOpen(false);
    };

    document.addEventListener("pointerdown", closePopoversOnOutsideClick);
    document.addEventListener("keydown", closePopoversOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closePopoversOnOutsideClick);
      document.removeEventListener("keydown", closePopoversOnEscape);
    };
  }, [notificationsOpen, userOpen]);

  const openNotification = async (item: Notification) => {
    if (openingNotification.current) return;
    openingNotification.current = true;
    try {
      await markNotificationRead(item.id);
      setUnread((current) => {
        const items = current.items.filter((entry) => entry.id !== item.id);
        return items.length === current.items.length ? current : { items, count: Math.max(0, current.count - 1) };
      });
      setNotificationsOpen(false);
      router.push(notificationDestination(item) ?? "/settings?tab=notifications");
    } catch {
      toast({ title: "Could not mark notification as read", tone: "error" });
    } finally {
      openingNotification.current = false;
    }
  };

  async function readAllNotifications() {
    if (markingAll || openingNotification.current) return;
    setMarkingAll(true);
    try {
      await markAllNotificationsRead();
    } catch {
      toast({ title: "Could not mark all notifications as read", tone: "error" });
    } finally {
      setMarkingAll(false);
    }
  }

  const current = navigation.flatMap((section) => section.items).find((item) =>
    pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  const section = navigation.find((group) => group.items.some((item) => item.href === current?.href));

  const signOut = async () => {
    try {
      await logoutWithApi();
    } catch {
      toast({ title: "Could not sign out. Please try again.", tone: "error" });
      return;
    }
    toast({ title: "Signed out", tone: "info" });
    window.location.assign(new URL("/login", window.location.origin));
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line/60 bg-paper/75 backdrop-blur-xl">
      <div className="app-topbar-inner flex w-full items-center gap-3">
        <button
          type="button"
          onClick={onOpenMenu}
          className="icon-btn app-menu-button"
          aria-label="Open navigation"
        >
          <Menu className="size-4" />
        </button>

        <Link href={hasAdminAccess(account?.role) ? "/admin" : "/dashboard"} aria-label={hasAdminAccess(account?.role) ? "Admin dashboard" : "Dashboard"} className="app-mobile-logo flex items-center gap-2">
          <span className="flex size-8 items-center justify-center rounded-[10px] bg-forest text-gold">
            <SampleMark className="size-5" />
          </span>
        </Link>

        <div className="app-desktop-only min-w-0 items-center gap-2">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {section?.label ?? "Workspace"}
          </span>
          <span className="text-muted/50">/</span>
          <span className="truncate text-[12.5px] font-bold text-ink">
            {pathname === "/admin" && hasAdminAccess(account?.role) ? "Admin dashboard" : pathname === "/projects" ? "Projects" : pathname === "/settings" ? "Settings" : current?.href === "/accounts" ? "Companies" : current?.label ?? "Overview"}
          </span>
        </div>

        <button
          type="button"
          aria-label="Search anything… K" aria-keyshortcuts="Control+k Meta+k"
          onClick={onOpenCommand}
          className="app-search group ml-auto flex h-9 items-center gap-2 rounded-full border border-line bg-surface/80 px-3 text-[12px] text-muted shadow-sm transition-all hover:border-emerald/25 hover:text-ink"
        >
          <Search className="size-3.5" />
          <span className="app-desktop-only flex-1 text-left">Search anything…</span>
          <span aria-hidden="true" className="app-desktop-only ml-auto items-center gap-1">
            <Command className="size-3" />
            <span className="text-[10px] font-bold">K</span>
          </span>
        </button>

        <div className="app-desktop-only items-center gap-2 rounded-full border border-emerald/15 bg-mint/40 px-2.5 py-1.5">
          <span className="relative flex size-1.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald opacity-60" />
            <span className="relative inline-flex size-1.5 rounded-full bg-emerald" />
          </span>
          <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-forest">Live</span>
        </div>

        <div className="relative" ref={notificationsRef}>
          <button
            type="button"
            onClick={() => {
              setNotificationsOpen((open) => !open);
              setUserOpen(false);
              if (!notificationsOpen) void loadNotifications();
            }}
            className="icon-btn relative"
            aria-label={unreadCount ? `Notifications, ${unreadCount} unread` : "Notifications"}
            aria-expanded={notificationsOpen}
          >
            <Bell className="size-4" />
            {unreadCount > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-clay px-1 text-[8px] font-bold text-white ring-2 ring-surface">
                {unreadCount}
              </span>
            ) : null}
          </button>
          <AnimatePresence>
            {notificationsOpen ? (
              <>
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.99 }}
                  transition={{ duration: 0.18 }}
                  className="absolute right-0 z-50 mt-2 w-[320px] overflow-hidden rounded-2xl border border-line bg-surface shadow-lift sm:w-[360px]"
                >
                  <div className="flex items-center justify-between border-b border-line/70 px-4 py-3">
                    <div>
                      <p className="text-[13px] font-bold text-ink">Notifications</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="chip bg-clay/10 text-clay ring-clay/15">{unreadCount} unread</span>
                      {unreadCount > 0 && <button type="button" className="btn-ghost whitespace-nowrap text-[11px]"
                        onClick={() => void readAllNotifications()} disabled={markingAll}>
                        {markingAll ? "Marking..." : "Mark all read"}
                      </button>}
                    </div>
                  </div>
                  <div className="scroll-thin max-h-[320px] overflow-y-auto">
                    {notificationStatus === "error" ? (
                      <div className="flex items-center justify-between gap-2 px-4 py-3 text-xs">
                        <p role="status" className="text-clay">Could not refresh notifications.</p>
                        <button type="button" className="btn-ghost" onClick={() => void loadNotifications()}>Retry</button>
                      </div>
                    ) : null}
                    {notificationStatus === "loading" ? (
                      <p role="status" className="px-4 py-8 text-center text-xs text-muted">Loading notifications…</p>
                    ) : notificationStatus === "ready" && notifications.length === 0 ? (
                      <p className="px-4 py-8 text-center text-[11px] text-muted">
                        You’re all caught up.
                      </p>
                    ) : (
                      notifications.map((item) => (
                        <Link
                          key={item.id}
                          href={notificationDestination(item) ?? "/settings?tab=notifications"}
                          onNavigate={(event) => {
                            event.preventDefault();
                            void openNotification(item);
                          }}
                          className="flex gap-3 border-b border-line/40 px-4 py-3 transition hover:bg-paper/50 last:border-0"
                        >
                          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-mint/60 text-forest" aria-hidden="true">
                            <Bell className="size-3.5" />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-[11.5px] font-semibold leading-snug text-ink">
                              {item.title}
                            </span>
                            <span className="mt-0.5 block truncate text-[10.5px] text-muted">
                              {item.body}
                            </span>
                            <span className="mt-1 block text-[9.5px] font-medium uppercase tracking-wider text-muted/70">
                              {formatOptionalDateTime(item.createdAt)}
                            </span>
                          </span>
                        </Link>
                      ))
                    )}
                  </div>
                  <Link
                    href="/settings?tab=notifications"
                    onClick={() => setNotificationsOpen(false)}
                    className="block border-t border-line/70 bg-paper/40 px-4 py-2.5 text-center text-[11px] font-bold text-forest hover:bg-mint/30"
                  >
                    Manage notifications
                  </Link>
                </motion.div>
              </>
            ) : null}
          </AnimatePresence>
        </div>

        <div className="relative" ref={userRef}>
          <button
            type="button"
            onClick={() => {
              setUserOpen((open) => !open);
              setNotificationsOpen(false);
            }}
            className={cn(
              "flex h-10 items-center gap-2 rounded-full border border-line bg-surface px-1 transition hover:border-emerald/30 hover:bg-mint/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-forest sm:pr-3",
              userOpen && "border-emerald/30 bg-mint/50",
            )}
            title="Account menu"
            aria-expanded={userOpen}
          >
            <span className="sr-only">Account menu</span>
            <Avatar
              initials={account?.initials ?? "—"}
              name={account?.name ?? "Workspace"}
              size="sm"
            />
            {account ? (
              <span className="app-desktop-only max-w-28 truncate text-xs font-semibold text-ink">{account.name}</span>
            ) : null}
            <ChevronDown className={cn("hidden size-3.5 text-muted transition-transform sm:block", userOpen && "rotate-180")} aria-hidden="true" />
          </button>
          <AnimatePresence>
            {userOpen ? (
              <motion.div
                initial={{ opacity: 0, y: 8, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.99 }}
                transition={{ duration: 0.18 }}
                className="absolute right-0 z-50 mt-2 w-52 origin-top-right overflow-hidden rounded-2xl border border-line bg-surface shadow-lift"
              >
                <div className="space-y-1 p-2">
                  <Link
                    href="/settings?tab=profile"
                    onClick={() => setUserOpen(false)}
                    className="flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold text-ink-soft transition hover:bg-mint/40 hover:text-forest"
                  >
                    <CircleUserRound className="size-3.5" /> Profile &amp; preferences
                  </Link>
                  {hasAdminAccess(account?.role) && (
                    <a
                      href="/login"
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setUserOpen(false)}
                      className="flex min-h-10 items-center gap-3 rounded-xl px-3 py-2 text-xs font-semibold text-ink-soft hover:bg-mint/40"
                    >
                      <UserPlus className="size-3.5 shrink-0" /> Sign in to another account
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={signOut}
                    className="flex min-h-10 w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-xs font-semibold text-clay transition hover:bg-clay/10"
                  >
                    <LogOut className="size-3.5" /> Sign out
                  </button>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}
