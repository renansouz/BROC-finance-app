import { validate } from "uuid";
import { z } from "zod";
import { type FormResult, text } from "@/core/forms";
import type { ErrorCode } from "@/core/i18n";
import { isValidCalendarDate } from "@/lib/dates";
import { parseMoneyInput } from "@/lib/money";
import { paymentKinds } from "@/modules/finance/payments/kinds";

const paymentItems = z
  .array(
    z
      .strictObject({
        name: z.string().trim().min(1).max(40),
        kind: z.enum(paymentKinds),
        payer: z.enum(["me", "shared"]),
        closingDay: z.number().int().min(1).max(31).optional(),
        dueDay: z.number().int().min(1).max(31).optional(),
      })
      .refine(
        (i) =>
          (i.closingDay === undefined && i.dueDay === undefined) ||
          i.kind === "credit",
        "days are credit only",
      ),
  )
  .max(12);
export type PaymentItem = z.infer<typeof paymentItems>[number];
// Methods arrive as JSON in a hidden field.
export function parsePayment(
  form: FormData,
): FormResult<{ items: PaymentItem[] }, "items"> {
  const raw = text(form, "items");
  let json: unknown;
  try {
    json = JSON.parse(raw || "[]");
  } catch {
    json = null;
  }
  const parsed = paymentItems.safeParse(json);
  if (!parsed.success)
    return {
      ok: false,
      fieldErrors: { items: "payment.invalid" },
      values: { items: raw },
    };
  if (parsed.data.length === 0) {
    return {
      ok: false,
      fieldErrors: { items: "payment.required" },
      values: { items: raw },
    };
  }
  // Credit needs both days to know which statement an installment lands on.
  if (
    parsed.data.some(
      (i) =>
        i.kind === "credit" &&
        (i.closingDay === undefined || i.dueDay === undefined),
    )
  ) {
    return {
      ok: false,
      fieldErrors: { items: "payment.cardDays" },
      values: { items: raw },
    };
  }
  return { ok: true, data: { items: parsed.data } };
}
export type ExpenseData = {
  amountMinor: number;
  categoryId: string;
  instrumentId: string;
  belongsTo: string;
  purchaseDate: string;
  description?: string;
  installments: number;
  key: string;
};
type ExpenseField =
  | "amount"
  | "categoryId"
  | "instrumentId"
  | "belongsTo"
  | "purchaseDate"
  | "description"
  | "installments";
export function parseExpense(
  form: FormData,
): FormResult<ExpenseData, ExpenseField> {
  const raw = {
    amount: text(form, "amount"),
    categoryId: text(form, "categoryId"),
    instrumentId: text(form, "instrumentId"),
    belongsTo: text(form, "belongsTo"),
    purchaseDate: text(form, "purchaseDate"),
    description: text(form, "description").trim(),
  };
  // Missing means paid in full. Whole numbers 1 to 60 only.
  const rawInstallments = form.has("installments")
    ? text(form, "installments")
    : "1";
  const installments = /^\d{1,2}$/.test(rawInstallments)
    ? Number(rawInstallments)
    : Number.NaN;
  const key = text(form, "key");
  const fieldErrors: Partial<Record<ExpenseField, ErrorCode>> = {};
  const money = parseMoneyInput(raw.amount);
  if (!money.ok || money.cents <= 0) fieldErrors.amount = "expense.amount";
  if (!validate(raw.categoryId)) fieldErrors.categoryId = "expense.category";
  if (!validate(raw.instrumentId)) fieldErrors.instrumentId = "expense.method";
  if (
    !(
      raw.belongsTo === "shared" ||
      raw.belongsTo === "me" ||
      validate(raw.belongsTo)
    )
  ) {
    fieldErrors.belongsTo = "expense.invalid";
  }
  if (!isValidCalendarDate(raw.purchaseDate))
    fieldErrors.purchaseDate = "expense.date";
  if (raw.description.length > 140)
    fieldErrors.description = "expense.description";
  if (!(installments >= 1 && installments <= 60))
    fieldErrors.installments = "expense.installments";
  if (!validate(key)) fieldErrors.belongsTo ??= "expense.invalid";
  if (Object.keys(fieldErrors).length > 0 || !money.ok) {
    return { ok: false, fieldErrors, values: raw };
  }
  return {
    ok: true,
    data: {
      amountMinor: money.cents,
      categoryId: raw.categoryId,
      instrumentId: raw.instrumentId,
      belongsTo: raw.belongsTo,
      purchaseDate: raw.purchaseDate,
      ...(raw.description ? { description: raw.description } : {}),
      installments,
      key,
    },
  };
}
export type StatementPaymentData = {
  cardAccountId: string;
  statementMonth: string;
  fromAccountId: string;
  amountMinor: number;
  paidDate: string;
  key: string;
};
type StatementPaymentField =
  | "amount"
  | "paidDate"
  | "fromAccountId"
  | "statementMonth";
export function parseStatementPayment(
  form: FormData,
): FormResult<StatementPaymentData, StatementPaymentField> {
  const raw = {
    cardAccountId: text(form, "cardAccountId"),
    statementMonth: text(form, "statementMonth"),
    fromAccountId: text(form, "fromAccountId"),
    amount: text(form, "amount"),
    paidDate: text(form, "paidDate"),
    key: text(form, "key"),
  };
  const fieldErrors: Partial<Record<StatementPaymentField, ErrorCode>> = {};
  const money = parseMoneyInput(raw.amount);
  if (!money.ok || money.cents <= 0) fieldErrors.amount = "statement.amount";
  if (!isValidCalendarDate(raw.paidDate))
    fieldErrors.paidDate = "statement.date";
  if (!validate(raw.fromAccountId))
    fieldErrors.fromAccountId = "statement.source";
  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(raw.statementMonth) ||
    !validate(raw.cardAccountId) ||
    !validate(raw.key)
  ) {
    fieldErrors.statementMonth = "statement.invalid";
  }
  if (Object.keys(fieldErrors).length > 0 || !money.ok) {
    return { ok: false, fieldErrors, values: raw };
  }
  return {
    ok: true,
    data: {
      cardAccountId: raw.cardAccountId,
      statementMonth: raw.statementMonth,
      fromAccountId: raw.fromAccountId,
      amountMinor: money.cents,
      paidDate: raw.paidDate,
      key: raw.key,
    },
  };
}
export type BillData = {
  amountKind: "fixed" | "variable";
  instrumentId?: string;
  name: string;
  amountMinor: number;
  categoryId: string;
  belongsTo: string;
  dueDay: number;
  startMonth: string;
  endMonth?: string;
};
type BillField =
  | "instrumentId"
  | "name"
  | "amount"
  | "categoryId"
  | "belongsTo"
  | "dueDay"
  | "startMonth"
  | "endMonth";
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;
export function parseBill(form: FormData): FormResult<BillData, BillField> {
  const raw = {
    name: text(form, "name").trim(),
    amount: text(form, "amount"),
    categoryId: text(form, "categoryId"),
    belongsTo: text(form, "belongsTo") || "shared",
    dueDay: text(form, "dueDay"),
    startMonth: text(form, "startMonth"),
    endMonth: text(form, "endMonth"),
    amountKind: (text(form, "amountKind") === "variable"
      ? "variable"
      : "fixed") as "fixed" | "variable",
    instrumentId: text(form, "instrumentId"),
  };
  const fieldErrors: Partial<Record<BillField, ErrorCode>> = {};
  const money = parseMoneyInput(raw.amount);
  const day = /^\d{1,2}$/.test(raw.dueDay) ? Number(raw.dueDay) : 0;
  if (raw.name.length < 1 || raw.name.length > 60)
    fieldErrors.name = "bill.name";
  if (!money.ok || money.cents <= 0) fieldErrors.amount = "bill.amount";
  if (!validate(raw.categoryId)) fieldErrors.categoryId = "bill.category";
  if (
    !(
      raw.belongsTo === "shared" ||
      raw.belongsTo === "me" ||
      validate(raw.belongsTo)
    )
  ) {
    fieldErrors.belongsTo = "bill.invalid";
  }
  if (day < 1 || day > 31) fieldErrors.dueDay = "bill.day";
  if (raw.instrumentId !== "" && !validate(raw.instrumentId))
    fieldErrors.instrumentId = "bill.method";
  if (!MONTH.test(raw.startMonth)) fieldErrors.startMonth = "bill.month";
  if (
    raw.endMonth !== "" &&
    (!MONTH.test(raw.endMonth) || raw.endMonth < raw.startMonth)
  ) {
    fieldErrors.endMonth = "bill.month";
  }
  if (Object.keys(fieldErrors).length > 0 || !money.ok) {
    return { ok: false, fieldErrors, values: raw };
  }
  return {
    ok: true,
    data: {
      name: raw.name,
      amountMinor: money.cents,
      amountKind: raw.amountKind,
      ...(raw.instrumentId ? { instrumentId: raw.instrumentId } : {}),
      categoryId: raw.categoryId,
      belongsTo: raw.belongsTo,
      dueDay: day,
      startMonth: raw.startMonth,
      ...(raw.endMonth ? { endMonth: raw.endMonth } : {}),
    },
  };
}
export type BillPaymentData = {
  billId: string;
  instrumentId: string;
  amountMinor: number;
  paidDate: string;
  key: string;
};
type BillPaymentField = "amount" | "paidDate" | "instrumentId" | "billId";
export function parseBillPayment(
  form: FormData,
): FormResult<BillPaymentData, BillPaymentField> {
  const raw = {
    billId: text(form, "billId"),
    instrumentId: text(form, "instrumentId"),
    amount: text(form, "amount"),
    paidDate: text(form, "paidDate"),
    key: text(form, "key"),
  };
  const fieldErrors: Partial<Record<BillPaymentField, ErrorCode>> = {};
  const money = parseMoneyInput(raw.amount);
  if (!money.ok || money.cents <= 0) fieldErrors.amount = "bill.amount";
  if (!isValidCalendarDate(raw.paidDate)) fieldErrors.paidDate = "bill.date";
  if (!validate(raw.instrumentId)) fieldErrors.instrumentId = "bill.method";
  if (!validate(raw.billId) || !validate(raw.key)) {
    fieldErrors.billId = "bill.invalid";
  }
  if (Object.keys(fieldErrors).length > 0 || !money.ok) {
    return { ok: false, fieldErrors, values: raw };
  }
  return {
    ok: true,
    data: {
      billId: raw.billId,
      instrumentId: raw.instrumentId,
      amountMinor: money.cents,
      paidDate: raw.paidDate,
      key: raw.key,
    },
  };
}
export type BenefitCreditData = {
  instrumentId: string;
  amountMinor: number;
  date: string;
  key: string;
};
type BenefitCreditField = "amount" | "date" | "instrumentId";
export function parseBenefitCredit(
  form: FormData,
): FormResult<BenefitCreditData, BenefitCreditField> {
  const raw = {
    instrumentId: text(form, "instrumentId"),
    amount: text(form, "amount"),
    date: text(form, "date"),
    key: text(form, "key"),
  };
  const fieldErrors: Partial<Record<BenefitCreditField, ErrorCode>> = {};
  const money = parseMoneyInput(raw.amount);
  if (!money.ok || money.cents <= 0) fieldErrors.amount = "vr.amount";
  if (!isValidCalendarDate(raw.date)) fieldErrors.date = "vr.date";
  if (!validate(raw.instrumentId) || !validate(raw.key))
    fieldErrors.instrumentId = "vr.invalid";
  if (Object.keys(fieldErrors).length > 0 || !money.ok) {
    return { ok: false, fieldErrors, values: raw };
  }
  return {
    ok: true,
    data: {
      instrumentId: raw.instrumentId,
      amountMinor: money.cents,
      date: raw.date,
      key: raw.key,
    },
  };
}
export type IncomeData = {
  name: string;
  amountMinor: number;
  belongsTo: string;
  receiveDay: number;
  startMonth: string;
  endMonth?: string;
};
type IncomeField =
  | "name"
  | "amount"
  | "belongsTo"
  | "receiveDay"
  | "startMonth"
  | "endMonth";
export function parseIncome(
  form: FormData,
): FormResult<IncomeData, IncomeField> {
  const raw = {
    name: text(form, "name").trim(),
    amount: text(form, "amount"),
    belongsTo: text(form, "belongsTo") || "shared",
    receiveDay: text(form, "receiveDay"),
    startMonth: text(form, "startMonth"),
    endMonth: text(form, "endMonth"),
  };
  const fieldErrors: Partial<Record<IncomeField, ErrorCode>> = {};
  const money = parseMoneyInput(raw.amount);
  const day = /^\d{1,2}$/.test(raw.receiveDay) ? Number(raw.receiveDay) : 0;
  if (raw.name.length < 1 || raw.name.length > 60)
    fieldErrors.name = "income.name";
  if (!money.ok || money.cents <= 0) fieldErrors.amount = "income.amount";
  if (
    !(
      raw.belongsTo === "shared" ||
      raw.belongsTo === "me" ||
      validate(raw.belongsTo)
    )
  )
    fieldErrors.belongsTo = "income.invalid";
  if (day < 1 || day > 31) fieldErrors.receiveDay = "income.day";
  if (!MONTH.test(raw.startMonth)) fieldErrors.startMonth = "income.month";
  if (
    raw.endMonth !== "" &&
    (!MONTH.test(raw.endMonth) || raw.endMonth < raw.startMonth)
  )
    fieldErrors.endMonth = "income.month";
  if (Object.keys(fieldErrors).length > 0 || !money.ok)
    return { ok: false, fieldErrors, values: raw };
  return {
    ok: true,
    data: {
      name: raw.name,
      amountMinor: money.cents,
      belongsTo: raw.belongsTo,
      receiveDay: day,
      startMonth: raw.startMonth,
      ...(raw.endMonth ? { endMonth: raw.endMonth } : {}),
    },
  };
}
export type IncomeReceiveData = {
  plannedId: string;
  amountMinor: number;
  receivedDate: string;
};
type IncomeReceiveField = "amount" | "receivedDate" | "plannedId";
export function parseIncomeReceive(
  form: FormData,
): FormResult<IncomeReceiveData, IncomeReceiveField> {
  const raw = {
    plannedId: text(form, "plannedId"),
    amount: text(form, "amount"),
    receivedDate: text(form, "receivedDate"),
  };
  const fieldErrors: Partial<Record<IncomeReceiveField, ErrorCode>> = {};
  const money = parseMoneyInput(raw.amount);
  if (!money.ok || money.cents <= 0) fieldErrors.amount = "income.amount";
  if (!isValidCalendarDate(raw.receivedDate))
    fieldErrors.receivedDate = "income.date";
  if (!validate(raw.plannedId)) fieldErrors.plannedId = "income.invalid";
  if (Object.keys(fieldErrors).length > 0 || !money.ok)
    return { ok: false, fieldErrors, values: raw };
  return {
    ok: true,
    data: {
      plannedId: raw.plannedId,
      amountMinor: money.cents,
      receivedDate: raw.receivedDate,
    },
  };
}
