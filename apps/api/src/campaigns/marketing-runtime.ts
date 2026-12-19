import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from "@nestjs/common";
import { HttpAdapterHost } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { Queue, Worker, Job } from "bullmq";
import { Server } from "socket.io";
import { PrismaService } from "../prisma/prisma.service";
import { MailTransport } from "../mail/mail-transport";
import { addressFor, audit, deliveryReady, marketingOrigin, notify, planSchema } from "./marketing-model";

const queueName = "marketing-dispatch";
const env = process.env;
const twilio = () => ({
  url: "https://api.twilio.com/2010-04-01/Accounts/" + env.TWILIO_ACCOUNT_SID + "/Messages",
  authorization:
    "Basic " + Buffer.from(env.TWILIO_ACCOUNT_SID + ":" + env.TWILIO_AUTH_TOKEN).toString("base64"),
});

@Injectable()
export class MarketingRuntime implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MarketingRuntime.name);
  private io?: Server;
  private queue?: Queue;
  private worker?: Worker;
  constructor(
    private db: PrismaService,
    readonly smtp: MailTransport,
    private host: HttpAdapterHost,
    private jwt: JwtService,
  ) {}
  ticket(id: string) {
    return { token: this.jwt.sign({ sub: id, type: "marketing-live" }, { expiresIn: "90s" }) };
  }
  changed() {
    this.io?.emit("marketing:changed");
  }
  onModuleInit() {
    const options = {
      prefix: env.REDIS_PREFIX || "uh",
      connection: { url: env.REDIS_URL || "redis://localhost:6379", maxRetriesPerRequest: null },
    };
    this.io = new Server(this.host.httpAdapter.getHttpServer(), {
      path: "/marketing-live",
      cors: { origin: (env.CORS_ORIGIN || "http://localhost:3000").split(",").map((s) => s.trim()) },
    });
    this.io.use(async (socket, next) => {
      try {
        const payload = await this.jwt.verifyAsync(socket.handshake.auth.token);
        if (
          payload.type !== "marketing-live" ||
          !(await this.db.user.count({ where: { id: payload.sub, role: { not: "pending" } } }))
        )
          throw new Error();
        next();
      } catch {
        next(new Error("Sign in again."));
      }
    });
    // Redis persists the scan schedule. Database claims keep multiple API replicas safe.
    this.queue = new Queue(queueName, options);
    this.worker = new Worker(
      queueName,
      async (job) => (job.name === "scan" ? this.scan() : this.deliver(job)),
      { ...options, concurrency: 3, limiter: { max: 8, duration: 1000 } },
    );
    this.worker.on("failed", (job, e) =>
      this.logger.warn("Marketing job " + job?.id + " failed: " + e.message.slice(0, 150)),
    );
    this.worker.on("error", (e) => this.logger.error(e.message));
    this.queue.on("error", (e) => this.logger.error(e.message));
    void this.queue
      .upsertJobScheduler(
        "scan",
        { every: 15000 },
        { name: "scan", data: {}, opts: { removeOnComplete: 20, removeOnFail: 100 } },
      )
      .catch((e) => this.logger.error(e));
  }
  async onModuleDestroy() {
    await this.worker?.close();
    await this.queue?.close();
    this.io?.disconnectSockets(true);
  }
  async scan() {
    const now = new Date();
    const due = await this.db.campaign.findMany({
      where: {
        OR: [
          { status: "Scheduled", startAt: { lte: now } },
          { status: "Active", endAt: { lte: now } },
        ],
      },
      take: 100,
    });
    for (const row of due) {
      const result = planSchema.safeParse(row.plan);
      if (!result.success) continue;
      const plan = result.data;
      await this.db.$transaction(async (tx) => {
        const status = row.endAt && row.endAt <= now ? "Completed" : "Active";
        const claim = await tx.campaign.updateMany({
          where: { id: row.id, status: row.status, version: row.version },
          data: { status, version: { increment: 1 } },
        });
        if (!claim.count) return;
        if (status === "Active" && ["Email", "WhatsApp"].includes(row.channel)) {
          const customers = await tx.customer.findMany({
            where: { id: { in: plan.audience }, status: { notIn: ["inactive", "archived"] } },
            select: { email: true, phone: true },
          });
          const addresses = new Set(customers.map((c) => addressFor(row.channel, c)).filter(Boolean));
          if (addresses.size)
            await tx.marketingDelivery.createMany({
              data: [...addresses].map((address) => ({ campaignId: row.id, channel: row.channel, address })),
              skipDuplicates: true,
            });
          await audit(
            tx,
            row.id,
            "Worker",
            "Queued " + addresses.size + " distinct addresses from " + plan.audience.length + " contacts.",
          );
        }
        if (status === "Completed")
          await tx.marketingDelivery.updateMany({
            where: { campaignId: row.id, status: { in: ["Queued", "Retrying"] } },
            data: { status: "Cancelled" },
          });
        await audit(tx, row.id, "Worker", status);
        await notify(tx, row.id, row.name, status, plan.ownerId);
      });
      this.changed();
    }
    // Never automatically re-send after a crash between provider acceptance and acknowledgement.
    await this.db.marketingDelivery.updateMany({
      where: { status: "Sending", updatedAt: { lt: new Date(Date.now() - 300000) } },
      data: { status: "Unknown", error: "Verify provider receipt before taking action." },
    });
    const pending = await this.db.marketingDelivery.findMany({
      where: { status: { in: ["Queued", "Retrying"] } },
      select: { id: true },
      orderBy: { updatedAt: "asc" },
      take: 500,
    });
    if (pending.length)
      await this.queue?.addBulk(
        pending.map(({ id }) => ({
          name: "send",
          data: { id },
          opts: {
            jobId: id,
            attempts: 4,
            backoff: { type: "exponential", delay: 10000 },
            removeOnComplete: 500,
            removeOnFail: 500,
          },
        })),
      );
    if (env.TWILIO_AUTH_TOKEN) await this.track();
  }
  async deliver(job: Job<{ id: string }>) {
    const id = job.data.id;
    const claim = await this.db.marketingDelivery.updateMany({
      where: { id, status: { in: ["Queued", "Retrying"] } },
      data: { status: "Sending", attempts: { increment: 1 } },
    });
    if (!claim.count) return;
    const row = await this.db.marketingDelivery.findUniqueOrThrow({
      where: { id },
      include: { campaign: true },
    });
    const { channel, address, campaign } = row;
    const finish = async (status: string, error: string | null = null, providerId: string | null = null) => {
      await this.db.marketingDelivery.update({ where: { id }, data: { status, error, providerId } });
      this.changed();
    };
    if (campaign.status !== "Active" || !campaign.endAt || campaign.endAt <= new Date())
      return finish("Cancelled");
    const plan = planSchema.parse(campaign.plan);
    const consent = await this.db.marketingConsent.findUnique({
      where: { channel_address: { channel, address } },
    });
    if (consent?.state !== "Granted") return finish("Suppressed", "No current marketing consent.");
    if (
      channel === "Email" &&
      (await this.db.lead.count({
        where: {
          email: { equals: address, mode: "insensitive" },
          details: { path: ["emailOptOut"], equals: true },
        },
      }))
    )
      return finish("Suppressed", "CRM email opt-out.");
    if (!deliveryReady(channel, this.smtp.available))
      return finish("Blocked", "Provider disabled or not configured.");
    const url = marketingOrigin() + "/api/marketing/unsubscribe/" + row.token;
    let retry = false;
    try {
      if (channel === "Email") {
        const receipt = await this.smtp.send(address, plan.subject, plan.body + "\n\nUnsubscribe: " + url);
        return await finish("Accepted", null, receipt ?? null);
      }
      const client = twilio();
      const response = await fetch(client.url + ".json", {
        method: "POST",
        headers: { Authorization: client.authorization },
        body: new URLSearchParams({
          To: "whatsapp:" + address,
          From: "whatsapp:" + env.TWILIO_WHATSAPP_FROM!,
          ContentSid: env.TWILIO_CONTENT_SID!,
          ContentVariables: JSON.stringify({ "1": plan.body, "2": url }),
        }),
        signal: AbortSignal.timeout(20000),
      });
      if (!response.ok) {
        retry = response.status === 429;
        if (!retry)
          return finish(response.status >= 500 ? "Unknown" : "Failed", "WhatsApp HTTP " + response.status);
        throw new Error("Rate limited");
      }
      const receipt = (await response.json()) as { sid?: string };
      if (!receipt.sid) return finish("Unknown", "No provider message ID.");
      return await finish("Accepted", null, receipt.sid);
    } catch (error) {
      const e = error as { code?: string; responseCode?: number };
      retry =
        retry ||
        ["ECONNREFUSED", "ENOTFOUND", "EAI_AGAIN"].includes(e.code ?? "") ||
        Math.floor((e.responseCode ?? 0) / 100) === 4;
      const again = retry && job.attemptsMade + 1 < (job.opts.attempts ?? 1);
      const message =
        channel +
        " delivery " +
        (e.responseCode || e.code || (retry ? "temporarily rejected" : "unconfirmed"));
      await finish(again ? "Retrying" : retry || e.responseCode ? "Failed" : "Unknown", message);
      if (again) throw new Error(message);
    }
  }
  private async track() {
    const client = twilio();
    const rows = await this.db.marketingDelivery.findMany({
      where: {
        channel: "WhatsApp",
        status: "Accepted",
        providerId: { not: null },
        updatedAt: { lt: new Date(Date.now() - 60000) },
      },
      orderBy: { updatedAt: "asc" },
      take: 5,
    });
    for (const row of rows) {
      const res = await fetch(client.url + "/" + encodeURIComponent(row.providerId!) + ".json", {
        headers: { Authorization: client.authorization },
        signal: AbortSignal.timeout(5000),
      });
      if (!res.ok) continue;
      const { status, error_code } = (await res.json()) as { status: string; error_code?: number };
      const next = ["read", "delivered"].includes(status)
        ? "Delivered"
        : ["failed", "undelivered", "canceled"].includes(status)
          ? "Failed"
          : "Accepted";
      await this.db.marketingDelivery.update({
        where: { id: row.id },
        data: { status: next, error: error_code ? String(error_code) : null, updatedAt: new Date() },
      });
      if (next !== "Accepted") this.changed();
    }
  }
}
