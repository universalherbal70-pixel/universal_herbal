import { MailTransport } from "./mail-transport";
import { BulkMailService } from "./bulk-mail.service";
import { ServiceUnavailableException, BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { Activity } from "@prisma/client";
import type { MailFolder, MailMessage, SessionUser } from "@herbal/types";
import { PrismaService } from "../prisma/prisma.service";
import { MailTrackingService } from "./mail-tracking.service";
import type { SaveMailDto, UpdateMailDto } from "./mail.dto";

const personalMail = "crm-email";
const sentActivity = "sales-activity:email";
const kinds = [personalMail, sentActivity];
const folderByAction = { send: "sent", draft: "drafts", schedule: "scheduled", "log-sent": "sent", "log-received": "inbox" } as const;

function mapMail(row: Activity): MailMessage {
  const details = row.emailDetails as { address?: string; name?: string; scheduledAt?: string } | null;
  return {
    id: row.id,
    subject: row.title,
    body: row.detail,
    address: details?.address,
    senderName: details?.name ?? row.actor,
    folder: (row.emailFolder ?? "sent") as MailFolder,
    read: row.emailRead,
    starred: row.emailStarred,
    archived: row.emailArchived,
    trashed: row.emailTrashed,
    createdAt: row.createdAt.toISOString(),
    scheduledAt: details?.scheduledAt,
  };
}

@Injectable()
export class MailService {
  constructor(private readonly prisma: PrismaService, private readonly tracking: MailTrackingService,
    private readonly smtp: MailTransport, private readonly bulk: BulkMailService) {}

  private ownedMail(userId: string) {
    return { actorId: userId, kind: { in: kinds } };
  }

  async list(userId: string) {
    const rows = await this.prisma.activity.findMany({
      where: this.ownedMail(userId),
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return rows.map(mapMail);
  }

  async save(user: SessionUser, dto: SaveMailDto, id?: string) {
    const folder = folderByAction[dto.action];
    if (folder === "scheduled" && (!dto.scheduledAt || Date.parse(dto.scheduledAt) <= Date.now())) {
      throw new BadRequestException("Choose a future date and time for the scheduled draft.");
    }
    if (id && folder === "inbox") throw new BadRequestException("A draft cannot be converted to received email.");
    const address = dto.address.trim().toLowerCase();
    const contact = await this.prisma.customer.findUnique({ where: { email: address }, select: { id: true, name: true } });
    const data = {
      title: dto.subject.trim(),
      detail: dto.body.trim(),
      kind: folder === "sent" ? sentActivity : personalMail,
      emailFolder: folder,
      emailRead: folder !== "inbox",
      emailDetails: {
        address,
        name: (folder === "inbox" ? dto.senderName?.trim() : undefined) || contact?.name || address,
        ...(folder === "scheduled" ? { scheduledAt: dto.scheduledAt } : {}),
      },
      href: contact ? `/customers/${contact.id}` : null,
      createdAt: new Date(),
    };
    if (dto.action === "send") {
      if (!data.detail) throw new BadRequestException("Enter a message.");
      if ((await this.bulk.excludedEmails()).has(address)) {
        throw new BadRequestException("This recipient has opted out of email.");
      }
      const issue = await this.smtp.deliveryProblem();
      if (issue) throw new ServiceUnavailableException(issue);
    }

    return this.prisma.$transaction(async (tx) => {
      const row = id
        ? (await tx.activity.updateManyAndReturn({
            where: { id, ...this.ownedMail(user.id), emailFolder: { in: ["drafts", "scheduled"] }, emailTrashed: false },
            data,
          }))[0]
        : await tx.activity.create({ data: { ...data, actor: user.name, actorId: user.id } });
      if (!row) throw new NotFoundException("Draft not found.");
      if (folder === "inbox") await this.tracking.recordReply(user.id, address, data.title, tx);
      if (dto.action === "send") {
        try {
          await this.smtp.send(address, data.title, data.detail);
        } catch {
          throw new ServiceUnavailableException("Could not confirm delivery. Check Brevo before retrying.");
        }
      }
      return mapMail(row);
    }, { timeout: 60000 });
  }

  async change(userId: string, dto: UpdateMailDto) {
    const where = { ...this.ownedMail(userId), id: { in: dto.ids } };
    const data = {
      emailRead: dto.read ?? undefined,
      emailStarred: dto.starred ?? undefined,
      emailArchived: dto.archived ?? undefined,
      emailTrashed: dto.trashed ?? undefined,
    };
    if (Object.values(data).every((value) => value === undefined)) throw new BadRequestException("Choose a mailbox action.");
    const rows = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.activity.updateManyAndReturn({ where, data });
      if (updated.length !== new Set(dto.ids).size) throw new NotFoundException("One or more messages were not found.");
      return updated;
    });
    return rows.map(mapMail);
  }
}
