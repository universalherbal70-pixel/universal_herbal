import { chemicalProductForms, legacyProductForms, productReturnStockStatuses, productReturnCreditStatuses, qualityRecordStatuses, supportChannels } from "@herbal/types";
import { PrismaService } from "./prisma/prisma.service";
import { Controller, Get } from "@nestjs/common";
import { Public } from "./common/public.decorator";

@Controller()
export class AppController {
  constructor(private readonly prisma: PrismaService) {}

  @Get("workspace-options")
  async options() {
    const rows = await this.prisma.workspaceOption.findMany({
      orderBy: [{ group: "asc" }, { position: "asc" }, { value: "asc" }],
    });
    const groups: Record<string, { value: string; label: string }[]> = Object.create(null);
    for (const { group, value, label } of rows) {
      (groups[group] ??= []).push({ value, label });
    }
    const choices = (values: readonly string[]) => values.map(value => ({ value, label: value }));
    // Schema-only installations have no migration-seeded consent actions.
    groups.consent ??= [
      { value: "Suppressed", label: "Suppress" },
      { value: "Granted", label: "Record opt-in" },
    ];
    groups.supportChannels = choices(supportChannels);
    groups.chemicalForms = choices(chemicalProductForms);
    groups.legacyForms = choices(legacyProductForms);
    for (const [kind, values] of Object.entries(qualityRecordStatuses)) groups["quality-" + kind] = choices(values);
    for (const [kind, values] of Object.entries(productReturnStockStatuses)) groups["returnStock-" + kind] = choices(values);
    for (const [kind, values] of Object.entries(productReturnCreditStatuses)) groups["returnCredit-" + kind] = choices(values);
    const warehouses = await this.prisma.warehouseDirectorySetting.findMany({
      where: { scope: "warehouse", archived: false },
      orderBy: { label: "asc" },
    });
    groups.warehouse = warehouses.map(({ name, label }) => ({ value: name, label }));
    return groups;
  }

  @Public()
  @Get("health")
  health() {
    return {
      status: "ok",
      service: "universal-herbal-api",
      time: new Date().toISOString(),
    };
  }
}
