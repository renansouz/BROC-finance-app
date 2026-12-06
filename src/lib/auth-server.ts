import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/db/client";
import { createAuth } from "./auth";
import { parseAuthEnv } from "./auth-config";
import { resetEmail, sendMail } from "./mail";

let cached: ReturnType<typeof createAuth> | undefined;

// Criado na primeira requisição, não na importação. nextCookies grava o cookie de
// sessão quando o login roda dentro de uma server action.
export function getAuth() {
  const env = parseAuthEnv(process.env);
  const { mail } = env;
  cached ??= createAuth(
    getDb(),
    {
      ...env,
      ...(mail
        ? {
            sendResetPassword: async ({ email, url }) =>
              sendMail(mail, { to: email, ...resetEmail(url) }),
          }
        : {}),
    },
    [nextCookies()],
  );
  return cached;
}

// "Esqueci a senha" só aparece quando há provedor de e-mail configurado.
export function mailEnabled() {
  return parseAuthEnv(process.env).mail !== undefined;
}

// O botão do Google só aparece quando as chaves existem no ambiente.
export function googleEnabled() {
  return parseAuthEnv(process.env).google !== undefined;
}
