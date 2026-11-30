import { callApi, clearSession, passthrough, unauthorized } from "@/lib/server/api";

export async function GET() {
  try {
    const response = await callApi("auth/me");
    if (response.status === 401 || response.status === 502) {
      // Clear the presence cookie too. A stale cookie makes proxy.ts keep the
      // browser on /dashboard even when the API is down or the token is dead.
      await clearSession();
      return response.status === 401
        ? unauthorized("Your session expired — sign in again.")
        : Response.json(
            { statusCode: 502, message: "CRM API is unavailable — sign in again." },
            { status: 502 },
          );
    }
    return passthrough(response);
  } catch {
    return Response.json(
      { statusCode: 502, message: "CRM API is unavailable." },
      { status: 502 },
    );
  }
}
