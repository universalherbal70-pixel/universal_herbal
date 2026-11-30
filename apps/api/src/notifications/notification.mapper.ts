import type { Notification } from "@herbal/types";
import type { Notification as NotificationRow, Prisma } from "@prisma/client";

export function mapNotification(
  row: NotificationRow,
): Notification {
  return {
    id: row.id,
    userId: row.userId,
    type: row.type,
    title: row.title,
    body: row.body,
    ...(row.href ? { href: row.href } : {}),
    data: (row.data ?? null) as Record<string, unknown> | null,
    readAt: row.readAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function toJsonValue(
  value?: Record<string, unknown>,
): Prisma.InputJsonValue | undefined {
  if (!value) return undefined;
  return value as Prisma.InputJsonValue;
}
