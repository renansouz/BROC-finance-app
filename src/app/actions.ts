"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import {
  deleteExpense,
  ExpenseError,
  recordExpense,
  updateExpense,
} from "@/domain/expenses/service";
import {
  addPeople,
  createFirstHouse,
  onboardingStep,
} from "@/domain/households/service";
import {
  acceptInvite,
  createInvite,
  InviteError,
} from "@/domain/invites/service";
import { LedgerError } from "@/domain/ledger/service";
import { createPaymentMethods } from "@/domain/payments/service";
import type { ErrorCode } from "@/i18n";
import { parseAuthEnv } from "@/lib/auth-config";
import { getAuth } from "@/lib/auth-server";
import {
  afterSignUpPath,
  parseExpense,
  parsePayment,
  parsePeople,
  parseSignIn,
  parseSignUp,
  parseStart,
  safeNext,
} from "@/lib/forms";
import { stepPath } from "@/lib/onboarding";

// Ações devolvem códigos de erro; a tela traduz (S-70).
export type FormState = {
  fieldErrors?: Partial<Record<string, ErrorCode>>;
  formError?: ErrorCode;
  values?: Record<string, string | undefined>;
};

// Erro inesperado: registra só o tipo, nunca e-mail nem senha.
function logUnexpected(where: string, err: unknown) {
  console.error(`[${where}]`, err instanceof Error ? err.name : typeof err);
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
    await getAuth().api.signUpEmail({
      body: { name, email, password },
      headers: h,
    });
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
    await getAuth().api.signInEmail({ body: { email, password }, headers: h });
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
// família (com nome). Internamente as duas são um workspace (S-71).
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
  redirect("/app");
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

// Editar gasto: as mesmas regras do anotar, só para quem anotou (S-80).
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
