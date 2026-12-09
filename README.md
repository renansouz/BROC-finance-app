# BROC.

Money, food and training in one place. BROC is a mobile-first web app that installs on your phone, works in Portuguese and English, and is built for one person or a whole household.

| Module        | What it does                                                                                                               | Status         |
| ------------- | -------------------------------------------------------------------------------------------------------------------------- | -------------- |
| **Finance**   | log spending in a few taps, cards and installments, fixed bills, expected income, VR/VA, month summary, spreadsheet import | live           |
| **Training**  | routines, sets and reps prefilled from last time, swaps mid-session, progression                                           | in development |
| **Nutrition** | food log with Brazilian portions, targets that adapt to your real data                                                     | in development |
| **Planner**   | one review across money, food and training                                                                                 | planned        |

Live at [broc-bice.vercel.app](https://broc-bice.vercel.app).

## Using BROC

1. Create an account with email or Google.
2. Choose solo or household. In a household, each person has their own login and invites the others by link.
3. Add the ways you pay (Pix, debit, each credit card with its closing and due days, VR).
4. Log an expense: amount, category, how you paid. That's it.
5. Open **Resumo** at the end of the month to see where the money went and whether it's going to be enough.

Already keep a spreadsheet? **Importar** takes a CSV in BROC's format, checks every row before saving, and can be undone in one tap.

Your data is yours: **Minha conta** has "Download my data" and "Delete my account". Deleting is real, not a flag.

## Stack

| Layer      | Choice                                                          |
| ---------- | --------------------------------------------------------------- |
| App        | Next.js 16 (App Router, Cache Components), React 19, TypeScript |
| Styling    | Tailwind CSS 4, design tokens as CSS variables                  |
| Data       | PostgreSQL 16 (Neon in production), Drizzle ORM and migrations  |
| Auth       | Better Auth (email and password, Google)                        |
| Validation | Zod at every boundary                                           |
| Quality    | Vitest, fast-check, Biome, `tsc`, GitHub Actions                |
| Hosting    | Vercel (São Paulo) and Neon (São Paulo)                         |

## Project layout

```
src/
  app/        routes
  core/       auth, database, i18n, account, households, invites
  modules/    finance, training, nutrition, planner
  ai/         every LLM call
  marketing/  landing and privacy policy
  ui/         shared components and tokens
  lib/        pure helpers
tests/        unit tests; tests/integration runs on Postgres
docs/         architecture, security, AI, module specs, runbooks
```

Details in [docs/architecture.md](docs/architecture.md).

## How it's built

- **Isolation in the database.** Household data is protected by forced Row-Level Security, so a missing filter can't leak another household's money. Integration tests try to cross that line on every table.
- **Money as integers.** Minor units with an explicit currency, no floats anywhere on the money path.
- **Audit trail.** A Postgres trigger records every change with who made it. The log is insert-only.
- **Idempotent writes.** A double tap or a retried request never logs the same purchase twice.
- **Real database in tests.** Each integration suite creates a fresh Postgres database and runs every migration. No mocked data layer.
- **Typed i18n.** The English catalog is typed against the Portuguese one, and a test checks they match.
- **Accessible by default.** Visible labels, announced errors, 48 px touch targets, contrast checked in tests, and `prefers-reduced-motion` respected everywhere.

The finance rules are in [docs/finance/rules.md](docs/finance/rules.md) and security in [docs/security.md](docs/security.md).

## Running locally

Requirements: Node 24, pnpm and Docker.

```bash
cp .env.example .env      # set a local password and secret
docker compose up -d      # Postgres 16 on 127.0.0.1:5432
pnpm install
pnpm db:migrate
pnpm dev                  # http://localhost:3000
```

Reset the local database:

```bash
docker compose down -v && docker compose up -d && pnpm db:migrate
```

## Checks

```bash
pnpm lint        # Biome
pnpm typecheck   # route types + tsc
pnpm test        # unit tests
pnpm test:db     # integration tests on Postgres
pnpm check       # all of the above
pnpm build
```

CI runs all of them on every push to `main` and `platform` and on every pull request.

## Deploying

See [docs/runbooks/deploy.md](docs/runbooks/deploy.md). In short: run new migrations against the direct database URL first, then deploy.

## Privacy

No bank connections and no bank passwords, ever. No analytics or tracking scripts. The full policy is at `/privacidade` and `/en/privacy`.
