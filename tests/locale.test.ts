import { describe, expect, it } from "vitest";
import { LANG_COOKIE, parseLocale } from "@/core/i18n/config";

describe("parseLocale", () => {
  it("accepts the existing locales", () => {
    expect(parseLocale("pt-BR")).toBe("pt-BR");
    expect(parseLocale("en")).toBe("en");
  });

  it("anything else becomes pt-BR", () => {
    for (const v of [
      "fr",
      "EN",
      "pt",
      "",
      undefined,
      null,
      "en-US",
      "<script>",
    ]) {
      expect(parseLocale(v)).toBe("pt-BR");
    }
  });

  it("the cookie has a fixed name", () => {
    expect(LANG_COOKIE).toBe("broc.lang");
  });
});
