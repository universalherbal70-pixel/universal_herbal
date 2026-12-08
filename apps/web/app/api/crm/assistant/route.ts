import { callApi, upstreamError } from "@/lib/server/api";

const ASSISTANT_URL = (process.env.CRM_ASSISTANT_URL ?? process.env.CHATBOT_SERVICE_URL ?? "http://127.0.0.1:8001").replace(
  /\/+$/,
  "",
);
const CHATBOT_API_KEY = process.env.CHATBOT_API_KEY ?? "";

interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

function isChatMessage(value: unknown): value is ChatMessage {
  if (!value || typeof value !== "object") return false;
  const message = value as Partial<ChatMessage>;
  return (
    (message.role === "user" || message.role === "assistant") &&
    typeof message.content === "string" &&
    message.content.length > 0 &&
    message.content.length <= 4000
  );
}

export async function POST(request: Request) {
  let payload: { message?: unknown; history?: unknown; mode?: unknown } | null;
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return Response.json({ message: "Invalid JSON body." }, { status: 400 });
  }

  const message = typeof payload?.message === "string" ? payload.message.trim().slice(0, 2000) : "";
  if (!message) {
    return Response.json({ message: "A message is required." }, { status: 400 });
  }

  const mode = payload?.mode ?? "crm";
  if (mode !== "crm" && mode !== "general") {
    return Response.json({ message: "Invalid assistant mode." }, { status: 400 });
  }

  const history = Array.isArray(payload?.history)
    ? payload.history.filter(isChatMessage).slice(-8).map(({ role, content }) => ({ role, content }))
    : [];

  const session = await callApi("auth/me").catch(upstreamError);
  if (!session.ok) return session;

  try {
    const response = await fetch(`${ASSISTANT_URL}/chat`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(CHATBOT_API_KEY ? { "x-chatbot-key": CHATBOT_API_KEY } : {}),
      },
      body: JSON.stringify({ message, history, mode }),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      return Response.json(
        { message: mode === "general" && response.status === 503
          ? "General questions are unavailable right now. Check that Gemini is configured and reachable."
          : "The assistant could not answer right now. Please try again." },
        { status: response.status === 503 ? 503 : 502 },
      );
    }

    const body = (await response.json()) as { reply?: unknown; source?: unknown };
    if (typeof body.reply !== "string") {
      return Response.json({ message: "The CRM assistant returned an empty reply." }, { status: 502 });
    }
    if (mode === "general" && body.source !== "gemini") {
      return Response.json({ message: "General questions are unavailable right now." }, { status: 503 });
    }

    return Response.json(
      {
        reply: body.reply,
        source: body.source === "gemini" ? "gemini" : "rules",
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch {
    return Response.json(
      { message: "The CRM assistant is unavailable. Please try again." },
      { status: 502 },
    );
  }
}
