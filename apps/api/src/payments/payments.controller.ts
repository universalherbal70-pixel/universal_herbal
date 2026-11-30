import { Body, Controller, Get, Param, Patch, Post, Query } from "@nestjs/common";
import type { SessionUser } from "@herbal/types";
import { CurrentUser } from "../common/current-user.decorator";
import { RecordPaymentDto } from "./dto/payment.dto";
import { PaymentsService, type PaymentQuery } from "./payments.service";

@Controller("payments")
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Get()
  findAll(@Query() query: PaymentQuery) {
    return this.payments.findAll(query);
  }

  @Get("summary")
  summary() {
    return this.payments.summary();
  }

  @Get("order/:orderId")
  findByOrder(@Param("orderId") orderId: string) {
    return this.payments.findByOrder(orderId);
  }

  @Get(":id")
  findOne(@Param("id") id: string) {
    return this.payments.findOne(id);
  }

  @Patch(":id/pay")
  markPaid(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.payments.markPaid(id, user.name);
  }

  @Post(":id/record")
  record(
    @Param("id") id: string,
    @Body() dto: RecordPaymentDto,
    @CurrentUser() user: SessionUser,
  ) {
    return this.payments.record(id, dto, user.name);
  }

  @Patch(":id/refund")
  refund(@Param("id") id: string, @CurrentUser() user: SessionUser) {
    return this.payments.refund(id, user.name);
  }
}
