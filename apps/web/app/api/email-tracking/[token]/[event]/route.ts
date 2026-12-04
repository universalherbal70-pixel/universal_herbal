import { apiUrl } from "@/lib/server/api";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string; event: string }> }) {
  const { token, event } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(token) || !/^(open|c\d{1,2})$/.test(event)) return new Response(null, { status: 404 });
  try {
    const upstream = await fetch(apiUrl(`mail/tracking/event/${token}/${event}`), { redirect: "manual", cache: "no-store" });
    const headers = new Headers({ "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" });
    const location = upstream.headers.get("location");
    if (upstream.status === 302 && location) {
      headers.set("Location", location);
      return new Response(null, { status: 302, headers });
    }
    if (!upstream.ok) return new Response(null, { status: upstream.status, headers });
    headers.set("Content-Type", "image/gif");
    return new Response(upstream.body, { status: 200, headers });
  } catch {
    return new Response(null, { status: 503 });
  }
}

export function HEAD() {
  return new Response(null, { status: 204 });
}
