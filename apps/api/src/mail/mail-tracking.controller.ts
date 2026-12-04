import { Controller, Get, NotFoundException, Param, Res } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import type { Response } from "express";
import { CurrentUser } from "../common/current-user.decorator";
import { Public } from "../common/public.decorator";
import { MailTrackingService } from "./mail-tracking.service";

const pixel = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

@Controller("mail/tracking")
export class MailTrackingController {
  constructor(private readonly tracking: MailTrackingService) {}

  @Get()
  summary(@CurrentUser() user: SessionUser) {
    return this.tracking.summary(user.id);
  }

  @Public()
  @Get("event/:token/:event")
  async event(@Param("token") token: string, @Param("event") event: string, @Res() response: Response) {
    const destination = await this.tracking.capture(token, event);
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("Referrer-Policy", "no-referrer");
    response.setHeader("X-Content-Type-Options", "nosniff");
    if (event === "open") {
      response.type("gif").send(pixel);
      return;
    }
    if (!destination) throw new NotFoundException("Email link not found.");
    response.redirect(302, destination);
  }
}
