# 2. Supabase access for developers

The team already has a shared Supabase project connected to the deployed site.
Its seven foundation migrations have been applied. Joining the team does not
require a new project or a migration run.

## Local configuration

Copy [the environment template](../.env.example) following the
[README](../README.md#local-setup) and get approved values from the team.

| Local setting                   | Value                                         |
| ------------------------------- | --------------------------------------------- |
| `VITE_SUPABASE_URL`             | The project URL, without `/rest/v1`           |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | The browser-safe publishable key              |
| `SUPABASE_URL`                  | Defaults to the same URL through the template |
| `SUPABASE_SECRET_KEY`           | The Worker-only secret for the same project   |

Keep the secret in the ignored local environment file and out of `VITE_`
variables. Restart the dev server after changing its bindings. Verify the
connection at `http://localhost:3000/api/health`. If auth is part of your test,
follow [Google and email sign-in](03-google-sign-in.md) and use an approved
account or an isolated project.

## About row level security

Browser credentials are used for Supabase Auth. Application data goes through
the Worker. Its service credential bypasses row-level security, so the Worker
still enforces public visibility and ownership when it serves API requests. A
local Worker connected to the shared project can affect that project.

## Working with the shared project

Use read-only checks for day-to-day work with the shared project. Creating test
accounts there, changing provider settings, applying migrations, seeding,
cleanup and triggering a write sync all affect the shared project. Coordinate
them first. Use an isolated project or local PostgreSQL for writes and fixtures.
Keep email confirmation and OAuth settings unchanged during ordinary onboarding.

Approved releases use the
[database workflow](ARCHITECTURE.md#7-database-workflow). For isolated database
checks, see the [remediation report](PRE_RELEASE_REMEDIATION.md).
