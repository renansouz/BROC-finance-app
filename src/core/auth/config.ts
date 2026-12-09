import { z } from "zod";

function isUrl(value: string): boolean {
  try {
    new URL(value);
    return true;
  } catch {
    return false;
  }
}

const schema = z.object({
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.string().refine(isUrl, "invalid URL"),
  GOOGLE_CLIENT_ID: z.string().trim().optional(),
  GOOGLE_CLIENT_SECRET: z.string().trim().optional(),
  RESEND_API_KEY: z.string().trim().optional(),
  MAIL_FROM: z.string().trim().optional(),
});

// Validation only. auth/server reads process.env on the first request,
// not at import time (the CI build has no .env).
export function parseAuthEnv(source: Record<string, string | undefined>) {
  const vars = schema.parse(source);
  // One Google key without the other is a config error. Fail loud.
  const id = vars.GOOGLE_CLIENT_ID || undefined;
  const secret = vars.GOOGLE_CLIENT_SECRET || undefined;
  if (Boolean(id) !== Boolean(secret))
    throw new Error(
      "Configure GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET juntos, ou nenhum dos dois.",
    );
  const apiKey = vars.RESEND_API_KEY || undefined;
  const from = vars.MAIL_FROM || undefined;
  if (Boolean(apiKey) !== Boolean(from))
    throw new Error(
      "Configure RESEND_API_KEY e MAIL_FROM juntos, ou nenhum dos dois.",
    );
  return {
    mail: apiKey && from ? { apiKey, from } : undefined,
    google: id && secret ? { clientId: id, clientSecret: secret } : undefined,
    secret: vars.BETTER_AUTH_SECRET,
    baseURL: vars.BETTER_AUTH_URL.replace(/\/+$/, ""),
  };
}
