import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import type { MailSignature as SignatureRow } from "@prisma/client";
import type { MailSignature } from "@herbal/types";
import { PrismaService } from "../prisma/prisma.service";
import type { SaveMailSignatureDto } from "./mail-signatures.dto";

const select = { id: true, name: true, body: true, linkLabel: true, linkUrl: true, isDefault: true } as const;

function mapSignature(row: Pick<SignatureRow, keyof typeof select>): MailSignature {
  return { ...row, linkLabel: row.linkLabel ?? undefined, linkUrl: row.linkUrl ?? undefined };
}

@Injectable()
export class MailSignaturesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(ownerId: string) {
    const rows = await this.prisma.mailSignature.findMany({
      where: { ownerId }, select, orderBy: [{ isDefault: "desc" }, { updatedAt: "desc" }],
    });
    return rows.map(mapSignature);
  }

  async save(ownerId: string, dto: SaveMailSignatureDto, id?: string) {
    const linkLabel = dto.linkLabel?.trim() || null;
    const linkUrl = dto.linkUrl?.trim() || null;
    if (linkLabel && !linkUrl) throw new BadRequestException("Enter a URL for the signature link.");

    return this.prisma.$transaction(async (tx) => {
      // Serialize default changes for this mailbox, including concurrent first saves.
      await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${ownerId} FOR UPDATE`;
      const isDefault = dto.isDefault || (!id && (await tx.mailSignature.count({ where: { ownerId } })) === 0);
      if (isDefault) await tx.mailSignature.updateMany({ where: { ownerId, isDefault: true, ...(id ? { id: { not: id } } : {}) }, data: { isDefault: false } });

      const data = { name: dto.name.trim(), body: dto.body.trim(), linkLabel, linkUrl, isDefault };
      if (!id) return mapSignature(await tx.mailSignature.create({ data: { ownerId, ...data }, select }));
      const [row] = await tx.mailSignature.updateManyAndReturn({ where: { id, ownerId }, data, select });
      if (!row) throw new NotFoundException("Signature not found.");
      return mapSignature(row);
    });
  }

  async snapshot(ownerId: string, id?: string | null) {
    if (id === null) return { signatureId: null, signatureText: null };
    const signature = await this.prisma.mailSignature.findFirst({
      where: { ownerId, ...(id ? { id } : { isDefault: true }) },
      select,
    });
    if (!signature) {
      if (id) throw new NotFoundException("Signature not found.");
      return { signatureId: null, signatureText: null };
    }
    const link = signature.linkUrl ? (signature.linkLabel ? `${signature.linkLabel}: ${signature.linkUrl}` : signature.linkUrl) : undefined;
    return { signatureId: signature.id, signatureText: [signature.body, link].filter(Boolean).join("\n") };
  }
}
