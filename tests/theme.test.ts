import { describe, expect, it } from "vitest";
import {
  applyTheme,
  parseTheme,
  resolveTheme,
  THEME_COLORS,
  THEME_INIT_SCRIPT,
  THEME_KEY,
  type Theme,
} from "@/lib/theme";

const ALL: Theme[] = ["light", "dark", "system"];

describe("theme preference", () => {
  it("default is light: empty, garbage or unknown value", () => {
    for (const raw of [null, undefined, "", "azul", "DARK", "1"]) {
      expect(parseTheme(raw)).toBe("light");
    }
  });

  it("accepts light, dark and system", () => {
    for (const t of ALL) expect(parseTheme(t)).toBe(t);
  });

  it("resolve: light and dark win; system follows the device", () => {
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
  });
});

function fakeDom(stored: string | null | "throws", systemDark: boolean) {
  const classes = new Set<string>();
  const meta = { content: "" };
  const doc = {
    documentElement: {
      classList: {
        toggle: (c: string, on: boolean) => {
          if (on) classes.add(c);
          else classes.delete(c);
        },
      },
    },
    querySelector: () => ({
      setAttribute: (_: string, v: string) => {
        meta.content = v;
      },
    }),
  };
  const storage = {
    getItem: (k: string) => {
      if (stored === "throws") throw new Error("bloqueado");
      return k === THEME_KEY ? stored : null;
    },
    setItem: (k: string, v: string) => {
      if (k === THEME_KEY) stored = v;
    },
  };
  const matchMedia = () => ({ matches: systemDark });
  return { classes, meta, doc, storage, matchMedia, stored: () => stored };
}

describe("script that applies the theme before the first paint", () => {
  const run = (d: ReturnType<typeof fakeDom>) =>
    new Function("document", "localStorage", "matchMedia", THEME_INIT_SCRIPT)(
      d.doc,
      d.storage,
      d.matchMedia,
    );

  it("agrees with resolveTheme in every combination", () => {
    for (const stored of [null, "light", "dark", "system", "lixo"] as const) {
      for (const sys of [true, false]) {
        const d = fakeDom(stored, sys);
        run(d);
        const want = resolveTheme(parseTheme(stored), sys);
        expect(d.classes.has("dark")).toBe(want === "dark");
        expect(d.meta.content).toBe(THEME_COLORS[want]);
      }
    }
  });

  it("blocked storage doesn't break the page or go dark", () => {
    const d = fakeDom("throws", true);
    expect(() => run(d)).not.toThrow();
    expect(d.classes.has("dark")).toBe(false);
  });
});

describe("applyTheme (when the user picks)", () => {
  it("stores the choice and applies it right away", () => {
    const d = fakeDom(null, false);
    applyTheme("dark", { doc: d.doc, storage: d.storage, systemDark: false });
    expect(d.stored()).toBe("dark");
    expect(d.classes.has("dark")).toBe(true);
    expect(d.meta.content).toBe(THEME_COLORS.dark);
    applyTheme("light", { doc: d.doc, storage: d.storage, systemDark: true });
    expect(d.stored()).toBe("light");
    expect(d.classes.has("dark")).toBe(false);
  });

  it("system follows the device and stores 'system'", () => {
    const d = fakeDom(null, true);
    applyTheme("system", { doc: d.doc, storage: d.storage, systemDark: true });
    expect(d.stored()).toBe("system");
    expect(d.classes.has("dark")).toBe(true);
  });

  it("if it can't store, it still applies for this visit", () => {
    const d = fakeDom(null, false);
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new Error("cheio");
      },
    };
    expect(() =>
      applyTheme("dark", { doc: d.doc, storage, systemDark: false }),
    ).not.toThrow();
    expect(d.classes.has("dark")).toBe(true);
  });
});
