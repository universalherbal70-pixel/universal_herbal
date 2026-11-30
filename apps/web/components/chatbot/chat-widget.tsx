"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { LoaderCircle, MessageCircle, RotateCcw, Send, Sparkles, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  content: string;
}

const suggestions = [
  "Where is my order?",
  "Track order UH-2611-101",
  "Show low stock products",
  "How many orders are pending?",
];

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const nextId = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [messages, busy]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || busy) return;

    const history = messages.slice(-6).map(({ role, content }) => ({ role, content }));
    setMessages((current) => [...current, { id: ++nextId.current, role: "user", content: message }]);
    setInput("");
    setBusy(true);

    try {
      const response = await fetch("/api/crm/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, history }),
        cache: "no-store",
      });
      const data = (await response.json()) as { reply?: string; message?: string };
      if (!response.ok || typeof data.reply !== "string") {
        throw new Error(data.message ?? "The chatbot could not answer right now.");
      }
      setMessages((current) => [
        ...current,
        { id: ++nextId.current, role: "assistant", content: data.reply as string },
      ]);
    } catch (error) {
      setMessages((current) => [
        ...current,
        {
          id: ++nextId.current,
          role: "assistant",
          content: error instanceof Error ? error.message : "The chatbot is unavailable.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  const toggle = () => {
    const next = !open;
    setOpen(next);
    if (next) window.setTimeout(() => inputRef.current?.focus(), 60);
  };

  const startNewChat = () => {
    setMessages([]);
    setInput("");
    nextId.current = 0;
    window.setTimeout(() => inputRef.current?.focus(), 60);
  };

  const suggestionButtons = (
    <div className="flex flex-wrap gap-2">
      {suggestions.map((suggestion) => (
        <button
          key={suggestion}
          type="button"
          onClick={() => void send(suggestion)}
          disabled={busy}
          className="rounded-full border border-line bg-paper px-3 py-1.5 text-left text-[11px] font-semibold text-forest transition hover:border-emerald/40 hover:bg-mint/60 disabled:opacity-50"
        >
          {suggestion}
        </button>
      ))}
    </div>
  );

  return (
    <>
      <AnimatePresence>
        {open ? (
          <motion.div
            role="dialog"
            aria-label="CRM assistant"
            initial={reduced ? false : { opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? undefined : { opacity: 0, y: 8, scale: 0.985 }}
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            onKeyDown={(event) => {
              if (event.key === "Escape") setOpen(false);
            }}
            className="fixed bottom-36 right-4 z-[70] flex h-[min(560px,68dvh)] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-[24px] border border-line bg-surface shadow-lift sm:bottom-24 lg:right-6"
          >
            <header className="flex items-center gap-3 bg-forest px-4 py-3.5 text-paper">
              <span className="grid size-9 place-items-center rounded-2xl bg-paper/10">
                <Sparkles className="size-[18px]" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="display block text-[15px] leading-tight">
                  Ask your CRM
                </span>
                <span className="block truncate text-[11px] text-paper/65">
                  Answers read live from your database
                </span>
              </span>
              <button
                type="button"
                aria-label="Start a new conversation"
                title="Start a new conversation"
                onClick={startNewChat}
                disabled={busy}
                className="grid size-8 place-items-center rounded-xl text-paper/75 transition hover:bg-paper/10 hover:text-paper disabled:opacity-40"
              >
                <RotateCcw className="size-4" />
              </button>
              <button
                type="button"
                aria-label="Close assistant"
                onClick={() => setOpen(false)}
                className="grid size-8 place-items-center rounded-xl text-paper/75 transition hover:bg-paper/10 hover:text-paper"
              >
                <X className="size-4" />
              </button>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
              {messages.length === 0 ? (
                <p className="rounded-2xl bg-paper-deep px-3.5 py-3 text-[13px] leading-relaxed text-ink">
                  Hi! I can check orders, customers, payments and stock straight from the CRM.
                  What would you like to know?
                </p>
              ) : (
                messages.map((message) => (
                  <div
                    key={message.id}
                    className={cn(
                      "max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[13px] leading-relaxed",
                      message.role === "user"
                        ? "ml-auto bg-forest text-paper"
                        : "bg-paper-deep text-ink",
                    )}
                  >
                    {message.content}
                  </div>
                ))
              )}

              {busy ? (
                <div className="flex items-center gap-2 text-[12px] text-muted">
                  <LoaderCircle className="size-4 animate-spin" />
                  Checking your CRM&hellip;
                </div>
              ) : (
                <div className="space-y-2 pt-1">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">
                    {messages.length === 0 ? "Try asking" : "Ask another question"}
                  </p>
                  {suggestionButtons}
                </div>
              )}
              <div ref={endRef} />
            </div>

            <form
              className="flex items-center gap-2 border-t border-line bg-surface px-3 py-3"
              onSubmit={(event) => {
                event.preventDefault();
                void send(input);
              }}
            >
              <input
                ref={inputRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                placeholder="Where is my order UH-…?"
                aria-label="Message your CRM assistant"
                maxLength={2000}
                className="input h-10 min-w-0 flex-1 text-[13px]"
              />
              <button
                type="submit"
                aria-label="Send message"
                disabled={busy || !input.trim()}
                className="btn-primary grid size-10 shrink-0 place-items-center disabled:opacity-50"
              >
                <Send className="size-4" />
              </button>
            </form>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <button
        type="button"
        onClick={toggle}
        aria-label={open ? "Close CRM assistant" : "Open CRM assistant"}
        className={cn(
          "fixed bottom-20 right-4 z-[70] grid size-14 place-items-center rounded-full bg-forest text-paper shadow-lift transition hover:-translate-y-1 hover:bg-forest-soft lg:bottom-6 lg:right-6",
          open && "rotate-90",
        )}
      >
        {open ? <X className="size-6" /> : <MessageCircle className="size-6" />}
      </button>
    </>
  );
}
