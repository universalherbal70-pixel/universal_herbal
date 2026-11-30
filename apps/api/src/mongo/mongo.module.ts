import { Global, Module } from "@nestjs/common";
import { LoginLogService } from "./login-log.service";
import { MongoService } from "./mongo.service";

@Global()
@Module({
  providers: [MongoService, LoginLogService],
  exports: [MongoService, LoginLogService],
})
export class MongoModule {}
