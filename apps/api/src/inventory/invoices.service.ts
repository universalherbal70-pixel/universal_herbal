import { randomUUID } from "node:crypto";
import { BadRequestException, Injectable } from "@nestjs/common";
import type { InvoiceOptions, SavedInvoice } from "@herbal/types";
import { Prisma, type Invoice } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import type { CreateInvoiceDto } from "./dto/invoice.dto";

function serialize({ id, number, ownerName, orderId, details }: Invoice): SavedInvoice {
  return { ...(details as unknown as Omit<SavedInvoice, "id" | "number" | "ownerName" | "orderId">), id, number, ownerName, orderId };
}

@Injectable()
export class InvoicesService {
  constructor(private readonly prisma: PrismaService) {}

  async list() {
    const invoices = await this.prisma.invoice.findMany({ orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
    return invoices.map(serialize);
  }

  async options(): Promise<InvoiceOptions> {
    const [orders, customers, products] = await this.prisma.$transaction([
      this.prisma.order.findMany({
        select: { id: true, number: true, createdAt: true, customer: { select: { name: true } } },
        orderBy: { createdAt: "desc" },
      }),
      this.prisma.customer.findMany({ where: { status: { not: "archived" } }, select: { id: true, name: true, company: true }, orderBy: { name: "asc" } }),
      this.prisma.product.findMany({
        where: { status: "active" },
        select: { id: true, name: true, sku: true, price: true },
        orderBy: { name: "asc" },
      }),
    ]);
    return {
      customers: customers.map(({ company, ...customer }) => ({ ...customer, company: company ?? undefined })),
      products,
      orders: orders.map(({ customer, createdAt, ...order }) => ({
        ...order, customerName: customer.name, createdAt: createdAt.toISOString(),
      })),
    };
  }

  async create({ orderId, lines, ...input }: CreateInvoiceDto, ownerName: string) {
    if (input.dueDate && input.dueDate < input.invoiceDate) {
      throw new BadRequestException("Due date must be on or after the invoice date.");
    }
    const products = lines?.length ? await this.prisma.product.findMany({
      where: { id: { in: lines.map(({ productId }) => productId) }, status: "active" },
      select: { id: true, name: true },
    }) : [];
    const names = new Map(products.map(({ id, name }) => [id, name]));
    let grandTotal = Math.round((input.adjustment ?? 0) * 100);
    const invoiceLines = lines?.map((line) => {
      const productName = names.get(line.productId);
      if (!productName) throw new BadRequestException("Choose an active product for each invoice row.");
      const amount = Math.round(line.unitPrice * 100) * line.quantity;
      const discount = Math.round(line.discount * 100);
      if (discount > amount) throw new BadRequestException("A discount cannot exceed the row amount.");
      grandTotal += amount - discount + Math.round(line.tax * 100);
      return { ...line, productName };
    });
    if (!Number.isSafeInteger(grandTotal) || grandTotal < 0) {
      throw new BadRequestException("Enter an adjustment that leaves a valid, non-negative grand total.");
    }
    const details = {
      ...input,
      lines: invoiceLines,
      subject: input.subject.trim(),
      accountName: input.accountName.trim(),
      billingAddress: { ...input.billingAddress },
      shippingAddress: { ...input.shippingAddress },
    };
    try {
      const invoice = await this.prisma.invoice.create({
        data: {
          number: `INV-${randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase()}`,
          ownerName,
          details,
          order: orderId ? { connect: { id: orderId } } : undefined,
        },
      });
      return serialize(invoice);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        throw new BadRequestException("The selected sales order no longer exists.");
      }
      throw error;
    }
  }
}
