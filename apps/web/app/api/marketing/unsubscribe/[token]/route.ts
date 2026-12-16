import { apiUrl } from "@/lib/server/api";
async function forward(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[a-f0-9-]{36}$/i.test(token)) return new Response(null, { status: 404 });
  try {
    const response = await fetch(apiUrl("marketing/unsubscribe/" + token), {
      method: request.method,
      cache: "no-store",
      redirect: "error",
    });
    return new Response(response.ok ? response.body : "This unsubscribe link is unavailable.", {
      status: response.status,
      headers: {
        "Content-Type": request.method === "GET" ? "text/html; charset=utf-8" : "text/plain; charset=utf-8",
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "Content-Security-Policy": "default-src 'none'; form-action 'self'; frame-ancestors 'none'",
      },
    });
  } catch {
    return new Response("Please try again later.", { status: 503 });
  }
}
export const GET = forward;
export const POST = forward;
