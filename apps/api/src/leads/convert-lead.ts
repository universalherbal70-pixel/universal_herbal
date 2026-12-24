import { BadRequestException, ConflictException, NotFoundException } from "@nestjs/common";
import type { CustomerContactDetails, LeadDetails } from "@herbal/types";
import type { Prisma } from "@prisma/client";
import type { ConvertLeadDto } from "./dto/convert-lead.dto";

const unique = (ids: string[] = [], id?: string) => [...new Set(id ? [...ids, id] : ids)];
const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map(part => part[0].toUpperCase()).join("");

export async function convertLead(tx: Prisma.TransactionClient, id: string, input: ConvertLeadDto, actorId: string) {
  const { contact, account, deal } = input;
  if (!contact && !account && !deal) throw new BadRequestException("Select a record to create.");
  const lead = await tx.lead.findUnique({ where: { id } });
  if (!lead) throw new NotFoundException("Lead not found.");
  if (lead.stage === "converted") throw new ConflictException("This lead has already been converted.");
  const claimed = await tx.lead.updateMany({
    where: { id, updatedAt: lead.updatedAt, stage: { not: "converted" } },
    data: { stage: "converted" },
  });
  if (!claimed.count) throw new ConflictException("Lead changed. Reload before converting.");
  const details = (lead.details ?? {}) as LeadDetails;
  const address = details.address;
  const ownerId = lead.ownerId || actorId;
  let company = lead.company;
  let companyId: string | undefined;
  if (account) {
    const name = account.name.trim();
    const matches = await tx.businessAccount.findMany({
      where: account.existingId ? { id: account.existingId } : { name: { equals: name, mode: "insensitive" } },
      take: 2,
    });
    if (account.existingId && !matches.length) throw new NotFoundException("Company no longer available.");
    if (matches.length > 1) throw new ConflictException("Select the matching company from the list.");
    const saved = matches[0] ?? await tx.businessAccount.create({ data: {
      name, ownerId: account.ownerId || ownerId, industry: account.industry, employees: account.employees,
      website: details.website, billingAddress: address ? { ...address } : undefined,
    } });
    company = saved.name;
    companyId = saved.id;
  }
  const linkedCompanyIds = unique(details.linkedCompanyIds, companyId);
  let contactId: string | undefined;
  if (contact) {
    const email = contact.email.trim().toLowerCase();
    const existing = contact.existingId ? await tx.customer.findFirst({
      where: { id: contact.existingId, status: { not: "archived" } },
    }) : null;
    if (contact.existingId && !existing) throw new NotFoundException("Contact no longer available.");
    const duplicate = await tx.customer.findFirst({ where: { email: { equals: email, mode: "insensitive" } } });
    if (duplicate && duplicate.id !== existing?.id) throw new ConflictException("Email already in use. Choose Merge into existing contact.");
    const previous = (existing?.contactDetails ?? {}) as CustomerContactDetails;
    const contactDetails = {
      ...previous, title: previous.title || contact.title, mobile: previous.mobile || details.mobile,
      convertedLeadIds: unique(previous.convertedLeadIds, id),
      linkedCompanyIds: [...new Set([...(previous.linkedCompanyIds ?? []), ...linkedCompanyIds])],
    };
    const saved = existing
      ? await tx.customer.update({ where: { id: existing.id }, data: {
          contactDetails, phone: existing.phone || lead.phone, company: existing.company || company,
        } })
      : await tx.customer.create({ data: {
          name: contact.name.trim(), email, phone: lead.phone, company, ownerId, contactDetails,
          initials: initials(contact.name), website: details.website, city: lead.city, state: address?.state ?? "",
          country: address?.country || "India", line1: address?.line1, postalCode: address?.postalCode,
          tags: lead.tags, notes: lead.notes,
        } });
    contactId = saved.id;
  }
  const savedDeal = deal ? await tx.deal.create({ data: {
    name: deal.name.trim(), company, ownerId, stage: deal.stage, value: deal.value,
    source: lead.source, probability: lead.probability, city: lead.city, phone: lead.phone,
    email: contact?.email || lead.email, tags: lead.tags, notes: lead.notes, accent: lead.accent,
    expectedCloseAt: new Date(deal.expectedCloseAt), actualCloseAt: deal.stage === "won" ? new Date() : null,
    initials: initials(deal.name),
    details: {
      ...details, convertedLeadId: id, linkedCompanyIds,
      linkedContactIds: unique(details.linkedContactIds, contactId),
      deal: { type: "new-business", contactName: contact?.name || lead.name },
    } as Prisma.InputJsonObject,
  } }) : undefined;
  const dealId = savedDeal?.id;
  // Tasks and documents each support one linked record.
  const destination = dealId ? { dealId } : contactId ? { contactId } : { companyId };
  await tx.crmTask.updateMany({ where: { leadId: id }, data: { leadId: null, ...destination } });
  await tx.crmDocument.updateMany({ where: { leadId: id }, data: { leadId: null, ...destination } });
  const href = dealId ? `/deals/${dealId}` : contactId ? `/customers/${contactId}` : `/accounts/${companyId}`;
  const conversion = { previousStage: lead.stage, actorId, href, dealId, contactId, companyId, convertedAt: new Date().toISOString() };
  await tx.lead.update({ where: { id }, data: { details: { ...(lead.details as Prisma.JsonObject), conversion } } });
  await tx.notification.create({ data: {
    userId: ownerId, type: "lead-converted", title: "Lead converted", body: lead.name, href, data: { leadId: id, ...conversion },
  } });
  return { href };
}
