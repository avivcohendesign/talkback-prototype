---
name: db-migration
description:
  Create or change a Supabase migration safely. Use whenever a task adds or
  changes a table, column, constraint, index or storage bucket.
---

# Database migration

The Supabase project is shared by all three developers and by the deployed site.
A migration takes effect for everyone the moment it is applied, whatever branch
they are on.

1. Read `docs/05-adding-a-feature.md` §1, the "Database workflow" section of
   `docs/ARCHITECTURE.md`, and the existing files in `supabase/migrations/`.
2. Check for conflicts: run `gh pr list --label db-migration` and compare with
   the migrations on `main`. If another open PR touches the same tables, tell
   the user before continuing.
3. Create `supabase/migrations/<YYYYMMDDHHMMSS>_<name>.sql`, using the current
   UTC time.
4. Write it so the code on `main` keeps working:
   - Additive only: new tables, new nullable columns, new indexes. Rename or
     drop in a later PR, after no code uses the old shape.
   - A constraint for every invariant; an index for every column that is often
     filtered or sorted.
   - User-owned rows reference `auth.users` with `on delete cascade`.
   - Enable Row Level Security with no policies.
   - Never edit a migration that has already been applied; write a new one.
5. Update the matching Zod schema in `shared/schemas/`.
6. Ask the user whether to apply it now. If yes, run
   `npx supabase migration list`, then `npx supabase db push` (both require
   approval). Remind the user that it affects the whole team immediately.
   Applying requires a one-time `npx supabase link` that the user runs
   themselves.
7. Remind the user to add the `db-migration` label to the PR and to state in its
   description whether the migration has been applied.
