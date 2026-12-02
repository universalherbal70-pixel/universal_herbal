import { Module } from "@nestjs/common";
import { UsersModule } from "../users/users.module";
import { LeadsController } from "./leads.controller";
import { LeadsService } from "./leads.service";

@Module({
  imports: [UsersModule],
  controllers: [LeadsController],
  providers: [LeadsService],
})
export class LeadsModule {}
