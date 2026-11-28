export type MoneyParseResult =
  | { ok: true; cents: number }
  | { ok: false; reason: "empty" | "invalid" | "too_large" };

export type MoneyOptions = { currency: string; locale: string };

const DEFAULT_OPTIONS: MoneyOptions = { currency: "BRL", locale: "pt-BR" };
const MAX_MINOR = BigInt(Number.MAX_SAFE_INTEGER);

type Spec = {
  digits: number;
  symbol: string;
  symbolFirst: boolean;
  pattern: RegExp;
  groupRemover: RegExp | null;
  formatter: Intl.NumberFormat;
};

const specs = new Map<string, Spec>();

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

// Casas decimais da moeda (BRL 2, JPY 0, KWD 3). Código inválido lança RangeError.
export function currencyMinorDigits(currency: string): number {
  const options = new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
  }).resolvedOptions();
  return options.maximumFractionDigits ?? 2;
}

function specFor({ currency, locale }: MoneyOptions): Spec {
  const key = `${locale}|${currency.toUpperCase()}`;
  const cached = specs.get(key);
  if (cached) {
    return cached;
  }

  const digits = currencyMinorDigits(currency);
  const formatter = new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
  });
  const currencyParts = formatter.formatToParts(1234567);
  const numberParts = new Intl.NumberFormat(locale).formatToParts(1234567.5);

  const group = numberParts.find((p) => p.type === "group")?.value ?? "";
  const decimal = numberParts.find((p) => p.type === "decimal")?.value ?? ".";
  const symbol = currencyParts.find((p) => p.type === "currency")?.value ?? "";
  const symbolIndex = currencyParts.findIndex((p) => p.type === "currency");
  const integerIndex = currencyParts.findIndex((p) => p.type === "integer");

  // Espaço como separador de milhar aceita espaço comum, NBSP e NBSP estreito.
  const groupClass = /^\s$/.test(group)
    ? "[ \\u00a0\\u202f]"
    : escapeRegExp(group);
  const intPattern =
    group === "" ? "\\d+" : `\\d{1,3}(?:${groupClass}\\d{3})+|\\d+`;
  const fracPattern =
    digits > 0 ? `(?:${escapeRegExp(decimal)}(\\d{1,${digits}}))?` : "";

  const spec: Spec = {
    digits,
    symbol,
    symbolFirst: symbolIndex < integerIndex,
    pattern: new RegExp(`^(${intPattern})${fracPattern}$`),
    groupRemover: group === "" ? null : new RegExp(groupClass, "g"),
    formatter,
  };
  specs.set(key, spec);
  return spec;
}

// Entrada de valor no formato do idioma. O separador de milhar só vale em grupos
// de 3 e a fração tem no máximo as casas da moeda. O resultado ("cents") é a
// menor unidade da moeda (centavos no BRL, ienes inteiros no JPY).
export function parseMoneyInput(
  input: string,
  options: MoneyOptions = DEFAULT_OPTIONS,
): MoneyParseResult {
  const spec = specFor(options);

  let text = input.trim();
  if (text === "") {
    return { ok: false, reason: "empty" };
  }
  if (spec.symbol !== "") {
    if (spec.symbolFirst && text.startsWith(spec.symbol)) {
      text = text.slice(spec.symbol.length).trim();
    } else if (!spec.symbolFirst && text.endsWith(spec.symbol)) {
      text = text.slice(0, text.length - spec.symbol.length).trim();
    }
  }

  const match = spec.pattern.exec(text);
  const intPart = match?.[1];
  if (intPart === undefined) {
    return { ok: false, reason: "invalid" };
  }
  const whole = spec.groupRemover
    ? intPart.replace(spec.groupRemover, "")
    : intPart;
  const frac = (match?.[2] ?? "").padEnd(spec.digits, "0");

  const factor = BigInt(`1${"0".repeat(spec.digits)}`);
  const minor = BigInt(whole) * factor + BigInt(frac === "" ? "0" : frac);
  if (minor > MAX_MINOR) {
    return { ok: false, reason: "too_large" };
  }
  return { ok: true, cents: Number(minor) };
}

// Formata a menor unidade da moeda. O valor vai ao Intl como texto decimal
// exato, para não perder precisão perto do teto de inteiro seguro.
export function formatMoney(
  minor: number,
  options: MoneyOptions = DEFAULT_OPTIONS,
): string {
  if (!Number.isSafeInteger(minor)) {
    throw new RangeError(
      "formatMoney espera a menor unidade como inteiro seguro",
    );
  }
  const spec = specFor(options);
  const digits = String(Math.abs(minor)).padStart(spec.digits + 1, "0");
  const cut = digits.length - spec.digits;
  const decimal =
    spec.digits > 0 ? `${digits.slice(0, cut)}.${digits.slice(cut)}` : digits;
  const signed = minor < 0 ? `-${decimal}` : decimal;
  return spec.formatter.format(signed as `${number}`);
}

export function formatBRL(cents: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError("formatBRL espera centavos como inteiro seguro");
  }
  return formatMoney(cents, DEFAULT_OPTIONS);
}
