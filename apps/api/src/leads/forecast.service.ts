import { BadRequestException, Injectable } from "@nestjs/common";
import { leadStages, type DealForecast, type Lead } from "@herbal/types";
import { mapLead } from "../common/mappers";
import { InsightsService } from "../insights/insights.service";
import { PrismaService } from "../prisma/prisma.service";
import type { ForecastQueryDto } from "./dto/forecast-target.dto";

const businessOffsetMs = 330 * 60 * 1000;

export function summarizeForecast(deals: Lead[], target?: number): DealForecast {
  const rows: DealForecast["rows"] = [];
  let closedWon = 0;
  let openValue = 0;
  let weightedOpen = 0;
  let undatedWins = 0;

  for (const deal of deals) {
    if (deal.stage === "lost") continue;
    if (deal.stage === "won") {
      if (!deal.actualCloseAt) {
        undatedWins++;
        continue;
      }
      closedWon += deal.value;
      const closeDay = new Date(Date.parse(deal.actualCloseAt) + businessOffsetMs).toISOString().slice(0, 10);
      rows.push({ deal, closeDay, probability: 100, weighted: deal.value });
      continue;
    }

    openValue += deal.value;
    const stageProbability = leadStages.find(({ id }) => id === deal.stage)?.probability;
    const probability = deal.probability ?? stageProbability;
    const weighted = probability === undefined ? undefined : deal.value * probability / 100;
    weightedOpen += weighted ?? 0;
    rows.push({ deal, probability, weighted, usesStageProbability: deal.probability == null && stageProbability !== undefined });
  }

  const projected = closedWon + weightedOpen;
  return {
    rows, target, closedWon, openValue, weightedOpen, projected, undatedWins,
    remaining: target === undefined ? undefined : Math.max(target - projected, 0),
  };
}

@Injectable()
export class ForecastService {
  constructor(private readonly prisma: PrismaService, private readonly insights: InsightsService) {}

  async get({ period, periodStart, ownerId = "", search }: ForecastQueryDto): Promise<DealForecast> {
    const start = new Date(`${periodStart}-01T00:00:00Z`);
    if (start.getUTCFullYear() < 1 || (period === "quarter" && start.getUTCMonth() % 3 !== 0)) {
      throw new BadRequestException("Choose a valid forecast period.");
    }
    const end = new Date(start);
    end.setUTCMonth(start.getUTCMonth() + (period === "month" ? 1 : 3));
    const actualCloseAt = {
      gte: new Date(start.getTime() - businessOffsetMs),
      lt: new Date(end.getTime() - businessOffsetMs),
    };
    const [records, target] = await Promise.all([
      this.prisma.deal.findMany({
        where: {
          ownerId: ownerId || undefined,
          OR: [
            { stage: "won", OR: [{ actualCloseAt }, { actualCloseAt: null }] },
            { stage: { notIn: ["won", "lost"] }, expectedCloseAt: { gte: start, lt: end } },
          ],
        },
        include: { owner: { select: { name: true } } },
        orderBy: [{ expectedCloseAt: "asc" }, { id: "asc" }],
      }),
      this.target(period, periodStart, ownerId),
    ]);
    const term = search?.trim().toLowerCase();
    const deals = records.map(mapLead).filter((deal: Lead) => !term ||
      [deal.name, deal.company, deal.details?.deal?.contactName].some((text) => text?.toLowerCase().includes(term)));
    return summarizeForecast(deals, target);
  }

  private async target(period: ForecastQueryDto["period"], periodStart: string, ownerId: string): Promise<number | undefined> {
    if (period === "month" && !ownerId) {
      const { monthlyTargets } = await this.insights.metrics();
      return new Map(monthlyTargets.map(({ month, target }) => [month, target])).get(periodStart);
    }
    const target = await this.prisma.salesForecastTarget.findUnique({
      where: { period_periodStart_ownerId: { period, periodStart, ownerId } },
      select: { amount: true },
    });
    return target?.amount;
  }
}
