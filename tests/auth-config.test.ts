import { describe, expect, it } from "vitest";
import { parseAuthEnv } from "@/core/auth/config";

const ok = {
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000",
};

describe("parseAuthEnv", () => {
  it("accepts a 32-char secret and a valid URL", () => {
    expect(parseAuthEnv(ok)).toEqual({
      secret: ok.BETTER_AUTH_SECRET,
      baseURL: "http://localhost:3000",
    });
  });

  it("strips the trailing slash from the URL", () => {
    expect(
      parseAuthEnv({ ...ok, BETTER_AUTH_URL: "http://localhost:3000/" })
        .baseURL,
    ).toBe("http://localhost:3000");
  });

  it("rejects a secret shorter than 32 chars", () => {
    expect(() =>
      parseAuthEnv({ ...ok, BETTER_AUTH_SECRET: "x".repeat(31) }),
    ).toThrow();
  });

  it("rejects a missing secret", () => {
    expect(() =>
      parseAuthEnv({ BETTER_AUTH_URL: ok.BETTER_AUTH_URL }),
    ).toThrow();
  });

  it("rejects an invalid URL", () => {
    expect(() =>
      parseAuthEnv({ ...ok, BETTER_AUTH_URL: "isto-nao-e-url" }),
    ).toThrow();
  });

  it("email is on only with both the key and the sender", () => {
    expect(parseAuthEnv(ok).mail).toBeUndefined();
    expect(
      parseAuthEnv({
        ...ok,
        RESEND_API_KEY: "re_x",
        MAIL_FROM: "BROC <a@b.com>",
      }).mail,
    ).toEqual({ apiKey: "re_x", from: "BROC <a@b.com>" });
    expect(() => parseAuthEnv({ ...ok, RESEND_API_KEY: "re_x" })).toThrow();
    expect(() => parseAuthEnv({ ...ok, MAIL_FROM: "a@b.com" })).toThrow();
  });
});
