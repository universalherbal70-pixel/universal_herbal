import { z } from "zod";
import { chemicalProductCategories, chemicalProductForms, customerTypes, legacyProductCategories, legacyProductForms } from "@herbal/types";

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  remember: z.boolean().optional(),
});

export const signupSchema = loginSchema.extend({
  name: z.string().trim().min(2, "Enter your full name").max(80, "Name is too long"),
  password: z
    .string()
    .min(6, "Password must be at least 6 characters")
    .max(72, "Password must be at most 72 characters"),
});

export const customerSchema = z.object({
  name: z.string().min(2, "Name is required"),
  company: z.string().optional(),
  website: z.string().url("Enter a valid website URL").regex(/^https?:\/\//i, "Use an http or https URL").or(z.literal("")).optional(),
  email: z.string().email("Enter a valid email"),
  phone: z
    .string()
    .min(8, "Enter a valid phone number")
    .regex(/^[+\d][\d\s-]+$/, "Only digits, spaces and + are allowed"),
  type: z.enum(customerTypes),
  status: z.enum(["active", "vip", "at-risk", "new", "inactive"]).default("new"),
  city: z.string().min(2, "City is required"),
  state: z.string().min(2, "State is required"),
  tags: z.array(z.string()).default([]),
  notes: z.string().max(600).optional(),
});

export const leadSchema = z.object({
  name: z.string().min(2, "Name is required"),
  company: z.string().optional(),
  email: z.string().email("Enter a valid email").or(z.literal("")),
  phone: z.string().min(8, "Enter a valid phone number").or(z.literal("")),
  stage: z
    .enum(["new", "contacted", "qualified", "proposal", "negotiation", "won", "lost"])
    .default("new"),
  source: z.enum([
    "unknown",
    "website",
    "referral",
    "instagram",
    "expo",
    "whatsapp",
    "cold-call",
    "marketplace",
  ]),
  value: z.coerce.number().min(0, "Value cannot be negative"),
  probability: z.coerce.number().min(0).max(100).nullable().default(20),
  city: z.string().min(2, "Enter a valid city").or(z.literal("")),
  tags: z.array(z.string()).default([]),
  notes: z.string().max(600).optional(),
});

export const productSchema = z.object({
  name: z.string().min(2, "Product name is required"),
  botanicalName: z.string().min(2, "Enter an identification name").optional(),
  chemicalName: z.string().trim().min(2, "Enter the chemical name").max(180).optional(),
  casNumber: z.string().regex(/^\d{2,7}-\d{2}-\d$/, "Enter a CAS number such as 7647-14-5").nullable().optional(),
  grade: z.string().max(100).nullable().optional(),
  lotNumber: z.string().max(100).nullable().optional(),
  sdsUrl: z.string().url().regex(/^https?:\/\//i, "Enter an HTTP or HTTPS SDS link").nullable().optional(),
  brand: z.string().trim().max(180).nullable().optional(),
  principal: z.string().trim().max(180).nullable().optional(),
  inciName: z.string().trim().max(180).nullable().optional(),
  packaging: z.string().trim().max(180).nullable().optional(),
  sku: z.string().min(3, "SKU is required"),
  category: z.enum([...chemicalProductCategories.map(({ id }) => id), ...legacyProductCategories]),
  form: z.enum([...chemicalProductForms, ...legacyProductForms]),
  price: z.coerce.number().min(0, "Price cannot be negative"),
  cost: z.coerce.number().min(0),
  stock: z.coerce.number().int().min(0),
  reorderLevel: z.coerce.number().int().min(0),
  warehouse: z.string().min(1),
  unit: z.string().min(1, "Add a unit, e.g. 100 g or 250 mL"),
  description: z.string().min(10, "Add a short description"),
  benefits: z.array(z.string()).default([]),
});

export const orderItemSchema = z.object({
  productId: z.string().min(1),
  quantity: z.coerce.number().int().positive(),
});

export const orderSchema = z.object({
  customerId: z.string().min(1, "Select a customer"),
  items: z.array(orderItemSchema).min(1, "Add at least one product"),
  status: z
    .enum(["pending", "confirmed", "packed", "shipped", "delivered", "cancelled"])
    .default("pending"),
  paymentMethod: z.enum(["upi", "card", "bank-transfer", "cash", "cod"]),
  discount: z.coerce.number().min(0).default(0),
  note: z.string().max(600).optional(),
});

export const restockSchema = z.object({
  productId: z.string().min(1),
  quantity: z.coerce.number().int().positive("Quantity must be at least 1"),
  warehouse: z.string().min(1),
  reference: z.string().min(2, "Add a reference"),
});

export const settingsSchema = z.object({
  name: z.string().min(2),
  email: z.string().email(),
  phone: z.string().min(8),
  businessName: z.string().min(2),
  gstin: z.string().optional(),
  address: z.string().min(5),
  currency: z.string().default("INR"),
  lowStockAlerts: z.boolean().default(true),
  weeklyDigest: z.boolean().default(true),
  orderNotifications: z.boolean().default(true),
});
