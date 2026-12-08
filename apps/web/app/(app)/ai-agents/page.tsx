"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowRight, BarChart3, Boxes, Loader2, Play, Wallet } from "lucide-react";
import { AssistantChat } from "@/components/agents/assistant-chat";
import { PageHeader } from "@/components/ui/page-header";
import { runCrmAgent } from "@/lib/api";
import type { AgentResult, AssistantMode, CrmAgent } from "@/lib/crm-agents";
import { cn } from "@/lib/utils";

const agents = {
  sales: {
    name: "Sales",
    description: "Review revenue, open orders, and the sales pipeline.",
    icon: BarChart3,
    href: "/reports",
    linkText: "Open reports",
  },
  inventory: {
    name: "Inventory",
    description: "Find products that have reached their reorder level.",
    icon: Boxes,
    href: "/inventory?stock=attention",
    linkText: "Review low stock",
  },
  payments: {
    name: "Payments",
    description: "Review collections and outstanding or overdue payments.",
    icon: Wallet,
    href: "/finance/order-payments",
    linkText: "Open payments",
  },
} as const;

const agentIds: CrmAgent[] = ["sales", "inventory", "payments"];
const chatModes = [
  { id: "general", label: "General questions" },
  { id: "crm", label: "CRM questions" },
] as const;

export default function AiAgentsPage() {
  const [mode, setMode] = useState<AssistantMode>("general");
  const [selected, setSelected] = useState<CrmAgent>("sales");
  const [running, setRunning] = useState<CrmAgent | null>(null);
  const [results, setResults] = useState<Partial<Record<CrmAgent, AgentResult>>>({});
  const [failure, setFailure] = useState<{ agent: CrmAgent; message: string } | null>(null);
  const agent = agents[selected];
  const result = results[selected];

  async function run() {
    if (running) return;
    const id = selected;
    setRunning(id);
    setFailure(null);
    try {
      const report = await runCrmAgent(id);
      setResults((current) => ({ ...current, [id]: report }));
    } catch (error) {
      setFailure({ agent: id, message: error instanceof Error ? error.message : "The agent could not run." });
    } finally {
      setRunning(null);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader eyebrow="Insight" title="AI Agents" description="Ask general questions or review your CRM data." />
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)]">
        <div className="min-w-0 space-y-3">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Question type">
            {chatModes.map(({ id, label }) => (
              <button key={id} type="button" aria-pressed={mode === id}
                className={mode === id ? "btn-primary" : "btn-secondary"} onClick={() => setMode(id)}>
                {label}
              </button>
            ))}
          </div>
          <AssistantChat key={mode} mode={mode} />
        </div>
        <aside aria-label="Agent reviews" className="min-w-0 space-y-3">
          <ul aria-label="CRM agents" className="card space-y-1.5 p-2.5">
            {agentIds.map((id) => {
              const item = agents[id];
              return (
                <li key={id}>
                  <button
                    type="button"
                    aria-pressed={id === selected}
                    onClick={() => setSelected(id)}
                    className={cn(
                      "flex w-full items-start gap-3 rounded-xl border px-3 py-3 text-left transition-colors",
                      id === selected ? "border-emerald/25 bg-mint/50" : "border-transparent hover:bg-paper",
                    )}
                  >
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-forest text-cream">
                      <item.icon className="size-4" aria-hidden="true" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-sm font-bold text-ink">{item.name}</span>
                      <span className="mt-0.5 block text-xs leading-relaxed text-muted">{item.description}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <section className="card min-w-0 overflow-hidden" aria-labelledby="agent-review">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-line/75 px-5 py-4 sm:px-6">
              <h2 id="agent-review" className="section-title">{agent.name} review</h2>
              <button type="button" className="btn-primary" disabled={running !== null} onClick={() => void run()}>
                {running === selected ? <Loader2 className="size-4 animate-spin" /> : <Play className="size-3.5" />}
                {running === selected ? "Running review" : "Run review"}
              </button>
            </header>

            <div className="space-y-4 px-5 py-5 sm:px-6" aria-live="polite" aria-busy={running === selected}>
              {failure?.agent === selected ? <p role="alert" className="text-sm text-clay">{failure.message}</p> : null}
              {result ? (
                <>
                  <dl className="grid grid-cols-2 gap-2.5">
                    {result.facts.map((fact) => (
                      <div key={fact.label} className="rounded-xl border border-line/70 bg-paper/50 px-3.5 py-3">
                        <dt className="text-xs text-muted">{fact.label}</dt>
                        <dd className="mt-1 text-lg font-bold text-ink tabular-nums">{fact.value}</dd>
                      </div>
                    ))}
                  </dl>
                  <div>
                    <h3 className="text-xs font-bold text-forest">{result.source === "gemini" ? "AI summary" : "CRM summary"}</h3>
                    <p className="mt-1 whitespace-pre-line break-words text-sm leading-relaxed text-ink-soft">{result.summary}</p>
                  </div>
                </>
              ) : failure?.agent !== selected ? (
                <p className="text-sm text-muted">{running === selected ? "Reading the latest CRM figures." : "Run the review to see the latest figures."}</p>
              ) : null}
              <Link href={agent.href} className="inline-flex items-center gap-1.5 text-sm font-semibold text-forest hover:underline">
                {agent.linkText} <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </section>
        </aside>
      </div>
    </div>
  );
}
