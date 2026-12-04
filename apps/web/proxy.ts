import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE = "uh_session";
const ACCESS_COOKIE = "uh_access";

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // The presence cookie alone is not enough: a stale `uh_session` without an
  // access token used to bounce /login back to /dashboard continuously.
  const hasSession = Boolean(
    request.cookies.get(SESSION_COOKIE)?.value && request.cookies.get(ACCESS_COOKIE)?.value,
  );

  if (pathname === "/login") {
    if (hasSession) {
      return NextResponse.redirect(new URL("/dashboard", request.url));
    }
    return NextResponse.next();
  }

  if (!hasSession) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", `${pathname}${search}`);
    return NextResponse.redirect(loginUrl);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|icon$|.*\\..*).*)"],
};
