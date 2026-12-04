import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import type { MailTrackingKind, MailTrackingSummary } from "@herbal/types";
import { PrismaService } from "../prisma/prisma.service";

const periodMs = 30 * 86400000;
const normalizeSubject = (subject: string) => subject.replace(/^(?:re:\s*)+/i, "").trim().toLowerCase();

function escapeHtml(text: string) {
  return text.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[character] ?? character);
}

function httpUrl(value: string) {
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

@Injectable()
export class MailTrackingService {
  private readonly origin?: string;

  constructor(private readonly prisma: PrismaService, config: ConfigService) {
    const url = httpUrl(config.get<string>("CRM_MAIL_TRACKING_URL")?.trim() ?? "");
    if (url?.protocol === "https:") this.origin = url.origin;
  }

  get available() {
    return Boolean(this.origin);
  }

  async prepare(deliveryId: string, text: string) {
    if (!this.origin) return undefined;
    const token = randomUUID();
    const base = `${this.origin}/api/email-tracking/${token}`;
    const links: string[] = [];
    let html = "";
    let cursor = 0;
    for (const match of text.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
      if (links.length >= 64) break;
      const label = match[0].replace(/[.,;:!?)]+$/, "");
      const url = httpUrl(label);
      if (!url || match.index === undefined || url.href.length > 2048) continue;
      let index = links.indexOf(url.href);
      if (index === -1) index = links.push(url.href) - 1;
      html += escapeHtml(text.slice(cursor, match.index)) + `<a href="${base}/c${index}">${escapeHtml(label)}</a>`;
      cursor = match.index + label.length;
    }
    html += escapeHtml(text.slice(cursor));
    await this.prisma.mailDelivery.update({ where: { id: deliveryId }, data: { trackingToken: token, trackingLinks: links } });
    return `<div style="white-space:pre-wrap">${html}</div><img src="${base}/open" width="1" height="1" alt="">`;
  }

  async capture(token: string, event: string): Promise<string | undefined> {
    if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(token)) return;
    const click = /^c(\d{1,2})$/.exec(event);
    if (event !== "open" && !click) return;
    const delivery = await this.prisma.mailDelivery.findUnique({
      where: { trackingToken: token },
      select: { id: true, status: true, trackingLinks: true },
    });
    if (!delivery || !["sending", "sent"].includes(delivery.status)) return;
    const index = click ? Number(click[1]) : undefined;
    const destination = index !== undefined ? httpUrl(delivery.trackingLinks[index] ?? "") : null;
    if (click && !destination) return;
    await this.prisma.mailTrackingEvent.createMany({
      data: [{ deliveryId: delivery.id, kind: click ? "click" : "open", eventKey: index === undefined ? "" : String(index) }],
      skipDuplicates: true,
    });
    return destination?.href;
  }

  async recordReply(ownerId: string, address: string, subject: string, tx: Prisma.TransactionClient) {
    const cleaned = normalizeSubject(subject);
    if (!/^re:/i.test(subject) || !cleaned) return;
    const deliveries = await tx.mailDelivery.findMany({
      where: {
        address, status: "sent", sentAt: { gte: new Date(Date.now() - periodMs) },
        sentSubject: { not: null },
        campaign: { ownerId },
      },
      select: { id: true, sentSubject: true },
    });
    const matches = deliveries.filter(({ sentSubject }) => normalizeSubject(sentSubject ?? "") === cleaned);
    if (matches.length !== 1) return;
    await tx.mailTrackingEvent.createMany({
      data: [{ deliveryId: matches[0].id, kind: "reply" }],
      skipDuplicates: true,
    });
  }

  async summary(ownerId: string): Promise<MailTrackingSummary> {
    const start = new Date(Date.now() - periodMs);
    const delivered = { campaign: { ownerId }, status: "sent", sentAt: { gte: start } };
    const [sent, bulkSent, trackedSent, opened, clicked, replied, events] = await this.prisma.$transaction([
      this.prisma.activity.count({ where: { actorId: ownerId, kind: "sales-activity:email", createdAt: { gte: start } } }),
      this.prisma.mailDelivery.count({ where: delivered }),
      this.prisma.mailDelivery.count({ where: { ...delivered, trackingToken: { not: null } } }),
      this.prisma.mailDelivery.count({ where: { ...delivered, events: { some: { kind: "open" } } } }),
      this.prisma.mailDelivery.count({ where: { ...delivered, events: { some: { kind: "click" } } } }),
      this.prisma.mailDelivery.count({ where: { ...delivered, events: { some: { kind: "reply" } } } }),
      this.prisma.mailTrackingEvent.findMany({
        where: { delivery: delivered },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: 50,
        include: { delivery: { select: { name: true, sentSubject: true, trackingLinks: true } } },
      }),
    ]);
    return {
      trackingAvailable: this.available,
      sent, trackedSent, bulkSent, opens: opened, clicks: clicked, replies: replied,
      events: events.map(({ id, kind, createdAt, delivery, eventKey }) => ({
        id, kind: kind as MailTrackingKind, createdAt: createdAt.toISOString(),
        recipient: delivery.name, subject: delivery.sentSubject ?? "Email",
        linkHost: kind === "click" ? httpUrl(delivery.trackingLinks[Number(eventKey)] ?? "")?.hostname : undefined,
      })),
    };
  }
}
