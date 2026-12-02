import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { UsersService } from "../users/users.service";
import { AdjustStockDto, RestockDto, SetStockDto } from "./dto/inventory.dto";
import { InventoryService, type MovementQuery } from "./inventory.service";

@Controller("inventory")
export class InventoryController {
  constructor(private readonly inventory: InventoryService, private readonly users: UsersService) {}

  @Get()
  overview() {
    return this.inventory.overview();
  }

  @Get("movements")
  movements(@Query() query: MovementQuery) {
    return this.inventory.movements(query);
  }

  @Post("restock")
  async restock(@Body() dto: RestockDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.restock(dto, user.name);
  }

  @Post("adjust")
  async adjust(@Body() dto: AdjustStockDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.adjust(dto, user.name);
  }

  @Patch(":id/stock")
  async setStock(@Param("id") id: string, @Body() dto: SetStockDto, @CurrentUser() user: SessionUser) {
    await this.users.requireAdmin(user.id);
    return this.inventory.setStock(id, dto, user.name);
  }
}
