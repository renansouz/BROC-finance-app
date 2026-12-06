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
  BETTER_AUTH_URL: z.string().refine(isUrl, "URL inválida"),
  GOOGLE_CLIENT_ID: z.string().trim().optional(),
  GOOGLE_CLIENT_SECRET: z.string().trim().optional(),
  RESEND_API_KEY: z.string().trim().optional(),
  MAIL_FROM: z.string().trim().optional(),
});

// Só valida e normaliza. Quem lê o process.env é o auth-server, na primeira
// requisição, nunca na hora de importar (o build do CI não tem .env).
export function parseAuthEnv(source: Record<string, string | undefined>) {
  const vars = schema.parse(source);
  // Google só liga com as duas chaves. Uma só é erro de configuração: melhor falhar
  // alto do que mostrar um botão que não funciona.
  const id = vars.GOOGLE_CLIENT_ID || undefined;
  const secret = vars.GOOGLE_CLIENT_SECRET || undefined;
  if (Boolean(id) !== Boolean(secret))
    throw new Error(
      "Configure GOOGLE_CLIENT_ID e GOOGLE_CLIENT_SECRET juntos, ou nenhum dos dois.",
    );
  // E-mail (recuperação de senha) também só liga com os dois.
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
