import { BadRequestException, ConflictException, Injectable, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
import type { MailCampaign, MailDelivery } from "@prisma/client";
import { isEmail } from "class-validator";
import type { BulkMailCampaign, BulkMailRecipient, SessionUser } from "@herbal/types";
import { PrismaService } from "../prisma/prisma.service";
import { QueueService } from "../queue/queue.service";
import type { BulkMailDto } from "./bulk-mail.dto";
import { MailSignaturesService } from "./mail-signatures.service";
import { MailTrackingService } from "./mail-tracking.service";
import { MailTransport } from "./mail-transport";

const normalizeEmail = (email: string) => email.trim().toLowerCase();
const statuses = { select: { status: true } } as const;

function snapshot(row: MailCampaign & { deliveries: { status: string }[] }): BulkMailCampaign {
  return {
    id: row.id, subject: row.subject, subjectB: row.subjectB ?? undefined, body: row.body,
    personalize: row.personalize, trackEngagement: row.trackEngagement, signatureId: row.signatureId, recipientKeys: row.recipientKeys,
    scheduledAt: row.scheduledAt?.toISOString(), status: row.status as BulkMailCampaign["status"],
    sent: row.deliveries.filter(({ status }) => status === "sent").length,
    failed: row.deliveries.filter(({ status }) => status === "failed").length,
    skipped: row.deliveries.filter(({ status }) => status === "skipped").length,
    updatedAt: row.updatedAt.toISOString(),
  };
}

function personalize(text: string, campaign: MailCampaign, recipient: MailDelivery) {
  if (!campaign.personalize) return text;
  const fields: Record<string, string> = {
    first_name: recipient.name.trim().split(/\s+/)[0] || "there",
    company: recipient.company ?? "",
    sender_name: campaign.senderName,
  };
  return text.replace(/{{\s*(first_name|company|sender_name)\s*}}/g, (_, name: string) => fields[name]);
}

@Injectable()
export class BulkMailService {
  constructor(private readonly prisma: PrismaService, private readonly queues: QueueService, private readonly smtp: MailTransport, private readonly tracking: MailTrackingService, private readonly signatures: MailSignaturesService) {}

  deliveryAvailable() {
    return this.smtp.available;
  }

  async excludedEmails() {
    const leads = await this.prisma.lead.findMany({
      where: {
        details: { path: ["emailOptOut"], equals: true },
      },
      select: { email: true },
    });
    const suppressed = await this.prisma.marketingConsent.findMany({
      where: { channel: "Email", state: "Suppressed" }, select: { address: true },
    });
    return new Set([...leads.map(({ email }) => normalizeEmail(email)), ...suppressed.map(row => row.address)]);
  }

  async recipients(): Promise<BulkMailRecipient[]> {
    const [customers, leads, excluded] = await Promise.all([
      this.prisma.customer.findMany({
        where: { status: { notIn: ["inactive", "archived"] } },
        select: { id: true, name: true, company: true, email: true },
        orderBy: [{ name: "asc" }, { id: "asc" }],
      }),
      this.prisma.lead.findMany({
        where: {
          createdAt: { gte: new Date(Date.now() - 7 * 86400000) },
          stage: { in: ["qualified", "proposal", "negotiation"] },
        },
        select: { id: true, name: true, company: true, email: true },
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
      }),
      this.excludedEmails(),
    ]);

    const unique = new Map<string, BulkMailRecipient>();
    function register(rows: typeof customers, segment: BulkMailRecipient["segment"]) {
      for (const row of rows) {
        const address = normalizeEmail(row.email);
        if (!isEmail(address) || excluded.has(address)) continue;
        const existing = unique.get(address);
        if (existing && existing.segment === "recent-lead") continue;
        const prefix = segment === "customer" ? "customer" : "lead";
        unique.set(address, {
          key: existing?.key ?? `${prefix}:${row.id}`,
          name: existing?.name ?? row.name, company: existing?.company ?? row.company, address, segment,
        });
      }
    }
    register(customers, "customer");
    register(leads, "recent-lead");
    return [...unique.values()];
  }

  async list(ownerId: string) {
    const campaigns = await this.prisma.mailCampaign.findMany({
      where: { ownerId }, orderBy: { updatedAt: "desc" }, include: { deliveries: statuses },
    });
    const deliveryIssue = await this.smtp.deliveryProblem();
    return { deliveryAvailable: !deliveryIssue, deliveryIssue, trackingAvailable: this.tracking.available, campaigns: campaigns.map(snapshot) };
  }

  async save(user: SessionUser, dto: BulkMailDto, id?: string) {
    const data = {
      subject: dto.subject.trim(),
      subjectB: dto.subjectB?.trim() || null,
      body: dto.body.trim(),
      personalize: dto.personalize,
      ...(await this.signatures.snapshot(user.id, dto.signatureId)),
      trackEngagement: dto.trackEngagement ?? false,
      recipientKeys: dto.recipientKeys,
      scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
    };
    if (id) {
      const [row] = await this.prisma.mailCampaign.updateManyAndReturn({ where: { id, ownerId: user.id, status: "draft" }, data });
      if (!row) throw new NotFoundException("Draft not found.");
      return snapshot({ ...row, deliveries: [] });
    }
    const row = await this.prisma.mailCampaign.create({ data: { ...data, ownerId: user.id, senderName: user.name } });
    return snapshot({ ...row, deliveries: [] });
  }

  async queue(ownerId: string, id: string) {
    const issue = await this.smtp.deliveryProblem();
    if (issue) throw new ServiceUnavailableException(issue);
    const campaign = await this.prisma.mailCampaign.findFirst({ where: { id, ownerId }, include: { deliveries: statuses } });
    if (!campaign) throw new NotFoundException("Campaign not found.");
    if (campaign.status !== "draft") return snapshot(campaign);
    if (campaign.trackEngagement && !this.tracking.available) throw new ServiceUnavailableException("Email tracking is not configured. Turn off tracking or configure its public URL.");
    if (!campaign.body.trim() || !campaign.recipientKeys.length || campaign.recipientKeys.length > 96) {
      throw new BadRequestException("Enter a message and choose between 1 and 96 recipients.");
    }
    const delay = campaign.scheduledAt ? campaign.scheduledAt.getTime() - Date.now() : 0;
    if (campaign.scheduledAt && delay <= 0) throw new BadRequestException("Choose a future time for scheduled delivery.");
    const eligible = new Map((await this.recipients()).map((entry) => [entry.key, entry]));
    const recipients = campaign.recipientKeys.map((key) => eligible.get(key));
    if (recipients.some((entry) => !entry)) throw new ConflictException("Some recipients are no longer eligible. Review the recipient list before sending.");

    const queued = await this.prisma.$transaction(async (tx) => {
      const [row] = await tx.mailCampaign.updateManyAndReturn({ where: { id, ownerId, status: "draft", updatedAt: campaign.updatedAt }, data: { status: "queued" } });
      if (!row) throw new ConflictException("This draft changed. Reload it before sending.");
      await tx.mailDelivery.createMany({ data: recipients.flatMap((entry) => entry ? [{
        campaignId: id, address: entry.address, name: entry.name, company: entry.company,
        recordHref: entry.key.startsWith("customer:") ? `/customers/${entry.key.slice(9)}` : `/leads/${entry.key.slice(5)}`,
      }] : []) });
      return row;
    });
    try {
      await this.queues.enqueueBulkMail({ campaignId: id }, delay);
    } catch (error) {
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.mailCampaign.updateMany({ where: { id, status: "queued" }, data: { status: "draft" } });
        if (count) await tx.mailDelivery.deleteMany({ where: { campaignId: id } });
      });
      throw error;
    }
    return snapshot({ ...queued, deliveries: [] });
  }

  async deliver(id: string) {
    const [campaign] = await this.prisma.mailCampaign.updateManyAndReturn({ where: { id, status: "queued" }, data: { status: "sending" } });
    if (!campaign) return;
    try {
      const recipients = await this.prisma.mailDelivery.findMany({ where: { campaignId: id }, orderBy: { id: "asc" } });
      const excluded = await this.excludedEmails();
      for (let offset = 0; offset < recipients.length; offset += 3) {
        await Promise.all(recipients.slice(offset, offset + 3).map((recipient, index) =>
          this.deliverOne(campaign, recipient, excluded, offset + index),
        ));
      }
      const failed = await this.prisma.mailDelivery.count({ where: { campaignId: id, status: { in: ["failed", "pending", "sending"] } } });
      await this.prisma.mailCampaign.update({ where: { id }, data: { status: failed ? "attention" : "finished" } });
    } catch (error) {
      await this.prisma.mailCampaign.updateMany({ where: { id, status: "sending" }, data: { status: "attention" } });
      throw error;
    }
  }

  private async deliverOne(campaign: MailCampaign, recipient: MailDelivery, excluded: Set<string>, index: number) {
    const where = { id: recipient.id, status: "pending" };
    const { count } = await this.prisma.mailDelivery.updateMany({ where, data: { status: excluded.has(recipient.address) ? "skipped" : "sending" } });
    if (!count || excluded.has(recipient.address)) return;
    const template = index % 2 && campaign.subjectB ? campaign.subjectB : campaign.subject;
    const subject = personalize(template, campaign, recipient).replace(/[\r\n]+/g, " ").trim() || campaign.subject;
    const body = [personalize(campaign.body, campaign, recipient), campaign.signatureText].filter(Boolean).join("\n\n");
    try {
      const html = campaign.trackEngagement ? await this.tracking.prepare(recipient.id, body) : undefined;
      if (campaign.trackEngagement && !html) throw new Error("Tracking is unavailable on the mail worker.");
      await this.smtp.send(recipient.address, subject, body, html);
    } catch {
      await this.prisma.mailDelivery.update({ where: { id: recipient.id }, data: { status: "failed" } });
      return;
    }
    await this.prisma.$transaction([
      this.prisma.mailDelivery.update({ where: { id: recipient.id }, data: { status: "sent", sentSubject: subject, sentAt: new Date() } }),
      this.prisma.activity.create({ data: {
        kind: "sales-activity:email", title: subject, detail: body,
        actorId: campaign.ownerId, actor: campaign.senderName, href: recipient.recordHref,
        emailFolder: "sent", emailRead: true, emailDetails: { address: recipient.address, name: recipient.name },
      } }),
    ]);
  }
}
