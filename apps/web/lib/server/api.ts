import { cookies, headers as requestHeaders } from "next/headers";
import type { AuthResponse } from "@herbal/types";

const API_BASE_URL = (process.env.API_BASE_URL ?? "http://localhost:4000/api").replace(/\/+$/, "");

export const SESSION_COOKIE = "uh_session";
export const ACCESS_COOKIE = "uh_access";
export const REFRESH_COOKIE = "uh_refresh";

const SESSION_MAX_AGE = 60 * 60 * 24 * 7;
const ACCESS_MAX_AGE = 60 * 60 * 12;
const REFRESH_MAX_AGE = 60 * 60 * 24 * 30;

async function currentSlot() {
  const value = (await requestHeaders()).get("x-workspace-slot");
  return value && /^[a-f0-9]{32}$/.test(value) ? value : "";
}

function sessionCookies(slot: string) {
  const suffix = slot ? "_" + slot : "";
  return {
    presence: SESSION_COOKIE + suffix,
    access: ACCESS_COOKIE + suffix,
    refresh: REFRESH_COOKIE + suffix,
    path: slot ? "/api/t/" + slot : "/",
  };
}

function cookieOptions(maxAge: number, path = "/") {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path,
    maxAge,
  };
}

export function apiUrl(path: string) {
  return `${API_BASE_URL}/${path.replace(/^\/+/, "")}`;
}

export function unauthorized(message = "Sign in to continue") {
  return Response.json(
    { statusCode: 401, message, error: "Unauthorized" },
    { status: 401 },
  );
}

export function upstreamError(error: unknown) {
  const message = error instanceof Error ? error.message : "The CRM API is unavailable.";
  return Response.json(
    { statusCode: 502, message: `CRM API request failed: ${message}`, error: "Bad Gateway" },
    { status: 502 },
  );
}

export async function storeSession(auth: AuthResponse, remember = true, slot = crypto.randomUUID().replaceAll("-", "")) {
  const names = sessionCookies(slot);
  const jar = await cookies();
  const sessionMaxAge = remember ? SESSION_MAX_AGE : 60 * 60 * 8;

  jar.set(names.presence, "1", cookieOptions(sessionMaxAge));
  jar.set(names.access, auth.accessToken, cookieOptions(ACCESS_MAX_AGE, names.path));
  jar.set(names.refresh, auth.refreshToken, cookieOptions(REFRESH_MAX_AGE, names.path));
  return slot;
}

export async function clearSession() {
  const jar = await cookies();
  const names = sessionCookies(await currentSlot());
  jar.set(names.presence, "", cookieOptions(0));
  jar.set(names.access, "", cookieOptions(0, names.path));
  jar.set(names.refresh, "", cookieOptions(0, names.path));
}

async function refreshSession(): Promise<string | null> {
  const jar = await cookies();
  const slot = await currentSlot();
  const refreshToken = jar.get(sessionCookies(slot).refresh)?.value;
  if (!refreshToken) return null;

  try {
    const response = await fetch(apiUrl("auth/refresh"), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken }),
      cache: "no-store",
    });
    if (!response.ok) return null;

    const auth = (await response.json()) as AuthResponse;
    await storeSession(auth, true, slot);
    return auth.accessToken;
  } catch {
    return null;
  }
}

/**
 * Calls the NestJS API with the current access token. A 401 triggers one
 * refresh attempt and retry so the browser never handles bearer tokens.
 */
export async function callApi(
  path: string,
  init: RequestInit = {},
  options: { retry?: boolean } = {},
): Promise<Response> {
  const jar = await cookies();
  const names = sessionCookies(await currentSlot());
  if (!jar.has(names.presence)) return unauthorized();
  const accessToken = jar.get(names.access)?.value ?? (options.retry !== false ? await refreshSession() : null);
  if (!accessToken) return unauthorized();

  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${accessToken}`);
  if (init.body && !headers.has("content-type")) {
    headers.set("content-type", "application/json");
  }

  const send = (token: string) =>
    fetch(apiUrl(path), {
      ...init,
      headers: { ...Object.fromEntries(headers.entries()), authorization: `Bearer ${token}` },
      cache: "no-store",
    });

  let response: Response;
  try {
    response = await send(accessToken);
  } catch (error) {
    return upstreamError(error);
  }

  if (response.status === 401 && options.retry !== false) {
    const refreshedToken = await refreshSession();
    if (refreshedToken) {
      try {
        response = await send(refreshedToken);
      } catch (error) {
        await clearSession();
        return upstreamError(error);
      }
    } else {
      await clearSession();
    }
  }
  return response;
}

export async function passthrough(response: Response): Promise<Response> {
  const headers = new Headers();
  const contentType = response.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);

  // Export downloads are binary/blob responses, so the filename must survive
  // the BFF hop as well as the bytes themselves.
  const disposition = response.headers.get("content-disposition");
  if (disposition) headers.set("content-disposition", disposition);
  const contentTypeOptions = response.headers.get("x-content-type-options");
  if (contentTypeOptions) headers.set("x-content-type-options", contentTypeOptions);
  const cacheControl = response.headers.get("cache-control");
  if (cacheControl) headers.set("cache-control", cacheControl);

  if (response.status === 204) {
    return new Response(null, { status: 204, headers });
  }

  const body = await response.arrayBuffer();
  return new Response(body, {
    status: response.status,
    headers,
  });
}
