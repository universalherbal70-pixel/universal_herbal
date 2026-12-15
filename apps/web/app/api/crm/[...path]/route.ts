import { callApi, passthrough, upstreamError } from "@/lib/server/api";

type RouteContext = { params: Promise<{ path: string[] }> };

const documentUploadLimit = 10 * 1024 * 1024 + 32 * 1024;
const returnUploadLimit = 10 * 1024 * 1024 + 96 * 1024;
const receiptUploadLimit = 5 * 1024 * 1024 + 32 * 1024;

async function readDocumentUpload(request: Request, limit: number): Promise<Blob | null> {
  if (Number(request.headers.get("content-length")) > limit) return null;
  if (!request.body) return new Blob();
  const reader = request.body.getReader();
  const chunks: BlobPart[] = [];
  let total = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return new Blob(chunks);
      total += value.byteLength;
      if (total > limit) {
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
  const receiptUpload = /^finance\/purchase-orders\/[^/]+\/(?:goods-receipts|shipment\/dispatch)$/.test(segments);
  const uploadLimit = method !== "POST" ? 0
    : segments === "inventory/supplier-profile" ? 10 * 1024 * 1024 + 160 * 1024
    : segments === "documents" ? documentUploadLimit
      : segments === "inventory/returns" ? returnUploadLimit : receiptUpload ? receiptUploadLimit : 0;
  const rawBody = uploadLimit
    ? await readDocumentUpload(request, uploadLimit)
    : hasBody ? await request.arrayBuffer() : undefined;
  if (rawBody === null) {
    const message = receiptUpload ? "Choose a file up to 5 MB."
      : segments === "documents" ? "Choose a file up to 10 MB." : "Attachments must total 10 MB or less.";
    return Response.json({ message }, { status: 413 });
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
