import { Injectable, OnModuleDestroy, ServiceUnavailableException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { isEmail } from "class-validator";
import nodemailer, { type Transporter } from "nodemailer";

@Injectable()
export class MailTransport implements OnModuleDestroy {
  private readonly transport?: Transporter;
  private readonly from?: string;

  constructor(config: ConfigService) {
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
    const receipt = await this.transport.sendMail({ from: this.from, to, subject, text, html });
    if (!receipt.accepted?.length) throw new Error("SMTP did not accept the address.");
    return receipt.messageId;
  }

  onModuleDestroy() {
    this.transport?.close();
  }
}
