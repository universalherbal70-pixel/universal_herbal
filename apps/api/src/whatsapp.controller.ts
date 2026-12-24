import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { Controller, ForbiddenException, Get, HttpCode, Post, Query, Req, ServiceUnavailableException, type RawBodyRequest } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { Request } from "express";
import { Public } from "./common/public.decorator";
import { QueueService } from "./queue/queue.service";

interface Change {
  field: string;
  value: {
    metadata?: { display_phone_number: string; phone_number_id: string };
    messages?: { id: string; type: string; from: string; text?: { body: string } }[];
  };
}

@Public()
@Controller("whatsapp/webhook")
export class WhatsAppController {
  constructor(private readonly config: ConfigService, private readonly queue: QueueService) {}

  @Get()
  verify(@Query() query: Record<string, string>) {
    const token = this.config.get<string>("WHATSAPP_VERIFY_TOKEN");
    if (!token || query["hub.mode"] !== "subscribe" || query["hub.verify_token"] !== token ||
        typeof query["hub.challenge"] !== "string") throw new ForbiddenException();
    return query["hub.challenge"];
  }

  @Post()
  @HttpCode(200)
  async receive(@Req() req: RawBodyRequest<Request>) {
    const secret = this.config.get<string>("WHATSAPP_APP_SECRET");
    const signature = req.get("x-hub-signature-256") ?? "";
    if (!secret || !req.rawBody || !/^sha256=[a-f0-9]{64}$/.test(signature)) throw new ForbiddenException();
    const expected = createHmac("sha256", secret).update(req.rawBody).digest();
    if (!timingSafeEqual(expected, Buffer.from(signature.slice(7), "hex"))) throw new ForbiddenException();

    const phoneId = this.config.get<string>("WHATSAPP_PHONE_NUMBER_ID");
    if (!phoneId || !/^\d+$/.test(phoneId)) throw new ServiceUnavailableException();
    const body = req.body as { object: string; entry?: { changes: Change[] }[] };
    if (body.object !== "whatsapp_business_account") return "OK";
    for (const entry of body.entry ?? []) {
      for (const { field, value } of entry.changes ?? []) {
        const meta = value?.metadata;
        if (field !== "messages" || meta?.phone_number_id !== phoneId ||
            meta.display_phone_number?.replace(/\D/g, "") !== "917575897170") continue;
        for (const msg of value.messages ?? []) {
          if (msg.type !== "text" || !msg.id || !/^\d{7,15}$/.test(msg.from) ||
              !/^(hi|hello|hey)[\s!?.]*$/i.test(msg.text?.body?.trim() ?? "")) continue;
          await this.queue.enqueueGreeting(createHash("sha256").update(msg.id).digest("hex"),
            { phoneId, to: msg.from });
        }
      }
    }
    return "OK";
  }
}

export async function sendGreeting(data: { phoneId: string; to: string }, config: ConfigService) {
  const token = config.get<string>("WHATSAPP_ACCESS_TOKEN");
  const version = config.get<string>("WHATSAPP_GRAPH_VERSION") || "v23.0";
  if (!token || !/^v\d+\.\d+$/.test(version) || data.phoneId !== config.get("WHATSAPP_PHONE_NUMBER_ID"))
    throw new Error("Check WhatsApp worker configuration");
  const response = await fetch("https://graph.facebook.com/" + version + "/" + data.phoneId + "/messages", {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    signal: AbortSignal.timeout(10000),
    body: JSON.stringify({
      messaging_product: "whatsapp", to: data.to, type: "text",
      text: { body: config.get<string>("WHATSAPP_GREETING") || "Hi! Welcome to Universal Herbal. How can we help you today?" },
    }),
  });
  if (!response.ok) throw new Error("WhatsApp greeting failed with HTTP " + response.status);
}
