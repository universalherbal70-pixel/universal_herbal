import type { Customer, Product, QuoteDraft, SampleRequest } from "@herbal/types";

export function sampleQuotation(sample: SampleRequest, customer: Customer, product: Product): Omit<QuoteDraft, "createdAt"> {
  if (sample.trialStatus !== "Delivered" || customer.id !== sample.customerId || product.id !== sample.productId) {
    throw new Error("Select the customer and product from a delivered sample.");
  }
  if (product.status === "archived") throw new Error("The sample product is archived.");
  const reference = "SMP-" + String(sample.number).padStart(4, "0");
  const today = Date.now();
  const date = (days: number) => new Date(today + 330 * 60000 + days * 86400000).toISOString().slice(0, 10);
  return {
    id: crypto.randomUUID(), number: "Q-" + reference,
    title: (reference + " / " + product.name).slice(0, 140),
    customerId: customer.id, customer: customer.company?.trim() || customer.name,
    contact: (sample.contactPerson || customer.name).slice(0, 140),
    issuedOn: date(0), validUntil: date(30), currency: "INR", showBrand: true,
    lines: [{
      id: crypto.randomUUID(), productId: product.id, product: product.name,
      quantity: "1", unitPrice: String(product.price), discount: "0", tax: "0",
    }],
    notes: `Delivered sample: ${reference} (${sample.quantity}).\nPrice per ${product.unit}.`,
  };
}
