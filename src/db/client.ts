import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { parseEnv } from "@/lib/env";
import * as schema from "./schema";

let cached: ReturnType<typeof makeDb> | undefined;

function makeDb() {
  const pool = new pg.Pool({
    connectionString: parseEnv(process.env).DATABASE_URL,
    max: 5,
  });
  return drizzle({ client: pool, schema });
}

// Criado na primeira chamada, não na importação.
export function getDb() {
  cached ??= makeDb();
  return cached;
}
