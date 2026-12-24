-- First-run onboarding (specs/15-onboarding.md): whether a person finished it.
--
-- No row means "not yet", like notification_preferences, where no row means the
-- defaults. It isn't a profile: nothing here describes the person (D-12).
--
-- Like every table here: RLS on with no policies, so only the Worker's secret
-- key reads it. Route code filters by the verified user's id.

create table public.user_onboarding (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- When the flow was finished or skipped to its end.
  completed_at timestamptz not null default now()
);

alter table public.user_onboarding enable row level security;

-- The server only reads the row and inserts it once. Finishing can't be undone
-- or moved in time, so it gets no update and no delete.
revoke all on public.user_onboarding
  from public, anon, authenticated, service_role;
grant select, insert on public.user_onboarding to service_role;
