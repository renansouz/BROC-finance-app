import pg from "pg";
import { validate } from "uuid";
import { describe, expect, it } from "vitest";

const { Client } = pg;
const enabled = process.env.BROC_DB_TESTS === "1";

function config(password = process.env.POSTGRES_PASSWORD): pg.ClientConfig {
  return {
    host: "127.0.0.1",
    port: Number(process.env.POSTGRES_PORT ?? 5432),
    user: process.env.POSTGRES_USER,
    password,
    database: process.env.POSTGRES_DB,
    connectionTimeoutMillis: 3000,
  };
}

async function firstValue(cfg: pg.ClientConfig, sql: string): Promise<string> {
  const client = new Client(cfg);
  await client.connect();
  try {
    const result = await client.query(sql);
    return String(Object.values(result.rows[0] ?? {})[0]);
  } finally {
    await client.end();
  }
}

describe.skipIf(!enabled)("Postgres local (Docker)", () => {
  it("as variáveis do .env foram carregadas", () => {
    expect(process.env.POSTGRES_USER).toBeTruthy();
    expect(process.env.POSTGRES_PASSWORD).toBeTruthy();
    expect(process.env.POSTGRES_DB).toBeTruthy();
  });

  it("responde select 1", async () => {
    expect(await firstValue(config(), "select 1 as ok")).toBe("1");
  });

  it("é o Postgres 16 ou mais novo", async () => {
    const version = await firstValue(config(), "show server_version_num");
    expect(Number(version)).toBeGreaterThanOrEqual(160000);
  });

  it("conectou no banco certo", async () => {
    expect(await firstValue(config(), "select current_database()")).toBe(
      process.env.POSTGRES_DB,
    );
  });

  it("gera uuid no servidor", async () => {
    expect(
      validate(await firstValue(config(), "select gen_random_uuid()")),
    ).toBe(true);
  });

  it("rejeita senha errada", async () => {
    await expect(
      firstValue(config("senha-errada-para-teste"), "select 1"),
    ).rejects.toThrow();
  });
});
