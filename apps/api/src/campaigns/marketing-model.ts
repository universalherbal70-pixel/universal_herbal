import { BadRequestException } from "@nestjs/common";
import { z } from "zod";
import type { Prisma } from "@prisma/client";

const ids = z
  .array(z.string().min(1).max(100))
  .max(5000)
  .transform((values) => [...new Set(values)]);
const amount = z.number().int().min(0).max(2_000_000_000);
export const planSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    channel: z.enum(["Email", "WhatsApp", "Product launch", "Sample", "Exhibition", "Retention"]),
    ownerId: z.string().min(1),
    objective: z.string().trim().min(1).max(1000),
    startAt: z.iso.datetime(),
    endAt: z.iso.datetime(),
    products: ids,
    audience: ids,
    accounts: ids,
    documents: ids,
    budget: amount,
    expected: amount,
    target: amount,
    conversion: amount,
    subject: z
      .string()
      .trim()
      .max(180)
      .regex(/^[^\r\n]*$/),
    body: z.string().trim().max(12000),
    venue: z.string().max(240),
    segment: z.string().max(200),
  })
  .refine((p) => p.startAt < p.endAt, "End must follow start.");
export type Plan = z.infer<typeof planSchema>;
export const consentSchema = z.object({
  customerId: z.string().min(1),
  channel: z.enum(["Email", "WhatsApp"]),
  state: z.enum(["Granted", "Suppressed"]),
  evidence: z.string().trim().min(4).max(500),
});
export const linkSchema = z.object({
  kind: z.enum(["lead", "sample", "deal", "quote", "order"]),
  recordId: z.string().min(1).max(100),
});
export function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new BadRequestException(result.error.issues[0].message);
  return result.data;
}
export function addressFor(channel: string, c: { email: string | null; phone: string | null }) {
  if (channel === "Email") {
    const address = c.email?.trim().toLowerCase();
    return address && z.email().safeParse(address).success ? address : "";
  }
  const phone = c.phone?.replace(/[\s()-]/g, "") ?? "";
  return /^\+[1-9]\d{7,14}$/.test(phone) ? phone : "";
}
export async function audit(
  tx: Prisma.TransactionClient,
  campaignId: string | null,
  actor: string,
  action: string,
) {
  await tx.marketingEvent.create({ data: { campaignId, actor, action } });
}
export async function notify(
  tx: Prisma.TransactionClient,
  id: string,
  name: string,
  status: string,
  ownerId: string,
) {
  const users = await tx.user.findMany({
    where: { OR: [{ role: { in: ["admin", "sales"] } }, { id: ownerId, role: { not: "pending" } }] },
    select: { id: true },
  });
  await tx.notification.createMany({
    data: users.map((u) => ({
      userId: u.id,
      type: "marketing",
      title: "Campaign " + status.toLowerCase(),
      body: name,
      href: "/marketing/campaigns?campaign=" + encodeURIComponent(id),
    })),
  });
}
export async function validatePlan(tx: Prisma.TransactionClient, p: Plan) {
  const [owner, products, audience, accounts, documents] = await Promise.all([
    tx.user.count({ where: { id: p.ownerId, role: { not: "pending" } } }),
    tx.product.count({ where: { id: { in: p.products }, status: { not: "archived" } } }),
    tx.customer.count({ where: { id: { in: p.audience } } }),
    tx.businessAccount.count({ where: { id: { in: p.accounts } } }),
    tx.crmDocument.count({ where: { id: { in: p.documents } } }),
  ]);
  if (
    !owner ||
    products !== p.products.length ||
    audience !== p.audience.length ||
    accounts !== p.accounts.length ||
    documents !== p.documents.length
  )
    throw new BadRequestException("Refresh the campaign and choose existing, available records.");
}
export function marketingOrigin() {
  const explicit = process.env.MARKETING_PUBLIC_URL?.trim();
  try {
    const url = new URL(explicit || process.env.CRM_MAIL_TRACKING_URL?.trim() || "");
    if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash ||
        url.pathname !== "/" || ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return null;
    return url.origin;
  } catch {
    return null;
  }
}

export function deliveryReady(channel: string, smtp: boolean) {
  const env = process.env;
  if (channel !== "Email" && channel !== "WhatsApp") return true;
  if (!marketingOrigin() || env.MARKETING_SEND_ENABLED !== "true")
    return false;
  return channel === "Email"
    ? smtp
    : Boolean(
        env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_WHATSAPP_FROM && env.TWILIO_CONTENT_SID,
      );
}
