import { describe, expect, it } from "vitest";
import { LANG_COOKIE, parseLocale } from "@/i18n/config";

describe("parseLocale", () => {
  it("aceita os idiomas que existem", () => {
    expect(parseLocale("pt-BR")).toBe("pt-BR");
    expect(parseLocale("en")).toBe("en");
  });

  it("qualquer outra coisa vira pt-BR", () => {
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

  it("o cookie tem nome fixo", () => {
    expect(LANG_COOKIE).toBe("broc.lang");
  });
});
