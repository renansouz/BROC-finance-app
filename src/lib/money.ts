export type MoneyParseResult =
  | { ok: true; cents: number }
  | { ok: false; reason: "empty" | "invalid" | "too_large" };

const NBSP = "\u00a0";
const MAX_CENTS = BigInt(Number.MAX_SAFE_INTEGER);

// Formato pt-BR: vírgula decimal (1 ou 2 casas); ponto só como milhar,
// em grupos de 3. "245.90" e "1,234.56" são ambíguos e ficam de fora.
const MONEY_PATTERN = /^(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/;

export function parseMoneyInput(input: string): MoneyParseResult {
  let text = input.trim();
  if (text === "") {
    return { ok: false, reason: "empty" };
  }
  if (text.startsWith("R$")) {
    text = text.slice(2).trim();
  }

  const match = MONEY_PATTERN.exec(text);
  const intPart = match?.[1];
  if (intPart === undefined) {
    return { ok: false, reason: "invalid" };
  }
  const fracPart = (match?.[2] ?? "").padEnd(2, "0");

  const cents =
    BigInt(intPart.replaceAll(".", "")) * BigInt(100) + BigInt(fracPart);
  if (cents > MAX_CENTS) {
    return { ok: false, reason: "too_large" };
  }
  return { ok: true, cents: Number(cents) };
}

export function formatBRL(cents: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError("formatBRL espera centavos como inteiro seguro");
  }
  const abs = Math.abs(cents);
  const rest = abs % 100;
  const reais = (abs - rest) / 100;
  const grouped = String(reais).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  const sign = cents < 0 ? "-" : "";
  return `${sign}R$${NBSP}${grouped},${String(rest).padStart(2, "0")}`;
}
