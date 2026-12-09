import pg from "pg";
import { describe, expect, it } from "vitest";

// Everything else (connection, db, password) is covered by every other DB test.
// This only checks the minimum Postgres version RLS and the indexes need.
describe("local Postgres (Docker)", () => {
  it("it's Postgres 16 or newer", async () => {
    const client = new pg.Client({
      host: "127.0.0.1",
      port: Number(process.env.POSTGRES_PORT ?? 5432),
      user: process.env.POSTGRES_USER,
      password: process.env.POSTGRES_PASSWORD,
      database: process.env.POSTGRES_DB,
      connectionTimeoutMillis: 3000,
    });
    await client.connect();
    try {
      const r = await client.query("show server_version_num");
      expect(Number(r.rows[0].server_version_num)).toBeGreaterThanOrEqual(
        160000,
      );
    } finally {
      await client.end();
    }
  });
});
