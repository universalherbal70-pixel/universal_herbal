import { BadRequestException, Body, ConflictException, Controller, Get, Module, NotFoundException, Param, Patch, Post } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { Type } from "class-transformer";
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsISO8601, IsOptional, IsString, IsUUID, Length, Matches, MaxLength, ValidateIf, ValidateNested } from "class-validator";
import { chemicalProductCategories } from "@herbal/types";
import type { QuoteDetails, QuoteDraft, QuoteLine, QuoteOverviewData, QuoteRecord, SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";
import { UsersModule } from "../users/users.module";
import { UsersService } from "../users/users.service";

const chemicalCategories = chemicalProductCategories.map(({ id }) => id);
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

type QuoteRow = Omit<QuoteRecord, "createdAt" | "sentAt" | "signedAt" | "acceptedAt"> & {
  createdAt: Date;
  sentAt: Date | null;
  signedAt: Date | null;
  acceptedAt: Date | null;
  ownerId: string | null;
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
      where: { id: { in: ids }, category: { in: chemicalCategories } },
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
      WHERE id = ${id} AND (${admin} OR "ownerId" = ${user.id}) AND status IN ('Sent', 'Accepted')
      RETURNING id
    `;
    if (!saved) throw new ConflictException("Only an authorized user can accept a sent quote.");
    return this.detail(user, saved.id);
  }

  private async readQuotes(userId: string, admin: boolean, id?: string) {
    const rows = await this.prisma.$queryRaw<QuoteRow[]>`
      SELECT q.id, q."ownerId", q.number, q.title, q.customer, q.contact, q."issuedOn", q."validUntil",
        q.currency, q.lines, q.notes, q."showBrand", q.status, q.opens, q."sentAt", q."signedAt", q."acceptedAt", q."createdAt",
        COALESCE(u.name, q."sampleOwner", 'Unassigned') AS owner,
        COALESCE(q."ownerId" = ${userId} AND q.status = 'Draft' AND NOT q."isSample", false) AS editable
      FROM quotes AS q
      LEFT JOIN users AS u ON u.id = q."ownerId"
      WHERE (${admin} OR q."ownerId" = ${userId} OR q."isSample")
        ${id !== undefined ? Prisma.sql`AND q.id = ${id}` : Prisma.empty}
      ORDER BY q."createdAt" DESC, q.id DESC
    `;
    return rows.map(({ ownerId, ...row }) => ({
      ...row,
      canAccept: row.status === "Sent" && (admin || ownerId === userId),
      createdAt: row.createdAt.toISOString(),
      sentAt: row.sentAt?.toISOString() ?? null,
      signedAt: row.signedAt?.toISOString() ?? null,
      acceptedAt: row.acceptedAt?.toISOString() ?? null,
    }));
  }

  @Post()
  async save(@CurrentUser() user: SessionUser, @Body() quote: SaveQuoteDto) {
    if (quote.validUntil && quote.validUntil < quote.issuedOn) {
      throw new BadRequestException("Valid Until must be on or after the Issue Date.");
    }
    if (new Set(quote.lines.map(({ id }) => id)).size !== quote.lines.length) {
      throw new BadRequestException("Line item IDs must be unique.");
    }
    const linkedIds = [...new Set(quote.lines.flatMap(({ productId }) => productId ? [productId] : []))];
    if (linkedIds.length && await this.prisma.product.count({ where: { id: { in: linkedIds }, category: { in: chemicalCategories } } }) !== linkedIds.length) {
      throw new BadRequestException("Choose chemical samples from the catalogue.");
    }
    try {
      const [saved] = await this.prisma.$queryRaw<{ id: string }[]>`
        INSERT INTO quotes (id, "ownerId", number, title, customer, contact, "issuedOn", "validUntil", currency, lines, notes, "showBrand")
        VALUES (${quote.id}, ${user.id}, ${quote.number.trim()}, ${quote.title.trim()}, ${quote.customer.trim()},
          ${quote.contact.trim()}, ${quote.issuedOn}, ${quote.validUntil}, ${quote.currency}, ${JSON.stringify(quote.lines)}::jsonb, ${quote.notes?.trim() ?? ""}, ${quote.showBrand})
        ON CONFLICT (id) DO UPDATE SET number = EXCLUDED.number, title = EXCLUDED.title, customer = EXCLUDED.customer,
          contact = EXCLUDED.contact, "issuedOn" = EXCLUDED."issuedOn", "validUntil" = EXCLUDED."validUntil",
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
