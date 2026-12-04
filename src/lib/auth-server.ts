import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/db/client";
import { createAuth } from "./auth";
import { parseAuthEnv } from "./auth-config";
import { parseMailEnv } from "./mail-config";
import { createResendMailer } from "./mailer";

// Sem RESEND_API_KEY não há mailer: o app roda, só sem e-mail (G1-02).
function buildMailer() {
  const { resendApiKey, from } = parseMailEnv(process.env);
  return resendApiKey
    ? createResendMailer({ apiKey: resendApiKey, from })
    : undefined;
}

export function mailEnabled() {
  return parseMailEnv(process.env).resendApiKey !== undefined;
}

let cached: ReturnType<typeof createAuth> | undefined;

// Criado na primeira requisição, não na importação. nextCookies grava o cookie de
// sessão quando o login roda dentro de uma server action.
export function getAuth() {
  cached ??= createAuth(
    getDb(),
    { ...parseAuthEnv(process.env), mailer: buildMailer() },
    [nextCookies()],
  );
  return cached;
}

// O botão do Google só aparece quando as chaves existem no ambiente (G1-01).
export function googleEnabled() {
  return parseAuthEnv(process.env).google !== undefined;
}
