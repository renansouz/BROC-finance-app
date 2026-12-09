import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import * as schema from "@/core/db/schema";

// Separate test DB, recreated on every run. broc_dev is never touched.
export const TEST_DATABASE = "broc_test";

function clientConfig(database: string): pg.ClientConfig {
  return {
    host: "127.0.0.1",
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    database,
    connectionTimeoutMillis: 3000,
  };
}

export async function resetTestDatabase() {
  const admin = new pg.Client(clientConfig("postgres"));
  await admin.connect();
  try {
    await admin.query(`DROP DATABASE IF EXISTS ${TEST_DATABASE} WITH (FORCE)`);
    await admin.query(`CREATE DATABASE ${TEST_DATABASE}`);
  } finally {
    await admin.end();
  }
  const pool = new pg.Pool(clientConfig(TEST_DATABASE));
  const db = drizzle({ client: pool, schema });
  await migrate(db, { migrationsFolder: "src/core/db/migrations" });
  return { pool, db };
}

// Minimal login user. members.user_id points to auth.user.
export async function addAuthUser(
  db: NodePgDatabase<typeof schema>,
  id: string,
) {
  await db
    .insert(schema.authUsers)
    .values({ id, name: "Teste", email: `${id}@example.com` });
}
