import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { config, proxy } from "@/proxy";

const req = (path: string, cookie?: string) =>
  new NextRequest(`http://localhost:3000${path}`, {
    headers: cookie ? { cookie } : {},
  });

describe("proxy (checagem otimista; a página confere a sessão de verdade)", () => {
  it("sem cookie de sessão: manda para /entrar com 307 e guarda o destino", () => {
    const res = proxy(req("/app?x=1"));
    expect(res.status).toBe(307);
    const to = new URL(res.headers.get("location") ?? "");
    expect(to.pathname).toBe("/entrar");
    expect(to.searchParams.get("next")).toBe("/app?x=1");
  });

  it("com cookie de sessão: deixa passar", () => {
    const res = proxy(req("/app", "better-auth.session_token=abc.def"));
    expect(res.headers.get("location")).toBeNull();
    expect(res.headers.get("x-middleware-next")).toBe("1");
  });

  it("só vigia o app e a criação de casa", () => {
    expect(config.matcher).toEqual(["/app/:path*", "/criar-casa"]);
  });
});
