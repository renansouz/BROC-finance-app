# Security

## In place

- Household isolation with forced Row-Level Security, tested on every table.
- Insert-only audit log with a single, documented exception for account deletion.
- Auth tables in a separate schema the app role can't read.
- Passwords of at least 10 characters, hashed by Better Auth. Sessions stored in Postgres.
- Zod validation on every form, import and environment variable.
- Post-login redirects limited to internal paths.
- Invite tokens stored only as hashes, single use, 7-day expiry, `no-referrer` on invite pages.
- Security headers on every response (HSTS, nosniff, frame deny, strict referrer, permissions policy).
- Logs carry error types only, never emails, amounts or tokens.
- Data export and real account deletion (LGPD).
- Pinned GitHub Actions and exact dependency versions.

## Checklist

| Priority | Item                                                         | Tool                                    | Status  |
| -------- | ------------------------------------------------------------ | --------------------------------------- | ------- |
| P0       | Secret scanning on every commit and on the full history      | gitleaks, GitHub push protection        | to do   |
| P0       | Cross-household and cross-user access tests for every action | Vitest integration suite                | partial |
| P0       | Dependency alerts                                            | Dependabot, `pnpm audit`, OSV-Scanner   | to do   |
| P1       | Static analysis on pull requests                             | CodeQL or Semgrep                       | to do   |
| P1       | Content Security Policy with nonces                          | `next.config.ts`                        | to do   |
| P1       | Rate limits on sign-in, reset and AI endpoints               | Better Auth limits, Postgres table      | partial |
| P1       | Property tests on every parser                               | fast-check                              | partial |
| P2       | Baseline DAST scan on preview deployments                    | OWASP ZAP                               | to do   |
| P2       | Error monitoring without personal data                       | Sentry with `beforeSend` scrubbing      | to do   |
| P2       | Performance budgets                                          | Lighthouse CI, Vercel Speed Insights    | to do   |
| P2       | Query plans and indexes for the main screens                 | `EXPLAIN ANALYZE`, `pg_stat_statements` | to do   |
| P3       | Load test on a preview                                       | k6                                      | to do   |
| P3       | Accessibility checks in browser tests                        | `@axe-core/playwright`                  | to do   |

## Health data

Training and nutrition data is sensitive personal data under LGPD (art. 5, II and art. 11). Before any of it is stored:

- consent is collected per module, separate from the terms, and can be withdrawn;
- RLS is keyed by user, not by household;
- export and deletion cover the module;
- nothing from these modules is sent to third parties except the minimum text an AI task needs (see `docs/ai.md`).

## Reporting

Security issues go to the contact on the privacy page. Please don't open public issues for them.
