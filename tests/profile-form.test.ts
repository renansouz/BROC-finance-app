import { describe, expect, it } from "vitest";
import { MAX_AVATAR_CHARS, parseProfile } from "@/core/forms";

const PNG = "data:image/png;base64,iVBORw0KGgo=";
function form(over: Record<string, string> = {}) {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    name: "Leo Silva",
    avatar: "keep",
    ...over,
  }))
    f.set(k, v);
  return f;
}

describe("parseProfile", () => {
  it("trimmed name and kept photo", () => {
    expect(parseProfile(form({ name: "  Leo   Silva " }))).toEqual({
      ok: true,
      data: { name: "Leo Silva", avatar: "keep" },
    });
  });
  it("accepts removing the photo and a new data URL photo", () => {
    expect(parseProfile(form({ avatar: "remove" }))).toMatchObject({
      ok: true,
      data: { avatar: "remove" },
    });
    expect(parseProfile(form({ avatar: PNG }))).toMatchObject({
      ok: true,
      data: { avatar: PNG },
    });
  });
  it.each([
    ["name", "   ", "profile.name"],
    ["name", "x".repeat(61), "profile.name"],
    ["avatar", "http://evil.example/a.png", "profile.avatar"],
    ["avatar", "data:text/html;base64,PHNjcmlwdD4=", "profile.avatar"],
    ["avatar", "data:image/svg+xml;base64,PHN2Zz4=", "profile.avatar"],
    [
      "avatar",
      `data:image/png;base64,${"A".repeat(MAX_AVATAR_CHARS)}`,
      "profile.avatar",
    ],
    ["avatar", "", "profile.avatar"],
  ])("recusa %s = %s", (field, value, code) => {
    const r = parseProfile(form({ [field]: value }));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(Object.values(r.fieldErrors)).toContain(code);
  });
});
