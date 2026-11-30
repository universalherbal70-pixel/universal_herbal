"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Bell, Check, Loader2, RefreshCw, Trash2 } from "lucide-react";
import type { Notification } from "@herbal/types";
import {
  deleteNotification,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/api";
import { formatOptionalDateTime } from "@/lib/utils";

export function NotificationInbox() {
  const [items, setItems] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const markingRead = useRef(new Set<string>());

  const load = useCallback(async (initial = false) => {
    if (initial) setLoading(true);
    try {
      const result = await listNotifications({ pageSize: 20 });
      setItems(result.data);
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Load the inbox once when the panel is mounted.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load(true);
  }, [load]);

  const read = async (item: Notification) => {
    if (item.readAt || markingRead.current.has(item.id)) return;
    markingRead.current.add(item.id);
    setBusyId(item.id);
    try {
      await markNotificationRead(item.id);
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id ? { ...entry, readAt: new Date().toISOString() } : entry,
        ),
      );
      setError(null);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not mark the notification as read.");
    } finally {
      markingRead.current.delete(item.id);
      setBusyId(null);
    }
  };

  const readAll = async () => {
    setBusyId("all");
    try {
      const result = await markAllNotificationsRead();
      if (result.updated > 0) await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not mark all notifications as read.");
    } finally {
      setBusyId(null);
    }
  };

  const remove = async (id: string) => {
    setBusyId(id);
    try {
      await deleteNotification(id);
      setItems((current) => current.filter((entry) => entry.id !== id));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete the notification.");
    } finally {
      setBusyId(null);
    }
  };

  const unread = items.filter((item) => !item.readAt).length;

  return (
    <div className="rounded-2xl border border-line/70 bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line/60 px-4 py-3">
        <div className="flex items-center gap-2">
          <Bell className="size-4 text-forest" />
          <p className="text-[12px] font-bold text-ink">In-app inbox</p>
          <span className="chip bg-mint/60 text-forest ring-emerald/15">{unread} unread</span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void load()}
            disabled={loading}
            className="btn-ghost text-[10.5px]"
          >
            <RefreshCw className={loading ? "size-3 animate-spin" : "size-3"} /> Refresh
          </button>
          <button
            type="button"
            onClick={() => void readAll()}
            disabled={unread === 0 || busyId !== null}
            className="btn-secondary text-[10.5px]"
          >
            <Check className="size-3" /> Mark all read
          </button>
        </div>
      </div>

      {error ? (
        <p className="mx-4 mt-3 rounded-xl bg-clay/10 px-3 py-2 text-[11px] text-clay">{error}</p>
      ) : null}

      {loading && items.length === 0 ? (
        <div className="flex items-center justify-center gap-2 px-4 py-10 text-[11px] text-muted">
          <Loader2 className="size-3.5 animate-spin" /> Loading notifications…
        </div>
      ) : items.length === 0 ? (
        <div className="px-4 py-10 text-center">
          <Bell className="mx-auto size-5 text-muted/60" />
          <p className="mt-2 text-[11.5px] font-semibold text-ink-soft">Your inbox is quiet</p>
          <p className="mt-1 text-[10.5px] text-muted">
            Import, export and low-stock events will appear here.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-line/50">
          {items.map((item) => (
            <li
              key={item.id}
              onClick={() => void read(item)}
              className={`flex cursor-pointer gap-3 px-4 py-3 transition hover:bg-paper/40 ${item.readAt ? "opacity-70" : "bg-mint/20"}`}
            >
              <span className="mt-1 flex size-7 shrink-0 items-center justify-center rounded-xl bg-paper text-[10px] font-bold uppercase text-forest">
                {item.type.slice(0, 2)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[11.5px] font-bold text-ink">{item.title}</p>
                <p className="mt-0.5 text-[10.5px] leading-relaxed text-muted">{item.body}</p>
                <div className="mt-1.5 flex items-center gap-2 text-[9.5px] font-medium uppercase tracking-wider text-muted/70">
                  <span>{formatOptionalDateTime(item.createdAt)}</span>
                  {item.href ? (
                    <Link
                      href={item.href}
                      onClick={(event) => {
                        event.stopPropagation();
                        void read(item);
                      }}
                      className="font-bold normal-case tracking-normal text-forest hover:underline"
                    >
                      Open
                    </Link>
                  ) : null}
                  {!item.readAt ? (
                    <button
                      type="button"
                      onClick={(event) => {
                        event.stopPropagation();
                        void read(item);
                      }}
                      disabled={busyId === item.id}
                      className="font-bold normal-case tracking-normal text-forest hover:underline"
                    >
                      Mark read
                    </button>
                  ) : null}
                </div>
              </div>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  void remove(item.id);
                }}
                disabled={busyId === item.id}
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
