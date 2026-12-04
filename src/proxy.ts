import { getSessionCookie } from "better-auth/cookies";
import { type NextRequest, NextResponse } from "next/server";

// Checagem otimista: sem o cookie de sessão nem adianta abrir o app. Quem decide de
// verdade é requireUser() em cada página, que confere a sessão no banco (S-62).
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
