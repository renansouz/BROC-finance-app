"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { createFirstHouse } from "@/domain/households/service";
import type { ErrorCode } from "@/i18n";
import { getAuth } from "@/lib/auth-server";
import { parseSignIn, parseSignUp, parseStart, safeNext } from "@/lib/forms";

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
  redirect("/comecar");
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
  redirect("/app");
}

export async function signOutAction() {
  const h = await headers();
  await getAuth().api.signOut({ headers: h });
  redirect("/entrar");
}
