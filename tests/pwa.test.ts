import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";
import {
  INSTALL_AFTER_VISITS,
  nextInstallState,
  shouldOfferInstall,
} from "@/lib/install-prompt";
import { ICON_SIZES, iconUrl } from "@/lib/pwa";

describe("app manifest", () => {
  const m = manifest();
  it("opens the app directly, fullscreen, in Portuguese", () => {
    expect(m).toMatchObject({
      name: "BROC. finance",
      short_name: "BROC.",
      start_url: "/app",
      scope: "/",
      display: "standalone",
      lang: "pt-BR",
    });
  });
  it("uses the brand colors", () => {
    expect(m.background_color).toBe("#f6f3ea");
    expect(m.theme_color).toBe("#f6f3ea");
  });
  it("has 192 and 512 icons, regular and maskable", () => {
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

describe("install prompt", () => {
  const base = {
    visits: INSTALL_AFTER_VISITS,
    dismissed: false,
    installed: false,
  };
  it("shows up on the third visit", () => {
    expect(INSTALL_AFTER_VISITS).toBe(3);
    expect(shouldOfferInstall({ ...base, visits: 2 })).toBe(false);
    expect(shouldOfferInstall(base)).toBe(true);
    expect(shouldOfferInstall({ ...base, visits: 9 })).toBe(true);
  });
  it("doesn't show once installed or dismissed", () => {
    expect(shouldOfferInstall({ ...base, installed: true })).toBe(false);
    expect(shouldOfferInstall({ ...base, dismissed: true })).toBe(false);
  });
  it("counts one visit per open and reads what was stored", () => {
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
  it("stored garbage becomes a fresh state without breaking", () => {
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
