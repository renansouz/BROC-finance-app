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

describe("preferência de tema (F2-40)", () => {
  it("o padrão é claro (S-72): vazio, lixo ou valor desconhecido", () => {
    for (const raw of [null, undefined, "", "azul", "DARK", "1"]) {
      expect(parseTheme(raw)).toBe("light");
    }
  });

  it("aceita claro, escuro e sistema", () => {
    for (const t of ALL) expect(parseTheme(t)).toBe(t);
  });

  it("resolve: claro e escuro mandam; sistema segue o aparelho", () => {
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

describe("script que aplica o tema antes da primeira pintura", () => {
  const run = (d: ReturnType<typeof fakeDom>) =>
    new Function("document", "localStorage", "matchMedia", THEME_INIT_SCRIPT)(
      d.doc,
      d.storage,
      d.matchMedia,
    );

  it("concorda com resolveTheme em todas as combinações", () => {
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

  it("armazenamento bloqueado não derruba a página nem escurece", () => {
    const d = fakeDom("throws", true);
    expect(() => run(d)).not.toThrow();
    expect(d.classes.has("dark")).toBe(false);
  });
});

describe("applyTheme (quando a pessoa escolhe)", () => {
  it("guarda a escolha e aplica na hora", () => {
    const d = fakeDom(null, false);
    applyTheme("dark", { doc: d.doc, storage: d.storage, systemDark: false });
    expect(d.stored()).toBe("dark");
    expect(d.classes.has("dark")).toBe(true);
    expect(d.meta.content).toBe(THEME_COLORS.dark);
    applyTheme("light", { doc: d.doc, storage: d.storage, systemDark: true });
    expect(d.stored()).toBe("light");
    expect(d.classes.has("dark")).toBe(false);
  });

  it("sistema segue o aparelho e guarda 'system'", () => {
    const d = fakeDom(null, true);
    applyTheme("system", { doc: d.doc, storage: d.storage, systemDark: true });
    expect(d.stored()).toBe("system");
    expect(d.classes.has("dark")).toBe(true);
  });

  it("se não der para guardar, ainda aplica nesta visita", () => {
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
