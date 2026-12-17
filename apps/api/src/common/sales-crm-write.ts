import { SetMetadata } from "@nestjs/common";

export const SALES_CRM_WRITE = "salesCrmWrite";
export const SalesCrmWrite = () => SetMetadata(SALES_CRM_WRITE, true);
