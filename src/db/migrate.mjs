import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

// Aplica as migrações. Sem DATABASE_URL, no Postgres local do Docker (127.0.0.1).
// Com DATABASE_URL (produção), use a conexão DIRETA do provedor, não a do pooler.
// Pode rodar mais de uma vez: só aplica o que falta.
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
    migrationsFolder: "src/db/migrations",
  });
  console.log(`migrations applied: ${target}`);
} finally {
  await pool.end();
}
