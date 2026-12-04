"use server";

import { APIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "@/db/client";
import { createFirstHouse } from "@/domain/households/service";
import { getAuth } from "@/lib/auth-server";
import { parseHouse, parseSignIn, parseSignUp, safeNext } from "@/lib/forms";

export type FormState = {
  fieldErrors?: Record<string, string | undefined>;
  formError?: string;
  values?: Record<string, string | undefined>;
};

const SYSTEM_ERROR =
  "Algo deu errado do nosso lado. Tente de novo em instantes.";
const TOO_MANY =
  "Muitas tentativas seguidas. Espere um minuto e tente de novo.";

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
        return { formError: TOO_MANY, values: { name, email } };
      if (String(err.body?.code).startsWith("USER_ALREADY_EXISTS")) {
        return {
          fieldErrors: {
            email: "Já existe uma conta com esse e-mail. Tente entrar.",
          },
          values: { name, email },
        };
      }
    }
    logUnexpected("cadastro", err);
    return { formError: SYSTEM_ERROR, values: { name, email } };
  }
  redirect("/criar-casa");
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
        return { formError: TOO_MANY, values: { email } };
      if (err.statusCode === 401 || err.statusCode === 400) {
        return {
          formError: "E-mail ou senha não conferem.",
          values: { email },
        };
      }
    }
    logUnexpected("entrar", err);
    return { formError: SYSTEM_ERROR, values: { email } };
  }
  redirect(next);
}

export async function createHouseAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const h = await headers();
  const session = await getAuth().api.getSession({ headers: h });
  if (!session) redirect("/entrar");
  const parsed = parseHouse(form);
  if (!parsed.ok)
    return { fieldErrors: parsed.fieldErrors, values: parsed.values };
  try {
    await createFirstHouse(getDb(), session.user.id, {
      name: parsed.data.name,
      displayName: session.user.name.slice(0, 60),
    });
  } catch (err) {
    logUnexpected("criar-casa", err);
    return { formError: SYSTEM_ERROR, values: { name: parsed.data.name } };
  }
  redirect("/app");
}

export async function signOutAction() {
  const h = await headers();
  await getAuth().api.signOut({ headers: h });
  redirect("/entrar");
}
