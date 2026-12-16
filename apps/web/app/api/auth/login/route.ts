import type { AuthResponse } from "@herbal/types";
import { loginSchema } from "@herbal/validations";
import { apiUrl, storeSession } from "@/lib/server/api";

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return Response.json({ statusCode: 400, message: "Invalid request body." }, { status: 400 });
  }

  const parsed = loginSchema.safeParse(payload);
  if (!parsed.success) {
    return Response.json(
      { statusCode: 400, message: parsed.error.issues[0]?.message ?? "Check your details." },
      { status: 400 },
    );
  }

  try {
    const upstream = await fetch(apiUrl("auth/login"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: parsed.data.email,
        password: parsed.data.password,
        remember: parsed.data.remember,
      }),
      cache: "no-store",
    });

    const text = await upstream.text();
    if (!upstream.ok) {
      return new Response(text || '{"message":"Email or password is incorrect."}', {
        status: upstream.status,
        headers: { "content-type": "application/json" },
      });
    }

    const auth = JSON.parse(text) as AuthResponse;
    const adminSignIn = typeof payload === "object" && payload !== null && "admin" in payload && payload.admin === true;
    if (adminSignIn && auth.user.role !== "admin") {
      return Response.json({ statusCode: 403, message: "An administrator account is required." }, { status: 403 });
    }
    const slot = await storeSession(auth, parsed.data.remember ?? true);
    return Response.json({ user: auth.user, slot });
  } catch (error) {
    console.error("Sign-in request failed:", error);
    return Response.json(
      {
        statusCode: 502,
        message: "Sign-in is unavailable right now. Please try again in a moment.",
      },
      { status: 502 },
    );
  }
}
