"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Bell, Check, Loader2, RefreshCw, Trash2 } from "lucide-react";
import type { Notification } from "@herbal/types";
import {
  addSampleNotifications,
  deleteNotification,
  getUnreadNotificationCount,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  notificationsChanged,
} from "@/lib/api";
import { formatOptionalDateTime } from "@/lib/utils";
import { notificationDestination } from "@/lib/notification-destination";

export function NotificationInbox({ showSamples = true }: { showSamples?: boolean }) {
  const router = useRouter();
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [unread, setUnread] = useState<number | null>(null);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const latestRequest = useRef(0);

  const load = useCallback(async () => {
    const request = ++latestRequest.current;
    setLoading(true);
    try {
      const [result, unreadCount] = await Promise.all([
        listNotifications({ pageSize: 20, unread: unreadOnly }),
        getUnreadNotificationCount(),
      ]);
      if (request !== latestRequest.current) return;
      setItems(result.data);
      setUnread(unreadCount.count);
      setError(null);
    } catch (caught) {
      if (request === latestRequest.current) {
        setError(caught instanceof Error ? caught.message : "Could not load notifications.");
      }
    } finally {
      if (request === latestRequest.current) setLoading(false);
    }
  }, [unreadOnly]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    window.addEventListener(notificationsChanged, load);
    return () => {
      latestRequest.current += 1;
      window.removeEventListener(notificationsChanged, load);
    };
  }, [load]);

  const change = async (action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update notifications.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-line/70 bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 px-4 py-3">
        <div className="flex items-center gap-2">
          <Bell className="size-4 text-forest" />
          <p className="text-[12px] font-bold text-ink">In-app inbox</p>
          {unread !== null ? <span className="chip bg-mint/60 text-forest ring-emerald/15">{unread} unread</span> : null}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            aria-pressed={unreadOnly}
            className={unreadOnly ? "btn-secondary text-[10.5px]" : "btn-ghost text-[10.5px]"}
            onClick={() => {
              setLoading(true);
              setItems([]);
              setUnreadOnly((current) => !current);
            }}
          >
            Unread only
          </button>
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading || busy}
            className="btn-ghost text-[10.5px]"
          >
            <RefreshCw className={loading ? "size-3 animate-spin" : "size-3"} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => void change(markAllNotificationsRead)}
            disabled={!unread || busy || loading}
            className="btn-secondary text-[10.5px]"
          >
            <Check className="size-3" /> Mark all read
          </button>
        </div>
      </div>

      {error ? (
        <p role="alert" className="mx-4 mt-3 rounded-xl bg-clay/10 px-3 py-2 text-[11px] text-clay">{error}</p>
      ) : null}

      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center gap-2 px-4 py-10 text-[11px] text-muted">
          <Loader2 className="size-3.5 animate-spin" /> Loading notifications…
        </div>
      ) : items.length === 0 && !error ? (
        <div className="px-4 py-10 text-center">
          <Bell className="mx-auto size-5 text-muted/60" />
          <p className="mt-2 text-[11.5px] font-semibold text-ink-soft">
            {unreadOnly ? "You have no unread notifications" : "Your inbox is empty"}
          </p>
          {showSamples && !unreadOnly ? (
            <button type="button" className="btn-secondary mt-3" disabled={busy}
              onClick={() => void change(addSampleNotifications)}>
              {busy ? "Adding samples…" : "Add 8 sample notifications"}
            </button>
          ) : null}
        </div>
      ) : (
        <ul className="divide-y divide-line/50">
          {items.map((item) => (
            <li
              key={item.id}
              className={`flex gap-3 px-4 py-3 ${item.readAt ? "opacity-70" : "bg-mint/20"}`}
            >
              <span className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-xl bg-paper text-forest" aria-hidden="true">
                <Bell className="size-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[11.5px] font-bold text-ink">{item.title}</p>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">{item.body}</p>
                <div className="mt-1.5 flex items-center gap-2 text-[9.5px] font-medium uppercase tracking-wider text-muted/70">
                  <span>{formatOptionalDateTime(item.createdAt)}</span>
                  {notificationDestination(item) ? (
                    <Link
                      href={notificationDestination(item)!}
                      onNavigate={(event) => {
                        const href = notificationDestination(item);
                        if (item.readAt || !href) return;
                        event.preventDefault();
                        void change(async () => {
                          await markNotificationRead(item.id);
                          router.push(href);
                        });
                      }}
                      className="font-bold normal-case tracking-normal text-forest hover:underline"
                    >
                      Open
                    </Link>
                  ) : null}
                  {!item.readAt ? (
                    <button
                      type="button"
                      onClick={() => void change(() => markNotificationRead(item.id))}
                      disabled={busy || loading}
                      className="font-bold normal-case tracking-normal text-forest hover:underline"
                    >
                      Mark read
                    </button>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={() => void change(() => deleteNotification(item.id))}
                disabled={busy || loading}
                className="icon-btn size-7 shrink-0 text-clay"
                aria-label={`Delete ${item.title}`}
              >
                <Trash2 className="size-3" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
