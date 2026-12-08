import { randomUUID } from "node:crypto";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { CreateFinanceDraftDto, FinanceDraftDto, RecordFinanceCreditDto, RecordFinancePaymentDto, RecordFinanceReceiptDto } from "./finance.dto";

const invoiceable = ["confirmed", "packed", "shipped", "delivered"];

const salesFields = {
  id: true, number: true, total: true,
  items: { select: { name: true, sku: true, quantity: true, unitPrice: true } },
  customer: { select: { name: true, company: true, email: true, phone: true, line1: true, city: true, state: true, postalCode: true, country: true } },
} satisfies Prisma.OrderSelect;
const purchaseFields = { id: true, number: true, supplier: true, total: true, approvedAt: true,
  items: { select: { id: true, name: true, sku: true, quantity: true, unitCost: true, receivedQuantity: true } },
} satisfies Prisma.PurchaseOrderSelect;

function log(tx: Prisma.TransactionClient, documentId: string, actor: SessionUser, action: string, detail: Prisma.InputJsonValue) {
  return tx.financeAudit.create({ data: { documentId, actorId: actor.id, actorName: actor.name, action, detail } });
}

@Injectable()
export class FinanceService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(includeOrderSources = true) {
    const [salesOrders, purchaseOrders, documents, payments, creditNotes, suppliers, customers, audit] = await this.prisma.$transaction([
      this.prisma.order.findMany({ where: { status: { in: invoiceable } }, select: salesFields, orderBy: { createdAt: "desc" } }),
      this.prisma.purchaseOrder.findMany({ where: { approvedAt: { not: null } }, select: purchaseFields, orderBy: { approvedAt: "desc" } }),
      this.prisma.financeDocument.findMany({ orderBy: { createdAt: "desc" } }),
      this.prisma.financePayment.findMany({ include: { document: { select: { kind: true, number: true, party: true } } }, orderBy: [{ paidOn: "desc" }, { createdAt: "desc" }] }),
      this.prisma.financeCreditNote.findMany({ include: { document: { select: { kind: true, number: true, party: true } } }, orderBy: { createdAt: "desc" } }),
      this.prisma.vendor.findMany({ select: { id: true, name: true, contactName: true, email: true, phone: true, address: true }, orderBy: { name: "asc" } }),
      this.prisma.customer.findMany({ select: { id: true, ...salesFields.customer.select }, orderBy: { name: "asc" } }),
      this.prisma.financeAudit.findMany({ select: { id: true, documentId: true, action: true, actorName: true, createdAt: true }, orderBy: { createdAt: "desc" }, take: 100 }),
    ], { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
    return {
      salesOrders: (includeOrderSources ? salesOrders : []).map(({ customer, items, ...order }) => ({ ...order, party: customer.company || customer.name, billing: customer,
        items: items.map(({ unitPrice, ...item }) => ({ ...item, price: unitPrice })),
      })),
      purchaseOrders: (includeOrderSources ? purchaseOrders : []).map(({ supplier, items, ...order }) => ({ ...order, party: supplier,
        items: items.map(({ unitCost, ...item }) => ({ ...item, price: unitCost })),
      })),
      documents, payments, creditNotes, suppliers, customers, audit,
    };
  }

  async approvePurchaseOrder(id: string, actor: SessionUser) {
    const approvedAt = new Date();
    const result = await this.prisma.purchaseOrder.updateMany({
      where: { id, status: "ordered", approvedAt: null },
      data: { approvedAt, approvedBy: actor.id },
    });
    if (!result.count) throw new ConflictException("The purchase order must be ordered and awaiting approval.");
    return { id, approvedAt: approvedAt.toISOString() };
  }

  async receive(id: string, input: RecordFinanceReceiptDto) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const order = await tx.purchaseOrder.findFirst({
          where: { id, approvedAt: { not: null } },
          select: { items: purchaseFields.items, financeDocument: { select: { status: true } } },
        });
        if (!order) throw new NotFoundException("Approved purchase order not found.");
        if (order.financeDocument?.status === "open") {
          throw new ConflictException("Received quantities are locked after the supplier bill is verified.");
        }
        const quantities = new Map(input.lines.map(({ itemId, quantity }) => [itemId, quantity]));
        if (quantities.size !== order.items.length || quantities.size !== input.lines.length) {
          throw new BadRequestException("Enter one received quantity per purchase order line.");
        }
        for (const item of order.items) {
          const quantity = quantities.get(item.id);
          if (quantity === undefined || quantity > item.quantity) {
            throw new BadRequestException("Each received quantity must be within the ordered quantity.");
          }
          if (item.receivedQuantity !== quantity) {
            await tx.purchaseOrderItem.update({ where: { id: item.id }, data: { receivedQuantity: quantity } });
          }
        }
        return { id };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        throw new ConflictException("Received quantities changed concurrently. Refresh and try again.");
      }
      throw error;
    }
  }

  private async source(tx: Prisma.TransactionClient, kind: "invoice" | "bill", id: string) {
    if (kind === "invoice") {
      const order = await tx.order.findFirst({ where: { id, status: { in: invoiceable } }, select: salesFields });
      if (!order) throw new BadRequestException("Select a confirmed or fulfilled sales order.");
      return {
        sourceNumber: order.number, party: order.customer.company || order.customer.name, totalCents: order.total * 100,
        sourceDetails: { billing: order.customer, items: order.items.map(({ unitPrice, ...item }) => ({ ...item, price: unitPrice })) },
      };
    }
    const order = await tx.purchaseOrder.findFirst({ where: { id, approvedAt: { not: null } }, select: purchaseFields });
    if (!order) throw new BadRequestException("Select an approved purchase order.");
    const items = order.items.filter((item) => item.receivedQuantity > 0).map((item) => ({
      name: item.name, sku: item.sku, quantity: item.receivedQuantity, price: item.unitCost,
    }));
    if (!items.length) throw new BadRequestException("Record quantities received before creating a supplier bill.");
    return {
      sourceNumber: order.number, party: order.supplier,
      totalCents: items.reduce((total, item) => total + item.quantity * item.price * 100, 0),
      sourceDetails: { items },
    };
  }

  async create(input: CreateFinanceDraftDto, actor: SessionUser) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const source = await this.source(tx, input.kind, input.orderId);
        const totalCents = input.kind === "bill" ? input.totalCents ?? source.totalCents : source.totalCents;
        if (totalCents < 1 || totalCents > 2_147_483_647) throw new BadRequestException("Enter a supported positive total.");
        const gstCents = input.gstCents ?? 0;
        if (gstCents > totalCents) throw new BadRequestException("Included GST cannot exceed the document total.");
        const document = await tx.financeDocument.create({
          data: {
            ...source, totalCents, gstCents, kind: input.kind,
            number: `${input.kind === "invoice" ? "FIN-INV" : "BILL"}-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`,
            ...(input.kind === "invoice" ? { salesOrderId: input.orderId } : { purchaseOrderId: input.orderId }),
            dueOn: input.dueOn, notes: input.notes?.trim() || null, reference: input.reference?.trim() || null,
          },
        });
        await log(tx, document.id, actor, "Draft created", { totalCents, dueOn: document.dueOn, reference: document.reference });
        return document;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && ["P2002", "P2034"].includes(error.code)) {
        throw new ConflictException("This order already has a finance document or changed concurrently. Refresh and try again.");
      }
      throw error;
    }
  }

  async edit(id: string, input: FinanceDraftDto, actor: SessionUser) {
    return this.prisma.$transaction(async (tx) => {
      const current = await tx.financeDocument.findUnique({ where: { id } });
      if (!current) throw new NotFoundException("Finance document not found.");
      const data = { dueOn: input.dueOn, notes: input.notes?.trim() || null, reference: input.reference?.trim() || null,
        totalCents: current.kind === "bill" ? input.totalCents ?? current.totalCents : current.totalCents };
      const gstCents = input.gstCents ?? current.gstCents;
      if (gstCents > data.totalCents) throw new BadRequestException("Included GST cannot exceed the document total.");
      const changed = await tx.financeDocument.updateMany({ where: { id, status: "draft" }, data: { ...data, gstCents } });
      if (!changed.count) throw new ConflictException("Only drafts can be edited.");
      await log(tx, id, actor, "Draft updated", data);
      return tx.financeDocument.findUniqueOrThrow({ where: { id } });
    });
  }

  async finalize(id: string, actor: SessionUser) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const current = await tx.financeDocument.findUnique({ where: { id } });
        if (!current) throw new NotFoundException("Finance document not found.");
        if (current.status !== "draft") throw new ConflictException("This document is already finalized.");
        const kind = current.kind === "invoice" ? "invoice" : "bill";
        const source = await this.source(tx, kind, (current.salesOrderId ?? current.purchaseOrderId)!);
        if (source.totalCents !== current.totalCents) throw new BadRequestException("The draft amount must match the sales order or received purchase order quantities.");
        if (kind === "bill" && !current.reference) throw new BadRequestException("Enter the supplier’s bill reference before verification.");
        const updated = await tx.financeDocument.update({
          where: { id }, data: { status: "open", finalizedAt: new Date(), party: source.party, sourceDetails: source.sourceDetails },
        });
        await log(tx, id, actor, kind === "invoice" ? "Invoice issued" : "Bill verified", { totalCents: current.totalCents, reference: current.reference });
        return updated;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        throw new ConflictException("The document changed concurrently. Refresh and try again.");
      }
      throw error;
    }
  }

  async credit(id: string, input: RecordFinanceCreditDto, actor: SessionUser) {
    const gstCents = input.gstCents ?? 0;
    try {
      return await this.prisma.$transaction(async (tx) => {
        const document = await tx.financeDocument.findUnique({ where: { id } });
        if (!document) throw new NotFoundException("Finance document not found.");
        if (document.status !== "open" || input.amountCents > document.totalCents - document.creditedCents) {
          throw new ConflictException("The credit must fit the uncredited amount of a finalized document.");
        }
        const gstRemaining = document.gstCents - document.creditedGstCents;
        const netRemaining = document.totalCents - document.creditedCents - gstRemaining;
        if (gstCents > input.amountCents || gstCents > gstRemaining || input.amountCents - gstCents > netRemaining) {
          throw new BadRequestException("The GST and pre-tax portions must fit the document amounts remaining.");
        }
        await tx.financeDocument.update({
          where: { id },
          data: { creditedCents: { increment: input.amountCents }, creditedGstCents: { increment: gstCents } },
        });
        const note = await tx.financeCreditNote.create({ data: {
          documentId: id, number: `CN-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`,
          amountCents: input.amountCents, gstCents, reason: input.reason.trim(), actorId: actor.id, actorName: actor.name,
        } });
        await log(tx, id, actor, "Credit note issued", { noteId: note.id, amountCents: note.amountCents, gstCents });
        return note;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        throw new ConflictException("The balance changed concurrently. Refresh and try again.");
      }
      throw error;
    }
  }

  async record(id: string, input: RecordFinancePaymentDto, actor: SessionUser) {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
    if (input.paidOn > today) throw new BadRequestException("Use the date the payment already happened.");
    const reference = input.reference.trim();
    try {
      return await this.prisma.$transaction(async (tx) => {
        const document = await tx.financeDocument.findUnique({ where: { id } });
        if (!document) throw new NotFoundException("Finance document not found.");
        const changed = await tx.financeDocument.updateMany({
          where: { id, status: "open", paidCents: { lte: document.totalCents - document.creditedCents - input.amountCents } },
          data: { paidCents: { increment: input.amountCents } },
        });
        if (!changed.count) throw new ConflictException("The document must be finalized and the payment cannot exceed its outstanding balance.");
        const payment = await tx.financePayment.create({ data: { ...input, reference, documentId: id, actorId: actor.id, actorName: actor.name } });
        await log(tx, id, actor, "Payment recorded", { paymentId: payment.id, amountCents: input.amountCents, paidOn: input.paidOn, method: input.method, reference });
        return payment;
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
        throw new ConflictException("The balance changed concurrently. Refresh and try again.");
      }
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("A payment with this reference is already recorded for the document.");
      }
      throw error;
    }
  }
}
