import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "@/proxy";

const req = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost:3000${path}`, {
    headers: cookie ? { cookie } : {},
  });

describe("proxy (optimistic check; the page checks the real session)", () => {
  it("no session cookie: 307 to /entrar and keeps the destination", () => {
    const res = proxy(req("/app?x=1"));
    expect(res.status).toBe(307);
    const to = new URL(res.headers.get("location") ?? "");
    expect(to.pathname).toBe("/entrar");
    expect(to.searchParams.get("next")).toBe("/app?x=1");
  });

  it("with a session cookie: lets it through", () => {
    const res = proxy(req("/app", "better-auth.session_token=abc.def"));
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("only guards the app and onboarding", () => {
    expect(config.matcher).toEqual(["/app/:path*", "/comecar/:path*"]);
  });
});
