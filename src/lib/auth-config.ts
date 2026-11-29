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
});

// Só valida e normaliza. Quem lê o process.env é o auth-server, na primeira
// requisição, nunca na hora de importar (o build do CI não tem .env).
export function parseAuthEnv(source: Record<string, string | undefined>) {
  const vars = schema.parse(source);
  return {
    secret: vars.BETTER_AUTH_SECRET,
    baseURL: vars.BETTER_AUTH_URL.replace(/\/+$/, ""),
  };
}
