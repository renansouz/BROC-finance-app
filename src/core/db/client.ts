import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "@/core/db/schema";
import { parseEnv } from "@/core/env";

let cached: ReturnType<typeof makeDb> | undefined;

function makeDb() {
  const pool = new pg.Pool({
    connectionString: parseEnv(process.env).DATABASE_URL,
    max: 5,
  });
  return drizzle({ client: pool, schema });
}

export function getDb() {
  cached ??= makeDb();
  return cached;
}
