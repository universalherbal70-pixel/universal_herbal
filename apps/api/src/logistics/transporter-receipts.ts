import { hasAdminAccess } from "@herbal/types";
import { BadRequestException, Body, Controller, ForbiddenException, Get, Injectable, Logger, Param, Patch, Post, Query } from "@nestjs/common";
import { createCipheriv, createDecipheriv, createHmac, randomBytes, randomUUID } from "node:crypto";
import type { SessionUser, TransporterAnswer, TransporterInbox, TransporterReceipt } from "@herbal/types";
import type { TransporterReceipt as Row } from "@prisma/client";
import { CurrentUser } from "../common/current-user.decorator";
import { PrismaService } from "../prisma/prisma.service";

function describe(answers: TransporterAnswer[]) {
  // Match numbered form titles while retaining original labels and answers for review.
  const fields = answers.map(({ question, value }) => ({
    title: question.trim().replace(/^\d+\s*[.)\-:]\s*/, "").replace(/[\s?:*]+$/, "").replace(/\s+/g, " "),
    value: value.trim(),
  }));
  const field = (pattern: RegExp) => fields.find(a => a.value && pattern.test(a.title))?.value ?? "";
  const supplier = field(/^supplier(?: name)?$/i);
  const receivedDate = field(/^(?:received date|date received|date of receipt)$/i);
  const vehicle = field(/^vehicle (?:number|no\.?|#)$/i);
  const receipt = field(/^(?:receipt(?: or | ?\/ ?)lr|receipt|lr|l\.r\.?)(?:\s*(?:number|no\.?|#))?$/i);
  const reference = receipt || field(/^(?:sales order|order|invoice|bill|po|so|docket|tracking|consignment)(?:\s*(?:number|no\.?|id|#))?$/i);
  const carrier = field(/^(?:(?:name of )?(?:the )?(?:transport|transporter|courier|carrier)(?: name| company| partner)?)$/i);
  const answer = field(/^(?:(?:are |is |have )?(?:the )?goods (?:been )?received|received goods|delivery status|goods received status|receipt status|delivered)$/i);
  const reported = /^(yes|received|goods received|delivered)$/i.test(answer) ? "Received" as const
    : /^(no|not received|not delivered|pending)$/i.test(answer) ? "Not received" as const : "Needs review" as const;
  return { reference, carrier, supplier, receivedDate, vehicle, reported };
}

function present(row: Row): TransporterReceipt {
  const answers = row.answers as TransporterAnswer[];
  return { ...row, answers, ...describe(answers), submittedAt: row.submittedAt.toISOString(),
    reviewedAt: row.reviewedAt?.toISOString() ?? null, review: row.review as TransporterReceipt["review"] };
}

type Submission = { id: string; submittedAt: string; answers: TransporterAnswer[] };

@Injectable()
export class TransporterSync {
  private timer?: NodeJS.Timeout;
  private busy = false;
  private logger = new Logger(TransporterSync.name);
  sync: TransporterInbox["sync"] = "Disconnected";
  lastSync: string | null = null;

  constructor(private readonly db: PrismaService) {}

  private encryptionKey() {
    const root = process.env.TRANSPORTER_ENCRYPTION_KEY || process.env.JWT_SECRET;
    if (!root) throw new BadRequestException("Configure a persistent TRANSPORTER_ENCRYPTION_KEY on the API.");
    return createHmac("sha256", root).update("transporter-sync/v1").digest();
  }

  async onModuleInit() {
    try {
      const saved = await this.db.transporterConnection.findUnique({ where: { id: "google" } });
      if (saved) {
        const bytes = Buffer.from(saved.encryptedKey, "base64");
        const cipher = createDecipheriv("aes-256-gcm", this.encryptionKey(), bytes.subarray(0, 12));
        cipher.setAuthTag(bytes.subarray(12, 28));
        cipher.setAAD(Buffer.from(saved.deployment));
        const key = Buffer.concat([cipher.update(bytes.subarray(28)), cipher.final()]).toString();
        this.start(saved.deployment, key);
        return;
      }
    } catch {
      this.sync = "Failed";
      this.logger.warn("Cannot load the saved Google connection. Check the database and encryption key.");
      return;
    }
    const deployment = process.env.TRANSPORTER_SCRIPT_ID?.trim();
    const secret = process.env.TRANSPORTER_SYNC_KEY?.trim();
    if (!deployment || !secret) return;
    if (!/^[\w-]{20,}$/.test(deployment) || secret.length < 32) {
      this.sync = "Failed";
      return;
    }
    this.start(deployment, secret);
  }

  async connect(input: unknown, key: unknown) {
    const deployment = typeof input === "string" ? input.trim().replace(/^https:\/\/script\.google\.com\/macros\/s\/([\w-]+)\/exec\/?$/, "$1") : "";
    const secret = typeof key === "string" ? key.trim() : "";
    if (!/^[\w-]{20,200}$/.test(deployment) || secret.length < 32 || secret.length > 256) {
      throw new BadRequestException("Enter the deployed web app URL or deployment ID and the key from Script Properties.");
    }
    try {
      if (!(await this.request(deployment, secret, -1)).ready) throw new Error();
    } catch {
      throw new BadRequestException("Google could not verify this connection. Check the web app deployment, current script version, access settings and key.");
    }
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", this.encryptionKey(), iv);
    cipher.setAAD(Buffer.from(deployment));
    const ciphertext = Buffer.concat([cipher.update(secret), cipher.final()]);
    const encryptedKey = Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString("base64");
    const values = { deployment, encryptedKey };
    await this.db.transporterConnection.upsert({ where: { id: "google" }, create: { id: "google", ...values }, update: values });
    this.start(deployment, secret);
    return { connected: true };
  }

  private start(deployment: string, secret: string) {
    clearInterval(this.timer);
    this.sync = "Connecting";
    const poll = () => void this.pull(deployment, secret);
    this.timer = setInterval(poll, 60_000);
    poll();
  }

  onModuleDestroy() { clearInterval(this.timer); }

  private async request(deployment: string, secret: string, after: number) {
    const payload = JSON.stringify({ after: after, now: Date.now(), nonce: randomUUID() });
    const signature = createHmac("sha256", secret).update(payload).digest("base64");
    const response = await fetch(`https://script.google.com/macros/s/${deployment}/exec`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload, signature }), signal: AbortSignal.timeout(45000),
    });
    if (!response.ok) throw new Error();
    return await response.json() as { ready?: boolean; receipts?: Submission[] };
  }

  private async pull(deployment: string, secret: string) {
    if (this.busy) return;
    this.busy = true;
    try {
      const latest = await this.db.transporterReceipt.findFirst({ orderBy: { submittedAt: "desc" }, select: { submittedAt: true } });
      const data = await this.request(deployment, secret, Math.max(0, (latest?.submittedAt.getTime() ?? 0) - 120000));
      if (!Array.isArray(data.receipts)) throw new Error();
      for (const receipt of data.receipts) await this.ingest(receipt);
      this.lastSync = new Date().toISOString();
      this.sync = "Connected";
    } catch {
      if (this.sync !== "Failed") this.logger.warn("Transporter sync failed. Check deployment, script permissions and sync key.");
      this.sync = "Failed";
    } finally { this.busy = false; }
  }

  async ingest({ id, submittedAt, answers }: Submission) {
    if (typeof id !== "string" || !id || !Number.isFinite(Date.parse(submittedAt)) ||
        !Array.isArray(answers) || answers.some(a => typeof a.question !== "string" || typeof a.value !== "string" ||
          !Array.isArray(a.files) || a.files.some(file => typeof file !== "string" || !/^[\w-]+$/.test(file)))) throw new Error("Invalid receipt");
    const { reference, carrier, supplier, receivedDate, vehicle, reported } = describe(answers);
    await this.db.$transaction(async tx => {
      const { count } = await tx.transporterReceipt.createMany({
        data: [{ id, submittedAt: new Date(submittedAt), answers }], skipDuplicates: true,
      });
      if (!count) return;
      const recipients = await tx.user.findMany({
        where: { role: { in: ["sales", "admin"] }, notificationPreferences: { none: { inApp: false } } },
        select: { id: true, role: true },
      });
      if (recipients.length) await tx.notification.createMany({ data: recipients.map(user => ({
        userId: user.id, type: "transporter-receipt", title: "New transporter receipt",
        body: [reference, supplier, carrier, vehicle, receivedDate && "Received date " + receivedDate, reported].filter(Boolean).join(" | ").slice(0, 250),
        href: (hasAdminAccess(user.role) ? "/finance" : "") + "/transporter-receipts?receipt=" + encodeURIComponent(id),
      })) });
    });
  }
}

@Controller("transporter-receipts")
export class TransporterReceiptsController {
  constructor(private readonly db: PrismaService, private readonly importer: TransporterSync) {}

  @Post("connect")
  connect(@CurrentUser() actor: SessionUser, @Body("deployment") deployment: unknown, @Body("key") key: unknown) {
    if (!hasAdminAccess(actor.role)) throw new ForbiddenException("Administrator access is required.");
    return this.importer.connect(deployment, key);
  }

  @Get()
  async list(@Query("receipt") receipt?: string, @Query("page") page?: string): Promise<TransporterInbox> {
    const where = typeof receipt === "string" && receipt ? { id: receipt } : {};
    const skip = Math.max(0, Math.min(1000000, Number.parseInt(page ?? "", 10) || 1) - 1) * 25;
    const [rows, total] = await Promise.all([
      this.db.transporterReceipt.findMany({ where, orderBy: [{ submittedAt: "desc" }, { id: "asc" }], skip, take: 25 }),
      this.db.transporterReceipt.count({ where }),
    ]);
    return { sync: this.importer.sync, lastSync: this.importer.lastSync, receipts: rows.map(present), total };
  }

  @Patch(":id")
  async verify(@Param("id") id: string, @Body("review") review: string, @CurrentUser() actor: SessionUser) {
    if (review !== "Received" && review !== "Not received") throw new BadRequestException("Choose a receipt status.");
    const [row] = await this.db.transporterReceipt.updateManyAndReturn({
      where: { id, review: null }, data: { review, reviewedBy: actor.name, reviewedAt: new Date() },
    });
    if (!row) throw new BadRequestException("Receipt already reviewed or unavailable. Refresh the list.");
    return present(row);
  }
}
