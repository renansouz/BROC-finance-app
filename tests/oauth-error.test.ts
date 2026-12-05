import { describe, expect, it } from "vitest";
import { oauthErrorKey } from "@/lib/oauth-error";

describe("oauthErrorKey", () => {
  it("sem parâmetro não mostra aviso", () => {
    expect(oauthErrorKey(undefined)).toBeNull();
    expect(oauthErrorKey("")).toBeNull();
  });

  it("e-mail que já existe com senha tem aviso próprio", () => {
    expect(oauthErrorKey("account_not_linked")).toBe("notLinked");
  });

  it("qualquer outro erro do login social cai no aviso genérico", () => {
    expect(oauthErrorKey("access_denied")).toBe("failed");
    expect(oauthErrorKey("state_mismatch")).toBe("failed");
  });

  it("aceita lista de valores e usa o primeiro", () => {
    expect(oauthErrorKey(["account_not_linked", "x"])).toBe("notLinked");
  });
});
