import { describe, expect, it } from "vitest";
import { parseEnv } from "@/core/env";

const valido = {
  POSTGRES_USER: "broc",
  POSTGRES_PASSWORD: "senha-de-teste",
  POSTGRES_DB: "broc_dev",
};

describe("parseEnv", () => {
  it("accepts valid variables and builds DATABASE_URL", () => {
    const env = parseEnv(valido);
    expect(env.DATABASE_URL).toBe(
      "postgresql://broc:senha-de-teste@127.0.0.1:5432/broc_dev",
    );
  });

  it("rejects a missing variable", () => {
    expect(() => parseEnv({ POSTGRES_USER: "broc" })).toThrow();
  });

  it("rejects an empty variable", () => {
    expect(() => parseEnv({ ...valido, POSTGRES_PASSWORD: "" })).toThrow();
  });

  it("encodes special chars of the password in the URL", () => {
    const env = parseEnv({ ...valido, POSTGRES_PASSWORD: "a@b:c/d" });
    expect(env.DATABASE_URL).toContain("a%40b%3Ac%2Fd");
  });

  it("in production uses the ready DATABASE_URL, without local variables", () => {
    const url =
      "postgresql://dono:segredo@ep-x-pooler.sa-east-1.aws.neon.tech/neondb?sslmode=require";
    expect(parseEnv({ DATABASE_URL: url }).DATABASE_URL).toBe(url);
  });

  it("DATABASE_URL wins over local variables when both exist", () => {
    const url = "postgresql://a:b@host.example/db?sslmode=require";
    expect(parseEnv({ ...valido, DATABASE_URL: url }).DATABASE_URL).toBe(url);
  });

  it("rejects a DATABASE_URL that isn't Postgres", () => {
    expect(() => parseEnv({ DATABASE_URL: "mysql://a:b@host/db" })).toThrow();
    expect(() => parseEnv({ DATABASE_URL: "não é url" })).toThrow();
  });
});
