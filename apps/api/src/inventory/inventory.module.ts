import { Module } from "@nestjs/common";
import { UsersModule } from "../users/users.module";
import { ProductReturnsController } from "./product-returns.controller";
import { PurchasingRecordsController } from "./purchasing-records.controller";
import { QualityRecordsController } from "./quality-records.controller";
import { BatchLotsController } from "./batch-lots.controller";
import { InventoryController } from "./inventory.controller";
import { InventoryService } from "./inventory.service";
import { PurchaseOrdersService } from "./purchase-orders.service";
import { InvoicesService } from "./invoices.service";

@Module({
  imports: [UsersModule],
  controllers: [InventoryController, ProductReturnsController, PurchasingRecordsController, QualityRecordsController, BatchLotsController],
  providers: [InventoryService, PurchaseOrdersService, InvoicesService],
})
export class InventoryModule {}
