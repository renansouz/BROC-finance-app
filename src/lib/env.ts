import { z } from "zod";

const local = z.object({
  POSTGRES_USER: z.string().min(1),
  POSTGRES_PASSWORD: z.string().min(1),
  POSTGRES_DB: z.string().min(1),
});

const databaseUrl = z
  .string()
  .refine((v) => /^postgres(ql)?:\/\/[^\s]+$/.test(v), "DATABASE_URL inválida");

// Produção: DATABASE_URL pronta, vinda do provedor (com SSL). Desenvolvimento: o
// Postgres do Docker em 127.0.0.1, montado a partir das variáveis locais.
export function parseEnv(source: Record<string, string | undefined>) {
  if (source.DATABASE_URL !== undefined) {
    return { DATABASE_URL: databaseUrl.parse(source.DATABASE_URL) };
  }
  const vars = local.parse(source);
  const user = encodeURIComponent(vars.POSTGRES_USER);
  const password = encodeURIComponent(vars.POSTGRES_PASSWORD);
  const db = encodeURIComponent(vars.POSTGRES_DB);
  return {
    DATABASE_URL: `postgresql://${user}:${password}@127.0.0.1:5432/${db}`,
  };
}
