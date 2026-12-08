export type CrmAgent = "sales" | "inventory" | "payments";
export type AssistantMode = "general" | "crm";

export interface AgentResult {
  facts: Array<{ label: string; value: string }>;
  summary: string;
  source: "gemini" | "crm";
}

export interface AssistantMessage {
  role: "user" | "assistant";
  content: string;
}
