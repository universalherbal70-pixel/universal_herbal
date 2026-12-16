import { MarketingController } from "./marketing.controller";
import { MarketingRuntime } from "./marketing-runtime";
import { MailTransport } from "../mail/mail-transport";
import { Controller, Get, Module } from "@nestjs/common";
import type { CampaignOverviewData } from "@herbal/types";
import { PrismaService } from "../prisma/prisma.service";

type CampaignRecord = Pick<CampaignOverviewData["rows"][number], "id" | "name" | "channel" | "status" | "reach">
  & { leads: number; pipeline: number; spend30d: number; roas: number | null };

const numbers = new Intl.NumberFormat("en-US");
const money = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 2,
});

@Controller("campaigns")
class CampaignsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(): Promise<CampaignOverviewData> {
    const campaigns = await this.prisma.$queryRaw<CampaignRecord[]>`
      SELECT id, name, channel, status, reach, leads, pipeline, spend30d, roas
      FROM campaigns
      ORDER BY CASE status WHEN 'Active' THEN 0 WHEN 'Scheduled' THEN 1 ELSE 2 END, name, id
    `;
    const reported = campaigns.filter(({ status }) => status !== "Scheduled");
    return {
      total: campaigns.length,
      metrics: {
        active: numbers.format(campaigns.filter(({ status }) => status === "Active").length),
        spend: money.format(campaigns.reduce((total, row) => total + row.spend30d, 0)),
        leads: numbers.format(reported.reduce((total, row) => total + row.leads, 0)),
        pipeline: money.format(reported.reduce((total, row) => total + row.pipeline, 0)),
      },
      rows: campaigns.map(({ id, name, channel, status, reach, leads, pipeline, roas }) => ({
        id, name, channel, status, reach,
        leads: numbers.format(leads) + (status === "Scheduled" ? " RSVPs" : ""),
        pipeline: money.format(pipeline) + (status === "Scheduled" ? " projected" : ""),
        roas: roas === null ? "—" : `${roas}×`,
      })),
    };
  }
}

@Module({ controllers: [CampaignsController, MarketingController], providers: [MarketingRuntime, MailTransport] })
export class CampaignsModule {}
