import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { mkdir, open, rm, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import type { CrmDocument, DocumentCategory, DocumentRecordKind, SessionUser } from "@herbal/types";
import { pageParams, paginate } from "../common/pagination";
import { exportDirectory } from "../data-jobs/storage.util";
import { PrismaService } from "../prisma/prisma.service";
import { UsersService } from "../users/users.service";
import { cleanDocumentName, identifyFile } from "./document-files";
import type { DocumentQuery, UpdateDocumentDto, UploadDocumentDto } from "./documents.dto";

const relations = {
  lead: { select: { id: true, name: true } },
  deal: { select: { id: true, name: true, company: true, details: true } },
  company: { select: { id: true, name: true } },
  contact: { select: { id: true, name: true } },
  uploadedBy: { select: { name: true } },
} satisfies Prisma.CrmDocumentInclude;

const linkFields = { lead: "leadId", deal: "dealId", company: "companyId", contact: "contactId" } as const;
type DocumentRow = Prisma.CrmDocumentGetPayload<{ include: typeof relations }>;
export type DocumentUpload = { originalname: string; buffer: Buffer; size: number };

@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(private readonly prisma: PrismaService, private readonly users: UsersService) {}

  private documentPath(id: string) {
    return join(exportDirectory(), "crm-documents", id);
  }

  private readableBy(user: SessionUser, admin: boolean): Prisma.CrmDocumentWhereInput {
    if (admin) return {};
    return { OR: [
      { uploadedById: user.id }, { template: true },
      { leadId: { not: null } }, { dealId: { not: null } }, { companyId: { not: null } }, { contactId: { not: null } },
    ] };
  }

  private canEdit(document: { uploadedById: string | null; template: boolean }, user: SessionUser, admin: boolean) {
    return admin || (!document.template && document.uploadedById === user.id);
  }

  private map(row: DocumentRow, user: SessionUser, admin: boolean): CrmDocument {
    const { deal, company, contact } = row;
    return {
      id: row.id, name: row.name, category: row.category as DocumentCategory,
      mimeType: row.mimeType, size: row.size, template: row.template,
      link: row.lead ? { kind: "lead", ...row.lead } : deal ? { kind: "deal", id: deal.id, name: ((deal.details as { deal?: unknown } | null)?.deal ? deal.name : deal.company?.trim() || deal.name) }
        : company ? { kind: "company", ...company } : contact ? { kind: "contact", ...contact } : null,
      uploadedBy: row.uploadedBy?.name ?? null,
      createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString(),
      canEdit: this.canEdit(row, user, admin),
    };
  }

  async list(query: DocumentQuery, user: SessionUser) {
    // Deals, accounts and contacts are workspace-readable behind the session guard.
    if (query.recordId && !query.recordKind) throw new BadRequestException("Choose a record type.");
    const { page, pageSize, skip, take } = pageParams({ page: query.page });
    const search = query.search?.trim();
    const text = search ? { contains: search, mode: "insensitive" as const } : undefined;
    const admin = await this.users.isAdmin(user.id);
    const where: Prisma.CrmDocumentWhereInput = {
      AND: [this.readableBy(user, admin)],
      template: query.template === "true",
      category: query.category,
      ...(query.recordKind ? { [linkFields[query.recordKind]]: query.recordId ?? { not: null } } : {}),
      ...(text ? { OR: [{ name: text }, { lead: { name: text } }, { deal: { name: text } }, { deal: { company: text } }, { company: { name: text } }, { contact: { name: text } }] } : {}),
    };
    if (query.uploadedOn) {
      const start = new Date(`${query.uploadedOn}T00:00:00+05:30`);
      if (!Number.isFinite(start.getTime()) || new Date(start.getTime() + 19800000).toISOString().slice(0, 10) !== query.uploadedOn) {
        throw new BadRequestException("Choose a valid upload date.");
      }
      where.createdAt = { gte: start, lt: new Date(start.getTime() + 86400000) };
    }
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.crmDocument.findMany({ where, skip, take, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], include: relations }),
      this.prisma.crmDocument.count({ where }),
    ]);
    return paginate(rows.map((row) => this.map(row, user, admin)), total, page, pageSize);
  }

  private async links(kind?: DocumentRecordKind | "none", id?: string) {
    if (!kind && !id) return {};
    if (kind === "none" && !id) return { leadId: null, dealId: null, companyId: null, contactId: null };
    if (!kind || kind === "none" || !id) throw new BadRequestException("Choose a linked record.");
    const where = { id };
    const select = { id: true };
    const record = await (kind === "lead" ? this.prisma.lead.findUnique({ where: { id, stage: { not: "converted" } }, select })
      : kind === "deal" ? this.prisma.deal.findUnique({ where, select })
      : kind === "company" ? this.prisma.businessAccount.findUnique({ where, select })
      : this.prisma.customer.findUnique({ where, select }));
    if (!record) throw new NotFoundException("Linked record not found.");
    return { leadId: null, dealId: null, companyId: null, contactId: null, [linkFields[kind]]: id };
  }

  async upload(file: DocumentUpload | undefined, dto: UploadDocumentDto, user: SessionUser) {
    if (!file?.size) throw new BadRequestException("Choose a non-empty file.");
    if (!dto.category) throw new BadRequestException("Choose a document type.");
    const template = dto.template === "true";
    const admin = await this.users.isAdmin(user.id);
    if (template && !admin) throw new ForbiddenException("An administrator must publish templates.");
    const links = await this.links(dto.recordKind, dto.recordId);
    if (template && dto.recordId) throw new BadRequestException("Templates cannot be linked to a record.");
    const name = cleanDocumentName(file.originalname);
    const mimeType = identifyFile(name, file.buffer);
    const id = randomUUID();
    const path = this.documentPath(id);
    await mkdir(join(exportDirectory(), "crm-documents"), { recursive: true });
    try {
      await writeFile(path, file.buffer, { flag: "wx" });
      const row = await this.prisma.crmDocument.create({
        data: { id, name, mimeType, category: dto.category, size: file.size, uploadedById: user.id, template, ...links },
        include: relations,
      });
      return this.map(row, user, admin);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") await this.removeFile(id);
      throw error;
    }
  }

  private async find(id: string) {
    const row = await this.prisma.crmDocument.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Document not found.");
    return row;
  }

  async file(id: string, user: SessionUser) {
    const admin = await this.users.isAdmin(user.id);
    const row = await this.prisma.crmDocument.findFirst({ where: { id, ...this.readableBy(user, admin) } });
    if (!row) throw new NotFoundException("Document not found.");
    try {
      const handle = await open(this.documentPath(id), "r");
      return { row, stream: handle.createReadStream() };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") throw new NotFoundException("The stored file is unavailable.");
      throw error;
    }
  }

  async update(id: string, dto: UpdateDocumentDto, user: SessionUser) {
    const [row, admin] = await Promise.all([this.find(id), this.users.isAdmin(user.id)]);
    if (!this.canEdit(row, user, admin)) throw new ForbiddenException("You cannot edit this document.");
    if (row.template && dto.recordId) throw new BadRequestException("Templates cannot be linked to a record.");
    const links = await this.links(dto.recordKind, dto.recordId);
    let name: string | undefined;
    if (dto.name != null) {
      const clean = cleanDocumentName(dto.name);
      const extension = extname(row.name);
      name = clean.toLowerCase().endsWith(extension.toLowerCase()) ? clean : cleanDocumentName(clean + extension);
    }
    const updated = await this.prisma.crmDocument.update({ where: { id }, data: { name, category: dto.category ?? undefined, ...links }, include: relations });
    return this.map(updated, user, admin);
  }

  async remove(id: string, user: SessionUser) {
    const [row, admin] = await Promise.all([this.find(id), this.users.isAdmin(user.id)]);
    if (!this.canEdit(row, user, admin)) throw new ForbiddenException("You cannot delete this document.");
    await this.prisma.crmDocument.delete({ where: { id } });
    await this.removeFile(id);
  }

  private async removeFile(id: string) {
    try {
      await rm(this.documentPath(id), { force: true });
    } catch {
      this.logger.error(`Could not remove the stored document ${id}`);
    }
  }
}
