import { callApi, passthrough, upstreamError } from "@/lib/server/api";

type RouteContext = { params: Promise<{ path: string[] }> };

const documentUploadLimit = 10 * 1024 * 1024 + 32 * 1024;

async function readDocumentUpload(request: Request): Promise<Blob | null> {
  if (Number(request.headers.get("content-length")) > documentUploadLimit) return null;
  if (!request.body) return new Blob();
  const reader = request.body.getReader();
  const chunks: BlobPart[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return new Blob(chunks);
      total += value.byteLength;
      if (total > documentUploadLimit) {
        await reader.cancel();
        return null;
      }
      chunks.push(new Uint8Array(value));
    }
  } finally {
    reader.releaseLock();
  }
}

async function forward(request: Request, context: RouteContext, method: string) {
  const { path } = await context.params;
  const query = new URL(request.url).search;
  const segments = (path ?? []).map((segment) => encodeURIComponent(segment)).join("/");
  const target = `${segments}${query}`;

  const hasBody = !["GET", "HEAD"].includes(method);
  const isDocumentUpload = method === "POST" && segments === "documents";
  const rawBody = isDocumentUpload
    ? await readDocumentUpload(request)
    : hasBody ? await request.arrayBuffer() : undefined;
  if (rawBody === null) {
    return Response.json({ message: "Choose a file up to 10 MB." }, { status: 413 });
  }
  const body = rawBody instanceof Blob
    ? (rawBody.size > 0 ? rawBody : undefined)
    : rawBody && rawBody.byteLength > 0 ? rawBody : undefined;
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
