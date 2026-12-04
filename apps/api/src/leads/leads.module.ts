import { Module } from "@nestjs/common";
import { UsersModule } from "../users/users.module";
import { InsightsModule } from "../insights/insights.module";
import { DealsController } from "./deals.controller";
import { ForecastService } from "./forecast.service";
import { LeadsController } from "./leads.controller";
import { LeadsService } from "./leads.service";

@Module({
  imports: [UsersModule, InsightsModule],
  controllers: [LeadsController, DealsController],
  providers: [LeadsService, ForecastService],
})
export class LeadsModule {}
