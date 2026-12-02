import type {
  CustomerStatus,
  CustomerType,
  LeadSource,
  LeadStage,
  OrderStatus,
  PaymentMethod,
} from "@herbal/types";

export type { WorkspaceSettings } from "@herbal/types";

export interface AddCustomerInput {
  name: string;
  company?: string;
  email: string;
  phone: string;
  type: CustomerType;
  status: CustomerStatus;
  city: string;
  state: string;
  tags?: string[];
  notes?: string;
  line1?: string;
  postalCode?: string;
  country?: string;
}

export interface AddLeadInput {
  name: string;
  company?: string;
  email: string;
  phone: string;
  stage: LeadStage;
  source: LeadSource;
  value: number;
  probability: number;
  city: string;
  tags?: string[];
  notes?: string;
}

export interface AddOrderInput {
  customerId: string;
  items: Array<{ productId: string; quantity: number }>;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  discount: number;
  note?: string;
}
