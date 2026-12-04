import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Testes no Postgres (Docker local ou o serviço do CI). Sem banco, falham: não
// existe modo de pular. Um arquivo por vez, porque cada um recria o banco de teste.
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
