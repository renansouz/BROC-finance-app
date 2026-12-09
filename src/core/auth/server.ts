import { nextCookies } from "better-auth/next-js";
import { getDb } from "@/core/db/client";
import { resetEmail, sendMail } from "@/core/mail";
import { createAuth } from "./auth";
import { parseAuthEnv } from "./config";

let cached: ReturnType<typeof createAuth> | undefined;

// Built on the first request, not on import. nextCookies sets the session
// cookie when sign-in runs inside a server action.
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

export function mailEnabled() {
  return parseAuthEnv(process.env).mail !== undefined;
}

export function googleEnabled() {
  return parseAuthEnv(process.env).google !== undefined;
}
