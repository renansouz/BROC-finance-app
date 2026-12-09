import pg from "pg";

// Wipes ALL data. Only runs when CONFIRM_RESET matches the target host.
// In prod use the provider's DIRECT url.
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
if (process.env.CONFIRM_RESET !== target) {
  console.error(`Nada foi apagado. Servidor: ${target}`);
  console.error(`Para confirmar, rode com CONFIRM_RESET=${target}`);
  process.exit(1);
}

try {
  await pool.query(
    "DROP SCHEMA IF EXISTS public, auth, drizzle CASCADE; CREATE SCHEMA public;",
  );
  console.log(`database emptied: ${target}. Now run: pnpm db:migrate`);
} finally {
  await pool.end();
}
