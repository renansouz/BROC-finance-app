import { defineConfig } from "drizzle-kit";

// generate não conecta ao banco; a URL só vale para push, migrate e studio.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/db/schema/index.ts",
  out: "./src/db/migrations",
  schemaFilter: ["public", "auth"],
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://127.0.0.1:5432/broc_dev",
  },
});
