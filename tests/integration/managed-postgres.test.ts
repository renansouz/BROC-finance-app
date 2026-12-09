import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as schema from "@/core/db/schema";
import { workspaces } from "@/core/db/schema";
import { withWorkspace } from "@/core/db/with-workspace";
import { newId } from "@/lib/ids";

// In prod (Neon) the DB owner is NOT a superuser, only CREATEROLE. This mirrors it:
// migrations run as that owner and the app must still switch to broc_app with RLS on.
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
    // broc_app is cluster-wide and already exists from other tests. On Neon the creator
    // only gets ADMIN (no SET), same here.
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
    migrationsFolder: "src/core/db/migrations",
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

describe("managed Postgres: DB owner without superuser", () => {
  it("the owner isn't a superuser (the test mirrors production)", async () => {
    const r = await pool.query(
      "select rolsuper from pg_roles where rolname = current_user",
    );
    expect(r.rows[0].rolsuper).toBe(false);
  });

  it("the app switches to broc_app and RLS isolates households", async () => {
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
