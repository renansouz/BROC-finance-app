import { describe, expect, it } from "vitest";
import {
  checkRows,
  groupRowErrors,
  type RawRow,
  readSheet,
  SHEET_HEADER,
  SHEET_HEADER_WITH_INSTALLMENTS,
  SHEET_MAX_ROWS,
} from "@/modules/finance/imports/sheet";

const H = SHEET_HEADER.join(";");
const ok = (text: string) => {
  const r = readSheet(text);
  if (!r.ok) throw new Error(`esperava aceitar: ${r.error}`);
  return r.rows;
};

describe("readSheet: the BROC format", () => {
  it("the header is Data;Categoria;Pessoa;Descrição;Valor;Meio", () => {
    expect(H).toBe("Data;Categoria;Pessoa;Descrição;Valor;Meio");
  });

  it("reads semicolon rows, with and without BOM and with CRLF", () => {
    const text = `﻿${H}\r\n05/12/2026;Alimentação;Nós;Mercado;120,50;Pix Leo\r\n`;
    expect(ok(text)).toEqual([
      {
        line: 2,
        date: "05/12/2026",
        category: "Alimentação",
        person: "Nós",
        description: "Mercado",
        amount: "120,50",
        method: "Pix Leo",
      },
    ]);
  });

  it("accepts comma as separator (Google Sheets export)", () => {
    const text = `${H.replaceAll(";", ",")}\n05/12/2026,Moradia,Nós,"Aluguel, dezembro","1.500,00",Pix Leo`;
    expect(ok(text)[0]).toMatchObject({
      description: "Aluguel, dezembro",
      amount: "1.500,00",
    });
  });

  it("double quotes inside a field and blank lines", () => {
    const text = `${H}\n\n05/12/2026;Lazer;Nós;"Pizza ""da casa""";50,00;Pix Leo\n\n`;
    const rows = ok(text);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.description).toBe('Pizza "da casa"');
    expect(rows[0]?.line).toBe(3);
  });

  it.each([
    ["vazio", "", "empty"],
    ["só cabeçalho", H, "empty"],
    [
      "colunas fora de ordem",
      "Categoria;Data;Pessoa;Descrição;Valor;Meio\n1;2;3;4;5;6",
      "header",
    ],
    [
      "coluna faltando",
      "Data;Categoria;Pessoa;Descrição;Valor\n1;2;3;4;5",
      "header",
    ],
    ["coluna a mais", `${H};Extra\n1;2;3;4;5;6;7`, "header"],
    [
      "nome da coluna diferente",
      `${H.replace("Valor", "Preço")}\n1;2;3;4;5;6`,
      "header",
    ],
    ["planilha do Excel (binário)", "PK\u0003\u0004binário", "header"],
  ])("recusa: %s", (_n, text, error) => {
    expect(readSheet(text)).toEqual({ ok: false, error });
  });

  it("rejects a row with the wrong column count, pointing at the row", () => {
    expect(readSheet(`${H}\n05/12/2026;Lazer;Nós;Cinema;50,00`)).toEqual({
      ok: false,
      error: "columns",
      line: 2,
    });
  });

  it("rejects unclosed quotes", () => {
    expect(readSheet(`${H}\n05/12/2026;Lazer;Nós;"Cinema;50,00;Pix`)).toEqual({
      ok: false,
      error: "quote",
      line: 2,
    });
  });

  it("rejects a file with too many rows", () => {
    const body = Array(SHEET_MAX_ROWS + 1)
      .fill("05/12/2026;Lazer;Nós;x;1,00;Pix Leo")
      .join("\n");
    expect(readSheet(`${H}\n${body}`)).toEqual({
      ok: false,
      error: "too_many_rows",
    });
  });
});

const ctx = {
  family: true,
  me: "m-leo",
  categories: new Map([
    ["alimentacao", "c-food"],
    ["lazer", "c-fun"],
  ]),
  people: new Map([
    ["leo", "m-leo"],
    ["ana", "m-ana"],
  ]),
  methods: new Map([
    ["pix leo", "i-pix"],
    ["vr leo", "i-vr"],
  ]),
};
const row = (over: Partial<RawRow> = {}): RawRow => ({
  line: 2,
  date: "05/12/2026",
  category: "Alimentação",
  person: "Nós",
  description: "Mercado",
  amount: "120,50",
  method: "Pix Leo",
  ...over,
});

describe("checkRows: each row is checked against the household", () => {
  it("converts date, amount, category, person and method", () => {
    const r = checkRows([row()], ctx);
    expect(r).toEqual({
      ok: true,
      items: [
        {
          line: 2,
          purchaseDate: "2026-12-05",
          amountMinor: 12_050,
          categoryId: "c-food",
          belongsTo: "shared",
          instrumentId: "i-pix",
          description: "Mercado",
          installments: 1,
        },
      ],
    });
  });

  it("accepts YYYY-MM-DD, category without accents or case, and the importer as 'me'", () => {
    const r = checkRows(
      [row({ date: "2026-12-05", category: " ALIMENTACAO ", person: "leo" })],
      ctx,
    );
    expect(r).toMatchObject({
      ok: true,
      items: [{ purchaseDate: "2026-12-05", belongsTo: "me" }],
    });
  });

  it("another household member becomes their id", () => {
    const r = checkRows([row({ person: "Ana" })], ctx);
    expect(r).toMatchObject({ ok: true, items: [{ belongsTo: "m-ana" }] });
  });

  it.each([
    ["date", { date: "31/02/2026" }, "date"],
    ["date", { date: "2026/12/05" }, "date"],
    ["date", { date: "" }, "date"],
    ["category", { category: "Inventada" }, "category"],
    ["person", { person: "Fulano" }, "person"],
    ["amount", { amount: "abc" }, "amount"],
    ["amount", { amount: "0,00" }, "amount"],
    ["amount", { amount: "-5,00" }, "amount"],
    ["method", { method: "Cartão Que Não Existe" }, "method"],
    ["description", { description: "x".repeat(141) }, "description"],
  ])("recusa %s inválido", (field, over, f) => {
    const r = checkRows([row(over)], ctx);
    expect(r).toMatchObject({ ok: false, errors: [{ line: 2, field: f }] });
    expect(field).toBe(f);
  });

  it("keeps the typed category, person and method that weren't found", () => {
    const r = checkRows(
      [row({ category: "Inventada", person: "Fulano", method: "Crédito" })],
      ctx,
    );
    expect(r).toMatchObject({
      ok: false,
      errors: [
        { line: 2, field: "category", value: "Inventada" },
        { line: 2, field: "person", value: "Fulano" },
        { line: 2, field: "method", value: "Crédito" },
      ],
    });
  });

  it("'Nós' only works in a family household", () => {
    const r = checkRows([row()], { ...ctx, family: false });
    expect(r).toMatchObject({ ok: false, errors: [{ field: "person" }] });
  });

  it("collects errors from every row, not just the first", () => {
    const r = checkRows(
      [
        row({ line: 2, date: "x" }),
        row({ line: 3 }),
        row({ line: 4, amount: "" }),
      ],
      ctx,
    );
    expect(r).toMatchObject({
      ok: false,
      errors: [
        { line: 2, field: "date" },
        { line: 4, field: "amount" },
      ],
    });
  });
});

describe("groupRowErrors: the same issue on many rows becomes one warning", () => {
  it("groups by field and text, with the count and the first row", () => {
    const g = groupRowErrors([
      { line: 2, field: "method", value: "Crédito" },
      { line: 3, field: "method", value: "Crédito" },
      { line: 4, field: "method", value: "Pix" },
      { line: 5, field: "person", value: "Leo" },
      { line: 9, field: "method", value: "Crédito" },
    ]);
    expect(g).toEqual([
      { field: "method", value: "Crédito", count: 3, line: 2 },
      { field: "method", value: "Pix", count: 1, line: 4 },
      { field: "person", value: "Leo", count: 1, line: 5 },
    ]);
  });

  it("errors without text (date, amount, description) stay one per row", () => {
    const g = groupRowErrors([
      { line: 2, field: "date" },
      { line: 3, field: "date" },
    ]);
    expect(g).toEqual([
      { field: "date", count: 1, line: 2 },
      { field: "date", count: 1, line: 3 },
    ]);
  });
});

describe("optional Tipo column: Comum or Fixa", () => {
  const H7 = `${H};Tipo`;

  it("a header with Tipo at the end is accepted and the column goes to each row", () => {
    const rows = ok(
      `${H7}\n05/12/2026;Moradia;Nós;Aluguel;1.500,00;Pix Leo;Fixa\n06/12/2026;Lazer;Nós;Cinema;45,00;Pix Leo;Comum`,
    );
    expect(rows.map((r) => r.kind)).toEqual(["Fixa", "Comum"]);
  });

  it("without the column (old format) it still works and counts as Comum", () => {
    const r = checkRows([row()], ctx);
    expect(r).toMatchObject({ ok: true, items: [{ line: 2 }] });
    if (r.ok) expect(r.items[0]?.fixed).toBeUndefined();
  });

  it("Fixa marks the item as a bill; empty and Comum don't", () => {
    const r = checkRows(
      [
        row({ line: 2, kind: "Fixa" }),
        row({ line: 3, kind: " fixa " }),
        row({ line: 4, kind: "Comum" }),
        row({ line: 5, kind: "" }),
      ],
      ctx,
    );
    expect(r.ok).toBe(true);
    if (r.ok)
      expect(r.items.map((i) => i.fixed ?? false)).toEqual([
        true,
        true,
        false,
        false,
      ]);
  });

  it("rejects a type that isn't Comum or Fixa", () => {
    const r = checkRows([row({ kind: "Mensal" })], ctx);
    expect(r).toMatchObject({
      ok: false,
      errors: [{ line: 2, field: "kind", value: "Mensal" }],
    });
  });

  it("a bill needs a description (the bill name) up to 60 chars", () => {
    const empty = checkRows([row({ kind: "Fixa", description: "" })], ctx);
    expect(empty).toMatchObject({
      ok: false,
      errors: [{ field: "description" }],
    });
    const longa = checkRows(
      [row({ kind: "Fixa", description: "x".repeat(61) })],
      ctx,
    );
    expect(longa).toMatchObject({
      ok: false,
      errors: [{ field: "description" }],
    });
  });
});

describe("optional Parcelas column", () => {
  const HI = SHEET_HEADER_WITH_INSTALLMENTS.join(";");
  const credit = {
    ...ctx,
    creditMethods: new Set(["i-card"]),
    methods: new Map([...ctx.methods, ["cartao leo", "i-card"]]),
  };

  it("the header with Parcelas has Tipo and Parcelas at the end", () => {
    expect(HI).toBe("Data;Categoria;Pessoa;Descrição;Valor;Meio;Tipo;Parcelas");
    const r = ok(`${HI}\n05/12/2026;Lazer;Nós;TV;900,00;Cartão Leo;Comum;3`);
    expect(r[0]).toMatchObject({ kind: "Comum", installments: "3" });
  });

  it("credit card installments come through; empty and 1 are paid in full", () => {
    const r = checkRows(
      [
        row({ method: "Cartão Leo", installments: "3" }),
        row({ line: 3, method: "Cartão Leo", installments: "" }),
        row({ line: 4, method: "Pix Leo", installments: "1" }),
      ],
      credit,
    );
    expect(r.ok && r.items.map((i) => i.installments)).toEqual([3, 1, 1]);
  });

  it("rejects installments outside 1 to 60, non-integers or on a non-credit method", () => {
    for (const installments of ["0", "61", "2,5", "x"]) {
      const r = checkRows(
        [row({ method: "Cartão Leo", installments })],
        credit,
      );
      expect(r).toEqual({
        ok: false,
        errors: [{ line: 2, field: "installments", value: undefined }],
      });
    }
    const pix = checkRows(
      [row({ method: "Pix Leo", installments: "2" })],
      credit,
    );
    expect(pix.ok).toBe(false);
  });
});
