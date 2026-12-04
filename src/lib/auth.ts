import { type BetterAuthPlugin, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
} from "@/db/schema";
import { resetPasswordEmail, verifyEmailEmail } from "@/lib/emails";
import { newId } from "@/lib/ids";
import type { Mailer } from "@/lib/mailer";

// Enviar e-mail nunca pode derrubar nem mudar a resposta: se falhar, a pessoa vê a
// mesma resposta de quem pediu para uma conta que não existe (sem revelar contas).
// Só o tipo do erro vai para o log, nunca o endereço, o link ou a chave.
function safeSend(mailer: Mailer, mail: Parameters<Mailer>[0]) {
  return mailer(mail).catch((err: unknown) => {
    console.error("[email]", err instanceof Error ? err.message : "falha");
  });
}

type AuthDb = Parameters<typeof drizzleAdapter>[0];

// O banco entra por parâmetro: o teste usa o banco de teste e o app usa o de verdade.
// Os ids vêm do nosso newId() (UUID v7), como em todas as tabelas.
// Senha com no mínimo 10 caracteres: são contas financeiras (S-54, PROPOSED).
export function createAuth(
  db: AuthDb,
  config: {
    secret: string;
    baseURL: string;
    quiet?: boolean;
    google?: { clientId: string; clientSecret: string };
    // Sem mailer, não há "esqueci a senha" nem e-mail de confirmação.
    mailer?: Mailer;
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
      // Quem troca a senha sai de todos os aparelhos (a sessão antiga pode ser de um
      // invasor). O link vale 1 hora e uma vez.
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 3600,
      ...(config.mailer
        ? {
            sendResetPassword: async ({ user, url }) => {
              const m = resetPasswordEmail({ name: user.name, url });
              await safeSend(config.mailer as Mailer, { to: user.email, ...m });
            },
          }
        : {}),
    },
    // E-mail de confirmação: enviado no cadastro, mas não obrigatório para entrar até
    // haver domínio próprio (S-92). Sem domínio, o Resend só entrega ao dono da conta.
    ...(config.mailer
      ? {
          emailVerification: {
            sendOnSignUp: true,
            sendVerificationEmail: async ({
              user,
              url,
            }: {
              user: { name: string; email: string };
              url: string;
            }) => {
              const m = verifyEmailEmail({ name: user.name, url });
              await safeSend(config.mailer as Mailer, { to: user.email, ...m });
            },
          },
        }
      : {}),
    // Login com Google (G1-01): só existe quando as duas chaves estão no ambiente.
    // Pede apenas o básico (e-mail e nome); nenhum acesso a dados do Google.
    ...(config.google ? { socialProviders: { google: config.google } } : {}),
    // LGPD: nada sai para a Better Auth. Já é o padrão; fica explícito.
    // Nos testes de erro esperado (senha errada etc.), só erros de verdade aparecem.
    logger: { level: config.quiet ? "error" : "warn" },
    telemetry: { enabled: false },
    plugins,
  });
}
