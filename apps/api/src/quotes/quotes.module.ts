import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Module, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsISO8601, IsOptional, IsString, IsUUID, Length, Matches, MaxLength, ValidateIf, ValidateNested } from "class-validator";
import type { QuoteDetails, QuoteDraft, QuoteLine, QuoteOverviewData, QuoteRecord, SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { UsersModule } from "../users/users.module";
import { UsersService } from "../users/users.service";

const day = /^\d{4}-\d{2}-\d{2}$/;
const percentage = /^(?:100(?:\.0{1,2})?|\d{1,2}(?:\.\d{1,2})?)?$/;

class QuoteLineDto implements QuoteLine {
  @IsUUID()
  id!: string;

  @IsOptional() @IsString() @Length(1, 100)
  productId?: string;

  @IsString() @MaxLength(160)
  product!: string;

  @Matches(/^(?:1000000|[1-9]\d{0,5})?$/)
  quantity!: string;

  @Matches(/^(?:10000000(?:\.0{1,2})?|\d{1,7}(?:\.\d{1,2})?)?$/)
  unitPrice!: string;

  @Matches(percentage)
  discount!: string;

  @Matches(percentage)
  tax!: string;
}

class SaveQuoteDto implements Omit<QuoteDraft, "createdAt"> {
  @IsUUID()
  id!: string;

  @IsString() @Length(1, 30) @Matches(/\S/)
  number!: string;

  @IsString() @Length(1, 140) @Matches(/\S/)
  title!: string;

  @IsOptional() @IsString() @Length(1, 100)
  customerId?: string;

  @IsOptional() @IsString() @Length(1, 100)
  dealId?: string;

  @IsString() @Length(1, 140) @Matches(/\S/)
  customer!: string;

  @IsString() @MaxLength(140)
  contact!: string;

  @Matches(day) @IsISO8601({ strict: true })
  issuedOn!: string;

  @ValidateIf((quote: SaveQuoteDto) => quote.validUntil !== "")
  @Matches(day) @IsISO8601({ strict: true })
  validUntil!: string;

  @IsIn(["INR", "USD", "EUR", "GBP"])
  currency!: string;

  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(100) @ValidateNested({ each: true }) @Type(() => QuoteLineDto)
  lines!: QuoteLineDto[];

  @IsOptional() @IsString() @MaxLength(2000)
  notes?: string;

  @IsBoolean()
  showBrand!: boolean;
}

type QuoteRow = Omit<QuoteRecord, "createdAt" | "sentAt" | "signedAt" | "acceptedAt" | "customerId"> & {
  createdAt: Date;
  sentAt: Date | null;
  signedAt: Date | null;
  acceptedAt: Date | null;
  ownerId: string | null;
  customerId: string | null;
};

@Controller("quotes")
class QuotesController {
  constructor(private readonly prisma: PrismaService, private readonly users: UsersService) {}

  @Get()
  async list(@CurrentUser() user: SessionUser): Promise<QuoteOverviewData> {
    const admin = await this.users.isAdmin(user.id);
    return { now: new Date().toISOString(), rows: await this.readQuotes(user.id, admin) };
  }

  @Get(":id")
  async detail(@CurrentUser() user: SessionUser, @Param("id") id: string): Promise<QuoteDetails> {
    const admin = await this.users.isAdmin(user.id);
    const [quote] = await this.readQuotes(user.id, admin, id);
    if (!quote) throw new NotFoundException("Quote not found.");

    const ids = quote.lines.flatMap(({ productId }) => productId ? [productId] : []);
    const products = ids.length ? await this.prisma.product.findMany({
      where: { id: { in: ids } },
      select: { id: true, sku: true, chemicalName: true, casNumber: true, grade: true, lotNumber: true, form: true, unit: true },
    }) : [];

    return {
      ...quote,
      chemicalSamples: products.map((product) => ({
        ...product,
        form: product.form as QuoteDetails["chemicalSamples"][number]["form"],
        chemicalName: product.chemicalName ?? undefined,
        casNumber: product.casNumber ?? undefined,
        grade: product.grade ?? undefined,
        lotNumber: product.lotNumber ?? undefined,
      })),
    };
  }

  @Patch(":id/accept")
  async accept(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    const admin = await this.users.isAdmin(user.id);
    const [saved] = await this.prisma.$queryRaw<{ id: string }[]>`
      UPDATE quotes
      SET status = 'Accepted', "acceptedAt" = COALESCE("acceptedAt", CURRENT_TIMESTAMP)
      WHERE id = ${id} AND NOT "isSample" AND (${admin} OR "ownerId" = ${user.id}) AND status IN ('Sent', 'Accepted')
      RETURNING id
    `;
    if (!saved) throw new ConflictException("Only an authorized user can accept a sent quote.");
    return this.detail(user, saved.id);
  }

  @Patch(":id")
  update(@CurrentUser() user: SessionUser, @Param("id") id: string, @Body() quote: SaveQuoteDto) {
    if (id !== quote.id) throw new BadRequestException("The quotation ID must match the request.");
    return this.persistQuote(user, quote, true);
  }

  @Delete(":id")
  async remove(@CurrentUser() user: SessionUser, @Param("id") id: string) {
    await this.users.requireAdmin(user.id);
    const [removed] = await this.prisma.$queryRaw<{ id: string }[]>`
      DELETE FROM quotes WHERE id = ${id} AND NOT EXISTS (SELECT 1 FROM orders WHERE "quoteId" = quotes.id) AND status = 'Draft' AND NOT "isSample" RETURNING id
    `;
    if (!removed) throw new ConflictException("Only draft quotations without a sales order can be deleted.");
    return removed;
  }

  private async readQuotes(userId: string, admin: boolean, id?: string) {
    const rows = await this.prisma.$queryRaw<QuoteRow[]>`
      SELECT q.id, q."ownerId", q.number, q.title, q."dealId", q."customerId", q.customer, q.contact, q."issuedOn", q."validUntil",
        q.currency, q.lines, q.notes, q."showBrand", q.status, q.opens, q."sentAt", q."signedAt", q."acceptedAt", q."createdAt",
        COALESCE(u.name, 'Unassigned') AS owner,
        COALESCE((${admin} OR q."ownerId" = ${userId}) AND q.status = 'Draft', false) AS editable
      FROM quotes AS q
      LEFT JOIN users AS u ON u.id = q."ownerId"
      WHERE NOT q."isSample" AND (${admin} OR q."ownerId" = ${userId})
        ${id !== undefined ? Prisma.sql`AND q.id = ${id}` : Prisma.empty}
      ORDER BY q."createdAt" DESC, q.id DESC
    `;
    return rows.map(({ ownerId, customerId, ...row }) => ({
      ...row,
      customerId: customerId ?? undefined,
      dealId: row.dealId ?? undefined,
      canAccept: row.status === "Sent" && (admin || ownerId === userId),
      createdAt: row.createdAt.toISOString(),
      sentAt: row.sentAt?.toISOString() ?? null,
      signedAt: row.signedAt?.toISOString() ?? null,
      acceptedAt: row.acceptedAt?.toISOString() ?? null,
    }));
  }

  @Post()
  save(@CurrentUser() user: SessionUser, @Body() quote: SaveQuoteDto) {
    return this.persistQuote(user, quote, false);
  }

  private async persistQuote(user: SessionUser, quote: SaveQuoteDto, editing: boolean) {
    if (quote.validUntil && quote.validUntil < quote.issuedOn) {
      throw new BadRequestException("Valid Until must be on or after the Issue Date.");
    }
    if (new Set(quote.lines.map(({ id }) => id)).size !== quote.lines.length) {
      throw new BadRequestException("Line item IDs must be unique.");
    }
    const linkedIds = [...new Set(quote.lines.flatMap(({ productId }) => productId ? [productId] : []))];
    if (!quote.customerId || quote.lines.some(line => !line.productId)) {
      throw new BadRequestException("Choose a CRM customer and a catalogue product for each line.");
    }
    if (quote.number.trim().startsWith("Q-SMP-")) {
      const delivered = await this.prisma.sampleRequest.findMany({
        where: { customerId: quote.customerId, trialStatus: "Delivered", productId: { in: linkedIds } },
        select: { productId: true },
      });
      if (new Set(delivered.map(row => row.productId)).size !== linkedIds.length) {
        throw new BadRequestException("Sample quotations require delivered products. Use New Quote for a direct quotation.");
      }
    }
    if (linkedIds.length && await this.prisma.product.count({ where: { id: { in: linkedIds } } }) !== linkedIds.length) {
      throw new BadRequestException("Choose products from the catalogue.");
    }
    if (quote.dealId && !await this.prisma.deal.findUnique({ where: { id: quote.dealId }, select: { id: true } })) {
      throw new BadRequestException("Choose an existing deal.");
    }
    const crmCustomer = quote.customerId ? await this.prisma.customer.findUnique({
      where: { id: quote.customerId },
      select: { company: true, name: true },
    }) : undefined;
    if (quote.customerId && !crmCustomer) {
      throw new BadRequestException("Choose an existing CRM customer.");
    }
    const customer = crmCustomer ? crmCustomer.company?.trim() || crmCustomer.name.trim() : quote.customer.trim();
    const admin = editing && await this.users.isAdmin(user.id);
    const lines = JSON.stringify(quote.lines);
    try {
      const [saved] = editing ? await this.prisma.$queryRaw<{ id: string }[]>`
        UPDATE quotes SET number = ${quote.number.trim()}, title = ${quote.title.trim()},
          "customerId" = ${quote.customerId ?? null}, customer = ${customer}, contact = ${quote.contact.trim()},
          "issuedOn" = ${quote.issuedOn}, "validUntil" = ${quote.validUntil}, currency = ${quote.currency},
          lines = ${lines}::jsonb, notes = ${quote.notes?.trim() ?? ""}, "showBrand" = ${quote.showBrand}
        WHERE id = ${quote.id} AND (${admin} OR "ownerId" = ${user.id}) AND status = 'Draft' AND NOT "isSample"
        RETURNING id
      ` : await this.prisma.$queryRaw<{ id: string }[]>`
        INSERT INTO quotes (id, "ownerId", "dealId", number, title, "customerId", customer, contact, "issuedOn", "validUntil", currency, lines, notes, "showBrand")
        VALUES (${quote.id}, ${user.id}, ${quote.dealId ?? null}, ${quote.number.trim()}, ${quote.title.trim()}, ${quote.customerId ?? null}, ${customer},
          ${quote.contact.trim()}, ${quote.issuedOn}, ${quote.validUntil}, ${quote.currency}, ${lines}::jsonb, ${quote.notes?.trim() ?? ""}, ${quote.showBrand})
        ON CONFLICT (id) DO UPDATE SET number = EXCLUDED.number, title = EXCLUDED.title, customer = EXCLUDED.customer,
          "customerId" = EXCLUDED."customerId", contact = EXCLUDED.contact, "issuedOn" = EXCLUDED."issuedOn", "validUntil" = EXCLUDED."validUntil",
          currency = EXCLUDED.currency, lines = EXCLUDED.lines, notes = EXCLUDED.notes, "showBrand" = EXCLUDED."showBrand"
        WHERE quotes."ownerId" = EXCLUDED."ownerId" AND quotes.status = 'Draft' AND NOT quotes."isSample"
        RETURNING id
      `;
      if (!saved) throw new ConflictException("This quote cannot be edited.");
      return saved;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2010" && error.meta?.code === "23505") {
        throw new ConflictException("That quote number is already in use.");
      }
      throw error;
    }
  }
}

@Module({ imports: [UsersModule], controllers: [QuotesController] })
export class QuotesModule {}
