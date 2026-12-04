import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import {
  INSTALL_AFTER_VISITS,
  nextInstallState,
  shouldOfferInstall,
} from "@/lib/install-prompt";
import { ICON_SIZES, iconUrl } from "@/lib/pwa";

describe("manifest do app (F6-02)", () => {
  const m = manifest();
  it("abre o app direto, em tela cheia, em português", () => {
    expect(m).toMatchObject({
      name: "BROC. finance",
      short_name: "BROC.",
      start_url: "/app",
      scope: "/",
      display: "standalone",
      lang: "pt-BR",
    });
  });
  it("usa as cores da marca", () => {
    expect(m.background_color).toBe("#f6f3ea");
    expect(m.theme_color).toBe("#f6f3ea");
  });
  it("tem ícone 192 e 512, comuns e maskable", () => {
    const icons = m.icons ?? [];
    for (const size of ICON_SIZES) {
      for (const purpose of ["any", "maskable"]) {
        expect(icons).toContainEqual({
          src: iconUrl(size, purpose === "maskable"),
          sizes: `${size}x${size}`,
          type: "image/png",
          purpose,
        });
      }
    }
  });
});

describe("convite para instalar (F6-09)", () => {
  const base = {
    visits: INSTALL_AFTER_VISITS,
    dismissed: false,
    installed: false,
  };
  it("aparece na terceira visita", () => {
    expect(INSTALL_AFTER_VISITS).toBe(3);
    expect(shouldOfferInstall({ ...base, visits: 2 })).toBe(false);
    expect(shouldOfferInstall(base)).toBe(true);
    expect(shouldOfferInstall({ ...base, visits: 9 })).toBe(true);
  });
  it("não aparece se já instalou ou se a pessoa dispensou", () => {
    expect(shouldOfferInstall({ ...base, installed: true })).toBe(false);
    expect(shouldOfferInstall({ ...base, dismissed: true })).toBe(false);
  });
  it("conta uma visita por abertura e lê o que estava guardado", () => {
    expect(nextInstallState(null)).toEqual({ visits: 1, dismissed: false });
    expect(nextInstallState('{"visits":2,"dismissed":false}')).toEqual({
      visits: 3,
      dismissed: false,
    });
    expect(nextInstallState('{"visits":5,"dismissed":true}')).toEqual({
      visits: 6,
      dismissed: true,
    });
  });
  it("lixo guardado vira estado novo, sem quebrar", () => {
    for (const bad of [
      "x",
      "{",
      '{"visits":"a"}',
      "[]",
      "null",
      '{"visits":-4}',
    ]) {
      expect(nextInstallState(bad)).toEqual({ visits: 1, dismissed: false });
    }
  });
});
