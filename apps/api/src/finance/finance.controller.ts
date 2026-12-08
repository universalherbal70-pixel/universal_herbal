import { Body, Controller, ForbiddenException, Get, Param, Patch, Post } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { CreateFinanceDraftDto, FinanceDraftDto, RecordFinanceCreditDto, RecordFinancePaymentDto, RecordFinanceReceiptDto } from "./finance.dto";
import { FinanceService } from "./finance.service";

function requireAdmin(user: SessionUser) {
  if (user.role !== "admin") throw new ForbiddenException("Administrator access is required.");
}

@Controller("finance")
export class FinanceController {
  constructor(private readonly finance: FinanceService) {}

  @Get()
  overview(@CurrentUser() user: SessionUser) {
    return this.finance.overview(user.role === "admin");
  }

  @Post("purchase-orders/:id/approve")
  approve(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.approvePurchaseOrder(id, user);
  }

  @Post("purchase-orders/:id/receipt")
  receive(@Param("id") id: string, @Body() input: RecordFinanceReceiptDto, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.receive(id, input);
  }

  @Post("documents")
  create(@Body() input: CreateFinanceDraftDto, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.create(input, user);
  }

  @Patch("documents/:id")
  edit(@Param("id") id: string, @Body() input: FinanceDraftDto, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.edit(id, input, user);
  }

  @Post("documents/:id/finalize")
  finalize(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.finalize(id, user);
  }

  @Post("documents/:id/credit-notes")
  credit(@Param("id") id: string, @Body() input: RecordFinanceCreditDto, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.credit(id, input, user);
  }

  @Post("documents/:id/payments")
  record(@Param("id") id: string, @Body() input: RecordFinancePaymentDto, @CurrentUser() user: SessionUser) {
    requireAdmin(user);
    return this.finance.record(id, input, user);
  }
}
