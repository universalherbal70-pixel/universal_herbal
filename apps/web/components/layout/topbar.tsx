"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Bell,
  ChevronDown,
  CircleUserRound,
  Command,
  LogOut,
  Menu,
  RotateCcw,
  Search,
  Settings,
} from "lucide-react";
import type { Notification } from "@herbal/types";
import { navigation } from "@herbal/config";
import { useCrm } from "@/lib/crm-store";
import {
  getUnreadNotificationCount,
  listNotifications,
  logoutWithApi,
  markNotificationRead,
} from "@/lib/api";
import { useToast } from "@/components/ui/toast";
import { Avatar } from "@/components/ui/avatar";
import { LeafMark } from "@/components/icons";
import { formatOptionalDateTime } from "@/lib/utils";

interface TopbarProps {
  onOpenMenu: () => void;
  onOpenCommand: () => void;
}

export function Topbar({ onOpenMenu, onOpenCommand }: TopbarProps) {
  const pathname = usePathname();
  const { state, reloadWorkspace, user } = useCrm();
  const { toast } = useToast();
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [userOpen, setUserOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const markingRead = useRef(new Set<string>());
  const notificationsRef = useRef<HTMLDivElement>(null);
  const userRef = useRef<HTMLDivElement>(null);

  const loadNotifications = useCallback(async () => {
    try {
      const [count, list] = await Promise.all([
        getUnreadNotificationCount(),
        listNotifications({ pageSize: 8, unread: true }),
      ]);
      setUnreadCount(count.count);
      setNotifications(list.data);
    } catch {
      // Keep the last successful snapshot when the API is temporarily offline.
    }
  }, []);

  useEffect(() => {
    // Seed the badge from the API, then keep it fresh on a timer.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadNotifications();
    const timer = window.setInterval(() => void loadNotifications(), 30_000);
    return () => window.clearInterval(timer);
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
    setNotificationsOpen(false);

    // A read notification is finished in the bell menu: remove it on the first
    // click so the same item can never be counted or opened twice.
    setNotifications((current) => current.filter((entry) => entry.id !== item.id));
    if (item.readAt || markingRead.current.has(item.id)) return;

    markingRead.current.add(item.id);
    setUnreadCount((count) => Math.max(0, count - 1));

    try {
      await markNotificationRead(item.id);
      try {
        const { count } = await getUnreadNotificationCount();
        setUnreadCount(count);
      } catch {
        // The optimistic count already matches the click; keep it if the
        // reconciliation request is temporarily unavailable.
      }
    } catch {
      setUnreadCount((count) => count + 1);
      setNotifications((current) =>
        [...current, item].sort(
          (left, right) =>
            new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime(),
        ),
      );
    } finally {
      markingRead.current.delete(item.id);
    }
  };

  const account = user ?? state.insights.team[0];
  const roleLabel = account ? account.role.charAt(0).toUpperCase() + account.role.slice(1) : "Workspace";

  const current = navigation.flatMap((section) => section.items).find((item) =>
    pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  const section = navigation.find((group) => group.items.some((item) => item.href === current?.href));

  const signOut = async () => {
    await logoutWithApi();
    toast({ title: "Signed out", description: "See you at harvest time.", tone: "info" });
    window.location.assign(new URL("/login", window.location.origin));
  };

  return (
    <header className="sticky top-0 z-40 border-b border-line/60 bg-paper/75 backdrop-blur-xl">
      <div className="mx-auto flex h-[64px] w-full max-w-[1480px] items-center gap-3 px-4 sm:px-6 lg:h-[70px] lg:px-8">
        <button
          type="button"
          onClick={onOpenMenu}
          className="icon-btn lg:hidden"
          aria-label="Open navigation"
        >
          <Menu className="size-4" />
        </button>

        <Link href="/dashboard" className="flex items-center gap-2 lg:hidden">
          <span className="flex size-8 items-center justify-center rounded-[10px] bg-forest text-gold">
            <LeafMark className="size-5" />
          </span>
        </Link>

        <div className="hidden min-w-0 items-center gap-2 lg:flex">
          <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            {section?.label ?? "Workspace"}
          </span>
          <span className="text-muted/50">/</span>
          <span className="truncate text-[12.5px] font-bold text-ink">{current?.label ?? "Overview"}</span>
        </div>

        <button
          type="button"
          onClick={onOpenCommand}
          className="group ml-auto flex h-9 items-center gap-2 rounded-full border border-line bg-surface/80 px-3 text-[12px] text-muted shadow-sm transition-all hover:border-emerald/25 hover:text-ink sm:min-w-[220px] lg:min-w-[260px]"
        >
          <Search className="size-3.5" />
          <span className="hidden flex-1 text-left sm:inline">Search anything…</span>
          <span className="ml-auto hidden items-center gap-1 sm:flex">
            <Command className="size-3" />
            <span className="text-[10px] font-bold">K</span>
          </span>
        </button>

        <div className="hidden items-center gap-2 rounded-full border border-emerald/15 bg-mint/40 px-2.5 py-1.5 md:flex">
          <span className="relative flex size-1.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald opacity-60" />
            <span className="relative inline-flex size-1.5 rounded-full bg-emerald" />
          </span>
          <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-forest/70">Live</span>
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
            aria-label="Notifications"
          >
            <Bell className="size-4" />
            {unreadCount > 0 ? (
              <span className="absolute -right-0.5 -top-0.5 flex min-w-4 items-center justify-center rounded-full bg-clay px-1 text-[8px] font-bold text-white ring-2 ring-surface">
                {unreadCount > 9 ? "9+" : unreadCount}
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
                      <p className="text-[10.5px] text-muted">
                        Updated {formatOptionalDateTime(notifications[0]?.createdAt)}
                      </p>
                    </div>
                    <span className="chip bg-clay/10 text-clay ring-clay/15">{unreadCount} new</span>
                  </div>
                  <div className="scroll-thin max-h-[320px] overflow-y-auto">
                    {notifications.length === 0 ? (
                      <p className="px-4 py-8 text-center text-[11px] text-muted">
                        No notifications yet. Import, export and stock events will appear here.
                      </p>
                    ) : (
                      notifications.map((item) => (
                        <Link
                          key={item.id}
                          href={item.href ?? "/settings?tab=notifications"}
                          onClick={() => void openNotification(item)}
                          className={`flex gap-3 border-b border-line/40 px-4 py-3 transition hover:bg-paper/50 last:border-0 ${item.readAt ? "opacity-70" : ""}`}
                        >
                          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-mint/60 text-[10px] font-bold uppercase text-forest">
                            {item.type.slice(0, 2)}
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
            className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pl-1 pr-2 transition hover:border-emerald/25 hover:shadow-sm"
            aria-label="Account menu"
          >
            <Avatar
              initials={account?.initials ?? "—"}
              name={account?.name ?? "Workspace"}
              accent={account?.avatarColor}
              size="sm"
            />
            <ChevronDown className="hidden size-3 text-muted sm:block" />
          </button>
          <AnimatePresence>
            {userOpen ? (
              <>
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.98 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.99 }}
                  transition={{ duration: 0.18 }}
                  className="absolute right-0 z-50 mt-2 w-[248px] overflow-hidden rounded-2xl border border-line bg-surface shadow-lift"
                >
                  <div className="border-b border-line/70 px-4 py-3">
                    <div className="flex items-center gap-2">
                      <p className="truncate text-[13px] font-bold text-ink">{account?.name ?? "Loading…"}</p>
                      <span className="chip shrink-0 bg-mint/60 text-forest ring-emerald/15">
                        {roleLabel}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-muted">{account?.email ?? "Workspace"}</p>
                  </div>
                  <div className="p-1.5">
                    <MenuLink icon={<CircleUserRound className="size-3.5" />} href="/settings" onClick={() => setUserOpen(false)}>
                      Profile & preferences
                    </MenuLink>
                    <MenuLink icon={<Settings className="size-3.5" />} href="/settings" onClick={() => setUserOpen(false)}>
                      Workspace settings
                    </MenuLink>
                    <button
                      type="button"
                      onClick={() => {
                        void reloadWorkspace();
                        setUserOpen(false);
                        toast({
                          title: "Workspace refreshed",
                          description: "Customers, orders and stock were reloaded from the API.",
                          tone: "info",
                        });
                      }}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[12px] font-medium text-ink-soft transition hover:bg-paper"
                    >
                      <RotateCcw className="size-3.5" /> Reload workspace data
                    </button>
                  </div>
                  <div className="border-t border-line/70 p-1.5">
                    <button
                      type="button"
                      onClick={signOut}
                      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-[12px] font-medium text-clay transition hover:bg-clay/10"
                    >
                      <LogOut className="size-3.5" /> Sign out
                    </button>
                  </div>
                </motion.div>
              </>
            ) : null}
          </AnimatePresence>
        </div>
      </div>
    </header>
  );
}

function MenuLink({
  href,
  icon,
  children,
  onClick,
}: {
  href: string;
  icon: React.ReactNode;
  children: React.ReactNode;
  onClick: () => void;
}) {
  return (
    <Link
      href={href}
      onClick={onClick}
      className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-[12px] font-medium text-ink-soft transition hover:bg-paper"
    >
      {icon} {children}
    </Link>
  );
}
