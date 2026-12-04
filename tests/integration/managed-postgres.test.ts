import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/db/schema";
import { workspaces } from "@/db/schema";
import { withWorkspace } from "@/db/with-workspace";
import { newId } from "@/lib/ids";

// Em produção o banco é gerenciado (Neon): o dono do banco NÃO é superusuário, só
// tem CREATEROLE. Este teste reproduz isso: as migrações rodam como esse dono e o
// app precisa conseguir trocar para o papel broc_app, com o RLS valendo.
const OWNER = "broc_owner_test";
const DB = "broc_managed_test";
const PASSWORD = "only-for-this-test";

const base = {
  host: "127.0.0.1",
  port: Number(process.env.POSTGRES_PORT ?? 5432),
  connectionTimeoutMillis: 3000,
};
const admin = () =>
  new pg.Client({
    ...base,
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    database: "postgres",
  });

let pool: pg.Pool;

beforeAll(async () => {
  const a = admin();
  await a.connect();
  try {
    await a.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await a.query(`DROP ROLE IF EXISTS ${OWNER}`);
    await a.query(
      `CREATE ROLE ${OWNER} LOGIN CREATEROLE CREATEDB BYPASSRLS PASSWORD '${PASSWORD}'`,
    );
    await a.query(`CREATE DATABASE ${DB} OWNER ${OWNER}`);
    // O papel broc_app é do servidor inteiro e já existe por causa dos outros testes.
    // No Neon, quem cria o papel ganha só a opção ADMIN (sem SET): o mesmo aqui.
    await a.query(
      `GRANT broc_app TO ${OWNER} WITH ADMIN TRUE, INHERIT FALSE, SET FALSE`,
    );
  } finally {
    await a.end();
  }
  pool = new pg.Pool({
    ...base,
    user: OWNER,
    password: PASSWORD,
    database: DB,
  });
  await migrate(drizzle({ client: pool }), {
    migrationsFolder: "src/db/migrations",
  });
});

afterAll(async () => {
  await pool?.end();
  const a = admin();
  await a.connect();
  try {
    await a.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`);
    await a.query(`DROP ROLE IF EXISTS ${OWNER}`);
  } finally {
    await a.end();
  }
});

describe("Postgres gerenciado: dono do banco sem superusuário", () => {
  it("o dono não é superusuário (o teste reproduz a produção)", async () => {
    const r = await pool.query(
      "select rolsuper from pg_roles where rolname = current_user",
    );
    expect(r.rows[0].rolsuper).toBe(false);
  });

  it("o app troca para broc_app e o RLS isola as casas", async () => {
    const db = drizzle({ client: pool, schema });
    const a = newId();
    const b = newId();
    await withWorkspace(db, a, (tx) =>
      tx.insert(workspaces).values({ id: a, name: "A" }),
    );
    await withWorkspace(db, b, (tx) =>
      tx.insert(workspaces).values({ id: b, name: "B" }),
    );
    const seen = await withWorkspace(db, a, (tx) =>
      tx.select().from(workspaces),
    );
    expect(seen.map((w) => w.id)).toEqual([a]);
  });
});
