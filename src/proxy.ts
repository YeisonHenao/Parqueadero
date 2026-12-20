import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  SESSION_COOKIE_NAME,
  getHomePathForRole,
  verifySessionToken,
} from "@/lib/session-token";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const session = await verifySessionToken(token);

  const isAppRoute =
    pathname.startsWith("/app") || pathname.startsWith("/tiquete");
  const isAdminRoute = pathname.startsWith("/admin");
  const isLoginRoute = pathname === "/login";

  if ((isAppRoute || isAdminRoute) && !session) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("from", pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (isLoginRoute && session) {
    return NextResponse.redirect(
      new URL(getHomePathForRole(session.role), request.url)
    );
  }

  if (isAdminRoute && session && session.role !== "SUPER_ADMIN") {
    return NextResponse.redirect(new URL("/app", request.url));
  }

  if (isAppRoute && session && session.role === "SUPER_ADMIN") {
    return NextResponse.redirect(new URL("/admin", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*", "/tiquete/:path*", "/admin/:path*", "/login"],
};
