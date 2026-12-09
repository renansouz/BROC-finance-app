import { describe, expect, it } from "vitest";
import { en } from "@/core/i18n/messages/en";
import { ptBR } from "@/core/i18n/messages/pt-BR";

type Leaf = { path: string; text: string };

function leaves(node: unknown, path = ""): Leaf[] {
  if (typeof node === "string") return [{ path, text: node }];
  if (Array.isArray(node)) {
    return node.flatMap((v, i) => leaves(v, `${path}[${i}]`));
  }
  if (node && typeof node === "object") {
    return Object.entries(node).flatMap(([k, v]) =>
      leaves(v, path ? `${path}.${k}` : k),
    );
  }
  return [];
}

const pt = leaves(ptBR);
const enMap = new Map(leaves(en).map((l) => [l.path, l.text]));
const placeholders = (s: string) =>
  [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("English catalog tracks the Portuguese one", () => {
  it("has exactly the same entries (same paths and list sizes)", () => {
    expect([...enMap.keys()].sort()).toEqual(pt.map((l) => l.path).sort());
  });

  it("no empty copy", () => {
    for (const [path, text] of enMap) {
      expect(text.trim(), path).not.toBe("");
    }
  });

  it("{name} placeholders match in every entry", () => {
    for (const l of pt) {
      expect(placeholders(enMap.get(l.path) ?? ""), l.path).toEqual(
        placeholders(l.text),
      );
    }
  });

  it("no entry was just copied from Portuguese (identical sentences)", () => {
    const same = pt.filter(
      (l) => /\s/.test(l.text) && enMap.get(l.path) === l.text,
    );
    expect(same.map((l) => l.path)).toEqual([]);
  });

  const PORTUGUESE_ON_PURPOSE = new Set([
    "sheet.warn[1]",
    "sheet.sheetErrors.header",
    "sheet.notFound.person",
    "privacy.who.p",
    "privacy.sees.p",
  ]);

  it("no Portuguese leaks outside the spots that need it", () => {
    const accented = /[ãõçáàâéêíóôú]/i;
    const leaked = [...enMap]
      .filter(
        ([path, text]) =>
          accented.test(text) && !PORTUGUESE_ON_PURPOSE.has(path),
      )
      .map(([path]) => path);
    expect(leaked).toEqual([]);
  });

  it("no typically Portuguese word left, even without accents", () => {
    const words =
      /\b(de|da|dos|das|para|com|uma|seu|sua|que|nao|voce|gasto|gastos|categoria|categorias|casa|mes|conta|contas|fixas|lancar|anotar)\b/i;
    const leaked = [...enMap]
      .filter(
        ([path, text]) => words.test(text) && !PORTUGUESE_ON_PURPOSE.has(path),
      )
      .map(([path, text]) => `${path}: ${text}`);
    expect(leaked).toEqual([]);
  });

  it("English has no em dashes", () => {
    for (const [path, text] of enMap) {
      expect(text, path).not.toMatch(/[—–]/);
    }
  });
});
