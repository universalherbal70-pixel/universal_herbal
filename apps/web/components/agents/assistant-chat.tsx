"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Loader2, Plus, Send, Sparkles } from "lucide-react";
import { askCrmAssistant } from "@/lib/api";
import type { AssistantMessage, AssistantMode } from "@/lib/crm-agents";
import { cn } from "@/lib/utils";

const suggestions = [
  "Show low stock products",
  "Show the lead pipeline",
  "Show customers by city",
];

const generalSuggestions = [
  "Explain how GST works",
  "Draft a professional follow-up email",
  "Explain the difference between margin and markup",
];

function getFollowUps(question: string) {
  const orderNumber = question.match(/\bUH-\d{4}-\d{3,}\b/i)?.[0]?.toUpperCase();
  const related = orderNumber
    ? [`What is the payment status for order ${orderNumber}?`, `When is order ${orderNumber} expected?`]
    : /\b(stock|inventory|warehouse)\b/i.test(question)
      ? ["How many orders are pending?", "Show pending payments"]
      : ["Show pending payments", "Show a CRM summary"];
  const normalized = question.trim().toLowerCase();
  return [...new Set([...related, ...suggestions])]
    .filter((prompt) => prompt.toLowerCase() !== normalized)
    .slice(0, 3);
}

function PromptButtons({ prompts, onSelect }: { prompts: string[]; onSelect: (prompt: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {prompts.map((prompt) => (
        <button type="button" key={prompt} onClick={() => onSelect(prompt)}
          className="flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-left text-xs font-semibold text-forest hover:bg-mint/40">
          {prompt} <ArrowUpRight aria-hidden="true" className="size-3 shrink-0" />
        </button>
      ))}
    </div>
  );
}

export function AssistantChat({ mode }: { mode: AssistantMode }) {
  const [messages, setMessages] = useState<AssistantMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [source, setSource] = useState<"gemini" | "rules" | null>(null);
  const thread = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLTextAreaElement>(null);
  const lastQuestion = messages.at(-2);
  const followUps = mode === "crm" && !busy && !error && messages.at(-1)?.role === "assistant" && lastQuestion?.role === "user"
    ? getFollowUps(lastQuestion.content)
    : [];

  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [messages, busy, error]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || busy) return;

    setBusy(true);
    setError("");
    setQuestion("");
    setMessages([...messages, { role: "user", content: message }]);
    try {
      const answer = await askCrmAssistant(message, messages.slice(-8), mode);
      setMessages((current) => [...current, { role: "assistant", content: answer.reply }]);
      setSource(answer.source);
    } catch (error) {
      setMessages(messages);
      setQuestion(message);
      setError(error instanceof Error ? error.message : "The assistant could not answer.");
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setMessages([]);
    setQuestion("");
    setError("");
    setSource(null);
    composer.current?.focus();
  };

  return (
    <section aria-labelledby="crm-assistant" className="card flex min-w-0 flex-col overflow-hidden">
      <header className="flex items-center justify-between gap-3 border-b border-line/70 bg-forest px-4 py-3.5 text-cream sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10">
            <Sparkles className="size-5" aria-hidden="true" />
          </span>
          <div>
            <h2 id="crm-assistant" className="text-sm font-bold">AI Assistant</h2>
            {source ? <p className="mt-0.5 text-xs text-cream/75">{source === "gemini" ? "Gemini answer" : "CRM data lookup"}</p> : null}
          </div>
        </div>
        <button type="button" onClick={reset} disabled={busy || (!messages.length && !question && !error)}
          className="flex shrink-0 items-center gap-1.5 rounded-full border border-white/25 px-3 py-2 text-xs font-semibold hover:bg-white/10 disabled:opacity-50">
          <Plus className="size-3.5" /> New chat
        </button>
      </header>

      <div ref={thread} role="log" aria-label="Conversation" aria-busy={busy}
        className="scroll-thin flex min-h-72 max-h-[52dvh] flex-col gap-3 overflow-y-auto bg-paper/35 p-4 sm:p-6">
        {messages.length === 0 ? (
          <div className="my-auto max-w-xl py-5">
            <h3 className="display text-2xl text-ink">What would you like to know?</h3>
            <p className="mt-1 text-sm text-muted">{mode === "general"
              ? "Ask a general question, get an explanation, or draft something."
              : "Ask about customers, leads, orders, products, inventory, or payments."}</p>
            <div className="mt-4">
              <PromptButtons prompts={mode === "general" ? generalSuggestions : suggestions} onSelect={(prompt) => void send(prompt)} />
            </div>
          </div>
        ) : messages.map((message, index) => (
          <div key={index} className={cn("max-w-[90%] whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-relaxed",
            message.role === "user"
              ? "self-end rounded-br-sm bg-forest text-cream"
              : "self-start rounded-bl-sm border border-line/70 bg-surface text-ink")}>
            <span className="sr-only">{message.role === "user" ? "You: " : "Assistant: "}</span>{message.content}
          </div>
        ))}
        {busy ? <p role="status" className="flex items-center gap-2 text-xs text-muted"><Loader2 className="size-3.5 animate-spin" /> Looking it up</p> : null}
      </div>

      <form onSubmit={(event) => { event.preventDefault(); void send(question); }} className="space-y-2 border-t border-line/70 bg-surface px-4 py-4 sm:px-6">
        {error ? <p role="alert" className="text-xs text-clay">{error}</p> : null}
        {followUps.length ? (
          <div className="space-y-1.5" aria-label="Suggested follow-up questions">
            <p className="text-xs font-semibold text-muted">Ask next</p>
            <PromptButtons prompts={followUps} onSelect={(prompt) => void send(prompt)} />
          </div>
        ) : null}
        <div className="flex items-end gap-2 rounded-2xl border border-line bg-white/65 p-2 focus-within:border-emerald">
          <textarea ref={composer} aria-label="Ask the AI Assistant" value={question} maxLength={2000} rows={2}
            readOnly={busy} onChange={(event) => setQuestion(event.target.value)} placeholder="Ask a question"
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
              event.preventDefault();
              void send(question);
            }}
            className="min-w-0 flex-1 resize-y bg-transparent px-2 py-1.5 text-sm text-ink outline-none" />
          <button type="submit" aria-label="Send question" disabled={busy || !question.trim()} className="btn-primary px-3">
            <Send className="size-4" aria-hidden="true" />
          </button>
        </div>
      </form>
    </section>
  );
}
