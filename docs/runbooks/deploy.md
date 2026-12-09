# Deploy

Production is the `main` branch on Vercel. Every other branch gets a preview deployment.

## Order of operations

1. Merge to `main` only after CI is green.
2. If the change has a new migration, run it **before** the deploy goes live, against Neon's direct connection string:

   ```bash
   DATABASE_URL="<direct url>" pnpm db:migrate
   ```

   Use the `neondb_owner` role. The `broc_app` role can't create schemas or tables.
3. Push. Vercel builds and promotes the deployment.
4. Open the app, sign in and check the screens the change touched.

Migrations are additive whenever possible, so the old deployment keeps working while the new one rolls out.

## Preview deployments

Previews must never point at the production database. Set `DATABASE_URL` for the **Preview** environment to a Neon branch (for example `preview`), created from production and reset when needed. Check under Vercel, Settings, Environment Variables, that the production value is scoped to **Production** only.

## Environment variables

| Name                                       | Where               | Notes                                                |
| ------------------------------------------ | ------------------- | ---------------------------------------------------- |
| `DATABASE_URL`                             | Production, Preview | pooled url for the app                               |
| `BETTER_AUTH_SECRET`                       | Production, Preview | `openssl rand -base64 32`, different per environment |
| `BETTER_AUTH_URL`                          | Production, Preview | the deployment origin                                |
| `NEXT_PUBLIC_SITE_URL`                     | Production          | public origin                                        |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | optional            | both or neither                                      |
| `RESEND_API_KEY`, `MAIL_FROM`              | optional            | both or neither; enables password recovery           |

## If a secret leaks

1. Rotate it at the provider (Neon role password, Better Auth secret, Google or Resend key).
2. Update the value in Vercel and redeploy.
3. Check provider logs for the exposure window.
