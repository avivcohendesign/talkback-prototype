# 10 — Suggestions on a session

- **Status:** Draft
- **Owner:** amir-benavi (Track C)
- **Product reference:** `docs/PRODUCT.md` §5.5, §5.10, §5.11, §6, §10 (screens
  2–4)
- **Foundation rules:** `specs/01-foundation.md` D-11, D-12, D-13, D-16

## Goal

A reader can see what others want a committee to discuss. A logged-in user can
add a suggestion before the session starts and delete their own. This is the
first half of the "suggest and vote" step.

The UI calls it **הצעה** (the glossary term). Code, tables and routes keep the
name `talkbacks`.

## Scope

### In

- The public list of suggestions on the session page.
- Writing a suggestion and deleting your own.
- A basic offensive-content filter on the server.
- A limit of 10 suggestions per user in any 24 hours, in addition to the
  existing 3 per user per session.
- A server switch that keeps posting off in production until the team releases
  it.
- Returning to the session page after signing in.

### Out

- Voting, vote counts, ranking and "progress towards the report": the voting
  spec.
- The Top 5 page and sending the report: the report spec.
- Replies and threads, author profiles, editing (`PRODUCT.md` §4, §9).
- Bot detection, similar-suggestion detection, a moderation panel, pagination.
- The participant count on session cards.

## Decisions

| Decision        | Choice                                                                                                                                  |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Offensive text  | Reject with a message. Nothing is saved, and the text stays in the form.                                                                |
| Daily limit     | 10 per user in any rolling 24 hours, across all sessions.                                                                               |
| Wording         | הצעה, under the heading "מה חשוב שידונו?".                                                                                              |
| Release         | Posting is off in production. Turning it on is a separate, approved change.                                                             |
| Order           | Ranked, since [spec 11](11-session-voting.md). It was newest first.                                                                     |
| Counts and link | Provisional: hide the vote counts and the "5 התגובות המובילות" link until voting and the report work. Today they show zeros and a stub. |

## User flow and screens

Everything is in Track C's slot, `client/features/talkbacks/`, on
`/sessions/:id`. Follow the responsive criteria in
[spec 07](07-editorial-foundations.md).

### List

| State   | What it shows                                                                                                                  |
| ------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Loading | `QueryState` spinner                                                                                                           |
| Error   | `QueryState` message and a retry button                                                                                        |
| Empty   | "אין עדיין הצעות לישיבה הזו."                                                                                                  |
| Data    | A card per suggestion: "אזרח/ית" and the text. Your own shows "ההצעה שלך" instead, and a "מחיקה" button. Line breaks are kept. |

If loading "mine" fails, the public list still shows, without the badge and
delete button.

### Writing area

Shown above the list. The first matching row wins:

| State                                 | What it shows                                                            |
| ------------------------------------- | ------------------------------------------------------------------------ |
| Session still loading or failed       | Nothing. `SessionHeader` already shows that state.                       |
| Session cancelled                     | "הישיבה בוטלה, ולכן אי אפשר לשלוח הצעות."                                |
| 2 hours before the session, or later  | See [spec 12](12-committee-report.md)                                    |
| Suggestions list loading or failed    | Nothing. The switch arrives with the list, which shows that state below. |
| Posting switched off                  | "שליחת הצעות תיפתח בקרוב."                                               |
| Checking the login                    | Spinner                                                                  |
| Logged out                            | "כדי לשלוח הצעה יש להתחבר", linking to `/signin`                         |
| "Mine" loading or failed              | `QueryState` with "ההצעות שלך"                                           |
| 3 suggestions on this session already | "שלחת 3 הצעות לישיבה הזו, וזה המקסימום. אפשר למחוק הצעה כדי לכתוב אחרת." |
| Open                                  | The form                                                                 |

**The form** uses `Field`, `Textarea` and `Button`:

- Label: "מה חשוב לך שהוועדה תדון בו?"
- Hint: "נקודה או שאלה אחת שקשורה לסדר היום, 10 עד 1,000 תווים. ההצעה תפורסם בלי
  שם, ואי אפשר לערוך אותה אחרי הפרסום."
- Deadline: "אפשר לשלוח הצעות עד שעתיים לפני הישיבה: {date}" (spec 12).
- A character counter, and how many suggestions are left for this session.
- Button: "פרסום ההצעה". While sending it shows its loading state and a second
  submit does nothing.
- Success: the form clears, "ההצעה פורסמה." is announced with `role="status"`,
  and the new suggestion is in its ranked place in the list.
- Failure: the text stays in the form. A problem with the text shows on the
  field. Anything else shows with `role="alert"`.
- Switching accounts discards the draft.

**Points** ([spec 16](16-personalization.md#points-and-the-suggestion-form)). A
point of the explanation is a button that moves to the form and puts an opening
in it, "חשוב לי שידברו על …". It publishes nothing and never deletes what a
person wrote. Logged out, the point waits in `sessionStorage` until the form
appears after signing in. `suggestion.ts` in `client/features/talkbacks/`
connects the two slots. A person who chose what describes them on this device
also reads under the field that it isn't attached to the suggestion, and that
the words of a suggestion can still tell about them.

### Deleting

`AlertDialog`: "למחוק את ההצעה?", "אי אפשר לשחזר הצעה אחרי המחיקה.", with
"מחיקה" and "ביטול". Deleting stays available while posting is off, but not
after participation closes (spec 12). On success announce "ההצעה נמחקה.". On
failure show "לא הצלחנו למחוק את ההצעה. אפשר לנסות שוב.".

### Returning after sign-in

`SignInPage` only returns to `/mine` today, and the Google callback always goes
to `/`. Add one helper that accepts `/mine` or `/sessions/<valid id>` and turns
anything else into `/`. Use it in both places. Keep the path in `sessionStorage`
during the Google redirect and clear it after use. An email confirmation link
opened in another tab still goes to `/`. The header's "כניסה" link passes the
current page too.

## Data model changes

None, and no migration. The `talkbacks` table, its length check, and the
`talkbacks_before_insert` trigger (open session, 3 per session) already exist.
The index on `(author_id, session_id)` serves the daily count.

The daily limit is counted in the route, not in the database. Two consequences
are accepted for the MVP:

- Deleted suggestions are not counted, so deleting frees room. At most 10
  suggestions from the last 24 hours can be visible per user.
- Parallel requests to different sessions could slightly exceed 10.

## Shared schemas

- `shared/schemas/talkbacks.ts`
  - Add `sessionTalkbacksSchema`:
    `{ posting_enabled: boolean, talkbacks: Talkback[] }`.
  - Change the Hebrew messages from תגובה to הצעה. Limits stay the same.
- `shared/participation.ts`
  - Add `MAX_TALKBACKS_PER_DAY = 10`.
  - Add `PARTICIPATION_ERROR.DAILY_LIMIT = "daily_limit_reached"` and
    `PARTICIPATION_ERROR.POSTING_DISABLED = "posting_disabled"`.

## API

All in `server/routes/talkbacks.ts`. Never return or log `author_id`, and never
log the text. Select columns explicitly. The two vote routes stay 501.

### `GET /api/sessions/:id/talkbacks` (public)

- 200: `sessionTalkbacksSchema`, in the ranked order of
  [spec 11](11-session-voting.md#api). `posting_enabled` is true only when
  `TALKBACK_WRITE` is `"true"`.
- 404 `not_found` for a missing or hidden session (`ensurePublicSession`).

This changes the planned response from a plain array. Logged-out readers need
the flag too, and only Track C uses this endpoint.

### `GET /api/talkbacks/mine?session_id=` (login)

- 200: `myParticipationSchema` for the caller only. `votes` is always `[]` until
  the voting spec.
- 404 for a missing or hidden session.

### `POST /api/talkbacks` (login)

Request: `createTalkbackSchema`. The author comes from the token; a forged
`author_id` in the body is ignored. Response: 201 with the public `Talkback`.

Checks, in this order:

| Check                              | Response                              | Message                                                         |
| ---------------------------------- | ------------------------------------- | --------------------------------------------------------------- |
| Not logged in                      | 401 `unauthorized`                    | Existing                                                        |
| Invalid body                       | 400 `invalid_input`                   | From the schema, on `fields.body`                               |
| `TALKBACK_WRITE` is not `"true"`   | 503 `posting_disabled`                | "שליחת הצעות עדיין לא פתוחה."                                   |
| Session missing or hidden          | 404 `not_found`                       | Existing                                                        |
| Session cancelled or started       | 409 `participation_closed`            | "הישיבה בוטלה או כבר התחילה, ולכן אי אפשר לשלוח הצעות."         |
| Offensive text                     | 400 `invalid_input`, on `fields.body` | "ההצעה כוללת מילים פוגעניות. יש לנסח אותה מחדש."                |
| 10 suggestions in the last 24 h    | 429 `daily_limit_reached`             | "שלחת 10 הצעות ב־24 השעות האחרונות. אפשר לנסות שוב מאוחר יותר." |
| 4th suggestion on the same session | 409 `limit_reached`                   | "אפשר לשלוח עד 3 הצעות לכל ישיבה."                              |
| Any other database error           | 500 `database_error`                  | "לא הצלחנו לפרסם את ההצעה. אפשר לנסות שוב."                     |

- The 3-per-session rule has no separate count. The trigger decides under its
  lock, and the route maps its `limit_reached` message. Map
  `participation_closed` from the trigger the same way, for a session that
  starts mid-request.
- The database counts characters, while JavaScript counts an emoji as two. Map a
  failed length check (`23514`) to the same 400 as a short body.

### `DELETE /api/talkbacks/:id` (login)

- 204 when the caller's suggestion was deleted. Works on closed sessions and
  while posting is off.
- 403 `forbidden` for someone else's, 404 `not_found` when it doesn't exist.

### The posting switch

`TALKBACK_WRITE`, a plain server variable like `EXPLANATION_WRITE`. Anything
except `"true"` means off. Add it to `server/env.ts`, `wrangler.jsonc`
(`"false"`) and `.env.example` (`false`). Set it to `true` locally only when
`.env` points at an isolated database, never at the shared project.

### The offensive-content filter

`server/lib/contentFilter.ts` exports `isOffensive(text): boolean`, with the
word list in the same folder. No dependency and no outside service.

- Before matching: lower-case, remove niqqud and invisible characters, treat
  final letters as regular ones, and shorten a letter repeated 3 or more times.
- Match **whole words**, allowing up to two Hebrew prefix letters (ו ה ב ל מ ש
  כ). Never match part of a longer word.
- The list holds slurs and explicit curses only. It must not contain political
  terms, names of people or parties, or words of criticism such as שקר, בושה or
  מושחת. Blocking those would break neutrality.
- A teammate reviews the list in the PR.

It is a basic filter. Deliberate misspellings will get through.

## Affects other tracks

Give the team a heads-up before building:

- `SignInPage` and `AuthCallbackPage` are shared. Their return path changes; the
  Supabase Auth settings and callback URL don't.
- `Layout` passes the current page to its "כניסה" link.
- `wrangler.jsonc` and `server/env.ts` get a new variable.
- The shared `Textarea` is now wired to `Field`, so its label, hint and error
  are announced. Its look and props don't change.

Track A's `useSession` hook is reused without changes. There is no migration.

Docs to update in the same PR: `docs/PRODUCT.md` §13 (suggestion length is
settled), the production flags in `docs/04-deploy.md`, and NB-3 in
`specs/01-foundation.md`.

## Acceptance criteria

Server:

1. The list returns suggestions in the order of
   [spec 11](11-session-voting.md#decisions), and no response from any talkback
   endpoint contains `author_id` or an email.
2. A hidden, classified or missing session answers 404 to the list, "mine" and
   posting.
3. With `TALKBACK_WRITE` unset or `"false"`, posting answers 503 and writes
   nothing, while the list and deleting still work.
4. A valid post answers 201, and the author is the token's user even when the
   body names someone else.
5. Bodies of 9 and 1,001 characters are rejected; 10 and 1,000 are accepted. Ten
   UTF-16 units made of 5 emoji answer 400, not 500.
6. Posting on a cancelled or started session answers 409 `participation_closed`,
   including when only the trigger catches it.
7. The 4th suggestion on one session answers 409 `limit_reached`.
8. With 10 suggestions in the last 24 hours the next one answers 429. One that
   is older than 24 hours doesn't count.
9. The filter rejects a listed word alone, with a prefix, with niqqud and with
   repeated letters. It accepts an innocent longer word that contains a listed
   one, and it accepts political criticism.
10. A user can delete their own suggestion, including after the session starts.
    Someone else's answers 403, and a missing one answers 404.
11. "Mine" returns only the caller's suggestions on that session.

Client:

12. Each row in the writing-area table is shown in its state, in that order.
13. After posting, the form is empty, the suggestion is in its ranked place
    ([spec 11](11-session-voting.md#list)) with "ההצעה שלך", and the success
    message is announced.
14. After any failed post the text is still in the form and the reason is shown.
15. Delete asks for confirmation, and cancelling deletes nothing.
16. Signing in from a session page, with a password or with Google, returns to
    that page. A path outside the allowed list goes to `/`.
17. The page works by keyboard, and at 320px in RTL a long unbroken word or
    English text causes no horizontal scrolling.

Checks: typecheck, lint, format check, tests and build pass.
`supabase/tests/participation_checks.sql` and a manual post-and-delete run pass
on an **isolated** database with two users. Nothing is written to the shared
project.

## Open questions

Needed before posting is switched on in production, but not before building:

1. **Notice:** the terms and privacy text for posting (NB-7).
2. **Harmful posts that pass the filter:** how a reader reports one, and who
   removes it, since there is no admin (NB-2).
3. **Personal details:** should phone numbers, email addresses or links be
   blocked? This version doesn't block them.

For later:

4. Final wording and design of the form, from the designers.
5. ~~The order of the list once voting exists.~~ Settled in
   [spec 11](11-session-voting.md#decisions): the Top 5 order.

Known limit: the sync can be hours late, so posting may stay open for a while on
a session that the Knesset has already cancelled.
