"use server";
import { redirect } from "next/navigation";
import { validate } from "uuid";
import { z } from "zod";
import { type FormState, logUnexpected, sessionHouse } from "@/core/action-kit";
import { getDb } from "@/core/db/client";
import {
  defaultCategoryNamesAllLocales,
  type ErrorCode,
  messagesFor,
} from "@/core/i18n";
import { isValidCalendarDate, toCalendarDate } from "@/lib/dates";
import {
  BenefitError,
  deleteBenefitCredit,
  recordBenefitCredit,
} from "@/modules/finance/benefits/service";
import {
  BillError,
  createBill,
  deleteBill,
  payBill,
  setBillSkipped,
  updateBill,
} from "@/modules/finance/bills/service";
import {
  addCategory,
  CategoryError,
  removeCategory,
  renameCategory,
} from "@/modules/finance/categories/service";
import {
  payStatement,
  StatementPaymentError,
} from "@/modules/finance/credit/statement-payments";
import {
  deleteExpense,
  ExpenseError,
  recordExpense,
  refundExpense,
  updateExpense,
} from "@/modules/finance/expenses/service";
import {
  ImportError,
  importSheet,
  undoImport,
} from "@/modules/finance/imports/service";
import { SHEET_MAX_BYTES } from "@/modules/finance/imports/sheet";
import {
  createIncome,
  deleteIncome,
  IncomeError,
  receiveIncome,
  setIncomeSkipped,
  undoIncomeReceived,
  updateIncome,
} from "@/modules/finance/income/service";
import { LedgerError } from "@/modules/finance/ledger/service";
import { paymentKinds } from "@/modules/finance/payments/kinds";
import {
  createPaymentMethods,
  deletePaymentMethod,
  PaymentError,
  renamePaymentMethod,
} from "@/modules/finance/payments/service";
import {
  parseBenefitCredit,
  parseBill,
  parseBillPayment,
  parseExpense,
  parseIncome,
  parseIncomeReceive,
  parsePayment,
  parseStatementPayment,
} from "./forms";

export async function paymentAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("payment");
  const parsed = parsePayment(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  try {
    await createPaymentMethods(
      getDb(),
      house.workspaceId,
      house.memberId,
      parsed.data,
    );
  } catch (err) {
    logUnexpected("payment", err);
    return {
      formError: "system",
      values: { items: JSON.stringify(parsed.data.items) },
    };
  }
  redirect(house.role === "owner" ? "/comecar/categorias" : "/app");
}
export async function expenseAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("done");
  const parsed = parseExpense(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  try {
    await recordExpense(
      getDb(),
      { workspaceId: house.workspaceId, memberId: house.memberId },
      parsed.data,
    );
  } catch (err) {
    const values = Object.fromEntries(
      [...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]),
    );
    if (err instanceof ExpenseError && err.code === "instrument_not_yours") {
      return { fieldErrors: { instrumentId: "expense.method" }, values };
    }
    if (
      err instanceof ExpenseError &&
      err.code === "installments_need_credit"
    ) {
      return {
        fieldErrors: { installments: "expense.installmentsNeedCredit" },
        values,
      };
    }
    if (err instanceof ExpenseError && err.code === "card_profile_missing") {
      return { fieldErrors: { installments: "expense.cardDays" }, values };
    }
    if (err instanceof LedgerError && err.code.startsWith("benefit")) {
      return { fieldErrors: { categoryId: "expense.benefit" }, values };
    }
    logUnexpected("expense", err);
    return { formError: "system", values };
  }
  redirect("/app?logged=1");
}
export async function updateExpenseAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("done");
  const id = form.get("id")?.toString() ?? "";
  const parsed = parseExpense(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  const { key: _key, ...data } = parsed.data;
  try {
    await updateExpense(
      getDb(),
      { workspaceId: house.workspaceId, memberId: house.memberId },
      id,
      data,
    );
  } catch (err) {
    const values = Object.fromEntries(
      [...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]),
    );
    if (err instanceof ExpenseError && err.code === "expense_not_found")
      redirect("/app");
    if (err instanceof ExpenseError && err.code === "instrument_not_yours") {
      return { fieldErrors: { instrumentId: "expense.method" }, values };
    }
    if (
      err instanceof ExpenseError &&
      err.code === "installments_need_credit"
    ) {
      return {
        fieldErrors: { installments: "expense.installmentsNeedCredit" },
        values,
      };
    }
    if (err instanceof ExpenseError && err.code === "card_profile_missing") {
      return { fieldErrors: { installments: "expense.cardDays" }, values };
    }
    if (err instanceof LedgerError && err.code.startsWith("benefit")) {
      return { fieldErrors: { categoryId: "expense.benefit" }, values };
    }
    logUnexpected("edit-expense", err);
    return { formError: "system", values };
  }
  redirect("/app?updated=1");
}
export async function deleteExpenseAction(form: FormData) {
  const house = await sessionHouse("done");
  const id = form.get("id")?.toString() ?? "";
  try {
    await deleteExpense(
      getDb(),
      { workspaceId: house.workspaceId, memberId: house.memberId },
      id,
    );
  } catch (err) {
    if (!(err instanceof ExpenseError)) logUnexpected("delete-expense", err);
    redirect("/app");
  }
  redirect("/app?deleted=1");
}
export async function payStatementAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("done");
  const parsed = parseStatementPayment(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  try {
    await payStatement(
      getDb(),
      { workspaceId: house.workspaceId, memberId: house.memberId },
      parsed.data,
    );
  } catch (err) {
    const values = Object.fromEntries(
      [...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]),
    );
    if (err instanceof StatementPaymentError) {
      if (err.code === "amount_exceeds_open")
        return { fieldErrors: { amount: "statement.tooMuch" }, values };
      if (err.code === "invalid_source")
        return { fieldErrors: { fromAccountId: "statement.source" }, values };
      redirect("/app/faturas");
    }
    logUnexpected("pay-statement", err);
    return { formError: "system", values };
  }
  redirect("/app/faturas?paid=1");
}
export async function refundExpenseAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("done");
  const id = form.get("id")?.toString() ?? "";
  const refundDate = form.get("refundDate")?.toString() ?? "";
  const key = form.get("key")?.toString() ?? "";
  const values = { refundDate };
  if (!isValidCalendarDate(refundDate) || !validate(id) || !validate(key)) {
    return { fieldErrors: { refundDate: "expense.date" }, values };
  }
  try {
    await refundExpense(
      getDb(),
      { workspaceId: house.workspaceId, memberId: house.memberId },
      { id, refundDate, key },
    );
  } catch (err) {
    if (err instanceof ExpenseError) {
      if (err.code === "refund_before_purchase")
        return { fieldErrors: { refundDate: "expense.refundBefore" }, values };
      redirect("/app");
    }
    logUnexpected("refund", err);
    return { formError: "system", values };
  }
  redirect("/app?refunded=1");
}
const billActor = (house: { workspaceId: string; memberId: string }) => ({
  workspaceId: house.workspaceId,
  memberId: house.memberId,
});
function formValues(form: FormData) {
  return Object.fromEntries(
    [...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]),
  );
}
export async function createBillAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("done");
  const parsed = parseBill(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  try {
    await createBill(
      getDb(),
      billActor(house),
      parsed.data,
      toCalendarDate(new Date(), house.timezone),
    );
  } catch (err) {
    const values = formValues(form);
    if (err instanceof BillError && err.code === "instrument_not_yours")
      return { fieldErrors: { instrumentId: "bill.method" }, values };
    if (err instanceof ExpenseError && err.code === "shared_needs_family")
      return { fieldErrors: { belongsTo: "bill.invalid" }, values };
    logUnexpected("create-bill", err);
    return { formError: "system", values };
  }
  redirect("/app/contas?created=1");
}
export async function updateBillAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("done");
  const id = form.get("id")?.toString() ?? "";
  const parsed = parseBill(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  try {
    await updateBill(
      getDb(),
      billActor(house),
      id,
      parsed.data,
      toCalendarDate(new Date(), house.timezone),
    );
  } catch (err) {
    const values = formValues(form);
    if (err instanceof BillError && err.code === "instrument_not_yours")
      return { fieldErrors: { instrumentId: "bill.method" }, values };
    if (err instanceof BillError) redirect("/app/contas");
    if (err instanceof ExpenseError && err.code === "shared_needs_family")
      return { fieldErrors: { belongsTo: "bill.invalid" }, values };
    logUnexpected("update-bill", err);
    return { formError: "system", values };
  }
  redirect("/app/contas?updated=1");
}
export async function deleteBillAction(form: FormData) {
  const house = await sessionHouse("done");
  try {
    await deleteBill(
      getDb(),
      billActor(house),
      form.get("id")?.toString() ?? "",
    );
  } catch (err) {
    if (!(err instanceof BillError)) logUnexpected("delete-bill", err);
    redirect("/app/contas");
  }
  redirect("/app/contas?deleted=1");
}
export async function payBillAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("done");
  const parsed = parseBillPayment(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  try {
    await payBill(getDb(), billActor(house), parsed.data);
  } catch (err) {
    const values = formValues(form);
    if (err instanceof BillError) {
      if (err.code === "instrument_not_yours")
        return { fieldErrors: { instrumentId: "bill.method" }, values };
      redirect("/app/contas");
    }
    logUnexpected("pay-bill", err);
    return { formError: "system", values };
  }
  redirect("/app/contas?paid=1");
}
export async function skipBillAction(form: FormData) {
  const house = await sessionHouse("done");
  try {
    await setBillSkipped(
      getDb(),
      billActor(house),
      form.get("billId")?.toString() ?? "",
      form.get("skipped")?.toString() === "1",
    );
  } catch (err) {
    if (!(err instanceof BillError)) logUnexpected("skip-bill", err);
  }
  redirect("/app/contas");
}
export async function benefitCreditAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("done");
  const parsed = parseBenefitCredit(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  try {
    await recordBenefitCredit(
      getDb(),
      { workspaceId: house.workspaceId, memberId: house.memberId },
      {
        instrumentId: parsed.data.instrumentId,
        amountMinor: parsed.data.amountMinor,
        date: parsed.data.date,
        key: parsed.data.key,
      },
    );
  } catch (err) {
    const values = Object.fromEntries(
      [...form.entries()].map(([k, v]) => [k, typeof v === "string" ? v : ""]),
    );
    if (err instanceof BenefitError)
      return { fieldErrors: { instrumentId: "vr.invalid" }, values };
    logUnexpected("benefit-topup", err);
    return { formError: "system", values };
  }
  redirect("/app/vr?topup=1");
}
export async function undoBenefitCreditAction(form: FormData) {
  const house = await sessionHouse("done");
  try {
    await deleteBenefitCredit(
      getDb(),
      { workspaceId: house.workspaceId, memberId: house.memberId },
      form.get("id")?.toString() ?? "",
    );
  } catch (err) {
    if (!(err instanceof BenefitError)) logUnexpected("undo-topup", err);
    redirect("/app/vr");
  }
  redirect("/app/vr?undone=1");
}
export type ImportState = {
  formError?: ErrorCode;
  sheetError?: "empty" | "header" | "columns" | "quote" | "too_many_rows";
  line?: number;
  rules?: boolean;
  duplicate?: boolean;
  rowErrors?: { line: number; field: string; value?: string }[];
};
export async function importSheetAction(
  _: ImportState,
  form: FormData,
): Promise<ImportState> {
  const house = await sessionHouse("done");
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0)
    return { formError: "sheet.noFile" };
  if (file.size > SHEET_MAX_BYTES) return { formError: "sheet.tooBig" };
  let result: Awaited<ReturnType<typeof importSheet>>;
  try {
    result = await importSheet(
      getDb(),
      { workspaceId: house.workspaceId, memberId: house.memberId },
      {
        text: await file.text(),
        family: house.kind === "family",
        categoryLabels: messagesFor("pt-BR").categories,
      },
    );
  } catch (err) {
    logUnexpected("import", err);
    return { formError: "system" };
  }
  if (result.ok) redirect(`/app/importar?ok=${result.imported}`);
  if (result.reason === "sheet")
    return { sheetError: result.error, line: result.line };
  if (result.reason === "rows") return { rowErrors: result.errors };
  if (result.reason === "rules") return { rules: true, line: result.line };
  return { duplicate: true };
}
export async function undoImportAction(form: FormData) {
  const house = await sessionHouse("done");
  try {
    await undoImport(
      getDb(),
      { workspaceId: house.workspaceId, memberId: house.memberId },
      form.get("id")?.toString() ?? "",
    );
  } catch (err) {
    if (!(err instanceof ImportError)) logUnexpected("undo-import", err);
    redirect("/app/importar");
  }
  redirect("/app/importar?undone=1");
}
const CATEGORY_PAGES = {
  comecar: "/comecar/categorias",
  conta: "/app/conta/categorias",
} as const;
function categoryBack(form: FormData) {
  const from = form.get("from");
  return from === "comecar" ? CATEGORY_PAGES.comecar : CATEGORY_PAGES.conta;
}
function categoryError(err: unknown): ErrorCode | null {
  if (!(err instanceof CategoryError)) return null;
  switch (err.code) {
    case "invalid_name":
      return "category.invalid";
    case "name_taken":
      return "category.taken";
    case "too_many":
      return "category.tooMany";
    case "last_category":
      return "category.last";
    default:
      return "category.gone";
  }
}
function defaultCategoryNames() {
  return defaultCategoryNamesAllLocales();
}
async function categoryActor() {
  const house = await sessionHouse("done");
  return { workspaceId: house.workspaceId, memberId: house.memberId };
}
export async function addCategoryAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await categoryActor();
  const name = String(form.get("name") ?? "");
  try {
    await addCategory(getDb(), actor, name, defaultCategoryNames());
  } catch (err) {
    const code = categoryError(err);
    if (code) return { fieldErrors: { name: code }, values: { name } };
    logUnexpected("category-add", err);
    return { formError: "system", values: { name } };
  }
  redirect(categoryBack(form));
}
export async function renameCategoryAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await categoryActor();
  const id = String(form.get("id") ?? "");
  const name = String(form.get("name") ?? "");
  if (!validate(id)) return { fieldErrors: { name: "category.gone" } };
  try {
    await renameCategory(getDb(), actor, id, name, defaultCategoryNames());
  } catch (err) {
    const code = categoryError(err);
    if (code) return { fieldErrors: { name: code }, values: { name } };
    logUnexpected("category-rename", err);
    return { formError: "system", values: { name } };
  }
  redirect(categoryBack(form));
}
export async function removeCategoryAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const actor = await categoryActor();
  const id = String(form.get("id") ?? "");
  if (!validate(id)) return { formError: "category.gone" };
  try {
    await removeCategory(getDb(), actor, id);
  } catch (err) {
    const code = categoryError(err);
    if (code) return { formError: code };
    logUnexpected("category-remove", err);
    return { formError: "system" };
  }
  redirect(categoryBack(form));
}

export async function createIncomeAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("done");
  const parsed = parseIncome(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  try {
    await createIncome(
      getDb(),
      billActor(house),
      parsed.data,
      toCalendarDate(new Date(), house.timezone),
    );
  } catch (err) {
    const values = formValues(form);
    if (err instanceof ExpenseError && err.code === "shared_needs_family")
      return { fieldErrors: { belongsTo: "income.invalid" }, values };
    logUnexpected("create-income", err);
    return { formError: "system", values };
  }
  redirect("/app/receitas?created=1");
}
export async function updateIncomeAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("done");
  const id = form.get("id")?.toString() ?? "";
  const parsed = parseIncome(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  try {
    await updateIncome(
      getDb(),
      billActor(house),
      id,
      parsed.data,
      toCalendarDate(new Date(), house.timezone),
    );
  } catch (err) {
    if (err instanceof IncomeError) redirect("/app/receitas");
    const values = formValues(form);
    if (err instanceof ExpenseError && err.code === "shared_needs_family")
      return { fieldErrors: { belongsTo: "income.invalid" }, values };
    logUnexpected("update-income", err);
    return { formError: "system", values };
  }
  redirect("/app/receitas?updated=1");
}
export async function deleteIncomeAction(form: FormData) {
  const house = await sessionHouse("done");
  try {
    await deleteIncome(
      getDb(),
      billActor(house),
      form.get("id")?.toString() ?? "",
    );
  } catch (err) {
    if (!(err instanceof IncomeError)) logUnexpected("delete-income", err);
    redirect("/app/receitas");
  }
  redirect("/app/receitas?deleted=1");
}
export async function receiveIncomeAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("done");
  const parsed = parseIncomeReceive(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  try {
    await receiveIncome(getDb(), billActor(house), parsed.data);
  } catch (err) {
    if (err instanceof IncomeError) redirect("/app/receitas");
    logUnexpected("receive-income", err);
    return { formError: "system", values: formValues(form) };
  }
  redirect("/app/receitas?received=1");
}
export async function incomeStateAction(form: FormData) {
  const house = await sessionHouse("done");
  const id = form.get("plannedId")?.toString() ?? "";
  const action = form.get("state")?.toString();
  try {
    if (action === "undo")
      await undoIncomeReceived(getDb(), billActor(house), id);
    else await setIncomeSkipped(getDb(), billActor(house), id, action === "1");
  } catch (err) {
    if (!(err instanceof IncomeError)) logUnexpected("income-state", err);
  }
  redirect("/app/receitas");
}

export type AddMethodResult =
  | { ok: true; id: string; name: string; credit: boolean }
  | { ok: false; error: ErrorCode };
// Called straight from the client, no redirect, so the expense form stays open.
export async function addMethodAction(input: {
  name: string;
  kind: string;
  payer: string;
  closingDay?: number;
  dueDay?: number;
}): Promise<AddMethodResult> {
  const house = await sessionHouse("done");
  const kind = paymentKinds.find((k) => k === input.kind);
  const payer = input.payer === "shared" ? "shared" : "me";
  const name = String(input.name ?? "").trim();
  if (!kind || name.length < 1 || name.length > 40)
    return { ok: false, error: "method.invalid" };
  if (kind === "credit" && (!input.closingDay || !input.dueDay))
    return { ok: false, error: "method.days" };
  try {
    const [id] = await createPaymentMethods(
      getDb(),
      house.workspaceId,
      house.memberId,
      {
        items: [
          {
            name,
            kind,
            payer,
            ...(kind === "credit"
              ? { closingDay: input.closingDay, dueDay: input.dueDay }
              : {}),
          },
        ],
      },
    );
    return { ok: true, id: id as string, name, credit: kind === "credit" };
  } catch (err) {
    if (err instanceof PaymentError || err instanceof z.ZodError)
      return { ok: false, error: "method.invalid" };
    logUnexpected("method-add", err);
    return { ok: false, error: "system" };
  }
}
function methodError(err: unknown): ErrorCode | null {
  if (err instanceof z.ZodError) return "method.invalid";
  if (!(err instanceof PaymentError)) return null;
  if (err.code === "name_taken") return "method.taken";
  if (err.code === "last_method") return "method.last";
  if (err.code === "method_not_found") return "method.gone";
  return "method.invalid";
}
export async function renameMethodAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("done");
  const name = String(form.get("name") ?? "");
  try {
    await renamePaymentMethod(
      getDb(),
      billActor(house),
      String(form.get("id") ?? ""),
      name,
    );
  } catch (err) {
    const code = methodError(err);
    if (code) return { fieldErrors: { name: code }, values: { name } };
    logUnexpected("method-rename", err);
    return { formError: "system", values: { name } };
  }
  redirect("/app/conta/pagamentos");
}
export async function deleteMethodAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("done");
  try {
    await deletePaymentMethod(
      getDb(),
      billActor(house),
      String(form.get("id") ?? ""),
    );
  } catch (err) {
    const code = methodError(err);
    if (code) return { formError: code };
    logUnexpected("method-delete", err);
    return { formError: "system" };
  }
  redirect("/app/conta/pagamentos");
}
