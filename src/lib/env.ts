import { z } from "zod";

const schema = z.object({
  POSTGRES_USER: z.string().min(1),
  POSTGRES_PASSWORD: z.string().min(1),
  POSTGRES_DB: z.string().min(1),
});

export function parseEnv(source: Record<string, string | undefined>) {
  const vars = schema.parse(source);
  const user = encodeURIComponent(vars.POSTGRES_USER);
  const password = encodeURIComponent(vars.POSTGRES_PASSWORD);
  const db = encodeURIComponent(vars.POSTGRES_DB);
  return {
    ...vars,
    DATABASE_URL: `postgresql://${user}:${password}@127.0.0.1:5432/${db}`,
  };
}
