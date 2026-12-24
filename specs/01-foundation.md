# 01 — Shared Foundation (Phase 1)

The Phase 1 decisions and acceptance checks below record the original
implementation milestone. Use the
[foundation handoff](../docs/PROJECT_CONTEXT.md) and
[architecture](../docs/ARCHITECTURE.md) for current deployment, visibility,
diagnostic access and team workflow.

- **Project:** טוקבק (Talkback)
- **Status:** 🟢 READY FOR REVIEW. Every blocking decision is resolved (D-11 to
  D-24, 2026-11-30). What's still non-blocking is listed in
  [Open decisions](#6-open-decisions).
- **Amended 2026-11-30 (pre-implementation):** NB-1 resolved;
  `createTalkbackSchema.session_id` is non-zero (demo IDs); the seed disables
  our triggers by name instead of `session_replication_role`; the manual report
  send has no `starts_at` precondition; `on delete cascade` made explicit on
  `talkbacks.session_id` and `report_deliveries.session_id`.
- **Inputs:** `AGENTS.md`, `docs/05-adding-a-feature.md`,
  `specs/00-feasibility.md`, and the product decisions settled at the start of
  Phase 1 (they are recorded in §4 as **[S-n]**).

---

## 1. Goal and scope

### 1.1 Goal

Phase 1 merges **one** PR to `main` that holds everything the three tracks
share. After that PR, Track A (Knesset sync and feed), Track B (AI explanations
and topics) and Track C (participation and report) can each work on their own
branch. **None of them should need to edit the same file.**

### 1.2 In scope (Phase 1 builds)

| #   | Deliverable                     | Summary                                                                                                                                                                                    |
| --- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F1  | **Remove the `events` example** | Remove it from all 5 layers, plus `uploads`, `server/lib/storage.ts` and `ImageField` (D-22). Point `/api/health` at `committees`. Old migrations are kept, and a new one drops the table. |
| F2  | **Database schema**             | One migration that creates **every** MVP table for all tracks, with constraints, indexes, and RLS on with no policies (§2.1).                                                              |
| F3  | **Shared Zod contracts**        | One file per domain in `shared/schemas/`, covering the request and response shapes of every MVP endpoint (§2.2).                                                                           |
| F4  | **Server route skeleton**       | Every MVP route file exists and is registered in `server/index.ts`, on the correct side of `requireAuth`. Bodies return `501 not_implemented` until a track fills them in (§2.3).          |
| F5  | **Provider interfaces**         | `AiProvider` and `EmailProvider` interfaces, each with a deterministic **Mock** implementation, plus a factory chosen by env var (§2.4).                                                   |
| F6  | **Client shell**                | Hebrew/RTL, app name "טוקבק", a Hebrew Layout nav, and placeholder pages for every MVP screen, routed in `App.tsx`. Demos stay behind `VITE_SHOW_DEMOS` (§2.5).                            |
| F7  | **Knesset egress probe**        | Temporary `GET /api/internal/probe-knesset`, behind `SYNC_SECRET`, to check Risk R1 from Cloudflare production (§2.6, D-23).                                                               |
| F8  | **Seed data**                   | Realistic Hebrew `supabase/seed.sql` with committees, sessions, items, topics, talkbacks and votes. Negative IDs make it safe on the shared DB (§2.7, D-21).                               |
| F9  | **Shared helpers + tests**      | `sessionSourceUrl()`, the Knesset status mapping, Israel-time "today", and Zod schema tests (§2.2, §5).                                                                                    |

### 1.3 Explicitly deferred

| Owner        | Deferred work                                                                                                                                                                                                                                                  |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Track A**  | The OData client and sync logic. The GitHub Action workflow file. Snapshot/diff logic that fills in `change_state`. Real handlers for `committees`, `sessions` and `me/preferences`. The "השבוע בכנסת" feed UI. Committee and topic filters. The "שלי" screen. |
| **Track B**  | The prompt and the explanation/classification logic. Real handlers for `explanations`/`topics` where they aren't static. UI for the plain-language summary. Calling Gemini for real (a later phase, behind `AiProvider`).                                      |
| **Track C**  | Real handlers for talkbacks and votes. The Top 5 report page. Report generation and sending through `EmailProvider`, with the real email provider coming in a later phase.                                                                                     |
| **Phase 3+** | Final Figma styling. Linking postponements across sessions. Admin and moderation. Invitees. Committee members, session documents and protocols (D-18). Knesset history before the current window.                                                              |

---

## 2. Behavior

### 2.0 Removing `events` [D-22]

| Layer          | Action                                                                                                                                                                                                                                     |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Migrations     | **Keep** `20260921120000_events.sql` and `20260921130000_storage.sql` untouched. **Add** `20261201110000_remove_events.sql`: `drop table if exists public.events;`. It doesn't touch storage.                                              |
| Storage bucket | `event-images` is **deleted once by hand** in the Supabase dashboard (Storage → bucket → Delete), as a documented step in the PR description. A migration can't reliably delete storage contents.                                          |
| `shared/`      | Delete `shared/schemas/events.ts` and `events.test.ts`. Update the doc-comment example in `shared/index.ts`.                                                                                                                               |
| `server/`      | Delete `routes/events.ts`, `routes/uploads.ts` and `lib/storage.ts`. Update the doc-comment examples in `lib/errors.ts`.                                                                                                                   |
| `client/`      | Delete `features/events/` (including `ImageField`, `EventForm`, `dates.ts`) and `pages/events/`. Remove their routes from `App.tsx` and the home page link. Update the doc-comments in `lib/api.ts`, `lib/auth.tsx` and `lib/supabase.ts`. |
| Docs           | `docs/05-adding-a-feature.md` refers to `events` as the worked example. It stays as historical text in Phase 1, with a note at the top pointing to `talkbacks` as the new reference resource.                                              |
| Untouched      | Component doc-comments in `client/components/*` and `ComponentsPage.tsx` that mention "event" as sample text.                                                                                                                              |

### 2.1 Database schema (migration `20261201120000_foundation.sql`)

The conventions follow `events`: `create table if not exists`, comments in the
SQL, RLS enabled with **no policies**, and indexes on the columns we filter and
sort by. Knesset rows use the **Knesset's own integer IDs** as primary keys, so
the sync can upsert with no lookup table.

#### Knesset mirror (written only by the sync, Track A)

**`committees`**

| Column                      | Type                                   | Notes                                              |
| --------------------------- | -------------------------------------- | -------------------------------------------------- |
| `id`                        | `integer` PK                           | `KNS_Committee.Id`                                 |
| `knesset_num`               | `integer` not null                     |                                                    |
| `name`                      | `text` not null                        |                                                    |
| `type_id`, `type_desc`      | `integer`, `text`                      | ועדה ראשית / מיוחדת / משנה / משותפת / ועדת הכנסת   |
| `category_desc`             | `text` null                            |                                                    |
| `parent_committee_id`       | `integer` null                         | No FK, because the parent may be outside our scope |
| `start_date`, `finish_date` | `timestamptz` null                     |                                                    |
| `source_updated_at`         | `timestamptz` null                     | `LastUpdatedDate`                                  |
| `synced_at`                 | `timestamptz` not null default `now()` |                                                    |

Also `is_demo boolean generated always as (id < 0) stored` [D-21].

Index: `(knesset_num)`. **We don't store `IsCurrent`**, because it's unreliable
(00-feasibility §3.1).

> **Demo-data convention [D-21]:** seed rows in `committees`, `sessions` and
> `session_items` use **negative IDs**. Real Knesset IDs are always positive, so
> the sync can never collide with them or overwrite them. `committees` and
> `sessions` have the generated `is_demo` column.

**`sessions`**

| Column                       | Type                                   | Notes                                                                                                          |
| ---------------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `id`                         | `integer` PK                           | `KNS_CommitteeSession.Id`                                                                                      |
| `committee_id`               | `integer` not null → `committees(id)`  |                                                                                                                |
| `knesset_num`                | `integer` not null                     |                                                                                                                |
| `number`                     | `integer` null                         | Usually null before the session happens                                                                        |
| `starts_at`                  | `timestamptz` not null                 |                                                                                                                |
| `finished_at`                | `timestamptz` null                     |                                                                                                                |
| `location`, `note`           | `text` null                            | `note` keeps its `\n` line breaks                                                                              |
| `knesset_status_id`          | `integer` not null                     | Raw value: 192/193/…                                                                                           |
| `is_cancelled`               | `boolean` not null                     | `knesset_status_id = 193`. A generated column, so it can't drift from the raw value.                           |
| `is_classified`              | `boolean` not null                     | `TypeID = 160`. **Public APIs never return these rows** [S-4].                                                 |
| `is_demo`                    | `boolean` generated `(id < 0)` stored  | [D-21]                                                                                                         |
| `change_state`               | `text` not null default `'none'`       | `check in ('none','updated')`. Set by the Track A diff [D-20]. **It never goes back to `'none'`.**             |
| `changed_fields`             | `text[]` not null default `'{}'`       | Grows over time. Each element is `check`-limited to `'starts_at'`, `'location'`, `'agenda'` [D-20]             |
| `changed_at`                 | `timestamptz` null                     | When the diff last saw a change                                                                                |
| `content_hash`               | `text` null                            | Hash of what the diff compares: `starts_at`, `location`, and the sorted agenda set of `(item_id, name)` [D-20] |
| `source_updated_at`          | `timestamptz` null                     |                                                                                                                |
| `first_seen_at`, `synced_at` | `timestamptz` not null default `now()` |                                                                                                                |

Indexes: `(starts_at)`, `(committee_id, starts_at)`. The public feed index is
partial: `where not is_classified`.

There is **no `source_url` column**. The URL is built by
`sessionSourceUrl(committee_id, id)` in `shared/` (see D-4). It **returns `null`
for demo sessions** (`id < 0`), because they have no Knesset page.

**Foreign keys from session-scoped tables** (`session_items`, `session_topics`,
`session_explanations`, `talkbacks`, `report_deliveries`) use
**`on delete cascade`**. Real sessions are never deleted, so in practice this
only serves demo cleanup. `sessions.committee_id` does **not** cascade.
`user_committee_prefs.committee_id` cascades.

**`session_items`**

| Column                           | Type                                                  | Notes                                                                             |
| -------------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------- |
| `id`                             | `integer` PK                                          | `KNS_CmtSessionItem.Id`                                                           |
| `session_id`                     | `integer` not null → `sessions(id)` on delete cascade |                                                                                   |
| `item_id`                        | `integer` not null                                    | The underlying bill or topic. Not unique.                                         |
| `ordinal`                        | `integer` not null                                    |                                                                                   |
| `name`                           | `text` not null                                       |                                                                                   |
| `item_type_id`                   | `integer` not null                                    | 2 = bill, 11 = committee topic, 6000 = action by law                              |
| `item_status_id`                 | `integer` null                                        | The **underlying item's** status, not the agenda row's                            |
| `removed_at`                     | `timestamptz` null                                    | Set when the item disappears from the source, and cleared if it comes back [D-20] |
| `source_updated_at`, `synced_at` | `timestamptz`                                         |                                                                                   |

Index: `(session_id, ordinal)`.

**Change detection rules [D-20]** (the contract Track A implements):

1. On a session's **first** sync: insert it with `change_state='none'` and store
   its `content_hash`.
2. On later syncs: recompute the hash. If it differs, find which of `starts_at`
   / `location` / `agenda` changed, **add** them to `changed_fields`, set
   `change_state='updated'` and `changed_at=now()`, and store the new hash.
3. **These don't count as changes:** `note`, `number`, `finished_at`, item
   `ordinal` (reordering), `item_status_id` (a bill's stage),
   `source_updated_at`.
4. A cancellation is tracked separately by `is_cancelled`. It isn't an "updated"
   change.
5. Agenda items present before and missing now get `removed_at=now()` (never
   deleted). An item that comes back gets `removed_at=null`. Both count as an
   `agenda` change.
6. **The UI** shows "בוטלה" when `is_cancelled`. Otherwise it shows "עודכן",
   with the specific `changed_fields` ("השעה שונתה", "המיקום שונה", "סדר היום
   עודכן"), **only when the session hasn't started yet**. Removed items are
   struck through as "הוסר מסדר היום".

`shared/schemas/sessions.ts` exposes `change_state`, `changed_fields` and
`changed_at`, and each item's `removed_at`.

**`sync_runs`** (operational log, written by Track A, read by health/debugging):
`id bigint identity`, `started_at`, `finished_at`,
`status check in ('running','ok','failed')`, `sessions_upserted`,
`items_upserted`, `error text`.

**Not in the schema [D-18]:** `committee_members` and `session_documents` are
post-MVP. A later phase adds them with its own migration and sync step.

#### Topics and AI output (Track B)

**`topics`**: `id text` PK (a stable slug, `check (id ~ '^[a-z][a-z0-9-]*$')`),
`name_he text not null unique`, `sort_order int not null`. **It's a closed,
curated list inserted by the foundation migration itself** (not the seed), so it
exists in every environment [D-17]:

| sort | `id`              | `name_he`         |
| ---- | ----------------- | ----------------- |
| 1    | `economy`         | כלכלה ותקציב      |
| 2    | `health`          | בריאות            |
| 3    | `education`       | חינוך             |
| 4    | `security`        | ביטחון            |
| 5    | `justice`         | משפט וחוקה        |
| 6    | `welfare`         | רווחה ועבודה      |
| 7    | `housing`         | דיור ובינוי       |
| 8    | `environment`     | סביבה ואנרגיה     |
| 9    | `transport`       | תחבורה            |
| 10   | `local-gov`       | פנים ושלטון מקומי |
| 11   | `foreign-affairs` | חוץ ותפוצות       |
| 12   | `science-tech`    | מדע וטכנולוגיה    |
| 13   | `culture-sport`   | תרבות וספורט      |
| 14   | `other`           | אחר               |

The wording was approved as written on 2026-11-30 (NB-1 resolved). Changes now
need a new migration, and **slugs are never renamed** (saved preferences point
at them). Track B's classifier may only return IDs from this list; the FK on
`session_topics.topic_id` enforces that. `other` is used only when nothing else
fits.

**`session_topics`**: `session_id → sessions` on delete cascade,
`topic_id → topics`, `source text check in ('ai','manual')`,
`confidence real null check (0..1)`. PK `(session_id, topic_id)`.

**`session_explanations`**: `session_id` PK → `sessions` on delete cascade,
`summary_he text not null`, `provider text not null` (`'mock'`, `'gemini'`),
`model text null`, `input_hash text not null` (so we can regenerate when the
agenda changes), `generated_at timestamptz not null default now()`.

#### Participation (Track C)

**`talkbacks`**: one entity [D-11]. Everything a citizen writes on a session
(opinion, suggestion, question) is a talkback. There is no `kind` column.

| Column                                          | Type                                                                  | Notes                                                                                                         |
| ----------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `id`                                            | `uuid` PK default `gen_random_uuid()`                                 |                                                                                                               |
| `session_id`                                    | `integer` not null → `sessions(id)` on delete cascade                 |                                                                                                               |
| `author_id`                                     | `uuid` not null → `auth.users(id)` on delete cascade                  |                                                                                                               |
| `body`                                          | `text` not null                                                       | `check (char_length(btrim(body)) between 10 and 1000)` [D-16]. **Immutable: no editing.**                     |
| `support_count`, `oppose_count`, `unsure_count` | `integer` not null default 0 `check (>= 0)`                           | Kept up to date by a trigger on `talkback_votes` (D-6)                                                        |
| `score`                                         | `integer` generated always as `(support_count - oppose_count)` stored | Net score for ranking [D-15]. `unsure` doesn't count.                                                         |
| `created_at`                                    | `timestamptz` not null default `now()`                                | There's no `updated_at` or `deleted_at`. Talkbacks are immutable and **hard-deleted** by their author [D-16]. |

Indexes: `(session_id, created_at)` for the chronological list, and
**`(session_id, score desc, support_count desc, created_at asc, id)`** for
ranking.

**Top 5 definition [D-15]** (the single source of truth, used by the report
endpoint and the email):

```sql
select … from talkbacks
where session_id = $1 and support_count >= 1
order by score desc, support_count desc, created_at asc, id asc
limit 5
```

A session can have **0–5** entries. The report states this ("רק N תגובות קיבלו
תמיכה").

**Participation window [D-16], amended by [spec 12](12-committee-report.md).** A
session is **open for participation** when it isn't cancelled or classified,
starts in **more than 2 hours**, and has **no locked report**. This applies to
**both** posting talkbacks **and** casting, changing or removing votes. When it
closes, the Top 5 is frozen. Past and cancelled sessions show their talkbacks
and counts **read-only**. Deleting your own talkback is blocked too once the
window closes.

The rule is defined once as a SQL function,
`session_is_open(session_id) returns boolean`, and **enforced in the DB** by
`before insert` triggers on `talkbacks` and `before insert or update or delete`
triggers on `talkback_votes`. The handlers check the same thing first, so they
can return a friendly 409. The shared constant and its TS mirror
(`isParticipationOpen(session, now)` in `shared/participation.ts`) let the UI
disable buttons.

**Per-user limit:** at most **3 talkbacks per user per session**, enforced by
the same `before insert` trigger (409 `limit_reached` in the API).

**Authors are fully anonymous in public [D-12].** `author_id` is stored so we
can enforce ownership and cascade deletes, but **no public response contains
`author_id`, an email, a name, or any other stable per-author identifier**
[D-13]. The UI shows every author as "אזרח/ית". There's **no `profiles` table**.

**`talkback_votes`**: `talkback_id → talkbacks` on delete cascade,
`user_id → auth.users` on delete cascade,
`vote text not null check in ('support','oppose','unsure')`, `created_at`,
`updated_at`. **PK `(talkback_id, user_id)`**, so each user votes once per
talkback. **A vote can be changed (upsert) and removed (delete)** [D-14].
**Voting on your own talkback is forbidden** [D-14]. The API checks this (403
`own_talkback`), and a `before insert or update` trigger raises an error if
`user_id = talkbacks.author_id`. The vote-count trigger runs
`after insert or update or delete`: insert adds 1 to the new value, delete
subtracts 1 from the old value, and an update whose value changed moves 1 from
the old value to the new one.

**`report_deliveries`** (Track C, created in Phase 1 [D-19]): **one row per
session**, holding the latest attempt.

| Column                | Type                                            | Notes                                                                     |
| --------------------- | ----------------------------------------------- | ------------------------------------------------------------------------- |
| `session_id`          | `integer` PK → `sessions(id)` on delete cascade |                                                                           |
| `recipient`           | `text` not null                                 | The value of `REPORT_RECIPIENT` at send time                              |
| `status`              | `text` not null `check in ('sent','failed')`    |                                                                           |
| `provider`            | `text` not null                                 | `'mock'`, …                                                               |
| `provider_message_id` | `text` null                                     |                                                                           |
| `top5_snapshot`       | `jsonb` not null                                | The exact Top 5 (body, counts, score) that was sent, so it can be audited |
| `error`               | `text` null                                     | When `failed`                                                             |
| `attempted_at`        | `timestamptz` not null default `now()`          |                                                                           |
| `sent_at`             | `timestamptz` null                              | Set when `sent`                                                           |

**Sending is manual by default [D-19, amended by
[spec 12](12-committee-report.md)]:** staff call
`POST /api/internal/reports/:sessionId/send` with
`Authorization: Bearer <REPORT_SECRET>` (e.g. with curl). The preconditions:

- the session exists, isn't classified (otherwise 404) and isn't cancelled
- **no timing precondition:** staff may send the report _before_ the session
  starts. The `top5_snapshot` freezes whatever the Top 5 is at send time, and
  `{ "resend": true }` sends a refreshed version later
- at least 1 qualifying talkback (otherwise 409 `nothing_to_report`)
- no row with `status='sent'`, unless the body has `{ "resend": true }`
  (otherwise 409 `already_sent`)

The email goes **only** to `REPORT_RECIPIENT` (a Sadna staff inbox), who review
it and forward it to the committee. Sending to the committee's official address
directly comes in a later phase, after the organisation approves it.

#### "שלי" preferences (Track A)

- **`user_committee_prefs`**: `user_id → auth.users` on delete cascade,
  `committee_id → committees`. PK `(user_id, committee_id)`.
- **`user_topic_prefs`**: `user_id → auth.users` on delete cascade,
  `topic_id → topics`. PK `(user_id, topic_id)`.

#### Invariants (the DB enforces these, not only the code)

1. Each user has at most one vote per talkback (PK), and never a vote on their
   own talkback (trigger guard).
2. Vote values and status sets are limited by `check` constraints. Talkback
   length is 10–1000. 2a. No talkback or vote is created or changed on a session
   that isn't open (`session_is_open()`). No user has more than 3 talkbacks per
   session.
3. Vote counts always equal `count(*)` per value in `talkback_votes`. They're
   maintained in the same transaction as the vote, by trigger.
4. Deleting a user cascades to their talkbacks, votes and prefs.
5. A session's `is_cancelled` can't disagree with `knesset_status_id`, because
   it's a generated column.
6. RLS is enabled on **every** table, with **no policies**.

### 2.2 Shared Zod contracts (`shared/`)

There's one file per domain, so each track edits only its own files:

| File                             | Owner after Phase 1 | Contents                                                                                                                                                                                                                                                                                                                                                                                              |
| -------------------------------- | ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/knesset.ts` (no Zod)     | A                   | `sessionSourceUrl(committeeId, sessionId)` → `https://main.knesset.gov.il/apps/committees/{c}/sessions/{s}`, `KNESSET_STATUS` (192/193), `SESSION_TYPE` (160/161), `ITEM_TYPE`, `israelToday()` / `israelDayRange()`                                                                                                                                                                                  |
| `shared/schemas/committees.ts`   | A                   | `committeeSchema`, `committeeListQuerySchema`                                                                                                                                                                                                                                                                                                                                                         |
| `shared/schemas/sessions.ts`     | A                   | `sessionSchema` (including `source_url`, `is_cancelled`, `change_state`), `sessionItemSchema`, `sessionDetailSchema`, `sessionListQuerySchema` (`from`, `to`, `committee_id[]`, `topic_id[]`, `mine`), `sessionIdParamSchema` (**non-zero** int, because demo IDs are negative, D-21), `source_url: z.string().url().nullable()`, `is_demo`                                                           |
| `shared/schemas/topics.ts`       | B                   | `topicSchema`                                                                                                                                                                                                                                                                                                                                                                                         |
| `shared/schemas/explanations.ts` | B                   | `sessionExplanationSchema`                                                                                                                                                                                                                                                                                                                                                                            |
| `shared/schemas/talkbacks.ts`    | C                   | `talkbackSchema` (public shape: **no `author_id`**, no identity fields), `createTalkbackSchema` (`session_id` **non-zero** int, like `sessionIdParamSchema`, so demo sessions with negative IDs accept talkbacks during the MVP (D-21), `body` trimmed 10–1000 chars, Hebrew messages), `talkbackIdParamSchema`, `myParticipationSchema` (`{ talkback_ids: uuid[], votes: { talkback_id, vote }[] }`) |
| `shared/schemas/votes.ts`        | C                   | `voteValueSchema = z.enum(['support','oppose','unsure'])`, `castVoteSchema`                                                                                                                                                                                                                                                                                                                           |
| `shared/schemas/report.ts`       | C                   | `sessionReportSchema` (Top 5 + counts + `delivery: { status, sent_at } \| null`), `sendReportBodySchema` (`{ resend?: boolean }`)                                                                                                                                                                                                                                                                     |
| `shared/schemas/preferences.ts`  | A                   | `preferencesSchema`, `updatePreferencesSchema`                                                                                                                                                                                                                                                                                                                                                        |

The rules from the starter kit apply: types come only from `z.infer`, schemas
are **never** re-exported from `shared/index.ts`, and error messages are **in
Hebrew** because they're shown to users.

### 2.3 Server route skeleton

All the registration happens in Phase 1, so **no track edits `server/index.ts`
afterwards.**

| Mount                           | File                                | Side       | Endpoints (MVP)                                                                                                                                                                                            | Owner |
| ------------------------------- | ----------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- |
| `/api/health`                   | `routes/health.ts`                  | public     | `GET` (queries `committees`)                                                                                                                                                                               | P1    |
| `/api/internal/probe-knesset`   | `routes/probe.ts`                   | **secret** | `GET`, checked with `SYNC_SECRET` (D-23). Temporary.                                                                                                                                                       | P1→A  |
| `/api/internal/sync`            | `routes/sync.ts`                    | **secret** | `POST`, checked with `SYNC_SECRET`. Runs the sync module (D-24). Stub in Phase 1.                                                                                                                          | A     |
| `/api/internal/reports`         | `routes/reportDelivery.ts`          | **secret** | `POST /:sessionId/send`, checked with `REPORT_SECRET` (D-19)                                                                                                                                               | C     |
| `/api/committees`               | `routes/committees.ts`              | public     | `GET /`, `GET /:id`                                                                                                                                                                                        | A     |
| `/api/sessions`                 | `routes/sessions.ts`                | public     | `GET /` (feed), `GET /:id`                                                                                                                                                                                 | A     |
| `/api/topics`                   | `routes/topics.ts`                  | public     | `GET /`                                                                                                                                                                                                    | B     |
| `/api/sessions/:id/explanation` | `routes/explanations.ts`            | public     | `GET`                                                                                                                                                                                                      | B     |
| `/api/sessions/:id/talkbacks`   | `routes/talkbacks.ts` (public part) | public     | `GET`                                                                                                                                                                                                      | C     |
| `/api/sessions/:id/report`      | `routes/report.ts`                  | public     | `GET` (Top 5)                                                                                                                                                                                              | C     |
| `/api/me`                       | `routes/me.ts`                      | auth       | `GET` (unchanged)                                                                                                                                                                                          | —     |
| `/api/me/preferences`           | `routes/preferences.ts`             | auth       | `GET`, `PUT`                                                                                                                                                                                               | A     |
| `/api/talkbacks`                | `routes/talkbacks.ts` (auth part)   | auth       | `POST /` (with `session_id` in the body), `GET /mine?session_id=` (my talkback IDs and votes, D-13), `DELETE /:id` (author only, D-16), `PUT /:id/vote` (upsert), `DELETE /:id/vote` (D-14). **No PATCH.** | C     |

**Mount order matters:** the public `/api/sessions/:id/…` sub-routes must be
mounted before `/api/sessions`, or Hono must be shown to route them properly.
This gets a test.

Each skeleton handler returns `fail(c, 501, "not_implemented", "…")`.

**One shared visibility rule (`server/lib/visibility.ts`, built in Phase 1).**
Every public read of sessions, and of anything hanging off a session, goes
through `applyPublicSessionFilter(query, env)`. It always adds
`is_classified = false`, and adds `is_demo = false` unless
`SHOW_DEMO_DATA !== "false"` [D-21]. A hidden ID (classified, or demo while
hidden) returns **404, not 403**, so we don't reveal that it exists (D-10).
Tracks never write these filters by hand.

**Secret middleware:** `requireSecret("SYNC_SECRET" | "REPORT_SECRET")` in
`server/middleware/secret.ts`. It reads the named binding, compares in constant
time, and fails closed (503 when the binding is unset). Both internal routers
are mounted **above** `requireAuth`, each with its own secret.

**Bindings** (`server/env.ts`): add `SYNC_SECRET`, `REPORT_SECRET`,
`REPORT_RECIPIENT`, `SHOW_DEMO_DATA` (a plain var: anything except `"false"`
shows demo data, so it's on by default during the MVP), `AI_PROVIDER` (`"mock"`
by default), `EMAIL_PROVIDER` (`"mock"` by default). `GEMINI_API_KEY` and the
email keys come in later phases.

### 2.3a Sync boundary [D-24]

This section records the Phase 1 boundary. The stabilized Worker keeps the write
entry point and result contract. See the
[stabilized architecture](../docs/ARCHITECTURE.md#4-data-sync) for current
publication, visibility, diagnostics and freshness rules.

- **A pure module, `server/lib/knesset/`** (owned by Track A).
  `runSync(deps, now)`, where
  `deps = { fetch: typeof fetch, db: SyncWriter, log }`. It has **no** imports
  from Hono, `c.env`, or Workers-only APIs, so the same code runs in two places:
  1. **Primary:** `POST /api/internal/sync` (Worker). The GitHub Action holds
     **only** `SYNC_SECRET` and the deploy URL.
  2. ~~**Fallback (only if the probe shows R1 blocked):**~~ Not needed: the
     probe showed R1 is not blocked (NB-5). Kept for reference: a Node runner in
     the Action, which needs `SUPABASE_SECRET_KEY` in GitHub secrets. It isn't
     built unless needed, and switching to it is a Track A decision recorded in
     their spec.
- Phase 1 delivers the `SyncWriter` / `SyncResult` **types**, the `sync_runs`
  table, the secret middleware and the 501 stub route. The OData client, the
  diff and the workflow file belong to Track A.
- **Scope of each run (S-4):** the current Knesset
  (`KNS_KnessetDates IsCurrent`), sessions with
  `StartDate ≥ israelToday − 7 days` (no upper bound), their items via
  `CommitteeSessionID in (…)` in chunks, and that Knesset's committees. **No
  `$expand`.** Follow `nextLink`. Budget: **≤ 40 subrequests per run** (OData +
  Supabase), checked by a test with a counting fake `fetch`.
- **Schedule:** the Action runs hourly at :07 from 06:00 through 23:00 using
  `cron: "7 6-23 * * *"` with `timezone: Asia/Jerusalem`. It can also be
  triggered by hand with `workflow_dispatch`, subject to the same default-branch
  and enablement gates.
- **No overlapping runs:** a GitHub `concurrency: knesset-sync` group, **and**
  the server returns 409 `sync_running` if a `sync_runs` row has had
  `status='running'` for less than 10 minutes. A row that's been `running` for
  longer is treated as dead and marked `failed`.
- **Every run is logged in `sync_runs`**, with its counts or its error. The
  response is the `SyncResult` JSON (counts, duration, number of changed
  sessions).

### 2.4 Provider interfaces (`server/lib/ai/`, `server/lib/email/`)

```ts
// server/lib/ai/types.ts
interface AiProvider {
  explainSession(input: {
    committeeName: string;
    startsAt: string;
    items: { name: string; itemTypeId: number }[];
    note: string | null;
  }): Promise<{ summaryHe: string; model: string | null }>;
  classifyTopics(
    input: {/* same */},
    topics: { id: string; nameHe: string }[],
  ): Promise<{ topicId: string; confidence: number }[]>;
}
// server/lib/email/types.ts
interface EmailProvider {
  send(msg: {
    to: string;
    subject: string;
    html: string;
    text: string;
  }): Promise<{ id: string }>;
}
```

The Mocks are deterministic (the same input gives the same output) so tests can
rely on them, and they make **no network calls**. `getAiProvider(env)` and
`getEmailProvider(env)` throw a clear error for an unknown value. Track B and
Track C each own their own folder.

### 2.5 Client shell

- `index.html`: `lang="he" dir="rtl"`, `<title>טוקבק</title>`. `config.ts`:
  `DIRECTION="rtl"`, `LANG="he"`, `APP_NAME="טוקבק"`. `manifest.json` gets the
  new name.
- **Layout** (Hebrew): nav links to השבוע בכנסת (`/`), ועדות (`/committees`),
  שלי (`/mine`, for guests too since spec 13), כניסה/יציאה. The demos link
  appears only when `SHOW_DEMOS` is on.
- **Placeholder pages**, one folder per URL section. Each one handles loading,
  error and empty states, even before a track fills it in:

| Route                  | Page                                       | Auth               | Owner                 |
| ---------------------- | ------------------------------------------ | ------------------ | --------------------- |
| `/`                    | `pages/feed/FeedPage.tsx` (השבוע בכנסת)    | public             | A                     |
| `/committees`          | `pages/committees/CommitteesPage.tsx`      | public             | A                     |
| `/committees/:id`      | `pages/committees/CommitteeDetailPage.tsx` | public             | A                     |
| `/sessions/:id`        | `pages/sessions/SessionDetailPage.tsx`     | public             | A (frame) + B/C slots |
| `/sessions/:id/report` | `pages/report/SessionReportPage.tsx`       | public             | C                     |
| `/mine`                | `pages/mine/MinePage.tsx`                  | public, guest view | A                     |

- **Avoiding conflicts on `SessionDetailPage`:** Phase 1 builds it as a frame
  with **three slot components**, each imported from its owning track's feature
  folder: `features/sessions/SessionHeader` (A),
  `features/explanations/ExplanationPanel` (B), and
  `features/talkbacks/TalkbackPanel` (C). Each track edits only its own
  component.
- `features/<name>/hooks.ts` files exist with query-key factories and typed
  stubs, one per domain.
- The home page content and the `events` link are removed. `/demos` and
  `/components` stay behind `SHOW_DEMOS`.

### 2.6 Knesset egress probe (`GET /api/internal/probe-knesset`)

The historical Phase 1 behavior below is superseded. The probe and count-only
`POST /api/internal/sync/dry-run` require local development, loopback and a
separate `DIAGNOSTICS_SECRET`.

- It's **protected by `requireSecret("SYNC_SECRET")`** [D-23]. You call it with
  `curl -H "Authorization: Bearer $SYNC_SECRET" https://<app>.workers.dev/api/internal/probe-knesset`.
  Track A's Action may reuse it as a pre-flight check before each sync.
- It makes **only** fixed, hard-coded requests and takes no user input. It can't
  be used as an open proxy.
  1. `KNS_KnessetDates?$filter=IsCurrent eq true`
  2. `KNS_CommitteeSession?$filter=StartDate ge <israelToday as UTC>&$count=true&$top=1&$select=Id,StartDate`
- Each request has a timeout of 10 s (`AbortSignal.timeout`).
- Response `200`:
  `{ ok, checked_at, results: [{ name, status, ms, content_type, is_json, waf_challenge (status 247 or HTML body), count?, error? }] }`.
  `ok` is true only if every check returned JSON with status 200.
- No Knesset payload is passed through, only the diagnostics. Nothing is written
  to the DB.
- It's **temporary**. After R1 is resolved, Track A either removes it or keeps
  it as the sync pre-flight check. Either way it stays secret-protected.

### 2.7 Seed data (`supabase/seed.sql`)

- About 8 committees of Knesset 26, including at least one ועדת משנה and one
  ועדה משותפת.
- About 25 sessions spread from −7 to +10 days around `now()`, including at
  least:
  - 2 cancelled
  - 1 classified (it must **not** appear in public)
  - 2 with `change_state='updated'` (one `{starts_at}`, one `{agenda}` with a
    `removed_at` item)
  - 1 with an empty agenda
  - 1 with a long multi-line `note`
- About 60 items, covering the 2 / 11 / 6000 item types.
- `session_topics` for most sessions, using the migration's topic list (D-17).
  The seed doesn't insert topics itself. Mock `session_explanations` for about
  half the sessions.
- Talkbacks and votes from the first one or two users in `auth.users`, with
  enough votes that Top 5 ordering and ties are visible. If no user exists, this
  part does nothing (the same pattern as the current seed).
- **Triggers vs. past sessions:** the D-16 triggers reject talkbacks and votes
  on sessions that have started, but the seed needs past sessions with a frozen
  Top 5. Hosted Supabase's `postgres` role isn't a superuser, so
  `set session_replication_role = replica` is rejected. Instead, inside one
  transaction, the seed disables **only our own participation-window triggers,
  by name**
  (`alter table public.talkbacks disable trigger talkbacks_before_insert`, and
  the same for `talkback_votes_before_write`), inserts the participation,
  re-enables them, then runs one **recount** statement that rebuilds
  `support/oppose/unsure_count` from `talkback_votes`. FK and check constraints
  stay active the whole time. The seed must still follow the _data_ invariants:
  no self-votes, at most 3 per user per session, 10–1000 chars.
- Times are relative to `now()`, so the seed always looks current.
- **All seeded committees, sessions and items use negative IDs [D-21].** The
  seed is safe to run on the shared or production project. It's idempotent
  (`on conflict (id) do update`). `SHOW_DEMO_DATA="false"` hides it from the
  public. **`supabase/demo-cleanup.sql`** deletes everything with `id < 0`
  (sessions first; the cascades take items, topics, explanations, talkbacks,
  votes and deliveries), then the demo committees.
- UI: demo sessions show a **"נתוני הדגמה"** badge and **no** link to the
  Knesset.

### 2.8 Failure and edge cases (Phase 1 behavior)

| Case                                                                       | Behavior                                                                                                                                              |
| -------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| DB unreachable                                                             | `/api/health` → 503 `{ ok:false, database:"unreachable" }` (unchanged contract)                                                                       |
| `committees` empty (fresh DB, no seed or sync)                             | Health is still `ok:true`. The query is `select id limit 1`, and zero rows is not an error.                                                           |
| Non-numeric or zero session ID                                             | 400 `invalid_input` from `sessionIdParamSchema`. Negative IDs are valid (demo).                                                                       |
| Demo session while `SHOW_DEMO_DATA="false"`                                | 404 `not_found` on public routes. It doesn't appear in lists.                                                                                         |
| Classified session ID on a public route                                    | 404 `not_found`                                                                                                                                       |
| Stub endpoint called                                                       | 501 `not_implemented`, with an `ApiError` body                                                                                                        |
| Vote on own talkback                                                       | 403 `own_talkback`. A direct DB insert is also rejected by the trigger.                                                                               |
| Post or vote when the session is closed (started, cancelled or classified) | 409 `participation_closed` (classified → 404 first). The DB trigger is the backstop.                                                                  |
| 4th talkback by the same user on one session                               | 409 `limit_reached`                                                                                                                                   |
| Body under 10 or over 1000 chars after trimming                            | 400 `invalid_input`, with a Hebrew `fields.body` message                                                                                              |
| Delete someone else's talkback                                             | 403 `forbidden`. A talkback that doesn't exist → 404.                                                                                                 |
| `DELETE /:id/vote` when no vote exists                                     | 204 (idempotent)                                                                                                                                      |
| `/api/internal/sync` without the secret, or the wrong one                  | 401, compared in constant time. If `SYNC_SECRET` is unset on the server: **503 `sync_not_configured`**, never "allow".                                |
| Sync called while another run is active (< 10 min)                         | 409 `sync_running`. A `running` row older than that is marked `failed` and the new run continues.                                                     |
| OData error or WAF challenge during sync                                   | The run is marked `failed` with the error. Already-written rows stay (upserts are idempotent). Response 502 `knesset_unavailable`.                    |
| Report send: wrong or missing `REPORT_SECRET`                              | 401. Unset on the server → 503. `REPORT_RECIPIENT` unset → 503 `report_not_configured`.                                                               |
| Report send: nothing to report / already sent                              | 409 `nothing_to_report` / `already_sent` (unless `resend: true`). Sending before `starts_at` is allowed; the snapshot records the Top 5 at send time. |
| Email provider throws                                                      | A `report_deliveries` row with `status='failed'` and the `error` is written. Response 502 `email_failed`.                                             |
| Probe sees WAF challenge / timeout / TLS error                             | 200 with `ok:false` and per-check details. The probe reports the problem; it doesn't fail itself.                                                     |
| Unknown `AI_PROVIDER` / `EMAIL_PROVIDER`                                   | Throws at the call site. `onError` turns it into a 500 and logs the bad value.                                                                        |
| Date boundaries                                                            | "Today" and "this week" are always computed in `Asia/Jerusalem` (`israelToday()`), never in the Worker's UTC.                                         |

---

## 3. Integration and constraints

- **The 5 layers in order** (`docs/05`): migration → `shared/schemas` →
  `server/routes` → `client/features/*/hooks.ts` → `client/pages/*`. Every
  domain in Phase 1 has a file at each layer.
- **Migrations:** they're never edited or deleted once written. Phase 1 adds
  `20261201110000_remove_events.sql`, then `20261201120000_foundation.sql`
  (D-22). Each track adds its **own** later migrations, if any, with timestamps
  written in the PR.
- **RLS on with no policies** for every new table. The browser's publishable key
  reads nothing. All access goes through Hono with the secret key, so **every
  route filters by `c.get("user").id` where the data is personal**, and by
  `is_classified = false` where it's public.
- **Public routes go above `app.use("/api/*", requireAuth)`. The
  `/api/internal/*` routes also go above it, each with
  `requireSecret(<its own secret>)`**, because machine callers and curl have no
  user JWT.
- **Errors:** always `fail()` / `validate()`, using the
  `{error:{code,message,fields?}}` shape. New codes: `not_implemented` (501),
  `sync_not_configured` (503).
- **Workers:**
  - No module-level data caches.
  - Use `createAdminClient(c.env)` inside each request.
  - Stay within the ~10 ms CPU budget. A probe or a feed request does trivial
    parsing.
  - Outbound subrequests per invocation are limited (50 on the free plan, per
    the docs), so the sync budget is ≤ 40 per run (D-24).
- **OData quirks (00-feasibility):**
  - Don't use `KNS_Committee.IsCurrent`. Use `KnessetNum`.
  - `$top` is capped at 100. Follow `@odata.nextLink`.
  - `/$count` returns 404, so use `$count=true&$top=0`.
  - Avoid `$expand` (it takes about 8 s). Use `in (…)` instead.
  - `LastUpdatedDate` gets bulk-touched.
  - Item type 11 is missing from `KNS_ItemType`.
  - Never use `SessionUrl` (stale) [S-4].
- **`shared/index.ts`:** unchanged, apart from maybe new `ApiError` codes in
  comments. Schemas are imported from `@shared/schemas/<file>`.
- **i18n:** user-facing strings are Hebrew. Code, identifiers and logs stay in
  English.

---

## 4. Decisions and reasons

### Settled inputs (fixed, recorded here for traceability)

- **S-1** Three tracks (A sync/feed/prefs, B AI, C participation/report) work in
  parallel after Phase 1.
- **S-2** Browsing, summaries, talkbacks and the Top 5 report are public.
  Submitting, voting and "שלי" need a full Supabase login. There's no admin
  role.
- **S-3** Votes are 3-way (support / oppose / unsure). The report highlights the
  Top 5 talkbacks per session.
- **S-4** Scope is the current Knesset only: upcoming sessions plus 1 week back.
  `source_url = https://main.knesset.gov.il/apps/committees/{CommitteeID}/sessions/{SessionID}`,
  and our server never fetches it. Classified sessions are stored and hidden.
  Cancellations and "updated" flags are tracked, and postponement linking is out
  of scope. Sync runs from a GitHub Action. A temporary egress probe ships in
  Phase 1.
- **S-5** `events` is removed, health queries `committees`, demos stay gated,
  the UI is Hebrew/RTL, and the skeleton UI comes first. Seed data is realistic
  Hebrew.

### Phase 1 technical decisions

| ID   | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Reason                                                                                                                                                                                                                                                                                                                                  |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D-1  | **All MVP tables are in one Phase 1 migration.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Three tracks writing migrations in parallel is the most likely place for merge and ordering conflicts. Schema review happens once.                                                                                                                                                                                                      |
| D-2  | **Knesset IDs are the primary keys** of the mirror tables.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Idempotent upserts, no mapping table, and URLs (`/sessions/2247765`) that match the Knesset's own.                                                                                                                                                                                                                                      |
| D-3  | **All routes and pages are registered in Phase 1**, as 501 stubs and placeholders.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | `server/index.ts` and `client/App.tsx` are the two files every track would otherwise touch.                                                                                                                                                                                                                                             |
| D-4  | **`source_url` is computed, not stored.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | The format already changed once (the stale `SessionUrl`). A pure function in `shared/` changes in one line, with no backfill.                                                                                                                                                                                                           |
| D-5  | **`is_cancelled` is a generated column** from the raw `knesset_status_id`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | We keep the source's truth and get a convenient boolean that can't drift.                                                                                                                                                                                                                                                               |
| D-6  | **Vote counts are denormalized and kept up to date by a trigger.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | Top 5 and list views become an indexed `order by` instead of an aggregate per request. The trigger keeps invariant 3 true atomically, even if a handler has a bug.                                                                                                                                                                      |
| D-7  | **AI and Email go behind interfaces, with Mock as the default.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Track B and Track C can build and test end-to-end with no keys and no cost. Switching to the real provider is an env var.                                                                                                                                                                                                               |
| D-8  | **Machine and staff endpoints (`/api/internal/*`) use per-purpose secrets (`SYNC_SECRET`, `REPORT_SECRET`), separate from user auth, and fail closed.**                                                                                                                                                                                                                                                                                                                                                                                                            | A machine caller has no Supabase user. An unset secret must never mean "open". Separate secrets keep a leak's blast radius small.                                                                                                                                                                                                       |
| D-9  | **Slot components on `SessionDetailPage`.**                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | The only screen all three tracks contribute to. Each slot is in its owner's feature folder.                                                                                                                                                                                                                                             |
| D-10 | **Hidden sessions (classified, or demo while `SHOW_DEMO_DATA="false"`) return 404, not 403**, on public routes. **Amended by [spec 12](12-committee-report.md):** a locked report stays public after the sync hides its session.                                                                                                                                                                                                                                                                                                                                   | Not revealing that a hidden session exists, for consistency with [S-4].                                                                                                                                                                                                                                                                 |
| D-11 | **Talkbacks and suggestions are one entity, `talkbacks`, with no `kind`** (resolves OD-1).                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | A single ranked list per session keeps voting, Top 5 and the report simple. The report answers "what does the public care about most", whatever the wording. Adding a `kind` column later is a non-breaking migration.                                                                                                                  |
| D-12 | **Authors are fully anonymous in public. There's no `profiles` table** (resolves OD-2).                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | It's the most privacy-protective option for civic participation and the simplest schema. Email-login users have no name anyway.                                                                                                                                                                                                         |
| D-13 | **Public talkback responses carry no author identifier.** "Mine" comes from a separate authenticated `GET /api/talkbacks/mine?session_id=`.                                                                                                                                                                                                                                                                                                                                                                                                                        | Exposing `author_id`, even as a UUID, would let anyone link one person's talkbacks across sessions, which would make anonymity pseudonymity. Keeping public routes free of user context also keeps them cacheable and keeps `requireAuth` ordering simple.                                                                              |
| D-14 | **Votes can be changed and removed. Self-voting is forbidden at both the API and the DB** (resolves OD-2b).                                                                                                                                                                                                                                                                                                                                                                                                                                                        | Forgiving for mis-taps. A ranking where every author starts at +1 for themselves would be meaningless. The DB guard protects the Top 5 even if a handler has a bug.                                                                                                                                                                     |
| D-15 | **Top 5 = net score (support − oppose), stored as a generated column. Tie-break: support desc, created_at asc, id asc. A talkback needs ≥ 1 support to qualify** (resolves OD-3).                                                                                                                                                                                                                                                                                                                                                                                  | It's easy to explain on a civic page ("תומכים פחות מתנגדים"), and controversial talkbacks sink. `unsure` stays visible but neutral. The tie-break is fully deterministic, so the report and email always agree. A generated column plus a composite index make Top 5 an index scan.                                                     |
| D-16 | **Talkback rules: 10–1000 chars, immutable, the author can hard-delete. Max 3 per user per session. Posting _and voting_ are open only while the session is not cancelled, not classified, and hasn't started. Enforced in the DB (triggers + `session_is_open()`) and mirrored in the API and UI** (resolves OD-4). **Amended by [spec 12](12-committee-report.md):** all of it, and deleting, closes 2 hours before `starts_at` and stays closed once a report exists.                                                                                           | Editing after votes would make the votes misleading. Hard delete fits anonymity and avoids `deleted_at` filters everywhere. Closing at `starts_at` freezes the Top 5, so the report reflects public input _before_ the discussion. Enforcing it in the DB means no handler bug can bypass it.                                           |
| D-17 | **Topics are a closed, curated list of 14, inserted by the foundation migration, with stable slug IDs** (resolves OD-5).                                                                                                                                                                                                                                                                                                                                                                                                                                           | Tracks A (filters), B (classification) and "שלי" (preferences) all depend on the same stable IDs from day one. A list the AI generates would drift and create duplicates, and saved preferences would break. Putting it in the migration means production has it without running the seed.                                              |
| D-18 | **`committee_members` and `session_documents` are deferred past the MVP** (resolves OD-6).                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | No settled feature needs them. Adding them later is an independent migration that conflicts with nothing, and it keeps Track A's sync small.                                                                                                                                                                                            |
| D-19 | **Report email: sent manually by staff through `POST /api/internal/reports/:sessionId/send`, protected by its own `REPORT_SECRET`, delivered only to `REPORT_RECIPIENT` (a staff inbox). `report_deliveries` is created in Phase 1** (resolves OD-7). **Amended by [spec 12](12-committee-report.md):** `REPORT_AUTO_SEND="true"` also sends it when the report is locked.                                                                                                                                                                                         | A human decides when a report goes out on the Sadna's behalf. A separate secret means a leaked sync secret can't send email. A staff inbox avoids emailing Knesset committees directly before the organisation approves it. The Top 5 snapshot makes every sent report auditable. The table exists now, so Track C writes no migration. |
| D-20 | **"Updated" means starts_at, location, or the agenda set `(item_id, name)` changed after the first sync. `changed_fields[]` records which, and it never clears. The badge shows only before the session starts. Removed items are soft-marked with `removed_at`** (resolves OD-8).                                                                                                                                                                                                                                                                                 | The source's noisy fields (bulk-touched `LastUpdatedDate`, bill-stage `item_status_id`, note text, ordering) would put "עודכן" on almost everything. Telling users _what_ changed is more useful than a bare badge. Soft-marking keeps an agenda's history visible and lets an item that comes back undo its removal.                   |
| D-21 | **Demo data uses negative IDs, a generated `is_demo`, a `SHOW_DEMO_DATA` toggle (on during the MVP), a UI badge with no source link, and `demo-cleanup.sql`. Public visibility goes through one helper, `applyPublicSessionFilter`** (resolves OD-9).                                                                                                                                                                                                                                                                                                              | The starter kit uses one Supabase project for everything, so demo rows sit next to real ones. Negative IDs can never collide with the sync's upserts, and they make cleanup one predicate. The toggle lets us launch without deleting anything. One helper means no track forgets the classified or demo filter.                        |
| D-22 | **`events` is removed by a new drop migration (the old migration files are kept). `uploads`, `storage.ts` and `ImageField` are deleted. The `event-images` bucket is deleted once by hand** (resolves OD-10).                                                                                                                                                                                                                                                                                                                                                      | Deleting migrations that already ran breaks `supabase db push` until a history repair. A drop migration is safe whether or not they ran. Nothing in the MVP uploads files. Supabase blocks deleting storage contents directly with SQL, so the bucket is a manual step.                                                                 |
| D-23 | **The egress probe lives at `/api/internal/probe-knesset`, behind `SYNC_SECRET`** (resolves OD-11).                                                                                                                                                                                                                                                                                                                                                                                                                                                                | If the probe were public, anyone could repeatedly drive our Worker's traffic to the Knesset, risking the WAF rate-limiting we're trying to measure (R1) and skewing the result. Behind the secret it's still one curl, and it can serve as a sync pre-flight.                                                                           |
| D-24 | **Sync = a pure module (`server/lib/knesset/`, with `fetch` and the DB writer injected). The primary path is the Worker endpoint `POST /api/internal/sync`, called hourly (06–23 IL) by a GitHub Action holding only `SYNC_SECRET`. A Node runner in the Action is the fallback, only if the probe shows R1 blocked. No overlapping runs. Every run is logged in `sync_runs`. ≤ 40 subrequests per run** (resolves OD-12). **Amended by [spec 14](14-notifications.md):** report locks, pushes and reminders run on Cloudflare Cron Triggers. The sync stays here. | Only a low-privilege secret lives in GitHub. The full-DB key stays on Cloudflare. A single code path serves both runtimes, so an R1 failure is a deploy switch, not a rewrite. Overlap protection and run logs make a stuck or failed sync visible.                                                                                     |

---

## Stabilized baseline acceptance

- PostgreSQL serializes database-clock leases and rejects expired ownership.
- A complete, verified source snapshot and its success marker commit together.
- Public APIs hide real sessions absent from that publication or with unknown
  visibility. Official cancellation is derived only from the official status.
- The public freshness status tracks completed snapshots. The GitHub freshness
  job checks independently of the write step.
- Staff AI generation is off by default and uses its own secret, reviewed input
  digest, model, attempt budget and source check at publication.

## 5. Acceptance criteria

The Phase 1 PR is mergeable when **all** of these pass:

1. `npm install && npm run typecheck && npm run lint && npm test` pass, and
   `npm run format:check` is clean.
2. `grep -rn "events\|uploads\|IMAGE_BUCKET" server shared client/App.tsx client/pages client/features`
   finds no remaining references to the example. Component doc-comments may
   still say "event".
3. `npx supabase db push` applies cleanly to a fresh project **and** to one that
   already applied the starter migrations. Afterwards `public.events` doesn't
   exist. The `event-images` bucket has been deleted in the dashboard (manual,
   ticked in the PR checklist).
4. Running `supabase/seed.sql` twice is idempotent: no errors and no duplicates.
   Every seeded Knesset row has `id < 0`. Running `supabase/demo-cleanup.sql`
   afterwards leaves **zero** rows with `id < 0` in every table, and the 14
   topics intact. Afterwards, `/api/health` → `200 {ok:true, database:"ok"}`.
5. Unit tests cover at least:
   - `sessionSourceUrl()`
   - `israelToday()`, across a DST change
   - each Zod schema: valid input, invalid input, and Hebrew error messages
   - the Mock providers being deterministic
   - `requireSecret`, for both secrets: missing, wrong, right, unset → 503. A
     `SYNC_SECRET` must **not** open the reports route.
   - classified → 404 on a public stub, and `applyPublicSessionFilter` with
     `SHOW_DEMO_DATA` = unset / `"true"` / `"false"`
   - `sessionSourceUrl()` returns `null` for negative IDs, and
     `sessionIdParamSchema` accepts −5 but rejects 0 and "abc"
   - the vote-count trigger and self-vote guard, through a SQL test or a
     documented manual check (insert, change, delete, and self-vote rejected),
     plus Top 5 ordering on the seed's tie cases (D-15)
6. Unauthenticated requests: every public route returns 200 or 501 (not 401),
   and every auth route returns 401.
7. Every route in §2.3 responds, with no 404 from the catch-all. In particular
   `/api/sessions/:id/talkbacks` doesn't get swallowed by `/api/sessions/:id`.
8. The client renders RTL with `lang="he"`. Every page in §2.5 loads, shows its
   empty or loading state, and the "שלי" link and route need a login.
9. **After deploying:**
   `GET https://<app>.workers.dev/api/internal/probe-knesset` with the
   `SYNC_SECRET` bearer → `ok:true` (that closes R1), or `ok:false` with a
   recorded diagnosis that triggers the R1 fallback in Track A. Without the
   bearer → 401.
10. **After deploying:** `/api/health` → 200, and the keep-alive workflow still
    passes.

---

## 6. Open decisions

| ID        | Question                                                                                                                                                           | Blocks | Needed by |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | --------- |
| ~~OD-1~~  | ✅ Resolved → **D-11**: one entity, `talkbacks`, no `kind`.                                                                                                        | —      | —         |
| ~~OD-2~~  | ✅ Resolved → **D-12/D-13**: fully anonymous, no `profiles` table, no author identifier in public responses.                                                       | —      | —         |
| ~~OD-2b~~ | ✅ Resolved → **D-14**: change and remove are allowed, self-vote is forbidden (API + DB).                                                                          | —      | —         |
| ~~OD-3~~  | ✅ Resolved → **D-15**: net score, ≥ 1 support, deterministic tie-break.                                                                                           | —      | —         |
| ~~OD-4~~  | ✅ Resolved → **D-16**: 10–1000 chars, no edit, hard delete, open until `starts_at` (posting and voting), max 3 per user per session.                              | —      | —         |
| ~~OD-5~~  | ✅ Resolved → **D-17**: a curated list of 14 in the migration, with stable slugs. The wording was approved as written (NB-1).                                      | —      | —         |
| ~~OD-6~~  | ✅ Resolved → **D-18**: both deferred past the MVP.                                                                                                                | —      | —         |
| ~~OD-7~~  | ✅ Resolved → **D-19**: manual send with `REPORT_SECRET`, to the `REPORT_RECIPIENT` staff inbox. `report_deliveries` is in Phase 1.                                | —      | —         |
| ~~OD-8~~  | ✅ Resolved → **D-20**: starts_at + location + agenda set, `changed_fields[]`, badge only before the session starts, removed items soft-marked.                    | —      | —         |
| ~~OD-9~~  | ✅ Resolved → **D-21**: negative IDs + `is_demo` + `SHOW_DEMO_DATA` + `demo-cleanup.sql`. Safe on the shared or production DB.                                     | —      | —         |
| ~~OD-10~~ | ✅ Resolved → **D-22**: a drop migration, old files kept, uploads removed, bucket deleted by hand.                                                                 | —      | —         |
| ~~OD-11~~ | ✅ Resolved → **D-23**: `/api/internal/probe-knesset`, behind `SYNC_SECRET`.                                                                                       | —      | —         |
| ~~OD-12~~ | ✅ Resolved → **D-24**: a pure sync module, with the Worker endpoint as the primary path and a Node runner only if R1 fails. Hourly 06–23 IL, no overlaps, logged. | —      | —         |

### Non-blocking follow-ups (they don't block Phase 1 implementation)

| ID       | Question                                                                                                                                                                                                                                                                                                                                                                                              | Owner           | Needed by            |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- | -------------------- |
| ~~NB-1~~ | ✅ Resolved (2026-11-30): the 14 topics in §2.1 are approved as written. Slugs are now frozen.                                                                                                                                                                                                                                                                                                        | —               | —                    |
| **NB-2** | Moderation of anonymous talkbacks: profanity filter, a "report" button, and who acts on reports when there's no admin role.                                                                                                                                                                                                                                                                           | Product + C     | Before public launch |
| **NB-3** | Abuse limits beyond 3 per user per session. The per-user cap is settled: 10 suggestions in any 24 hours (spec 10). Still open: protection against throwaway-account floods.                                                                                                                                                                                                                           | C               | Before public launch |
| **NB-4** | Sending reports directly to a committee's official email (D-19 follow-up), which needs the Sadna's approval.                                                                                                                                                                                                                                                                                          | Product / Sadna | Post-MVP             |
| ~~NB-5~~ | ✅ Resolved (2026-11-30): R1 is **not** blocked. The production probe from Cloudflare Workers returned `ok:true` at 2026-11-30T18:45:36Z: `knesset_dates_current` HTTP 200 in 425 ms and `upcoming_sessions_count` HTTP 200 in 533 ms (`count: 30`), both JSON with `waf_challenge: false`. Track A runs the sync directly in the Worker (D-24 primary path); the Node-runner fallback is not needed. | —               | —                    |
| **NB-6** | The launch checklist: `SHOW_DEMO_DATA="false"`, run `demo-cleanup.sql`, `VITE_SHOW_DEMOS=false`.                                                                                                                                                                                                                                                                                                      | All             | Launch               |
| **NB-7** | Terms and privacy notice for posting (anonymous publicly, but tied to an account internally).                                                                                                                                                                                                                                                                                                         | Product / Sadna | Before public launch |
| **NB-8** | Rewrite `docs/05-adding-a-feature.md` around `talkbacks` as the reference resource.                                                                                                                                                                                                                                                                                                                   | Any             | After Track C merges |
