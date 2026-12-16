import { callApi, clearSession, passthrough, unauthorized } from "@/lib/server/api";

export async function GET() {
  try {
    const response = await callApi("auth/me");
    if (response.status === 401) {
      await clearSession();
      return unauthorized("Your session expired — sign in again.");
    }
    return passthrough(response);
  } catch {
    return Response.json(
      { statusCode: 502, message: "CRM API is unavailable." },
      { status: 502 },
    );
  }
}
