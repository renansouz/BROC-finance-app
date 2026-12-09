import { defineConfig } from "drizzle-kit";

// generate doesn't connect. The url is only for push, migrate and studio.
export default defineConfig({
  dialect: "postgresql",
  schema: "./src/core/db/schema/index.ts",
  out: "./src/core/db/migrations",
  schemaFilter: ["public", "auth"],
  dbCredentials: {
    url: process.env.DATABASE_URL ?? "postgresql://127.0.0.1:5432/broc_dev",
  },
});
