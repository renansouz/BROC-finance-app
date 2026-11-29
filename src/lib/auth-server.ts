import { getDb } from "@/db/client";
import { createAuth } from "./auth";
import { parseAuthEnv } from "./auth-config";

let cached: ReturnType<typeof createAuth> | undefined;

// Criado na primeira requisição, não na importação.
export function getAuth() {
  cached ??= createAuth(getDb(), parseAuthEnv(process.env));
  return cached;
}
