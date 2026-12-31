import type {
  CustomerContactDetails,
  CustomerStatus,
  CustomerType,
  LeadDetails,
  LeadSource,
  LeadStage,
  OrderStatus,
  PaymentMethod,
} from "@herbal/types";

export type { WorkspaceSettings } from "@herbal/types";

export interface AddCustomerInput {
  linkCompanyId?: string;
  name: string;
  company?: string;
  website?: string;
  contactDetails?: CustomerContactDetails;
  ownerId?: string;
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
  email?: string;
  phone?: string;
  stage: LeadStage;
  source: LeadSource;
  value: number;
  probability: number | null;
  expectedCloseAt?: string;
  city?: string;
  ownerId?: string;
  details?: LeadDetails;
  tags?: string[];
  notes?: string;
}

export interface AddOrderInput {
  quoteId?: string;
  name?: string;
  companyId?: string;
  customerId: string;
  items: Array<{ productId: string; quantity: number }>;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  discount: number;
  note?: string;
}

export type OrderDraft = Pick<AddOrderInput, "customerId" | "items" | "status" | "paymentMethod"> & {
  discount: string;
  note: string;
};
