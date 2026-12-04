import pg from "pg";
import { describe, expect, it } from "vitest";

// O resto (conexão, banco certo, senha) já é provado por todos os outros testes de
// banco, que falham se algo disso estiver errado. Aqui fica só o que eles não provam:
// a versão mínima do Postgres que as políticas de linha (RLS) e os índices exigem.
describe("Postgres local (Docker)", () => {
  it("é o Postgres 16 ou mais novo", async () => {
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
