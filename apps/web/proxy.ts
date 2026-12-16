import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "uh_session";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/t/")) {
    const match = pathname.match(/^\/api\/t\/([a-f0-9]{32})\/(auth\/(?:session|logout)|crm\/.+)$/);
    if (!match) return new NextResponse(null, { status: 404 });
    const url = request.nextUrl.clone();
    url.pathname = "/api/" + match[2];
    const headers = new Headers(request.headers);
    headers.set("x-workspace-slot", match[1]);
    return NextResponse.rewrite(url, { request: { headers } });
  }

  if (pathname === "/login") return NextResponse.next();
  // Presence only. The API verifies the selected tab's credentials.
  const hasSession = request.cookies.getAll().some(({ name }) =>
    name === SESSION_COOKIE || /^uh_session_[a-f0-9]{32}$/.test(name)
  );
  if (!hasSession) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/api/t/:path*", "/((?!api|_next/static|_next/image|favicon.ico|icon$|.*\\..*).*)"],
};
