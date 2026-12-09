import { isValidCalendarDate } from "@/lib/dates";
import { parseMoneyInput } from "@/lib/money";
import { MAX_INSTALLMENTS } from "@/modules/finance/credit/installments";

// Strict format only. Anything else is rejected with a reason, which beats guessing
// a column and booking money in the wrong place.

export const SHEET_HEADER = [
  "Data",
  "Categoria",
  "Pessoa",
  "Descrição",
  "Valor",
  "Meio",
] as const;
// Tipo and Parcelas are optional trailing columns.
export const SHEET_HEADER_WITH_KIND = [...SHEET_HEADER, "Tipo"] as const;
export const SHEET_HEADER_WITH_INSTALLMENTS = [
  ...SHEET_HEADER_WITH_KIND,
  "Parcelas",
] as const;
export const BILL_NAME_MAX = 60;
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
  kind?: string; // only with the Tipo column
  installments?: string; // only with the Parcelas column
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

// Quotes protect the separator, "" inside quotes is a quote. null if unclosed.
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

const sameHeader = (
  cols: string[] | null,
  header: readonly string[] = SHEET_HEADER,
) =>
  cols !== null &&
  cols.length === header.length &&
  cols.every((c, i) => c.trim() === header[i]);

export function readSheet(raw: string): ReadResult {
  const text = raw.replace(/^﻿/, "");
  if (text.trim() === "") return { ok: false, error: "empty" };
  const lines = text.split(/\r?\n/);
  const headerAt = lines.findIndex((l) => l.trim() !== "");
  const headerLine = lines[headerAt] ?? "";
  // Longest matching header wins.
  const layouts = [
    SHEET_HEADER_WITH_INSTALLMENTS,
    SHEET_HEADER_WITH_KIND,
    SHEET_HEADER,
  ] as readonly (readonly string[])[];
  let sep: string | undefined;
  let width = 0;
  for (const layout of layouts) {
    sep = [";", ","].find((s) => sameHeader(splitLine(headerLine, s), layout));
    if (sep) {
      width = layout.length;
      break;
    }
  }
  if (!sep) return { ok: false, error: "header" };
  const rows: RawRow[] = [];
  for (let i = headerAt + 1; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (line.trim() === "") continue;
    const cols = splitLine(line, sep);
    if (cols === null) return { ok: false, error: "quote", line: i + 1 };
    if (cols.length !== width)
      return { ok: false, error: "columns", line: i + 1 };
    const [date, category, person, description, amount, method, kind, parcels] =
      cols.map((c) => c.trim()) as [
        string,
        string,
        string,
        string,
        string,
        string,
        string | undefined,
        string | undefined,
      ];
    rows.push({
      line: i + 1,
      date,
      category,
      person,
      description,
      amount,
      method,
      ...(kind === undefined ? {} : { kind }),
      ...(parcels === undefined ? {} : { installments: parcels }),
    });
  }
  if (rows.length === 0) return { ok: false, error: "empty" };
  if (rows.length > SHEET_MAX_ROWS)
    return { ok: false, error: "too_many_rows" };
  return { ok: true, rows };
}

// Compare names ignoring accents, case and extra spaces.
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
  categories: Map<string, string>; // normalized name -> id
  people: Map<string, string>; // normalized name -> member id
  methods: Map<string, string>; // importer's methods, normalized name -> id
  creditMethods?: Set<string>; // ids of credit card methods
};

export type ImportItem = {
  line: number;
  purchaseDate: string;
  amountMinor: number;
  categoryId: string;
  belongsTo: string;
  instrumentId: string;
  description?: string;
  fixed?: true; // Fixa row, becomes a bill
  installments: number; // 1 = paid in full
};

export type RowField =
  | "date"
  | "category"
  | "person"
  | "amount"
  | "method"
  | "description"
  | "kind"
  | "installments";
export type RowError = { line: number; field: RowField; value?: string };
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

// Collect errors from every row so the user fixes everything at once.
export function checkRows(rows: RawRow[], ctx: CheckContext): CheckResult {
  const errors: RowError[] = [];
  const items: ImportItem[] = [];
  for (const r of rows) {
    const bad = (field: RowField, value?: string) =>
      errors.push({ line: r.line, field, value });
    const before = errors.length;
    const purchaseDate = toIsoDate(r.date);
    if (!purchaseDate) bad("date");
    const categoryId = ctx.categories.get(norm(r.category));
    if (!categoryId) bad("category", r.category);
    let belongsTo: string | undefined;
    const who = norm(r.person);
    if (who === "nos") belongsTo = ctx.family ? "shared" : undefined;
    else {
      const memberId = ctx.people.get(who);
      belongsTo = memberId === ctx.me ? "me" : memberId;
    }
    if (!belongsTo) bad("person", r.person);
    const money = parseMoneyInput(r.amount);
    if (!money.ok || money.cents <= 0) bad("amount");
    const instrumentId = ctx.methods.get(norm(r.method));
    if (!instrumentId) bad("method", r.method);
    const kind = norm(r.kind ?? "");
    if (kind !== "" && kind !== "comum" && kind !== "fixa") bad("kind", r.kind);
    const fixed = kind === "fixa";
    if (r.description.length > (fixed ? BILL_NAME_MAX : 140))
      bad("description");
    if (fixed && r.description === "") bad("description");
    const rawParcels = (r.installments ?? "").trim();
    const parcels =
      rawParcels === ""
        ? 1
        : /^\d{1,2}$/.test(rawParcels)
          ? Number(rawParcels)
          : 0;
    if (
      parcels < 1 ||
      parcels > MAX_INSTALLMENTS ||
      (parcels > 1 && !(instrumentId && ctx.creditMethods?.has(instrumentId)))
    )
      bad("installments");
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
        installments: parcels,
        ...(fixed ? { fixed: true as const } : {}),
      });
    }
  }
  return errors.length > 0 ? { ok: false, errors } : { ok: true, items };
}

export type RowErrorGroup = {
  field: RowField;
  value?: string;
  count: number;
  line: number; // first line with this issue
};

// The same missing method on 300 rows becomes one warning with a count.
export function groupRowErrors(errors: RowError[]): RowErrorGroup[] {
  const out: RowErrorGroup[] = [];
  const seen = new Map<string, RowErrorGroup>();
  for (const e of errors) {
    if (e.value === undefined) {
      out.push({ field: e.field, count: 1, line: e.line });
      continue;
    }
    const key = `${e.field}\u0000${e.value}`;
    const hit = seen.get(key);
    if (hit) hit.count += 1;
    else {
      const g = { field: e.field, value: e.value, count: 1, line: e.line };
      seen.set(key, g);
      out.push(g);
    }
  }
  return out;
}
