import { describe, expect, it } from "vitest";
import { parseAuthEnv } from "@/lib/auth-config";

const base = {
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000/",
};

describe("login com Google: configuração (G1-01)", () => {
  it("sem as chaves, o Google fica desligado", () => {
    expect(parseAuthEnv(base).google).toBeUndefined();
    expect(
      parseAuthEnv({ ...base, GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" })
        .google,
    ).toBeUndefined();
  });
  it("com as duas chaves, liga", () => {
    expect(
      parseAuthEnv({
        ...base,
        GOOGLE_CLIENT_ID: " id.apps.googleusercontent.com ",
        GOOGLE_CLIENT_SECRET: "segredo",
      }).google,
    ).toEqual({
      clientId: "id.apps.googleusercontent.com",
      clientSecret: "segredo",
    });
  });
  it("só uma das duas é erro de configuração, não um Google meio ligado", () => {
    expect(() => parseAuthEnv({ ...base, GOOGLE_CLIENT_ID: "id" })).toThrow();
    expect(() =>
      parseAuthEnv({ ...base, GOOGLE_CLIENT_SECRET: "s" }),
    ).toThrow();
  });
});
