import { describe, expect, it } from "vitest";
import { en } from "@/i18n/messages/en";
import { ptBR } from "@/i18n/messages/pt-BR";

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

describe("catálogo em inglês acompanha o português (E13)", () => {
  it("tem exatamente os mesmos textos (caminhos e listas do mesmo tamanho)", () => {
    expect([...enMap.keys()].sort()).toEqual(pt.map((l) => l.path).sort());
  });

  it("nenhum texto vazio", () => {
    for (const [path, text] of enMap) {
      expect(text.trim(), path).not.toBe("");
    }
  });

  it("os marcadores {nome} são os mesmos em cada texto", () => {
    for (const l of pt) {
      expect(placeholders(enMap.get(l.path) ?? ""), l.path).toEqual(
        placeholders(l.text),
      );
    }
  });

  it("nenhum texto ficou só copiado do português (frases iguais)", () => {
    const same = pt.filter(
      (l) => /\s/.test(l.text) && enMap.get(l.path) === l.text,
    );
    expect(same.map((l) => l.path)).toEqual([]);
  });

  // O padrão de planilha é do Brasil: cabeçalho, "Nós" e datas ficam em português
  // de propósito, porque o leitor da planilha espera exatamente isso.
  const PORTUGUESE_ON_PURPOSE = new Set([
    "sheet.warn[1]",
    "sheet.sheetErrors.header",
    "sheet.notFound.person",
    // Nomes próprios: a pessoa responsável e a cidade.
    "privacy.who.p",
    "privacy.sees.p",
  ]);

  it("não vaza português fora dos trechos que precisam dele", () => {
    const accented = /[ãõçáàâéêíóôú]/i;
    const leaked = [...enMap]
      .filter(
        ([path, text]) =>
          accented.test(text) && !PORTUGUESE_ON_PURPOSE.has(path),
      )
      .map(([path]) => path);
    expect(leaked).toEqual([]);
  });

  it("não sobrou palavra tipicamente portuguesa, mesmo sem acento", () => {
    const words =
      /\b(de|da|dos|das|para|com|uma|seu|sua|que|nao|voce|gasto|gastos|categoria|categorias|casa|mes|conta|contas|fixas|lancar|anotar)\b/i;
    const leaked = [...enMap]
      .filter(
        ([path, text]) => words.test(text) && !PORTUGUESE_ON_PURPOSE.has(path),
      )
      .map(([path, text]) => `${path}: ${text}`);
    expect(leaked).toEqual([]);
  });

  it("o inglês não tem os travessões que o guia de escrita proíbe", () => {
    for (const [path, text] of enMap) {
      expect(text, path).not.toMatch(/[—–]/);
    }
  });
});
