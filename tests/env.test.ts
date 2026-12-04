import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env";

const valido = {
  POSTGRES_USER: "broc",
  POSTGRES_PASSWORD: "senha-de-teste",
  POSTGRES_DB: "broc_dev",
};

describe("parseEnv", () => {
  it("aceita variáveis válidas e monta a DATABASE_URL", () => {
    const env = parseEnv(valido);
    expect(env.DATABASE_URL).toBe(
      "postgresql://broc:senha-de-teste@127.0.0.1:5432/broc_dev",
    );
  });

  it("rejeita variável ausente", () => {
    expect(() => parseEnv({ POSTGRES_USER: "broc" })).toThrow();
  });

  it("rejeita variável vazia", () => {
    expect(() => parseEnv({ ...valido, POSTGRES_PASSWORD: "" })).toThrow();
  });

  it("codifica caracteres especiais da senha na URL", () => {
    const env = parseEnv({ ...valido, POSTGRES_PASSWORD: "a@b:c/d" });
    expect(env.DATABASE_URL).toContain("a%40b%3Ac%2Fd");
  });

  it("em produção usa a DATABASE_URL pronta, sem as variáveis locais", () => {
    const url =
      "postgresql://dono:segredo@ep-x-pooler.sa-east-1.aws.neon.tech/neondb?sslmode=require";
    expect(parseEnv({ DATABASE_URL: url }).DATABASE_URL).toBe(url);
  });

  it("a DATABASE_URL vence as variáveis locais quando as duas existem", () => {
    const url = "postgresql://a:b@host.example/db?sslmode=require";
    expect(parseEnv({ ...valido, DATABASE_URL: url }).DATABASE_URL).toBe(url);
  });

  it("recusa DATABASE_URL que não é de Postgres", () => {
    expect(() => parseEnv({ DATABASE_URL: "mysql://a:b@host/db" })).toThrow();
    expect(() => parseEnv({ DATABASE_URL: "não é url" })).toThrow();
  });
});
