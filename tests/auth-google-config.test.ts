import { describe, expect, it } from "vitest";
import { parseAuthEnv } from "@/core/auth/config";

const base = {
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3000/",
};

describe("Google sign-in config", () => {
  it("without keys, Google is off", () => {
    expect(parseAuthEnv(base).google).toBeUndefined();
    expect(
      parseAuthEnv({ ...base, GOOGLE_CLIENT_ID: "", GOOGLE_CLIENT_SECRET: "" })
        .google,
    ).toBeUndefined();
  });
  it("with both keys, it's on", () => {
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
  it("only one key is a config error, not a half-on Google", () => {
    expect(() => parseAuthEnv({ ...base, GOOGLE_CLIENT_ID: "id" })).toThrow();
    expect(() =>
      parseAuthEnv({ ...base, GOOGLE_CLIENT_SECRET: "s" }),
    ).toThrow();
  });
});
