import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

// Applies pending migrations, safe to rerun.
// In prod use the provider's DIRECT url, not the pooler.
const url = process.env.DATABASE_URL;
const pool = url
  ? new pg.Pool({ connectionString: url })
  : new pg.Pool({
      host: "127.0.0.1",
      port: Number(process.env.POSTGRES_PORT ?? 5432),
      user: process.env.POSTGRES_USER,
      password: process.env.POSTGRES_PASSWORD,
      database: process.env.POSTGRES_DB,
    });

const target = url ? new URL(url).host : "127.0.0.1 (local)";
try {
  await migrate(drizzle({ client: pool }), {
    migrationsFolder: "src/core/db/migrations",
  });
  console.log(`migrations applied: ${target}`);
} finally {
  await pool.end();
}
