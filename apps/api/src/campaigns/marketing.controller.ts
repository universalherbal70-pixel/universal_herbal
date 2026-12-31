import { hasAdminAccess } from "@herbal/types";
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
  Res,
} from "@nestjs/common";
import type { Response } from "express";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { SessionUser } from "@herbal/types";
import { Prisma } from "@prisma/client";
import { CurrentUser } from "../common/current-user.decorator";
import { Public } from "../common/public.decorator";
import { PrismaService } from "../prisma/prisma.service";
import {
  addressFor,
  audit,
  consentSchema,
  deliveryReady,
  marketingOrigin,
  linkSchema,
  notify,
  parse,
  planSchema,
  validatePlan,
} from "./marketing-model";
import { MarketingRuntime } from "./marketing-runtime";

const account = (user: SessionUser) => {
  if (!hasAdminAccess(user.role)) throw new ForbiddenException("Administrator or sales access required.");
  return user.name + " (" + user.id + ")";
};
const transitions: Record<string, Record<string, string>> = {
  Draft: { submit: "Pending", archive: "Archived" },
  Pending: { approve: "Approved", reject: "Draft", archive: "Archived" },
  Approved: { schedule: "Scheduled", revise: "Draft", archive: "Archived" },
  Scheduled: { cancel: "Draft", archive: "Archived" },
  Active: { complete: "Completed", archive: "Archived" },
  Completed: { archive: "Archived" },
};
const idOnly = { id: true } as const;
const version = z.number().int().nonnegative();
@Controller("marketing")
export class MarketingController {
  constructor(
    private db: PrismaService,
    private runtime: MarketingRuntime,
  ) {}
  @Get("live")
  live(@CurrentUser() user: SessionUser) {
    return this.runtime.ticket(user.id);
  }

  @Post("email/check")
  async checkEmail(@CurrentUser() user: SessionUser) {
    account(user);
    const issues: string[] = [];
    const origin = marketingOrigin();
    if (!this.runtime.smtp.available) {
      issues.push("Set EMAIL_ENABLED=true and configure the SMTP credentials and sender address for the API and worker.");
    } else if (!(await this.runtime.smtp.verifyConnection())) {
      issues.push("SMTP verification failed. Check the host, port, TLS and provider credentials.");
    }
    if (!origin) {
      issues.push("Set MARKETING_PUBLIC_URL to the public HTTPS origin of the CRM website.");
    } else {
      try {
        const page = await fetch(origin + "/api/marketing/unsubscribe/" + randomUUID(), {
          method: "GET", redirect: "error", signal: AbortSignal.timeout(8000),
        });
        if (!page.ok || !(await page.text()).includes("Unsubscribe from marketing messages")) throw new Error();
      } catch {
        issues.push("The public unsubscribe page could not be verified. Check the website address and routing.");
      }
    }
    if (process.env.MARKETING_SEND_ENABLED !== "true") {
      issues.push("After verification, set MARKETING_SEND_ENABLED=true on the API to allow scheduled delivery.");
    }
    return { issues };
  }

  @Get("campaigns")
  async campaigns(
    @Query("q") q = "",
    @Query("status") status = "",
    @Query("page") page = "1",
    @Query("channel") channel = "",
  ) {
    const where: Prisma.CampaignWhereInput = {
      name: { contains: q.trim(), mode: "insensitive" },
      status: status || { not: "Archived" },
      channel: channel || undefined,
    };
    const [total, rows] = await this.db.$transaction([
      this.db.campaign.count({ where }),
      this.db.campaign.findMany({
        where,
        orderBy: [{ createdAt: "desc" }, { id: "asc" }],
        skip: Math.max(0, (Number.parseInt(page) || 1) - 1) * 20,
        take: 20,
        include: { _count: { select: { links: true, deliveries: true } } },
      }),
    ]);
    return { total, rows };
  }
  @Get("campaigns/:id")
  async detail(@Param("id") id: string, @Query("page") page = "1") {
    const row = await this.db.campaign.findUnique({
      where: { id },
      include: {
        links: true,
        events: { orderBy: { createdAt: "desc" }, take: 200 },
        deliveries: {
          select: { id: true, address: true, status: true, error: true, attempts: true, updatedAt: true },
          orderBy: { updatedAt: "desc" },
          skip: Math.max(0, (Number.parseInt(page) || 1) - 1) * 20,
          take: 20,
        },
        _count: { select: { deliveries: true } },
      },
    });
    if (!row) throw new NotFoundException();
    return row;
  }
  @Get("catalogue")
  async catalogue(@CurrentUser() user: SessionUser) {
    const db = this.db;
    const [
      owners,
      products,
      customers,
      accounts,
      documents,
      leads,
      deals,
      samples,
      quotes,
      orders,
      consents,
    ] = await Promise.all([
      db.user.findMany({ where: { role: { not: "pending" } }, select: { id: true, name: true } }),
      db.product.findMany({
        where: { status: { not: "archived" } },
        select: {
          id: true,
          name: true,
          sku: true,
          inciName: true,
          category: true,
          sdsUrl: true,
          stock: true,
          warehouse: true,
        },
      }),
      db.customer.findMany({
        where: { status: { not: "archived" } },
        select: {
          id: true,
          name: true,
          company: true,
          email: true,
          phone: true,
          tags: true,
          type: true,
          city: true,
        },
      }),
      db.businessAccount.findMany({ select: { id: true, name: true, industry: true } }),
      db.crmDocument.findMany({ select: { id: true, name: true, category: true } }),
      db.lead.findMany({ where: { stage: { not: "converted" } }, select: { id: true, name: true, company: true, source: true, stage: true } }),
      db.deal.findMany({ select: { id: true, name: true, company: true, value: true, stage: true } }),
      db.sampleRequest.findMany({
        select: {
          id: true,
          number: true,
          customerId: true,
          productId: true,
          productName: true,
          customerName: true,
          trialStatus: true,
          conversionStatus: true,
          trackingNumber: true,
          dispatchedOn: true,
          feedback: true,
        },
      }),
      db.quote.findMany({ select: { id: true, number: true, title: true, status: true } }),
      db.order.findMany({
        select: {
          id: true,
          number: true,
          customerId: true,
          total: true,
          status: true,
          paymentStatus: true,
          courierPartner: true,
          financeDocument: {
            select: {
              number: true,
              totalCents: true,
              paidCents: true,
              creditedCents: true,
              status: true,
              finalizedAt: true,
            },
          },
        },
      }),
      db.marketingConsent.findMany({
        select: {
          channel: true,
          address: true,
          state: true,
          updatedAt: true,
          evidence: hasAdminAccess(user.role),
        },
      }),
    ]);
    return {
      owners,
      products,
      customers,
      accounts,
      documents,
      leads,
      deals,
      samples,
      quotes,
      orders,
      consents,
      ready: {
        Email: deliveryReady("Email", this.runtime.smtp.available),
        WhatsApp: deliveryReady("WhatsApp", false),
      },
    };
  }
  @Get("report")
  async report() {
    const [campaigns, deliveries] = await Promise.all([
      this.db.campaign.findMany({ include: { links: true }, orderBy: { startAt: "asc" } }),
      this.db.marketingDelivery.groupBy({ by: ["campaignId", "status"], _count: true }),
    ]);
    return { campaigns, deliveries };
  }
  @Post("campaigns")
  create(@CurrentUser() user: SessionUser, @Body() input: unknown) {
    return this.save(account(user), input);
  }
  @Patch("campaigns/:id")
  edit(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() input: unknown) {
    return this.save(account(user), input, id);
  }
  private async save(actor: string, input: unknown, id?: string) {
    const { plan, revision } = parse(z.object({ plan: planSchema, revision: version.optional() }), input);
    const result = await this.db.$transaction(async (tx) => {
      await validatePlan(tx, plan);
      const values = {
        name: plan.name,
        channel: plan.channel,
        plan,
        startAt: new Date(plan.startAt),
        endAt: new Date(plan.endAt),
        reach: String(plan.audience.length),
      };
      const key = id ?? randomUUID();
      if (id) {
        if (revision === undefined) throw new BadRequestException();
        const updated = await tx.campaign.updateMany({
          where: { id, status: "Draft", version: revision },
          data: { ...values, version: { increment: 1 } },
        });
        if (!updated.count)
          throw new ConflictException("Only a current draft can be edited. Refresh and try again.");
      } else
        await tx.campaign.create({
          data: { id: key, ...values, status: "Draft", leads: 0, pipeline: 0, spend30d: 0 },
        });
      await audit(tx, key, actor, id ? "Updated draft" : "Created draft");
      return { id: key };
    });
    this.runtime.changed();
    return result;
  }
  @Post("campaigns/:id/action")
  async action(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() input: unknown) {
    const actor = account(user);
    const { action, revision } = parse(
      z.object({
        action: z.enum([
          "submit",
          "approve",
          "reject",
          "schedule",
          "cancel",
          "complete",
          "archive",
          "revise",
        ]),
        revision: version,
      }),
      input,
    );
    const result = await this.db.$transaction(async (tx) => {
      const current = await tx.campaign.findUnique({ where: { id } });
      if (!current) throw new NotFoundException();
      const status = transitions[current.status]?.[action];
      if (!status || current.version !== revision)
        throw new ConflictException("This action is unavailable. Refresh the campaign.");
      const plan = current.plan ? parse(planSchema, current.plan) : null;
      if (["submit", "approve", "schedule"].includes(action)) {
        if (!plan || !plan.products.length || !(plan.audience.length || plan.accounts.length) || !plan.body)
          throw new BadRequestException("Select products and an audience, then prepare content.");
        await validatePlan(tx, plan);
        if (new Date(plan.endAt) <= new Date()) throw new BadRequestException("Choose a future end date.");
        if (["WhatsApp", "Email"].includes(plan.channel) && (!plan.audience.length || !plan.subject))
          throw new BadRequestException("Select contacts and add a subject or template label.");
        if (action === "schedule" && !deliveryReady(plan.channel, this.runtime.smtp.available))
          throw new BadRequestException(
            "Configure an authorized provider and public unsubscribe URL before scheduling.",
          );
      }
      const changed = await tx.campaign.updateMany({
        where: { id, version: revision, status: current.status },
        data: { status, version: { increment: 1 }, archivedAt: status === "Archived" ? new Date() : null },
      });
      if (!changed.count) throw new ConflictException("Campaign already changed.");
      if (["Archived", "Completed"].includes(status))
        await tx.marketingDelivery.updateMany({
          where: { campaignId: id, status: { in: ["Queued", "Retrying"] } },
          data: { status: "Cancelled" },
        });
      await audit(tx, id, actor, action + " → " + status);
      await notify(tx, id, current.name, status, plan?.ownerId ?? user.id);
      return { id, status };
    });
    this.runtime.changed();
    return result;
  }
  @Post("campaigns/:id/expense")
  async expense(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() input: unknown) {
    const actor = account(user);
    const { amount, reference, revision } = parse(
      z.object({
        amount: z.number().int().positive().max(100000000),
        reference: z.string().trim().min(2).max(160),
        revision: version,
      }),
      input,
    );
    await this.db.$transaction(async (tx) => {
      const r = await tx.campaign.updateMany({
        where: { id, version: revision, status: { not: "Archived" }, spend30d: { lte: 2000000000 - amount } },
        data: { spend30d: { increment: amount }, version: { increment: 1 } },
      });
      if (!r.count) throw new ConflictException("Refresh the campaign before adding expenses.");
      await audit(tx, id, actor, "Expense ₹" + amount + " · " + reference);
    });
    this.runtime.changed();
    return { id };
  }
  @Post("campaigns/:id/links")
  link(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() input: unknown) {
    return this.attribute(account(user), id, input, false);
  }
  @Delete("campaigns/:id/links")
  unlink(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() input: unknown) {
    return this.attribute(account(user), id, input, true);
  }
  private async attribute(actor: string, id: string, input: unknown, remove: boolean) {
    const { kind, recordId } = parse(linkSchema, input);
    await this.db.$transaction(async (tx) => {
      const campaign = await tx.campaign.findFirst({ where: { id, status: { not: "Archived" } } });
      if (!campaign) throw new NotFoundException();
      const args = { where: { id: recordId }, select: idOnly };
      const row = remove
        ? true
        : await {
            lead: () => tx.lead.findUnique(args),
            deal: () => tx.deal.findUnique(args),
            quote: () => tx.quote.findUnique(args),
            sample: () => tx.sampleRequest.findUnique(args),
            order: () => tx.order.findUnique(args),
          }[kind]();
      if (!row) throw new NotFoundException("Record not found.");
      const data = { campaignId: id, kind, recordId };
      if (remove) await tx.marketingLink.deleteMany({ where: data });
      else if (!(await tx.marketingLink.createMany({ data: [data], skipDuplicates: true })).count)
        throw new ConflictException("This record is already attributed to a campaign.");
      await audit(tx, id, actor, (remove ? "Unlinked " : "Linked ") + kind + " " + recordId);
    });
    this.runtime.changed();
    return { id };
  }
  @Post("campaigns/:id/samples/:sampleId/convert")
  async convert(
    @CurrentUser() user: SessionUser,
    @Param("id") id: string,
    @Param("sampleId") sampleId: string,
    @Body() input: unknown,
  ) {
    const actor = account(user);
    const { value } = parse(z.object({ value: z.number().int().nonnegative().max(2000000000) }), input);
    const result = await this.db.$transaction(async (tx) => {
      const link = await tx.marketingLink.findFirst({
        where: {
          campaignId: id,
          kind: "sample",
          recordId: sampleId,
          campaign: { status: { not: "Archived" } },
        },
      });
      if (!link) throw new NotFoundException("Link a sample to an unarchived campaign first.");
      const sample = await tx.sampleRequest.findUnique({ where: { id: sampleId } });
      if (!sample || !sample.feedback?.trim())
        throw new BadRequestException("Record customer feedback before conversion.");
      const customer = await tx.customer.findUnique({ where: { id: sample.customerId } });
      if (!customer) throw new NotFoundException("Customer no longer available.");
      const claim = await tx.sampleRequest.updateMany({
        where: { id: sampleId, trialStatus: "Trial complete", conversionStatus: "Pending" },
        data: { conversionStatus: "Converted" },
      });
      if (!claim.count) throw new ConflictException("Only a completed, unconverted trial can become a deal.");
      const deal = await tx.deal.create({
        data: {
          name: sample.productName + " · " + sample.customerName,
          company: customer.company,
          email: customer.email,
          phone: customer.phone,
          city: customer.city,
          initials: customer.initials,
          ownerId: user.id,
          stage: "qualified",
          source: "unknown",
          value,
          notes: sample.feedback,
          tags: ["sample:" + sampleId, "campaign:" + id],
          expectedCloseAt: new Date(Date.now() + 30 * 86400000),
        },
      });
      await tx.marketingLink.create({ data: { kind: "deal", campaignId: id, recordId: deal.id } });
      await tx.activity.create({
        data: {
          kind: "lead",
          actor: user.name,
          actorId: user.id,
          title: "Sample converted to deal",
          detail: deal.name,
          href: "/deals/" + deal.id,
        },
      });
      await audit(tx, id, actor, "Sample #" + sample.number + " converted to deal " + deal.name);
      return { id: deal.id };
    });
    this.runtime.changed();
    return result;
  }
  @Post("consent")
  async consent(@CurrentUser() user: SessionUser, @Body() input: unknown) {
    const actor = account(user);
    const { customerId, channel, state, evidence } = parse(consentSchema, input);
    const customer = await this.db.customer.findUnique({ where: { id: customerId } });
    const address = customer && addressFor(channel, customer);
    if (!address)
      throw new BadRequestException("Enter a valid email or international phone number in Contacts.");
    await this.setConsent(channel, address, state, evidence, actor);
    return { state };
  }
  private async setConsent(channel: string, address: string, state: string, evidence: string, actor: string) {
    await this.db.$transaction(async (tx) => {
      await tx.marketingConsent.upsert({
        where: { channel_address: { channel, address } },
        create: { channel, address, state, evidence },
        update: { state, evidence },
      });
      await audit(tx, null, actor, channel + " " + state + " · " + address + " · " + evidence);
    });
    this.runtime.changed();
  }
  @Public()
  @Get("unsubscribe/:token")
  confirm(@Res() res: Response) {
    res
      .set("Cache-Control", "no-store")
      .set("Referrer-Policy", "no-referrer")
      .type("html")
      .send(
        '<meta name="viewport" content="width=device-width"><title>Marketing preferences</title><form method="post"><button>Unsubscribe from marketing messages</button></form>',
      );
  }
  @Public()
  @Post("unsubscribe/:token")
  async unsubscribe(@Param("token") token: string, @Res() res: Response) {
    const row = await this.db.marketingDelivery.findUnique({ where: { token } });
    if (!row) throw new NotFoundException();
    await this.setConsent(row.channel, row.address, "Suppressed", "Recipient unsubscribe", "Recipient");
    res.type("text").send("Unsubscribed. You will no longer receive marketing on this channel.");
  }
}
