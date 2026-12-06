import { describe, expect, it } from "vitest";
import {
  checkRows,
  groupRowErrors,
  type RawRow,
  readSheet,
  SHEET_HEADER,
  SHEET_HEADER_WITH_INSTALLMENTS,
  SHEET_MAX_ROWS,
} from "@/domain/imports/sheet";

const H = SHEET_HEADER.join(";");
const ok = (text: string) => {
  const r = readSheet(text);
  if (!r.ok) throw new Error(`esperava aceitar: ${r.error}`);
  return r.rows;
};

describe("readSheet: o padrão do BROC", () => {
  it("o cabeçalho é Data;Categoria;Pessoa;Descrição;Valor;Meio", () => {
    expect(H).toBe("Data;Categoria;Pessoa;Descrição;Valor;Meio");
  });

  it("lê linhas com ponto e vírgula, com e sem BOM e com CRLF", () => {
    const text = `﻿${H}\r\n05/12/2026;Alimentação;Nós;Mercado;120,50;Pix Renan\r\n`;
    expect(ok(text)).toEqual([
      {
        line: 2,
        date: "05/12/2026",
        category: "Alimentação",
        person: "Nós",
        description: "Mercado",
        amount: "120,50",
        method: "Pix Renan",
      },
    ]);
  });

  it("aceita vírgula como separador (planilha exportada do Google)", () => {
    const text = `${H.replaceAll(";", ",")}\n05/12/2026,Moradia,Nós,"Aluguel, dezembro","1.500,00",Pix Renan`;
    expect(ok(text)[0]).toMatchObject({
      description: "Aluguel, dezembro",
      amount: "1.500,00",
    });
  });

  it("aspas duplas dentro do campo e linhas em branco", () => {
    const text = `${H}\n\n05/12/2026;Lazer;Nós;"Pizza ""da casa""";50,00;Pix Renan\n\n`;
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

  it("recusa linha com número de colunas errado, apontando a linha", () => {
    expect(readSheet(`${H}\n05/12/2026;Lazer;Nós;Cinema;50,00`)).toEqual({
      ok: false,
      error: "columns",
      line: 2,
    });
  });

  it("recusa aspas que não fecham", () => {
    expect(readSheet(`${H}\n05/12/2026;Lazer;Nós;"Cinema;50,00;Pix`)).toEqual({
      ok: false,
      error: "quote",
      line: 2,
    });
  });

  it("recusa arquivo com linhas demais", () => {
    const body = Array(SHEET_MAX_ROWS + 1)
      .fill("05/12/2026;Lazer;Nós;x;1,00;Pix Renan")
      .join("\n");
    expect(readSheet(`${H}\n${body}`)).toEqual({
      ok: false,
      error: "too_many_rows",
    });
  });
});

const ctx = {
  family: true,
  me: "m-renan",
  categories: new Map([
    ["alimentacao", "c-food"],
    ["lazer", "c-fun"],
  ]),
  people: new Map([
    ["renan", "m-renan"],
    ["nicole", "m-nicole"],
  ]),
  methods: new Map([
    ["pix renan", "i-pix"],
    ["vr renan", "i-vr"],
  ]),
};
const row = (over: Partial<RawRow> = {}): RawRow => ({
  line: 2,
  date: "05/12/2026",
  category: "Alimentação",
  person: "Nós",
  description: "Mercado",
  amount: "120,50",
  method: "Pix Renan",
  ...over,
});

describe("checkRows: cada linha confere com a casa", () => {
  it("converte data, valor, categoria, pessoa e meio", () => {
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

  it("aceita data AAAA-MM-DD, categoria sem acento/maiúscula e a própria pessoa como 'me'", () => {
    const r = checkRows(
      [row({ date: "2026-12-05", category: " ALIMENTACAO ", person: "renan" })],
      ctx,
    );
    expect(r).toMatchObject({
      ok: true,
      items: [{ purchaseDate: "2026-12-05", belongsTo: "me" }],
    });
  });

  it("outra pessoa da casa vira o id dela", () => {
    const r = checkRows([row({ person: "Nicole" })], ctx);
    expect(r).toMatchObject({ ok: true, items: [{ belongsTo: "m-nicole" }] });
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

  it("guarda o texto digitado de categoria, pessoa e meio que não foram achados", () => {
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

  it("'Nós' só vale em casa de família", () => {
    const r = checkRows([row()], { ...ctx, family: false });
    expect(r).toMatchObject({ ok: false, errors: [{ field: "person" }] });
  });

  it("junta os erros de todas as linhas, não só o primeiro", () => {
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

describe("groupRowErrors: o mesmo problema em muitas linhas vira um aviso só", () => {
  it("agrupa por campo e texto, com a contagem e a primeira linha", () => {
    const g = groupRowErrors([
      { line: 2, field: "method", value: "Crédito" },
      { line: 3, field: "method", value: "Crédito" },
      { line: 4, field: "method", value: "Pix" },
      { line: 5, field: "person", value: "Renan" },
      { line: 9, field: "method", value: "Crédito" },
    ]);
    expect(g).toEqual([
      { field: "method", value: "Crédito", count: 3, line: 2 },
      { field: "method", value: "Pix", count: 1, line: 4 },
      { field: "person", value: "Renan", count: 1, line: 5 },
    ]);
  });

  it("erros sem texto (data, valor, descrição) continuam um por linha", () => {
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

describe("coluna opcional Tipo: Comum ou Fixa", () => {
  const H7 = `${H};Tipo`;

  it("o cabeçalho com Tipo no fim é aceito e a coluna vai para cada linha", () => {
    const rows = ok(
      `${H7}\n05/12/2026;Moradia;Nós;Aluguel;1.500,00;Pix Renan;Fixa\n06/12/2026;Lazer;Nós;Cinema;45,00;Pix Renan;Comum`,
    );
    expect(rows.map((r) => r.kind)).toEqual(["Fixa", "Comum"]);
  });

  it("sem a coluna (o padrão antigo) continua valendo e conta como Comum", () => {
    const r = checkRows([row()], ctx);
    expect(r).toMatchObject({ ok: true, items: [{ line: 2 }] });
    if (r.ok) expect(r.items[0]?.fixed).toBeUndefined();
  });

  it("Fixa marca o item como conta fixa; vazio e Comum não", () => {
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

  it("recusa tipo que não é Comum nem Fixa", () => {
    const r = checkRows([row({ kind: "Mensal" })], ctx);
    expect(r).toMatchObject({
      ok: false,
      errors: [{ line: 2, field: "kind", value: "Mensal" }],
    });
  });

  it("conta fixa precisa de descrição (é o nome da conta) com até 60 letras", () => {
    const sem = checkRows([row({ kind: "Fixa", description: "" })], ctx);
    expect(sem).toMatchObject({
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

describe("coluna opcional Parcelas", () => {
  const HI = SHEET_HEADER_WITH_INSTALLMENTS.join(";");
  const credit = {
    ...ctx,
    creditMethods: new Set(["i-card"]),
    methods: new Map([...ctx.methods, ["cartao renan", "i-card"]]),
  };

  it("o cabeçalho com Parcelas é Tipo e Parcelas no fim", () => {
    expect(HI).toBe("Data;Categoria;Pessoa;Descrição;Valor;Meio;Tipo;Parcelas");
    const r = ok(`${HI}\n05/12/2026;Lazer;Nós;TV;900,00;Cartão Renan;Comum;3`);
    expect(r[0]).toMatchObject({ kind: "Comum", installments: "3" });
  });

  it("parcelas no cartão de crédito entram; vazio e 1 são à vista", () => {
    const r = checkRows(
      [
        row({ method: "Cartão Renan", installments: "3" }),
        row({ line: 3, method: "Cartão Renan", installments: "" }),
        row({ line: 4, method: "Pix Renan", installments: "1" }),
      ],
      credit,
    );
    expect(r.ok && r.items.map((i) => i.installments)).toEqual([3, 1, 1]);
  });

  it("recusa parcelas fora de 1 a 60, não inteiras ou em meio que não é crédito", () => {
    for (const installments of ["0", "61", "2,5", "x"]) {
      const r = checkRows(
        [row({ method: "Cartão Renan", installments })],
        credit,
      );
      expect(r).toEqual({
        ok: false,
        errors: [{ line: 2, field: "installments", value: undefined }],
      });
    }
    const pix = checkRows(
      [row({ method: "Pix Renan", installments: "2" })],
      credit,
    );
    expect(pix.ok).toBe(false);
  });
});
