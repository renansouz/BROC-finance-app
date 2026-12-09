import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

// Optimistic check only. requireUser() does the real session check.
export function proxy(request: NextRequest) {
  if (getSessionCookie(request)) return NextResponse.next();
  const to = new URL("/entrar", request.url);
  to.searchParams.set(
    "next",
    request.nextUrl.pathname + request.nextUrl.search,
  );
  return NextResponse.redirect(to);
}

export const config = {
  matcher: ["/app/:path*", "/comecar/:path*"],
};
