"use server";

import { APIError } from "better-auth/api";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { validate } from "uuid";
import { z } from "zod";
import { getDb } from "@/db/client";
import { deleteAccount } from "@/domain/account/service";
import {
  BenefitError,
  deleteBenefitCredit,
  recordBenefitCredit,
} from "@/domain/benefits/service";
import {
  BillError,
  createBill,
  deleteBill,
  payBill,
  setBillSkipped,
  updateBill,
} from "@/domain/bills/service";
import {
  addCategory,
  CategoryError,
  removeCategory,
  renameCategory,
} from "@/domain/categories/service";
import {
  payStatement,
  StatementPaymentError,
} from "@/domain/credit/statement-payments";
import {
  deleteExpense,
  ExpenseError,
  recordExpense,
  refundExpense,
  updateExpense,
} from "@/domain/expenses/service";
import {
  addPeople,
  createFirstHouse,
  onboardingStep,
  renameMember,
} from "@/domain/households/service";
import { ImportError, importSheet, undoImport } from "@/domain/imports/service";
import { SHEET_MAX_BYTES } from "@/domain/imports/sheet";
import {
  createIncome,
  deleteIncome,
  IncomeError,
  receiveIncome,
  setIncomeSkipped,
  undoIncomeReceived,
  updateIncome,
} from "@/domain/income/service";
import {
  acceptInvite,
  createInvite,
  InviteError,
  revokeInvite,
} from "@/domain/invites/service";
import { LedgerError } from "@/domain/ledger/service";
import { getUserLocale, setUserLocale } from "@/domain/locale/service";
import { paymentKinds } from "@/domain/payments/kinds";
import {
  createPaymentMethods,
  deletePaymentMethod,
  PaymentError,
  renamePaymentMethod,
} from "@/domain/payments/service";
import {
  defaultCategoryNamesAllLocales,
  type ErrorCode,
  messagesFor,
} from "@/i18n";
import { LANG_COOKIE, type Locale, parseLocale } from "@/i18n/config";
import { getLocale } from "@/i18n/server";
import { parseAuthEnv } from "@/lib/auth-config";
import { getAuth, mailEnabled } from "@/lib/auth-server";
import { isValidCalendarDate, toCalendarDate } from "@/lib/dates";
import {
  afterSignUpPath,
  parseBenefitCredit,
  parseBill,
  parseBillPayment,
  parseExpense,
  parseForgot,
  parseIncome,
  parseIncomeReceive,
  parsePayment,
  parsePeople,
  parseProfile,
  parseReset,
  parseSignIn,
  parseSignUp,
  parseStart,
  parseStatementPayment,
  safeNext,
} from "@/lib/forms";
import { stepPath } from "@/lib/onboarding";
import { getCurrentUser } from "@/lib/session";

// Ações devolvem códigos de erro; a tela traduz.
export type FormState = {
  fieldErrors?: Partial<Record<string, ErrorCode>>;
  formError?: ErrorCode;
  values?: Record<string, string | undefined>;
};

// Erro inesperado: registra só o tipo, nunca e-mail nem senha.
function logUnexpected(where: string, err: unknown) {
  console.error(`[${where}]`, err instanceof Error ? err.name : typeof err);
}

const YEAR_SECONDS = 60 * 60 * 24 * 365;

async function rememberLanguage(locale: Locale) {
  (await cookies()).set(LANG_COOKIE, locale, {
    path: "/",
    maxAge: YEAR_SECONDS,
    sameSite: "lax",
  });
}

// Idioma do aparelho (cookie) e, se a pessoa já entrou, o da conta. Serve ao seletor
// da tela de entrar e ao da conta.
export async function setLanguageAction(form: FormData): Promise<void> {
  const locale = parseLocale(form.get("locale"));
  await rememberLanguage(locale);
  const user = await getCurrentUser();
  if (user) await setUserLocale(getDb(), user.id, locale);
}

export async function signUpAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const parsed = parseSignUp(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  const { name, email, password } = parsed.data;
  const after = afterSignUpPath(form.get("next")?.toString());
  try {
    const h = await headers();
    const { user } = await getAuth().api.signUpEmail({
      body: { name, email, password },
      headers: h,
    });
    await setUserLocale(getDb(), user.id, await getLocale());
  } catch (err) {
    if (err instanceof APIError) {
      if (err.statusCode === 429)
        return { formError: "auth.tooMany", values: { name, email } };
      if (String(err.body?.code).startsWith("USER_ALREADY_EXISTS")) {
        return {
          fieldErrors: { email: "email.taken" },
          values: { name, email },
        };
      }
    }
    logUnexpected("cadastro", err);
    return { formError: "system", values: { name, email } };
  }
  redirect(after);
}

export async function signInAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const parsed = parseSignIn(form);
  const next = safeNext(form.get("next")?.toString());
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  const { email, password } = parsed.data;
  try {
    const h = await headers();
    const { user } = await getAuth().api.signInEmail({
      body: { email, password },
      headers: h,
    });
    await rememberLanguage(await getUserLocale(getDb(), user.id));
  } catch (err) {
    if (err instanceof APIError) {
      if (err.statusCode === 429)
        return { formError: "auth.tooMany", values: { email } };
      if (err.statusCode === 401 || err.statusCode === 400) {
        return { formError: "auth.invalid", values: { email } };
      }
    }
    logUnexpected("entrar", err);
    return { formError: "system", values: { email } };
  }
  redirect(next);
}

// Começo: sozinho (a casa leva o nome da pessoa, que não aparece na tela) ou em
// família (com nome). Internamente as duas são um workspace.
export async function startAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const h = await headers();
  const session = await getAuth().api.getSession({ headers: h });
  if (!session) redirect("/entrar");
  const parsed = parseStart(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  const displayName = session.user.name.slice(0, 60);
  const name = parsed.data.kind === "family" ? parsed.data.name : displayName;
  try {
    await createFirstHouse(getDb(), session.user.id, {
      name,
      displayName,
      kind: parsed.data.kind,
    });
  } catch (err) {
    logUnexpected("comecar", err);
    return { formError: "system", values: { kind: parsed.data.kind, name } };
  }
  redirect(
    parsed.data.kind === "family" ? "/comecar/pessoas" : "/comecar/pagamento",
  );
}

// A casa vem sempre da sessão, nunca do formulário: ninguém grava na casa de outro.
async function sessionHouse(expected: "people" | "payment" | "done") {
  const h = await headers();
  const session = await getAuth().api.getSession({ headers: h });
  if (!session) redirect("/entrar");
  const current = await onboardingStep(getDb(), session.user.id);
  if (current.step !== expected) redirect(stepPath(current.step));
  return current.house;
}

export async function peopleAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("people");
  const parsed = parsePeople(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  try {
    await addPeople(getDb(), house.workspaceId, parsed.data);
  } catch (err) {
    logUnexpected("pessoas", err);
    return {
      formError: "system",
      values: { names: parsed.data.names.join("\n") },
    };
  }
  redirect("/comecar/pagamento");
}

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
    logUnexpected("pagamento", err);
    return {
      formError: "system",
      values: { items: JSON.stringify(parsed.data.items) },
    };
  }
  // Quem criou a casa revê as categorias uma vez, antes de começar.
  redirect(house.role === "owner" ? "/comecar/categorias" : "/app");
}

// Anotar gasto. Quem anota e a casa vêm da sessão (FR-21).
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
    logUnexpected("gasto", err);
    return { formError: "system", values };
  }
  redirect("/app?anotado=1");
}

// Editar gasto: as mesmas regras do anotar, só para quem anotou.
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
    logUnexpected("editar-gasto", err);
    return { formError: "system", values };
  }
  redirect("/app?atualizado=1");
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
    if (!(err instanceof ExpenseError)) logUnexpected("excluir-gasto", err);
    redirect("/app");
  }
  redirect("/app?excluido=1");
}

export async function signOutAction() {
  const h = await headers();
  await getAuth().api.signOut({ headers: h });
  redirect("/entrar");
}

// Estado do cartão de convite de cada pessoa: o link aparece depois de gerado.
export type InviteState = { link?: string; formError?: ErrorCode };

// Gerar o link. Quem convida e a casa vêm da sessão; o formulário só diz para quem.
export async function createInviteAction(
  _: InviteState,
  form: FormData,
): Promise<InviteState> {
  const house = await sessionHouse("done");
  const memberId = form.get("memberId")?.toString() ?? "";
  try {
    const { token } = await createInvite(
      getDb(),
      house.workspaceId,
      house.memberId,
      memberId,
    );
    const { baseURL } = parseAuthEnv(process.env);
    return { link: `${baseURL}/convite/${token}` };
  } catch (err) {
    if (!(err instanceof InviteError)) logUnexpected("convite", err);
    return { formError: "system" };
  }
}

// Aceitar é um POST de propósito: abrir o link (inclusive a prévia que o WhatsApp
// busca sozinha) nunca gasta o convite.
export async function acceptInviteAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const h = await headers();
  const session = await getAuth().api.getSession({ headers: h });
  if (!session) redirect("/entrar");
  const token = form.get("token")?.toString() ?? "";
  try {
    await acceptInvite(getDb(), session.user.id, token);
  } catch (err) {
    if (err instanceof InviteError) {
      return {
        formError:
          err.code === "already_member"
            ? "invite.alreadyMember"
            : "invite.invalid",
      };
    }
    logUnexpected("aceitar-convite", err);
    return { formError: "system" };
  }
  const current = await onboardingStep(getDb(), session.user.id);
  redirect(stepPath(current.step));
}

// Registrar o pagamento de uma fatura. Quem paga vem da sessão.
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
    logUnexpected("pagar-fatura", err);
    return { formError: "system", values };
  }
  redirect("/app/faturas?pago=1");
}

// Estornar uma compra inteira. Quem estorna vem da sessão.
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
    logUnexpected("estornar", err);
    return { formError: "system", values };
  }
  redirect("/app?estornado=1");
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

// Criar uma conta fixa mensal.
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
    logUnexpected("criar-conta-fixa", err);
    return { formError: "system", values };
  }
  redirect("/app/contas?criada=1");
}

// Alterar uma conta fixa (qualquer pessoa da casa se é da casa; senão, a dona).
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
    logUnexpected("alterar-conta-fixa", err);
    return { formError: "system", values };
  }
  redirect("/app/contas?atualizada=1");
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
    if (!(err instanceof BillError)) logUnexpected("excluir-conta-fixa", err);
    redirect("/app/contas");
  }
  redirect("/app/contas?excluida=1");
}

// Confirmar que pagou uma conta fixa: vira gasto com o valor real.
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
    logUnexpected("pagar-conta-fixa", err);
    return { formError: "system", values };
  }
  redirect("/app/contas?paga=1");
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
    if (!(err instanceof BillError)) logUnexpected("pular-conta-fixa", err);
  }
  redirect("/app/contas");
}

// Recarga do VR. Quem recarrega vem da sessão; o VR precisa ser dela.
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
    logUnexpected("recarga-vr", err);
    return { formError: "system", values };
  }
  redirect("/app/vr?recarga=1");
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
    if (!(err instanceof BenefitError)) logUnexpected("desfazer-recarga", err);
    redirect("/app/vr");
  }
  redirect("/app/vr?desfeita=1");
}

// Perfil: nome e foto. Quem muda vem da sessão. O nome vale na casa e na conta de login.
export async function updateProfileAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const house = await sessionHouse("done");
  const parsed = parseProfile(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  try {
    const h = await headers();
    const body: { name: string; image?: string | null } = {
      name: parsed.data.name,
    };
    if (parsed.data.avatar === "remove") body.image = null;
    else if (parsed.data.avatar !== "keep") body.image = parsed.data.avatar;
    await getAuth().api.updateUser({ headers: h, body });
    await renameMember(
      getDb(),
      { workspaceId: house.workspaceId, memberId: house.memberId },
      parsed.data.name,
    );
  } catch (err) {
    logUnexpected("perfil", err);
    return { formError: "system", values: { name: parsed.data.name } };
  }
  redirect("/app/conta?salvo=1");
}

export type ImportState = {
  formError?: ErrorCode;
  sheetError?: "empty" | "header" | "columns" | "quote" | "too_many_rows";
  line?: number;
  rules?: boolean;
  duplicate?: boolean;
  rowErrors?: { line: number; field: string; value?: string }[];
};

// Importar a planilha. Quem importa e a casa vêm da sessão; o arquivo só traz as linhas.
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
    logUnexpected("importar", err);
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
    if (!(err instanceof ImportError))
      logUnexpected("desfazer-importacao", err);
    redirect("/app/importar");
  }
  redirect("/app/importar?desfeita=1");
}

// Cancelar o link aberto de uma pessoa. Quem cancela e a casa vêm da sessão.
export async function revokeInviteAction(form: FormData) {
  const house = await sessionHouse("done");
  try {
    await revokeInvite(
      getDb(),
      house.workspaceId,
      house.memberId,
      form.get("memberId")?.toString() ?? "",
    );
  } catch (err) {
    if (!(err instanceof InviteError)) logUnexpected("cancelar-convite", err);
    redirect("/app/convidar");
  }
  redirect("/app/convidar?cancelado=1");
}

// Entrar ou criar conta com o Google. A Better Auth guarda o estado da conversa num
// cookie e devolve o endereço do Google; voltando, o login termina em /api/auth.
export async function signInGoogleAction(form: FormData) {
  const next = safeNext(form.get("next")?.toString());
  let url: string | undefined;
  try {
    const h = await headers();
    const res = await getAuth().api.signInSocial({
      body: {
        provider: "google",
        callbackURL: next,
        errorCallbackURL: "/entrar",
      },
      headers: h,
    });
    url = res.url;
  } catch (err) {
    logUnexpected("google", err);
    redirect("/entrar");
  }
  redirect(url ?? "/entrar");
}

// Categorias da casa. A tela de origem vem de uma lista fixa, nunca do formulário.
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

// Os nomes das categorias padrão ficam fora do banco; o nome novo não pode repetir.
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
    logUnexpected("categoria-nova", err);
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
    logUnexpected("categoria-nome", err);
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
    logUnexpected("categoria-tirar", err);
    return { formError: "system" };
  }
  redirect(categoryBack(form));
}

// ---- Receitas previstas ----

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
    logUnexpected("criar-receita", err);
    return { formError: "system", values };
  }
  redirect("/app/receitas?criada=1");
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
    logUnexpected("alterar-receita", err);
    return { formError: "system", values };
  }
  redirect("/app/receitas?atualizada=1");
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
    if (!(err instanceof IncomeError)) logUnexpected("excluir-receita", err);
    redirect("/app/receitas");
  }
  redirect("/app/receitas?excluida=1");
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
    logUnexpected("receber-receita", err);
    return { formError: "system", values: formValues(form) };
  }
  redirect("/app/receitas?recebida=1");
}

// Pular o mês ("skipped=1"), voltar a prever ("0") ou desfazer o "recebi" ("undo").
export async function incomeStateAction(form: FormData) {
  const house = await sessionHouse("done");
  const id = form.get("plannedId")?.toString() ?? "";
  const action = form.get("state")?.toString();
  try {
    if (action === "undo")
      await undoIncomeReceived(getDb(), billActor(house), id);
    else await setIncomeSkipped(getDb(), billActor(house), id, action === "1");
  } catch (err) {
    if (!(err instanceof IncomeError)) logUnexpected("estado-receita", err);
  }
  redirect("/app/receitas");
}

// ---- Meios de pagamento (Minha conta e o "+" da tela de lançar) ----

export type AddMethodResult =
  | { ok: true; id: string; name: string; credit: boolean }
  | { ok: false; error: ErrorCode };

// Chamado direto pelo cliente (sem redirecionar): a tela de lançar continua aberta.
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
    logUnexpected("meio-adicionar", err);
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
    logUnexpected("meio-renomear", err);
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
    logUnexpected("meio-excluir", err);
    return { formError: "system" };
  }
  redirect("/app/conta/pagamentos");
}

// ---- Excluir a conta (LGPD) ----

// A pessoa digita a palavra de confirmação (no idioma dela) e o servidor confere de
// novo: o botão de duplo toque da tela sozinho não basta.
export async function deleteAccountAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const h = await headers();
  const session = await getAuth().api.getSession({ headers: h });
  if (!session) redirect("/entrar");
  const word = messagesFor(await getLocale()).deleteAccount.word;
  const typed = String(form.get("confirm") ?? "").trim();
  if (typed !== word) return { fieldErrors: { confirm: "account.confirm" } };
  try {
    await deleteAccount(getDb(), session.user.id);
  } catch (err) {
    logUnexpected("excluir-conta", err);
    return { formError: "system" };
  }
  // A sessão já foi apagada junto; isto só limpa o cookie do navegador.
  try {
    await getAuth().api.signOut({ headers: h });
  } catch {}
  redirect("/");
}

// ---- Recuperar a senha ----

export type ForgotState = FormState & { sent?: boolean };

// Responde igual exista a conta ou não: a tela nunca confirma se um e-mail tem conta.
export async function forgotPasswordAction(
  _: ForgotState,
  form: FormData,
): Promise<ForgotState> {
  if (!mailEnabled()) redirect("/entrar");
  const parsed = parseForgot(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  try {
    await getAuth().api.requestPasswordReset({
      body: {
        email: parsed.data.email,
        redirectTo: `${parseAuthEnv(process.env).baseURL}/redefinir-senha`,
      },
    });
  } catch (err) {
    if (err instanceof APIError && err.statusCode === 429)
      return {
        formError: "auth.tooMany",
        values: { email: parsed.data.email },
      };
    logUnexpected("esqueci-senha", err);
  }
  return { sent: true };
}

export async function resetPasswordAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const parsed = parseReset(form);
  // Token curto demais é link quebrado, não erro de senha.
  if (!parsed.ok && parsed.fieldErrors.token)
    return { formError: "reset.invalid" };
  if (!parsed.ok) return { fieldErrors: parsed.fieldErrors };
  try {
    await getAuth().api.resetPassword({
      body: { newPassword: parsed.data.password, token: parsed.data.token },
    });
  } catch (err) {
    if (err instanceof APIError && err.statusCode === 400)
      return { formError: "reset.invalid" };
    logUnexpected("redefinir-senha", err);
    return { formError: "system" };
  }
  redirect("/entrar?senha=1");
}
