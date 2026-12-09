import { z } from "zod";

const local = z.object({
  POSTGRES_USER: z.string().min(1),
  POSTGRES_PASSWORD: z.string().min(1),
  POSTGRES_DB: z.string().min(1),
});

const databaseUrl = z
  .string()
  .refine((v) => /^postgres(ql)?:\/\/[^\s]+$/.test(v), "invalid DATABASE_URL");

// Prod: DATABASE_URL from the provider. Dev: local Docker Postgres.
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
