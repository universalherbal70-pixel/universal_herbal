import { callApi, unauthorized } from "@/lib/server/api";

const CHATBOT_SERVICE_URL = (process.env.CHATBOT_SERVICE_URL ?? "http://localhost:8000").replace(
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

/**
 * Browser -> Next.js BFF -> Python chatbot. The Google key and the shared
 * service key stay server-side; the CRM session is checked with the NestJS API.
 */
export async function POST(request: Request) {
  const session = await callApi("auth/me");
  if (!session.ok) return unauthorized();

  let payload: { message?: unknown; history?: unknown };
  try {
    payload = (await request.json()) as typeof payload;
  } catch {
    return Response.json({ message: "Invalid JSON body." }, { status: 400 });
  }

  const message = typeof payload.message === "string" ? payload.message.trim().slice(0, 2000) : "";
  if (!message) {
    return Response.json({ message: "A message is required." }, { status: 400 });
  }

  const history = Array.isArray(payload.history)
    ? payload.history.filter(isChatMessage).slice(-8).map(({ role, content }) => ({ role, content }))
    : [];

  try {
    const response = await fetch(`${CHATBOT_SERVICE_URL}/chat`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        ...(CHATBOT_API_KEY ? { "x-chatbot-key": CHATBOT_API_KEY } : {}),
      },
      body: JSON.stringify({ message, history }),
      cache: "no-store",
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      return Response.json(
        { message: "The chatbot could not answer right now. Please try again." },
        { status: 502 },
      );
    }

    const body = (await response.json()) as { reply?: unknown; source?: unknown };
    if (typeof body.reply !== "string") {
      return Response.json({ message: "The chatbot returned an empty reply." }, { status: 502 });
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
      { message: "Chatbot is unavailable. Start the Python service and try again." },
      { status: 502 },
    );
  }
}
