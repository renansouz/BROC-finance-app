import { describe, expect, it } from "vitest";
import { oauthErrorKey } from "@/core/auth/oauth-error";

describe("oauthErrorKey", () => {
  it("no param, no notice", () => {
    expect(oauthErrorKey(undefined)).toBeNull();
    expect(oauthErrorKey("")).toBeNull();
  });

  it("an email already used with a password has its own notice", () => {
    expect(oauthErrorKey("account_not_linked")).toBe("notLinked");
  });

  it("any other social login error falls back to the generic notice", () => {
    expect(oauthErrorKey("access_denied")).toBe("failed");
    expect(oauthErrorKey("state_mismatch")).toBe("failed");
  });

  it("accepts a list of values and uses the first", () => {
    expect(oauthErrorKey(["account_not_linked", "x"])).toBe("notLinked");
  });
});
