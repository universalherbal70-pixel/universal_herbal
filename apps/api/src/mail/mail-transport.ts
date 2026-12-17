import { Injectable, OnModuleDestroy, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { isEmail } from "class-validator";
import nodemailer, { type Transporter } from "nodemailer";

@Injectable()
export class MailTransport implements OnModuleDestroy {
  private readonly transport?: Transporter;
  private readonly from?: string | { name: string; address: string };
  private readonly replyTo?: string;

  readonly deliveryIssue?: string;

  constructor(config: ConfigService) {
    const get = (key: string) => config.get<string>(key)?.trim();
    const enabled = get("EMAIL_ENABLED");
    const brevo = get("EMAIL_PROVIDER") === "brevo";
    const issues: string[] = [];
    if ((brevo || enabled !== undefined) && enabled !== "true") {
      issues.push("Email sending is disabled (EMAIL_ENABLED must be true).");
    }
    if (brevo && (!get("SMTP_USER") || !get("SMTP_PASS"))) {
      issues.push("Add the Brevo SMTP login (SMTP_USER) and SMTP key (SMTP_PASS).");
    }
    if (issues.length) {
      this.deliveryIssue = issues.join(" ");
      return;
    }
    if (get("EMAIL_PROVIDER") || get("SMTP_HOST")) {
      const host = get("SMTP_HOST");
      const port = Number(get("SMTP_PORT"));
      const user = get("SMTP_USER");
      const pass = config.get<string>("SMTP_PASS");
      const address = get("EMAIL_FROM_ADDRESS");
      const replyTo = get("EMAIL_REPLY_TO");
      if (enabled !== "true" || get("EMAIL_PROVIDER") !== "brevo" ||
          !host || !Number.isInteger(port) || port < 1 || port > 65535 ||
          !user || !pass?.trim() || !address || !isEmail(address) ||
          (replyTo && !isEmail(replyTo))) return;

      this.from = { name: get("EMAIL_FROM_NAME") ?? "", address };
      this.replyTo = replyTo || undefined;
      this.transport = nodemailer.createTransport({
        host, port, auth: { user, pass },
        secure: get("SMTP_SECURE") === "true",
        requireTLS: get("SMTP_REQUIRE_TLS") !== "false",
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 30000,
      });
      return;
    }

    // Support existing deployments using a single SMTP URL.
    const url = config.get<string>("CRM_SMTP_URL")?.trim();
    const from = config.get<string>("CRM_SMTP_FROM")?.trim();
    if (!url || !from || !isEmail(from)) return;
    try {
      const smtp = new URL(url);
      if (!["smtp:", "smtps:"].includes(smtp.protocol) || !smtp.hostname) return;
      this.from = from;
      this.transport = nodemailer.createTransport({
        host: smtp.hostname,
        port: smtp.port ? Number(smtp.port) : smtp.protocol === "smtps:" ? 465 : 587,
        auth: smtp.username ? { user: decodeURIComponent(smtp.username), pass: decodeURIComponent(smtp.password) } : undefined,
        secure: smtp.protocol === "smtps:",
        requireTLS: smtp.protocol === "smtp:",
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 30000,
      });
    } catch {
      // An invalid or missing SMTP configuration disables delivery.
    }
  }

  get available() {
    return !!this.transport;
  }

  private checkedUntil = 0;
  private check?: Promise<string | undefined>;

  async deliveryProblem(): Promise<string | undefined> {
    if (!this.transport) return this.deliveryIssue ?? "Check the SMTP settings and sender address on the API and worker.";
    if (!this.check || Date.now() >= this.checkedUntil) {
      this.checkedUntil = Date.now() + 30000;
      this.check = this.transport.verify().then(() => undefined, (error: unknown) => {
        const failure = error as { response?: string; code?: string };
        if (failure.response?.includes("Unauthorized IP address")) {
          return "Brevo blocked the IP address of the CRM server. Ask your Brevo administrator to authorize the matching SMTP entry under Settings > Security > Authorized IPs.";
        }
        return failure.code === "EAUTH"
          ? "SMTP login failed. Check the SMTP login and key."
          : "The CRM could not connect to the SMTP server. Try again in 30 seconds.";
      });
    }
    return this.check;
  }

  async verifyConnection(): Promise<boolean> {
    if (!this.transport) return false;
    try {
      return await this.transport.verify();
    } catch {
      return false;
    }
  }

  async send(to: string, subject: string, text: string, html?: string) {
    if (!this.transport || !this.from) throw new ServiceUnavailableException("SMTP delivery is not configured.");
    const receipt = await this.transport.sendMail({ from: this.from, replyTo: this.replyTo, to, subject, text, html });
    if (!receipt.accepted?.length) throw new Error("SMTP did not accept the address.");
    return receipt.messageId;
  }

  onModuleDestroy() {
    this.transport?.close();
  }
}
