import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Postgres tests (local Docker or the CI service). No DB means they fail, never skip.
// One file at a time, since each one recreates the test database.
export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    include: ["tests/integration/**/*.test.ts"],
    fileParallelism: false,
    allowOnly: false,
  },
});
