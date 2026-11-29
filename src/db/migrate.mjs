import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";

// Aplica as migrações no Postgres LOCAL (127.0.0.1), nunca em produção.
// Pode rodar mais de uma vez: só aplica o que falta.
const pool = new pg.Pool({
  host: "127.0.0.1",
  port: Number(process.env.POSTGRES_PORT ?? 5432),
  user: process.env.POSTGRES_USER,
  password: process.env.POSTGRES_PASSWORD,
  database: process.env.POSTGRES_DB,
});

try {
  await migrate(drizzle({ client: pool }), {
    migrationsFolder: "src/db/migrations",
  });
  console.log("migracoes aplicadas");
} finally {
  await pool.end();
}
