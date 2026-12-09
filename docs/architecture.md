# Architecture

BROC is a modular monolith: one Next.js app, one Postgres database, and a module per product area. Finance is live. Training and nutrition are being built on the same foundation, and the planner ties the three together.

## Folder map

```
src/
  app/            Next.js routes only. Pages stay thin: read data, render, call an action.
    (auth)/       sign in, sign up, onboarding, invites, password reset
    app/          the signed-in app
    en/           English landing and privacy page
    api/auth/     Better Auth handler
  core/           what every module shares
    auth/         Better Auth setup, session helpers, OAuth errors
    db/           Drizzle client, schema, migrations, withWorkspace / withUser
    i18n/         typed catalogs (pt-BR is the source, en is typed against it)
    account/      data export and account deletion (LGPD)
    households/   household creation and onboarding state
    invites/      invite links
    locale/       per-person language
    actions.ts    account-level server actions
    action-kit.ts FormState, logging and session helpers for actions
    forms.ts      Zod parsing for account forms, plus helpers modules reuse
  modules/
    finance/      ledger, credit, bills, income, imports, payments, reports...
      actions.ts  finance server actions
      forms.ts    finance form parsing
      components/ finance-only UI
    training/     workouts, sets and progression (in development)
    nutrition/    food log, targets and adaptive expenditure (in development)
    planner/      weekly and monthly review across modules (planned)
  ai/             every LLM call goes through here (planned)
  marketing/      landing page, metadata and privacy policy
  ui/             shared components and design tokens
  lib/            pure helpers: money, dates, ids, theme
  proxy.ts        optimistic auth redirect
tests/            unit tests; tests/integration runs against a real Postgres
docs/             product and engineering docs
```

Route folders keep Portuguese names because they are the URLs people see (`/app/lancar`, `/entrar`). Everything else, including files, identifiers and comments, is in English.

## Dependency rules

- `app` can import anything. Nothing imports from `app`.
- `modules/*` can import `core`, `lib`, `ui` and `ai`. A module never imports another module directly. Cross-module views (the planner) read through small, explicit functions each module exports.
- `core` never imports a module.
- `lib` is pure: no database, no React, no Next.
- `ui` is presentational. It doesn't read the session or the database.

## Request flow

A route or server action parses input with Zod, resolves the user and household from the session, and calls a module function. Module functions take the database handle as their first argument, so tests pass a disposable database and production passes the pooled one. Actions return error codes, and the UI maps them to the active language.

## Data isolation

- Finance data belongs to a household (`workspace`). Queries run as the `broc_app` role with forced Row-Level Security. `withWorkspace` sets `app.workspace_id` for one transaction only.
- Health data (training and nutrition) belongs to a person, not the household. It gets its own schema and policies keyed by user, so a partner never sees another person's weight or meals unless they share it on purpose.
- Composite foreign keys (`workspace_id`, `id`) stop a row from pointing at another household's data.
- Auth tables live in their own `auth` schema that `broc_app` can't read.
- The audit log is insert-only. The only exception is account deletion, inside one transaction (migration 0018).

## Adding a module

1. Create `src/modules/<name>/` with a README that states scope and data ownership.
2. Add its tables in `src/core/db/schema/<name>.ts`, with RLS in the migration.
3. Write the rules as pure functions first, with unit tests, then the database layer with integration tests.
4. Add `actions.ts` and `forms.ts` in the module, and routes under `src/app/app/`.
5. Add copy to both catalogs in `src/core/i18n/messages`.
6. Extend export and deletion in `src/core/account` so the module's data leaves with the person.
