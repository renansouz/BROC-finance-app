import { type BetterAuthPlugin, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
} from "@/db/schema";
import { newId } from "@/lib/ids";

type AuthDb = Parameters<typeof drizzleAdapter>[0];

// O banco entra por parâmetro: o teste usa o banco de teste e o app usa o de verdade.
// Os ids vêm do nosso newId() (UUID v7), como em todas as tabelas.
// Senha com no mínimo 10 caracteres: são contas financeiras.
export function createAuth(
  db: AuthDb,
  config: {
    secret: string;
    baseURL: string;
    quiet?: boolean;
    google?: { clientId: string; clientSecret: string };
    // Sem isto, não há "esqueci a senha". Recebe o e-mail da pessoa e o link pronto.
    sendResetPassword?: (data: { email: string; url: string }) => Promise<void>;
  },
  plugins: BetterAuthPlugin[] = [],
) {
  return betterAuth({
    secret: config.secret,
    baseURL: config.baseURL,
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: authUsers,
        session: authSessions,
        account: authAccounts,
        verification: authVerifications,
      },
    }),
    advanced: { database: { generateId: () => newId() } },
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 10,
      maxPasswordLength: 128,
      resetPasswordTokenExpiresIn: 60 * 60,
      ...(config.sendResetPassword
        ? {
            sendResetPassword: async ({
              user,
              url,
            }: {
              user: { email: string };
              url: string;
            }) => {
              await config.sendResetPassword?.({ email: user.email, url });
            },
          }
        : {}),
    },
    // Login com Google: só existe quando as duas chaves estão no ambiente.
    // Pede apenas o básico (e-mail e nome); nenhum acesso a dados do Google.
    ...(config.google ? { socialProviders: { google: config.google } } : {}),
    // LGPD: nada sai para a Better Auth. Já é o padrão; fica explícito.
    // Nos testes de erro esperado (senha errada etc.), só erros de verdade aparecem.
    logger: { level: config.quiet ? "error" : "warn" },
    telemetry: { enabled: false },
    plugins,
  });
}
