import type { DocumentCategory, DocumentRecordKind } from "@herbal/types";

export const documentCategories: Record<DocumentCategory, string> = {
  proposal: "Proposals & Quotes",
  contract: "Contracts & Agreements",
  marketing: "Product & Marketing",
  billing: "Billing",
  onboarding: "Customer & Onboarding",
};

export const recordKinds: Record<DocumentRecordKind, string> = {
  lead: "Lead",
  deal: "Deal",
  company: "Company",
  contact: "Contact",
};

export const documentRecordHref = (kind: DocumentRecordKind, id: string) =>
  `${{ lead: "/leads", deal: "/deals", company: "/accounts", contact: "/customers" }[kind]}/${encodeURIComponent(id)}`;

export const documentDrafts: Record<DocumentCategory, { label: string; heading: string; fields: [string, string, string] }> = {
  proposal: { label: "Proposal", heading: "Proposal", fields: ["Objectives and scope", "Deliverables and pricing", "Timeline and next steps"] },
  contract: { label: "Contract", heading: "Contract draft", fields: ["Parties and purpose", "Agreed terms", "Effective dates and signatures"] },
  marketing: { label: "Product", heading: "Product overview", fields: ["Product description", "Specifications and benefits", "Availability and ordering"] },
  billing: { label: "Billing", heading: "Billing summary", fields: ["Billing reference and line items", "Amounts, taxes, and total", "Payment terms and instructions"] },
  onboarding: { label: "Onboarding", heading: "Customer onboarding", fields: ["Welcome and goals", "Setup checklist", "Contacts and next steps"] },
};
