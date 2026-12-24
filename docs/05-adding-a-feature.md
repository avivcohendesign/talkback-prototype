# 5. Adding a feature

Read the [project principles](ARCHITECTURE.md#project-principles) first. Start
with the product decision and any shared contract it affects. Tell the other
tracks before they build against a changing API or table.

| Layer           | Where to work                     | Existing reference                                   |
| --------------- | --------------------------------- | ---------------------------------------------------- |
| Database        | `supabase/migrations/`            | Foundation tables and RPC migrations                 |
| Shared contract | `shared/schemas/`                 | Sessions and talkbacks schemas                       |
| API             | `server/routes/`                  | Sessions for public reads and `/api/me` for identity |
| Browser data    | `client/features/<name>/hooks.ts` | Sessions and preferences hooks                       |
| UI              | `client/pages/<name>/`            | Feed and session detail pages                        |

Create a new migration when schema changes are necessary. Preserve applied
migration files and test state-changing work in isolation. Follow the
[database workflow](ARCHITECTURE.md#7-database-workflow) for shared changes.
Write operations and personal reads need the appropriate auth boundary. Reuse
the session visibility helper for content under a session, and use the existing
API error and validation helpers. Talkbacks, preferences and reports include
scaffolding for later product work.

Use one personal branch and one PR per task. Run the
[daily checks](../README.md#daily-checks) and wait for review and CI before the
coordinated merge.
