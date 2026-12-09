import { type BetterAuthPlugin, betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import {
  authAccounts,
  authSessions,
  authUsers,
  authVerifications,
} from "@/core/db/schema";
import { newId } from "@/lib/ids";

type AuthDb = Parameters<typeof drizzleAdapter>[0];

export function createAuth(
  db: AuthDb,
  config: {
    secret: string;
    baseURL: string;
    quiet?: boolean;
    google?: { clientId: string; clientSecret: string };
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
      minPasswordLength: 10, // money accounts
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
    // Google only when both keys exist. Basic scopes, no Google data.
    ...(config.google ? { socialProviders: { google: config.google } } : {}),
    logger: { level: config.quiet ? "error" : "warn" },
    telemetry: { enabled: false },
    plugins,
  });
}
