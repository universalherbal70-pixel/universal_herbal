import { signupSchema } from "@herbal/validations";
import { apiUrl } from "@/lib/server/api";

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ statusCode: 400, message: "Invalid request body." }, { status: 400 });
  }

  const parsed = signupSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json(
      { statusCode: 400, message: parsed.error.issues[0]?.message ?? "Check your details." },
      { status: 400 },
    );
  }

  try {
    const upstream = await fetch(apiUrl("auth/signup"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
      }),
      cache: "no-store",
    });

    const text = await upstream.text();
    if (!upstream.ok) {
      return new Response(text || '{"message":"Could not create your account."}', {
        status: upstream.status,
        headers: { "content-type": "application/json" },
      });
    }

    if (JSON.parse(text).pending !== true) throw new Error("Approval request was not confirmed.");
    return Response.json({ pending: true }, { status: 202 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "CRM API is unavailable.";
    return Response.json(
      { statusCode: 502, message: `Unable to sign up: ${message}` },
      { status: 502 },
    );
  }
}
