import type { accountTypeEnum, entryKindEnum } from "@/db/schema/enums";

export type EntryKind = (typeof entryKindEnum.enumValues)[number];
export type AccountType = (typeof accountTypeEnum.enumValues)[number];

// FR-17: de que lado da fronteira da casa fica cada ponta do movimento.
export type Side = "house" | "outside";
export type MovementClass = "transfer" | "expense" | "income";

export function classifyMovement(from: Side, to: Side): MovementClass {
  if (from === "house" && to === "house") return "transfer";
  if (from === "house") return "expense";
  if (to === "house") return "income";
  throw new RangeError("movimento sem nenhuma ponta na casa");
}

// FR-18: o que a conta de benefício (VR) aceita.
export type BenefitRuleCode =
  | "benefit_kind_not_allowed"
  | "benefit_category_not_allowed"
  | "benefit_credit_requires_benefit_account";

export type BenefitCheck = { ok: true } | { ok: false; code: BenefitRuleCode };

const BENEFIT_ACCOUNT_KINDS = new Set<EntryKind>([
  "benefit_credit",
  "expense",
  "refund",
  "adjustment",
]);

export function checkBenefitRules(
  account: { type: AccountType; restricted: boolean },
  kind: EntryKind,
  category: { benefitAllowed: boolean } | null,
): BenefitCheck {
  if (kind === "benefit_credit" && account.type !== "benefit") {
    return { ok: false, code: "benefit_credit_requires_benefit_account" };
  }
  if (account.type !== "benefit") return { ok: true };
  if (!BENEFIT_ACCOUNT_KINDS.has(kind)) {
    return { ok: false, code: "benefit_kind_not_allowed" };
  }
  if (kind === "expense" && !category?.benefitAllowed) {
    return { ok: false, code: "benefit_category_not_allowed" };
  }
  return { ok: true };
}

// FR-19: o disponível livre e o saldo do VR nunca são somados.
// A dívida do cartão de crédito não é dinheiro disponível.
export type BalanceRow = {
  type: AccountType;
  restricted: boolean;
  balanceMinor: number;
};

export type Availability = { freeMinor: number; benefitMinor: number };

export function computeAvailability(rows: BalanceRow[]): Availability {
  let freeMinor = 0;
  let benefitMinor = 0;
  for (const row of rows) {
    if (row.type === "benefit") {
      benefitMinor += row.balanceMinor;
    } else if (!row.restricted && row.type !== "credit_liability") {
      freeMinor += row.balanceMinor;
    }
  }
  return { freeMinor, benefitMinor };
}
