# Talkback: Architecture

> **Role of this document:** the technical design specific to this product: data
> sync, access model, external services, database workflow and team boundaries.
> General patterns from the starter kit are not repeated here; see `README.md`,
> `CLAUDE.md` and `docs/05-adding-a-feature.md`. When an architectural decision
> changes, update this file in the same PR.

## Project principles

Apply these priorities in order across every existing screen, track and future
feature.

1. Data integrity, security and privacy.
2. Verified functionality and business logic.
3. Architecture and API compatibility.
4. Accessibility and responsiveness.
5. Application-wide design consistency.
6. Visual fidelity to Figma.

Before editing, trace the affected behavior, data and access boundaries. Use
Figma for visual decisions. Adapt the layout to preserve working actions,
complete real data, authentication, privacy and validation. Never invent content
or change business rules to match a mockup. For a critical conflict, explain the
functional and technical impact, recommend a design adaptation and obtain
explicit approval before changing functionality. Visual work alone does not
authorize API, database or classification changes.

Use one shared design system across feeds, committees, sessions, accounts,
authentication, explanations, participation, voting and reports. Reuse
[`tokens.css`](../client/styles/tokens.css) and
[shared components](../client/components/) for typography, headings, colours,
spacing, controls, cards and interaction states. Use approved artwork. Keep
navigation, forms, filters, selection, loading, empty, success and error
behavior consistent. Follow existing names, component APIs and file
organization. Keep page-specific composition local. Check existing consumers
before extending a shared component, preserve defaults and document reusable
variants in the development gallery at `/components`. Coordinate shared theme
changes and respect other tracks' scope.

Every UI change must meet the
[responsive acceptance criteria](../specs/07-editorial-foundations.md) on
mobile, tablet and desktop. Verify Hebrew RTL, real content lengths, keyboard
access, visible focus and touch targets in a browser. Report functional
regressions and unverified states separately from visual differences.

## 1. System overview

```
GitHub Actions ── hourly POST /api/internal/sync ──► Hono on Cloudflare Workers
Browser (React) ── /api/* ─────────────────────────► Hono on Cloudflare Workers
Worker ── OData (sync only) ──────────────────────► Knesset
Worker ── server-only credentials ────────────────► Supabase (Postgres + Auth)
```

- **Client (`client/`):** React 19, React Router 7, TanStack Query, Base UI, CSS
  modules. Served as static assets by the same Worker; every non-`/api/*` URL
  falls back to the single-page app.
- **Server (`server/`):** Hono on Cloudflare Workers. Handles all `/api/*`
  traffic and is the only thing that talks to the database on behalf of users.
- **Database and auth (`supabase/`):** Supabase Postgres and Supabase Auth
  (email and password, Google).
- **Shared contracts (`shared/`):** Zod schemas and the types inferred from
  them, used by both the client and the server.
- **Sync (`server/lib/knesset/`):** the Worker reads OData and writes Supabase.
  GitHub Actions sends the authorized trigger as specified in D-24.
- **Scheduled jobs (`server/scheduled.ts`):** Cloudflare Cron Triggers lock
  reports, send pushes and create reminders
  ([spec 14](../specs/14-notifications.md#phase-2)).

## 2. Runtime limits (Cloudflare Workers)

- No file system and no native Node modules.
- About 10ms of CPU per request on the free plan, and a limit on outgoing
  requests per invocation.
- Nothing is kept in memory between requests. The only exception is harmless
  caches such as the auth public keys. Knesset data, explanations and results
  are always stored in Supabase.
- **Never call the Knesset API during a user's request.** Pages read only from
  our database; the sync fills it.

## 3. Access boundary

- Every table has Row Level Security enabled with no policies. The browser's
  publishable key cannot read or write any table. All data goes through the
  server, which uses `SUPABASE_SECRET_KEY` and bypasses RLS, so **the route code
  decides who may see and change what.**
- The order of registration in `server/index.ts` is the auth boundary:
  - **Above** `app.use("/api/*", requireAuth)`: public routes. `/api/health` and
    the public read routes: sessions, committees, topics, suggestions with vote
    counts, and reports.
  - **Below it:** routes that need a logged-in user. Writing suggestions,
    voting, and "mine" preferences. The user is available as `c.get("user")`.
- Public responses never include author IDs. Select explicit columns so a new
  private column never leaks.
- Server secrets (`SUPABASE_SECRET_KEY`, and later the Gemini and email keys)
  never get a `VITE_` prefix. They are declared in `server/env.ts` and stored as
  Cloudflare Worker secrets. The scheduler holds only the matching
  `SYNC_SECRET`.

## 4. Data sync

- GitHub Actions calls the exact approved Worker origin at :07 each hour from
  06:07 through 23:07 in `Asia/Jerusalem`. Manual dispatch uses the same
  default-branch and concurrency controls. At :27 an independent read-only job
  checks `/api/freshness`. Enable failed-run notifications when turning on the
  schedule.
- Production writes require both `KNESSET_SYNC_ENABLED=true` in GitHub and
  `KNESSET_SYNC_WRITE=true` in the Worker, plus the matching dedicated secret.
  Workers Builds on `main` sets the write flag in the deployment artifact. Local
  and preview builds default to off. Runtime binding checks belong to the
  release process. The first production write was verified manually.
- The Worker reads the current term and sessions from seven Israeli calendar
  days ago forward. It requires two matching normalized reads, valid counts and
  IDs in scope. Limits are 40 subrequests including the reserved failure log,
  512 KiB per source page, 3,000 source rows per entity query and 1 MB per
  normalized read. Invalid, partial, unstable or over-budget snapshots stop
  before publication.
- PostgreSQL serializes claims via a transaction advisory lock and assigns the
  run ID as the ownership token. One publish RPC verifies the database-clock
  lease, upserts by source ID, updates visibility, marks missing agenda items
  for verified public sessions, and finalizes the successful run. A separate RPC
  logs failure after rollback. Interrupted leases expire after ten minutes. Keep
  the old writer disabled during the rollout.
- A real session is public only when the last complete snapshot verifies its
  type and official status. Missing, older, out-of-term, classified and
  unknown-status sessions are hidden. Their records are retained. Only the
  official value can label a session cancelled. Existing rows are verified again
  by the first successful publication.
- Freshness reports the last successful publication, its age and whether three
  expected slots have elapsed, allowing a 15-minute delivery grace. Change the
  threshold with `SYNC_STALE_SLOTS` (1?24). Overnight hours are excluded.
  `/api/health` checks database availability independently.
- Locally, `POST /api/internal/sync/dry-run` requires a distinct
  `DIAGNOSTICS_SECRET` and returns counts only. Dry run, probe and dev status
  are blocked in production.

## 5. Knesset OData API

- **Endpoint:** `https://knesset.gov.il/OdataV4/ParliamentInfo/`. Returns JSON,
  no authentication. Called only from the sync, never from the browser.
- **Entity sets:** `KNS_KnessetDates`, `KNS_Committee`, `KNS_CommitteeSession`,
  `KNS_CmtSessionItem` (agenda items), `KNS_DocumentCommitteeSession` (session
  documents).

Checked against the live API on 2026-11-30:

- `KNS_KnessetDates?$filter=IsCurrent eq true` returns the current Knesset (26).
- **Future sessions are available.** Filtering `KNS_CommitteeSession` by a
  future `StartDate` returned 21 upcoming sessions.
- `SessionUrl` points at the old `AllCommitteesAgenda.aspx` page.
- `StatusID = 193` appears on upcoming sessions.

**Not yet verified.** Confirm these while building the sync, then move each one
to the list above:

- `StatusID = 193` means "cancelled".
- `TypeID = 160` means a classified session.
- `KNS_Committee.IsCurrent` is unreliable; filter committees by `KnessetNum`
  instead.
- Responses are capped at 100 rows; follow `@odata.nextLink` to page.
- `$expand` is much slower than separate flat queries joined in code (for
  example `$filter=CommitteeSessionID in (...)`).
- A stable public source link can be built as
  `https://main.knesset.gov.il/apps/committees/{CommitteeID}/sessions/{SessionID}`.
  That site sits behind a bot challenge, so it is for people's browsers only;
  never fetch it from code.
- Session invitees are not available in this API.
- Documents linked from `KNS_DocumentCommitteeSession` can be downloaded
  directly.

**Data handling:**

- Store times as `timestamptz`. Compute "today" and "this week" in the
  `Asia/Jerusalem` time zone.
- Render free-text fields from the source with `white-space: pre-line`.

## 6. External services behind interfaces

The language model and email are called through small server-side TypeScript
interfaces, so the MVP can use deterministic mocks and later swap in the real
providers without changing callers or the database.

- **AI provider:** one request for each session, which writes the explanation
  and chooses its topics and groups ([spec 16](../specs/16-personalization.md)).
  It gets the committee, the agenda and our own lists, without web search,
  current news or anything about users. Gemini in production. The mock is only
  for tests: the route that writes refuses it, so a real session never gets a
  made-up text or topic.
- **Email provider:** formats and delivers the committee report. Mock or preview
  in the MVP; a real provider later.

**Committee reports** ([spec 12](../specs/12-committee-report.md)) are locked 2
hours before the session, in one PostgreSQL function. Either the first reader
after that or a Cron Trigger every 10 minutes triggers it. The report page is
the one page that passes through the Worker, which adds its link preview.

The explanation route requires its own `EXPLANATION_SECRET`, an explicit Gemini
provider and model, and a daily limit. `EXPLANATION_APPROVED_HASHES` is an
optional allowlist of reviewed input digests: while it is blank, every public
agenda may be explained. After each sync, the GitHub Action requests an
explanation for every upcoming session that isn't cancelled, until the daily
limit is reached. PostgreSQL serializes attempt reservations, rechecks the
source before publishing, and saves the text, the topics and the groups
together. The public route shows a text while its agenda is still the present
one and nobody hid it. The versioned digest only decides whether to write the
text again. Follow the data handling policy in
[the remediation report](PRE_RELEASE_REMEDIATION.md).

## 7. Database workflow

The current Supabase project is shared by the three developers and the live
site. The seven foundation migrations are already applied. A local Worker
pointed at that project still uses shared state.

- Use isolated PostgreSQL or Supabase for schema experiments, write tests, seed
  data and fixture cleanup. Local UI work, unit tests, builds and approved
  read-only checks are routine.
- Coordinate shared migrations, Auth changes, test account creation, seed or
  cleanup, and any manual write sync. Never reset the shared project.
- Create additive migrations with the `db-migration` workflow. Preserve applied
  migration files. For an approved shared migration, verify history and the dry
  run first, and document the outcome on the PR with the `db-migration` label.

## 8. Working on the deployed site

Develop on personal branches from updated `main`. Open a PR, review shared
interface changes and wait for green CI before an approved merge. Checks are
enforced manually. Merge to `main` triggers the Cloudflare production build and
deployment. Direct pushes and uncoordinated manual deploys are prohibited.

Google and email auth have been verified. Keep the exact callback allowlist and
confirmation settings stable during local development. The Gemini provider has
been verified in a private one-shot test. Production generation runs after each
sync. The public explanation read route can expose an explanation saved by the
production generator, so a production write is not a private test.

## 9. Development plan and ownership

This plan may change.

1. **Foundation:** shared tables and schemas, the Hebrew RTL app shell, route
   skeleton and seed data. Spec: `specs/01-foundation.md`. Merged to `main`
   before the tracks split.
2. **Three parallel tracks:**
   - **Track A: data and feed.** `server/lib/knesset/` and its workflow, read
     APIs for sessions, committees and topics, the weekly board, and "mine"
     preferences.
   - **Track B: AI and explanations.** The AI provider interface and mock,
     storing and serving explanations, topic assignment, and the explanation
     section of the session page.
   - **Track C: participation and report.** Suggestions, voting, ranking, the
     public report page, the email interface and mock, rate limiting and the
     content filter.
3. **Integration and polish:** the real Gemini and email providers, the final
   visual design, security and mobile testing, and a pilot with Hasadna.

A change to a table, schema or API that another track uses must be announced to
the team before others build on it.

## 10. Verification

Every PR keeps these green. CI runs them on every pull request
(`.github/workflows/ci.yml`):

```bash
npm run typecheck && npm run lint && npm run format:check && npm test && npm run build
```
