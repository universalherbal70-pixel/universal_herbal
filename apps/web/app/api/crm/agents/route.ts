import { currency } from "@herbal/shared";
import type { InsightsSummary } from "@herbal/types";
import type { AgentResult, CrmAgent } from "@/lib/crm-agents";
import { callApi, upstreamError } from "@/lib/server/api";

const count = new Intl.NumberFormat("en-IN");

async function generateSummary(agent: CrmAgent, facts: AgentResult["facts"]) {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return undefined;
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-3.5-flash-lite";

  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `Write a short CRM ${agent} review using only these aggregate metrics. Explain the main finding and suggest one review action. Do not invent data or claim work was performed. Return plain text in at most three sentences. Metrics: ${JSON.stringify(facts)}` }] }],
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    if (!response.ok) return undefined;
    const data = await response.json() as { candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> } }> };
    return data.candidates?.[0]?.content?.parts?.filter((part) => !part.thought).map((part) => part.text ?? "").join("").trim() || undefined;
  } catch {
    return undefined;
  }
}

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const agent = body && typeof body === "object" && "agent" in body ? body.agent : null;
  if (agent !== "sales" && agent !== "inventory" && agent !== "payments") {
    return Response.json({ message: "Choose a CRM agent." }, { status: 400 });
  }

  try {
    const upstream = await callApi(agent === "payments" ? "payments/summary" : "insights/summary");
    if (!upstream.ok) return upstream;

    let facts: AgentResult["facts"];
    let summary: string;
    if (agent === "payments") {
      const data = await upstream.json() as { outstanding: number; outstandingCount: number; overdue: number; collected: number };
      facts = [
        { label: "Outstanding", value: currency(data.outstanding) },
        { label: "Open payments", value: count.format(data.outstandingCount) },
        { label: "Overdue payments", value: count.format(data.overdue) },
        { label: "Collected", value: currency(data.collected) },
      ];
      summary = data.overdue > 0 ? "Start the payment review with overdue records." : "There are no payments marked overdue. Review open payments for upcoming due dates.";
    } else {
      const data = await upstream.json() as InsightsSummary;
      if (agent === "inventory") {
        facts = [{ label: "Products at or below reorder level", value: count.format(data.lowStock) }];
        summary = data.lowStock > 0 ? "Review the products at or below their reorder level in Inventory." : "There are no products at or below their reorder level.";
      } else {
        facts = [
          { label: "Revenue this month", value: currency(data.revenue) },
          { label: "Open orders", value: count.format(data.openOrders) },
          { label: "Open opportunities", value: count.format(data.pipelineCount) },
          { label: "Open pipeline value", value: currency(data.pipeline) },
        ];
        summary = data.openOrders > 0 ? "Review open orders for fulfilment and check the sales pipeline for follow-ups." : "There are no open orders. Review active opportunities in the sales pipeline.";
      }
    }

    const generated = await generateSummary(agent, facts);
    return Response.json({ facts, summary: generated ?? summary, source: generated ? "gemini" : "crm" } satisfies AgentResult,
      { headers: { "cache-control": "no-store" } });
  } catch (error) {
    return upstreamError(error);
  }
}
