export type CrmAgent = "sales" | "inventory" | "payments";

export interface AgentResult {
  facts: Array<{ label: string; value: string }>;
  summary: string;
  source: "gemini" | "crm";
}

export interface AssistantMessage {
  role: "user" | "assistant";
  content: string;
}
