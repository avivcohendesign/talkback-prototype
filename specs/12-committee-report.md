# 12: Committee report

- **Status:** Implemented on `feat/committee-report`, not released
- **Owner:** Track C
- **Product reference:** `docs/PRODUCT.md` §5.6, §5.7

## Goal

Every session gets one public page, `/sessions/:id/report`, with the five points
citizens ranked highest. It's a live draft until 2 hours before the session.
Then it's locked, and staff can print it or send it on.

## Scope

### In

Locking, the public page in its four states, what the report says to someone who
took part, the report email to the staff inbox, sharing, printing, link
previews, and report links on the session page and in the feed.

### Out

- The Personal Area ([spec 13](13-personal-area.md)) and notifications
  ([spec 14](14-notifications.md)). The tables, the index and the post-lock hook
  they build on are here.
- Emailing a committee directly (NB-4), and a PDF attachment. Printing the page
  covers PDF.
- Grouping similar suggestions. `source_talkback_ids` leaves room for it.

## Decisions

Decisions from `specs/01-foundation.md` that this spec amends:

| Decision | Change                                                                                                                                                                                                         |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **D-16** | Posting and voting close **2 hours before `starts_at`**, not at `starts_at`. They also stay closed once a report exists. Authors can no longer delete a suggestion after that. Before, they could at any time. |
| **D-19** | Sending stays manual by default. `REPORT_AUTO_SEND="true"` also sends the report when it's locked. The recipient is still only `REPORT_RECIPIENT`.                                                             |
| **D-10** | A session with a report keeps its **report page** public after the Knesset sync hides the session (7 days after it started). Only `is_classified` hides it. The session page itself still disappears.          |

Unchanged:

- **D-14, D-15:** no self-voting, and a suggestion starts at 0. At least one
  support is needed to qualify. The order is
  `score desc, support_count desc, created_at asc, id asc`, limit 5.
- **D-12, D-13:** nothing public names a person or carries a per-author
  identifier.

### Locking

- `lock_session_report()` takes the snapshot in one transaction. It holds the
  session row, and the participation triggers wait for it, so a vote is either
  in the report or rejected.
- **Lazy lock:** the first request for a report after the cutoff locks it, so a
  reader never sees a draft of a closed session.
- **Sweep:** a Cron Trigger locks the sessions nobody opened, every 10 minutes
  ([spec 14](14-notifications.md#phase-2), which amends D-24). The hourly sync
  workflow also calls `lock-due`, as a backup. That needs `REPORT_SECRET` in
  GitHub Actions, and is skipped without it.
- The sweep only locks sessions that are public now (`snapshot_public`).
  Otherwise a lock would publish a session that the sync had hidden.
- A report never changes. Cancelling or rescheduling the session afterwards
  doesn't remove it, and the session stays closed for participation. The
  server's database role can't update or delete reports.
- A session that is cancelled **before** the lock gets no report. `GET` answers
  200 with `state: "insufficient_data"`, `session.is_cancelled: true` and
  `locked_at: null`, so the page can say what happened.
- Deleting an account deletes its suggestions, votes and participation rows. The
  text of a point that is already in a locked report stays there, without a
  name.

### Enough for a report

At least `REPORT_MIN_PARTICIPANTS` people (default 5) and one supported
suggestion. A participant is anyone who wrote a suggestion or voted, counted
once. `support_pct` is supporters out of all participants.

### Delivery shown to the public

`delivery` is null unless this exact report was sent for real:

- A `mock` send delivers nothing, so it shows only where `SHOW_DEMO_DATA` is on.
- An email with the draft, sent before the lock, isn't the locked report.

The page says "נשלח לוועדה ✓" once the email was sent. This wording is
deliberate: it describes the production flow, although for now the email goes to
`REPORT_RECIPIENT`, the staff inbox, and not to the committee itself (NB-4).

### Removing text from a locked report

Exceptional requests, such as privacy or defamation, reach staff by email and
are handled by hand. A database administrator redacts only that text, in
`session_reports.ranked_points`, `talkbacks.body` and
`report_deliveries.top5_snapshot`. The report and its numbers stay.

### Committee X accounts

Staff keep `shared/committeeHandles.ts` up to date by hand, and change it when a
committee's chair changes. A committee that isn't listed is not mentioned.

## Data model changes

Migration `20261219160000_committee_reports.sql`:

- `session_reports`: one immutable row per session, `status` `locked` or
  `insufficient_data`, the counts, `locked_session_starts_at` and
  `ranked_points`.
- `session_report_participants`: one row per participant, also for
  `insufficient_data` (always `participated_only` then). Only a `support` vote
  earns credit for a point. It serves the report page now, and notifications and
  the Personal Area later.
- `session_is_open()` and the triggers: the new window. New trigger
  `talkbacks_before_delete`; cascades from a session or an account still work.
- Functions `lock_session_report`, `session_report_data`, `due_report_sessions`
  and `session_participant_ids`, for `service_role` only.
- No new index on `talkbacks (author_id)` or `talkback_votes (user_id)`:
  `talkbacks_author_id_session_id_idx` and `talkback_votes_user_id_idx` already
  serve those lookups.

**Apply the migration before deploying the code.** The session feed reads
`session_reports`, so it fails without the table. With the migration and the old
code, the database already enforces the 2-hour window, while the old page still
offers the form and answers with the "closed" message.

## API

| Route                                             | Access                 | What it does                                                                                                                                                       |
| ------------------------------------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `GET /api/sessions/:id/report`                    | public, optional login | The report (`sessionReportSchema`). 404 when missing, classified, or hidden without a report. A valid login adds `viewer`, for that user only. A bad token is 401. |
| `POST /api/internal/reports/:sessionId/send`      | `REPORT_SECRET`        | Sends the email. `{ "resend": true }` sends again.                                                                                                                 |
| `POST /api/internal/reports/lock-due`             | `REPORT_SECRET`        | Locks up to 6 due sessions. `{ locked, insufficient_data, auto_sent, failed, remaining }`. Call again while `remaining` is true.                                   |
| `GET /api/sessions`, `GET /api/sessions/:id`      | public                 | Add `report_status`: `locked`, `insufficient_data` or null.                                                                                                        |
| `POST`/`DELETE /api/talkbacks`, `.../vote`        | login                  | 409 `participation_closed` from the cutoff, or once a report exists. Now also for deleting.                                                                        |
| `GET /sessions/:id/report` (the page, not `/api`) | public                 | `index.html` with a title and OpenGraph tags, never personal. Locks a due report too. Any failure returns the plain page.                                          |

**States:** `early_draft` (not enough yet), `live_draft` (enough, still open),
`locked`, `insufficient_data`.

**Sending** uses the locked points, or the current Top 5 before the cutoff.
Errors: 503 `report_not_configured`, 404 `not_found`, 409 `session_cancelled`
(cancelled, without a locked report), 409 `nothing_to_report`, 409
`already_sent`, 502 `email_failed` with a `failed` row.

**After a lock**, `onReportLocked()` runs once per report, from whichever
request locked it. An error there never fails the lock. If the Worker stops
between the lock and the email, the email isn't retried: send it by hand.

**Settings:** `REPORT_AUTO_SEND` (`"false"`), `REPORT_MIN_PARTICIPANTS` (5;
temporarily `"2"` in `wrangler.jsonc` for team testing, until the public
launch).

## User flow and screens

- **Early draft:** an invitation, the time left, and a link to the session.
- **Live draft:** dashed, labelled as a draft, with the time left and a link
  back to vote. No print, share or X. "הקול שלך כאן" marks the reader's points.
- **Locked:** the official document. Someone who took part sees a card above it.
  Share, post on X and print are at the bottom. A cancelled session shows a
  notice and no X button; a rescheduled one shows the new date.
- **Insufficient data:** says so, with links to the Knesset page and the feed.
- **Print:** A4, only the document.
- **Session page:** a link to the draft or the report, and a line under the
  suggestions that are in the report now. A vote that moves a suggestion into
  the Top 5 says so. Cards still don't move after a vote (spec 11), so the line
  shows only while the report's suggestions are exactly the first ones, and each
  card carries its own "כרגע בדו״ח" mark.
- **Feed:** a session with a locked report says "הדו״ח כבר נחתם" and links to
  it.

## Affects other tracks

- Track A: `report_status` on both session responses, and the feed card.
- Everyone: the migration changes when participation closes, for the live site
  too.

## Acceptance criteria

`supabase/tests/report_checks.sql` covers the database. Route and page tests
cover the rest.

## Open questions

None.
