"use server";

import { APIError } from "better-auth/api";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { deleteAccount } from "@/core/account/service";
import { type FormState, logUnexpected, sessionHouse } from "@/core/action-kit";
import { parseAuthEnv } from "@/core/auth/config";
import { getAuth, mailEnabled } from "@/core/auth/server";
import { getCurrentUser } from "@/core/auth/session";
import { getDb } from "@/core/db/client";
import {
  addPeople,
  createFirstHouse,
  onboardingStep,
  renameMember,
} from "@/core/households/service";
import { type ErrorCode, messagesFor } from "@/core/i18n";
import { LANG_COOKIE, type Locale, parseLocale } from "@/core/i18n/config";
import { getLocale } from "@/core/i18n/server";
import {
  acceptInvite,
  createInvite,
  InviteError,
  revokeInvite,
} from "@/core/invites/service";
import { getUserLocale, setUserLocale } from "@/core/locale/service";
import {
  afterSignUpPath,
  parseForgot,
  parsePeople,
  parseProfile,
  parseReset,
  parseSignIn,
  parseSignUp,
  parseStart,
  safeNext,
} from "./forms";
import { stepPath } from "./onboarding";

const YEAR_SECONDS = 60 * 60 * 24 * 365;
async function rememberLanguage(locale: Locale) {
  (await cookies()).set(LANG_COOKIE, locale, {
    path: "/",
    maxAge: YEAR_SECONDS,
    sameSite: "lax",
  });
}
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
    logUnexpected("sign-up", err);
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
    logUnexpected("sign-in", err);
    return { formError: "system", values: { email } };
  }
  redirect(next);
}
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
    logUnexpected("start", err);
    return { formError: "system", values: { kind: parsed.data.kind, name } };
  }
  redirect(
    parsed.data.kind === "family" ? "/comecar/pessoas" : "/comecar/pagamento",
  );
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
    logUnexpected("people", err);
    return {
      formError: "system",
      values: { names: parsed.data.names.join("\n") },
    };
  }
  redirect("/comecar/pagamento");
}
export async function signOutAction() {
  const h = await headers();
  await getAuth().api.signOut({ headers: h });
  redirect("/entrar");
}
export type InviteState = { link?: string; formError?: ErrorCode };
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
    if (!(err instanceof InviteError)) logUnexpected("invite", err);
    return { formError: "system" };
  }
}
// POST on purpose: link previews (WhatsApp) must not burn the invite.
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
    logUnexpected("accept-invite", err);
    return { formError: "system" };
  }
  const current = await onboardingStep(getDb(), session.user.id);
  redirect(stepPath(current.step));
}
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
    logUnexpected("profile", err);
    return { formError: "system", values: { name: parsed.data.name } };
  }
  redirect("/app/conta?saved=1");
}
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
    if (!(err instanceof InviteError)) logUnexpected("revoke-invite", err);
    redirect("/app/convidar");
  }
  redirect("/app/convidar?revoked=1");
}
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
// Check the typed word again on the server. The double tap alone isn't enough.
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
    logUnexpected("delete-account", err);
    return { formError: "system" };
  }
  // The session is already gone, this just clears the cookie.
  try {
    await getAuth().api.signOut({ headers: h });
  } catch {}
  redirect("/");
}

export type ForgotState = FormState & { sent?: boolean };
// Same answer whether the account exists or not.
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
    logUnexpected("forgot-password", err);
  }
  return { sent: true };
}
export async function resetPasswordAction(
  _: FormState,
  form: FormData,
): Promise<FormState> {
  const parsed = parseReset(form);
  // A short token is a broken link, not a password error.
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
    logUnexpected("reset-password", err);
    return { formError: "system" };
  }
  redirect("/entrar?reset=1");
}
