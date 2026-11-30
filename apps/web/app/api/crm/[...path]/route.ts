import { callApi, passthrough, upstreamError } from "@/lib/server/api";

type RouteContext = { params: Promise<{ path: string[] }> };

async function forward(request: Request, context: RouteContext, method: string) {
  const { path } = await context.params;
  const query = new URL(request.url).search;
  const segments = (path ?? []).map((segment) => encodeURIComponent(segment)).join("/");
  const target = `${segments}${query}`;

  const hasBody = !["GET", "HEAD"].includes(method);
  const rawBody = hasBody ? await request.arrayBuffer() : undefined;
  const body = rawBody && rawBody.byteLength > 0 ? rawBody : undefined;
  const headers: Record<string, string> = {};
  const contentType = request.headers.get("content-type");
  if (body && contentType) headers["content-type"] = contentType;
  const accept = request.headers.get("accept");
  if (accept) headers.accept = accept;

  try {
    const response = await callApi(target, { method, body, headers });
    return await passthrough(response);
  } catch (error) {
    return upstreamError(error);
  }
}

export function GET(request: Request, context: RouteContext) {
  return forward(request, context, "GET");
}

export function POST(request: Request, context: RouteContext) {
  return forward(request, context, "POST");
}

export function PATCH(request: Request, context: RouteContext) {
  return forward(request, context, "PATCH");
}

export function PUT(request: Request, context: RouteContext) {
  return forward(request, context, "PUT");
}

export function DELETE(request: Request, context: RouteContext) {
  return forward(request, context, "DELETE");
}
