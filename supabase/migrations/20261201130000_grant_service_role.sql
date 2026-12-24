-- Grant the server's role (service_role) access to the public schema.
--
-- Why this exists: production answered GET /api/health with
--   42501 permission denied for table committees
-- Supabase projects used to grant every new table in `public` to anon,
-- authenticated and service_role through default privileges. This project
-- doesn't (newer projects stop exposing new tables to the Data API by
-- default), so the Phase 1 tables were created with NO grants at all, and
-- the secret key (service_role) could not read them. RLS was never the issue:
-- service_role bypasses RLS, but it still needs ordinary table privileges.
--
-- 20261201110000 and 20261201120000 are already applied in production, so
-- they are fixed here instead of being edited in place.
--
-- What each role gets (specs/01-foundation.md §2.1, invariant 6):
--   service_role   - everything in `public`. All data access goes through the
--                    Hono server with the secret key; route code is the
--                    access control.
--   anon,          - nothing. The browser's publishable key reads nothing.
--   authenticated    RLS with no policies already blocks rows; revoking the
--                    privileges too means a forgotten `disable row level
--                    security` still doesn't expose a table.
--
-- Idempotent: grants and revokes can be re-run safely.

grant usage on schema public to service_role;

grant select, insert, update, delete, truncate, references, trigger
  on all tables in schema public to service_role;

-- sync_runs.id is an identity column, which is backed by a sequence.
grant usage, select, update on all sequences in schema public to service_role;

-- Needed at runtime, not just for RPC: the talkbacks and talkback_votes
-- triggers call public.session_is_open(), and the foundation migration
-- revoked EXECUTE from PUBLIC, which service_role relied on.
grant execute on all functions in schema public to service_role;

-- Same rule for whatever later migrations create, so the next track's tables
-- don't hit the same 42501. Applies to objects created by the role running
-- the migrations (`postgres` on Supabase).
alter default privileges in schema public
  grant select, insert, update, delete, truncate, references, trigger
  on tables to service_role;
alter default privileges in schema public
  grant usage, select, update on sequences to service_role;
alter default privileges in schema public
  grant execute on functions to service_role;

-- The browser keys get nothing on the existing tables and sequences.
-- (Function EXECUTE was already revoked from them in 20261201120000.)
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
