import { Body, Controller, Get, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { AdjustStockDto, RestockDto } from "./dto/inventory.dto";
import { InventoryService, type MovementQuery } from "./inventory.service";

@Controller("inventory")
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get()
  overview() {
    return this.inventory.overview();
  }

  @Get("movements")
  movements(@Query() query: MovementQuery) {
    return this.inventory.movements(query);
  }

  @Post("restock")
  restock(@Body() dto: RestockDto, @CurrentUser() user: SessionUser) {
    return this.inventory.restock(dto, user.name);
  }

  @Post("adjust")
  adjust(@Body() dto: AdjustStockDto, @CurrentUser() user: SessionUser) {
    return this.inventory.adjust(dto, user.name);
  }
}
