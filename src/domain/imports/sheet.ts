import { isValidCalendarDate } from "@/lib/dates";
import { parseMoneyInput } from "@/lib/money";

// Importar planilha (E10). O BROC só aceita o padrão dele, na ordem das colunas. Qualquer
// coisa fora disso é recusada inteira, com o motivo: melhor recusar do que adivinhar
// uma coluna e gravar dinheiro no lugar errado.

export const SHEET_HEADER = [
  "Data",
  "Categoria",
  "Pessoa",
  "Descrição",
  "Valor",
  "Meio",
] as const;
export const SHEET_MAX_ROWS = 2000;
export const SHEET_MAX_BYTES = 512 * 1024;

export type RawRow = {
  line: number;
  date: string;
  category: string;
  person: string;
  description: string;
  amount: string;
  method: string;
};

export type SheetError =
  | "empty"
  | "header"
  | "columns"
  | "quote"
  | "too_many_rows";
export type ReadResult =
  | { ok: true; rows: RawRow[] }
  | { ok: false; error: SheetError; line?: number };

// Separa uma linha em campos. Aspas duplas protegem o separador; "" dentro das aspas
// vira uma aspa. Devolve null se as aspas não fecham.
function splitLine(line: string, sep: string): string[] | null {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line.charAt(i);
    if (quoted) {
      if (ch === '"') {
        if (line.charAt(i + 1) === '"') {
          cur += '"';
          i++;
        } else quoted = false;
      } else cur += ch;
    } else if (ch === '"' && cur === "") quoted = true;
    else if (ch === sep) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (quoted) return null;
  out.push(cur);
  return out;
}

const sameHeader = (cols: string[] | null) =>
  cols !== null &&
  cols.length === SHEET_HEADER.length &&
  cols.every((c, i) => c.trim() === SHEET_HEADER[i]);

export function readSheet(raw: string): ReadResult {
  const text = raw.replace(/^﻿/, "");
  if (text.trim() === "") return { ok: false, error: "empty" };
  const lines = text.split(/\r?\n/);
  const headerAt = lines.findIndex((l) => l.trim() !== "");
  const headerLine = lines[headerAt] ?? "";
  const sep = [";", ","].find((s) => sameHeader(splitLine(headerLine, s)));
  if (!sep) return { ok: false, error: "header" };
  const rows: RawRow[] = [];
  for (let i = headerAt + 1; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (line.trim() === "") continue;
    const cols = splitLine(line, sep);
    if (cols === null) return { ok: false, error: "quote", line: i + 1 };
    if (cols.length !== SHEET_HEADER.length)
      return { ok: false, error: "columns", line: i + 1 };
    const [date, category, person, description, amount, method] = cols.map(
      (c) => c.trim(),
    ) as [string, string, string, string, string, string];
    rows.push({
      line: i + 1,
      date,
      category,
      person,
      description,
      amount,
      method,
    });
  }
  if (rows.length === 0) return { ok: false, error: "empty" };
  if (rows.length > SHEET_MAX_ROWS)
    return { ok: false, error: "too_many_rows" };
  return { ok: true, rows };
}

// Para comparar nomes sem ligar para acento, maiúscula ou espaço sobrando.
export const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();

export type CheckContext = {
  family: boolean;
  me: string;
  categories: Map<string, string>; // nome normalizado -> id
  people: Map<string, string>; // nome normalizado -> id do membro
  methods: Map<string, string>; // nome normalizado do meio de quem importa -> id
};

export type ImportItem = {
  line: number;
  purchaseDate: string;
  amountMinor: number;
  categoryId: string;
  belongsTo: string;
  instrumentId: string;
  description?: string;
};

export type RowField =
  | "date"
  | "category"
  | "person"
  | "amount"
  | "method"
  | "description";
export type RowError = { line: number; field: RowField };
export type CheckResult =
  | { ok: true; items: ImportItem[] }
  | { ok: false; errors: RowError[] };

function toIsoDate(value: string): string | null {
  const br = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  const iso = br ? `${br[3]}-${br[2]}-${br[1]}` : value;
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && isValidCalendarDate(iso)
    ? iso
    : null;
}

// Confere cada linha com a casa. Junta os erros de todas as linhas: quem importa vê
// tudo o que precisa arrumar de uma vez, não um erro por tentativa.
export function checkRows(rows: RawRow[], ctx: CheckContext): CheckResult {
  const errors: RowError[] = [];
  const items: ImportItem[] = [];
  for (const r of rows) {
    const bad = (field: RowField) => errors.push({ line: r.line, field });
    const before = errors.length;
    const purchaseDate = toIsoDate(r.date);
    if (!purchaseDate) bad("date");
    const categoryId = ctx.categories.get(norm(r.category));
    if (!categoryId) bad("category");
    let belongsTo: string | undefined;
    const who = norm(r.person);
    if (who === "nos") belongsTo = ctx.family ? "shared" : undefined;
    else {
      const memberId = ctx.people.get(who);
      belongsTo = memberId === ctx.me ? "me" : memberId;
    }
    if (!belongsTo) bad("person");
    const money = parseMoneyInput(r.amount);
    if (!money.ok || money.cents <= 0) bad("amount");
    const instrumentId = ctx.methods.get(norm(r.method));
    if (!instrumentId) bad("method");
    if (r.description.length > 140) bad("description");
    if (
      errors.length === before &&
      purchaseDate &&
      categoryId &&
      belongsTo &&
      instrumentId &&
      money.ok
    ) {
      items.push({
        line: r.line,
        purchaseDate,
        amountMinor: money.cents,
        categoryId,
        belongsTo,
        instrumentId,
        description: r.description || undefined,
      });
    }
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, items };
}
