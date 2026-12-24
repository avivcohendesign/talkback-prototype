# 11 — Voting on suggestions

- **Status:** In progress
- **Owner:** amir-benavi (Track C)
- **Product reference:** `docs/PRODUCT.md` §5.5, §5.6, §5.10, §6, §10 (screen 3)
- **Foundation rules:** `specs/01-foundation.md` D-6, D-12 to D-16
- **Builds on:** [spec 10](10-session-suggestions.md)

## Goal

A logged-in user can support, oppose or be unsure about other people's
suggestions, until the session starts. Everyone sees the counts, and the leading
suggestions rise to the top. This is the second half of the "suggest and vote"
step.

## Scope

### In

- Casting, changing and removing a vote on someone else's suggestion.
- The three vote counts on every card, for everyone.
- The list in ranked order.
- My own votes in `GET /api/talkbacks/mine`.

### Out

- The Top 5 page, its link from the session page, and the report for the
  committee chair: the report spec.
- "Progress towards the report" after posting (`PRODUCT.md` §10, screen 4). Spec
  10 left it to this spec. It moves to the report spec, because progress means a
  place in the Top 5.
- The number of participants, on the session page and on session cards.
- Turning `TALKBACK_WRITE` on.
- A limit on the number of votes, and bot detection.

## Decisions

| Decision          | Choice                                                                                                                                                 |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| List order        | The Top 5 order (D-15): score, then support count, both highest first, then oldest first, then `id`. Replaces "newest first" from spec 10.             |
| Labels            | תומך/ת, מתנגד/ת, לא בטוח/ה, as in `shared/schemas/votes.ts`.                                                                                           |
| Release           | Voting follows `TALKBACK_WRITE`, with suggestions. There is no separate switch. Removing a vote works while it is off, as deleting a suggestion does.  |
| After a vote      | The card stays in its place and only its counts change. The new order shows the next time the list loads, so cards don't jump under the user's finger. |
| Removing a vote   | Provisional: pressing the selected button again.                                                                                                       |
| Look of the votes | Provisional: the three buttons have the same colour and weight. No green for support or red for oppose, so the page doesn't favour a side.             |

The score is `support - oppose`, and unsure doesn't change it. For example:

| Suggestion | Support | Oppose | Unsure | Score | Place in the list | In the Top 5 |
| ---------- | ------- | ------ | ------ | ----- | ----------------- | ------------ |
| A          | 5       | 1      | 0      | 4     | 1                 | Yes          |
| B          | 4       | 0      | 9      | 4     | 2                 | Yes          |
| C          | 0       | 0      | 2      | 0     | 3                 | No           |
| D          | 1       | 3      | 0      | -2    | 4                 | Yes          |

A beats B because it has more support. C is above D in the list, but only D can
enter the Top 5, which needs at least one support. So the list shows every
suggestion, and the Top 5 is the same order without the unsupported ones.

## User flow and screens

Everything is in `client/features/talkbacks/`, on `/sessions/:id`. Follow the
responsive criteria in [spec 07](07-editorial-foundations.md).

### List

The loading, error and empty states don't change. With data:

- Above the list: "ההצעות מסודרות לפי מספר התומכים פחות מספר המתנגדים."
- When voting is open and I'm logged in, also: "אפשר להצביע על הצעות של אחרים
  ולשנות את הבחירה. לחיצה נוספת על אותה בחירה מבטלת אותה."
- On every card, including your own, under the text: "תומכים 7 · מתנגדים 2 · לא
  בטוחים 1". Zeros are shown.

A new suggestion goes into its ranked place, so it is usually not first. Its
"ההצעה שלך" badge and the line about the order explain where it went.

### Voting area on a card

Shown under the counts. The first matching row wins:

| State                                           | What it shows besides the counts                   |
| ----------------------------------------------- | -------------------------------------------------- |
| Session still loading or failed                 | Nothing                                            |
| Checking the login, or logged out               | Nothing                                            |
| "Mine" loading or failed                        | Nothing. We don't know yet whose suggestion it is. |
| My own suggestion                               | Nothing                                            |
| Session cancelled or started, and I voted       | "הצבעת: תומך/ת" (or the other labels)              |
| Session cancelled or started, and I didn't vote | Nothing                                            |
| `posting_enabled` is false, and I voted         | "הצבעת: תומך/ת" and a "ביטול ההצבעה" button        |
| `posting_enabled` is false, and I didn't vote   | Nothing                                            |
| Open, even if I already sent 3 suggestions      | The three buttons                                  |

A failed refresh of the session or of "mine" counts as failed, even though the
older data is still loaded: it may be wrong by now. The writing area then shows
the "mine" failure with its retry button.

The section works out whether voting is open once, with the same 15-second clock
as the form, and passes it to the cards. The buttons disappear soon after the
session starts.

**The buttons** are three `Button`s, תומך/ת, מתנגד/ת and לא בטוח/ה, in that
order:

- They are in a `role="group"` named "ההצבעה שלך". The selected one has
  `aria-pressed="true"` and a visible mark that doesn't depend on colour.
- Pressing an unselected button casts or changes the vote. Pressing the selected
  one removes it.
- The second press of a double click does nothing, also when the first vote was
  already saved. The browser's click count decides. Only for a press without a
  count, as from a keyboard, that is a second press of the same button within
  half a second.
- While a vote is being sent, all three buttons on that card do nothing and keep
  the keyboard focus. Other cards keep working.
- The selection and the counts change when the server confirms, not before.
- They keep the normal button height, and wrap when a narrow screen needs it.

**After a vote**, a `role="status"` line inside the card says "ההצבעה נשמרה." or
"ההצבעה בוטלה.". It is in the card and has reserved space, so the list doesn't
shift.

If the buttons disappear after a vote was removed or refused, the keyboard focus
moves to that card's message.

**On failure** the previous selection and counts stay, and a `role="alert"` in
the card says why:

| Failure                                                          | What it shows                                                                                                                      |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 401                                                              | "לא ניתן לאמת את ההתחברות. יש להתנתק ולהתחבר שוב."                                                                                 |
| `participation_closed`, `posting_disabled` or `own_talkback`     | The server's message. The session, the list and "mine" load again, and the message stays after the buttons disappear.              |
| 404: the suggestion was deleted, or the session is hidden by now | The list loads again and the card disappears. The section's status line says "ההצעה כבר לא קיימת.", and focus goes to its heading. |
| Anything else, including no connection                           | "לא הצלחנו לשמור את ההצבעה. אפשר לנסות שוב."                                                                                       |

### Changes to the writing area

It explains once, above the list, why voting isn't available. The order of the
states in spec 10 stays the same; only the text changes:

| State                  | New text                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------- |
| Session cancelled      | "הישיבה בוטלה, ולכן אי אפשר לשלוח הצעות או להצביע."                                 |
| Report locked          | "הדו״ח לוועדה כבר נחתם, ולכן אי אפשר לשלוח הצעות חדשות, למחוק או להצביע."           |
| Participation closed   | "ההשתתפות נסגרת שעתיים לפני הישיבה, ולכן אי אפשר עוד לשלוח הצעות, למחוק או להצביע." |
| Switched off           | "שליחת הצעות והצבעה ייפתחו בקרוב."                                                  |
| Logged out             | "כדי לשלוח הצעה או להצביע יש להתחבר", linking to `/signin`                          |
| "Mine" loading, failed | `QueryState` with "ההצעות וההצבעות שלך"                                             |
| The form's deadline    | "אפשר לשלוח הצעות ולהצביע עד שעתיים לפני הישיבה: {date}"                            |

The delete dialog now says "ההצעה וההצבעות עליה יימחקו, ואי אפשר לשחזר אותן.".

### Client data

- `useCastVote` and `useRemoveVote` already exist. Give them the same
  `networkMode` as posting, so a vote never waits offline and is sent later.
- On success, update my vote in "mine" and move the counts and score of that one
  suggestion in the loaded list. **Don't** refetch the list, as the hooks do
  today: that would reorder it. Keep invalidating the report.
- A load of the list or of "mine" can overlap a vote, and its answer doesn't say
  whether the vote is already in it. Then the newer counts stay as they were
  loaded, even when they equal the old ones, and both are loaded again after the
  vote. This is the only case where a vote loads the list. A count never goes
  below zero.
- If the last load of the list or of "mine" failed, a vote doesn't change what
  is left of it: that would clear the failure and show old data as current.
- Posting still refetches the list. Until then, put the new suggestion in its
  ranked place and not first. Take the comparison out of `rankTop5` in
  `shared/participation.ts` and use it in both places. It compares creation
  times to the microsecond, as the database does.

## Data model changes

None, and no migration. These already exist in
`supabase/migrations/20261201120000_foundation.sql`:

- `talkback_votes`, with one row per user and suggestion.
- `talkback_votes_before_write`: no vote on your own suggestion, and no change
  of any kind once the session is closed.
- `talkback_votes_count`: keeps the three counts in the same transaction.
- `talkbacks_session_id_ranking_idx`: the index for the new list order.

## Shared schemas

No changes. `castVoteSchema`, `myParticipationSchema` and the counts in
`talkbackSchema` are already right. `PARTICIPATION_ERROR` already has every code
this spec needs. Update the comment on `posting_enabled` in
`shared/schemas/talkbacks.ts`: it now covers voting too.

## API

All in `server/routes/talkbacks.ts`. Never return or log `author_id` or a
voter's `user_id`. Counts change only through the trigger, never from a route.

### `GET /api/sessions/:id/talkbacks` (public)

The response shape doesn't change. The order becomes
`score desc, support_count desc, created_at asc, id asc`.

### `GET /api/talkbacks/mine?session_id=` (login)

Today `votes` is always `[]`. Return the caller's votes on that session's
suggestions, as `{ talkback_id, vote }`, and nobody else's. This also works when
the session is closed and when the switch is off.

### `PUT /api/talkbacks/:id/vote` (login)

Casts or changes my vote. Request: `castVoteSchema`. The voter comes from the
token; a `user_id` in the body is ignored. Write it as one upsert on
`(talkback_id, user_id)`, so two parallel requests can't create two votes.

Response: 204. Sending the same vote again is also 204 and changes no count.

Checks, in this order:

| Check                                     | Response                   | Message                                                           |
| ----------------------------------------- | -------------------------- | ----------------------------------------------------------------- |
| Not logged in                             | 401 `unauthorized`         | Existing                                                          |
| Invalid id or vote                        | 400 `invalid_input`        | From the schemas                                                  |
| `TALKBACK_WRITE` is not `"true"`          | 503 `posting_disabled`     | "ההצבעה עדיין לא פתוחה."                                          |
| Suggestion missing, or its session hidden | 404 `not_found`            | Existing                                                          |
| My own suggestion                         | 403 `own_talkback`         | "אי אפשר להצביע על הצעה שלך."                                     |
| Session cancelled or started              | 409 `participation_closed` | "הישיבה בוטלה או כבר התחילה, ולכן אי אפשר להצביע או לשנות הצבעה." |
| Any other database error                  | 500 `database_error`       | "לא הצלחנו לשמור את ההצבעה. אפשר לנסות שוב."                      |

The trigger can still answer `own_talkback` or `participation_closed`, for
example when the session starts mid-request. Map both to the same responses.

### `DELETE /api/talkbacks/:id/vote` (login)

Removes my vote. It has the same checks, without the switch and without the "my
own suggestion" check.

- 204 when the vote was removed, and also when there was none.
- 409 `participation_closed` on a closed session, even when there was no vote.

### The switch

`TALKBACK_WRITE` now opens suggestions and voting together. It stays `"false"`
in `wrangler.jsonc`. Update its description in `server/env.ts`, `wrangler.jsonc`
and `.env.example`.

## Affects other tracks

No shared table, schema or API changes, and no migration. Only Track C uses the
list endpoint whose order changes. Two small things to mention to the team:

- `TALKBACK_WRITE` now means suggestions **and** voting. If someone turns it on
  before this is merged, the merge itself opens voting on the live site.
- `server/test/fakeSupabase.ts` is shared by the route tests and needs an
  upsert.

Docs to update in the feature's PR: `docs/04-deploy.md` (what the switch opens),
and spec 10 (its list order, criteria 1 and 13 and open question 5 point here).
`docs/PRODUCT.md` is already updated with this spec: the ranking rule moved from
§13 to §5.6, and the glossary has the new labels.

## Acceptance criteria

Server:

1. The list is in D-15 order, including ties on score, on support and on time.
   Leaving out the unsupported suggestions and taking the first 5 gives exactly
   what `rankTop5` returns.
2. A first vote, a change and a removal each answer 204. The same vote twice
   leaves one vote.
3. The voter is the token's user even when the body names someone else.
4. A vote outside the three values, or a malformed id, answers 400.
5. With `TALKBACK_WRITE` unset or `"false"`, `PUT` answers 503 and writes
   nothing, while `DELETE` and "mine" still work.
6. A missing suggestion, and one on a hidden or classified session, answer 404
   to both `PUT` and `DELETE`.
7. Voting on my own suggestion answers 403 `own_talkback`, including when only
   the trigger catches it.
8. On a cancelled or started session, `PUT` and `DELETE` answer 409 and change
   nothing, including when only the trigger catches it.
9. `DELETE` without a vote answers 204 on an open session.
10. "Mine" returns only the caller's votes, and only on that session.
11. No response or log contains `author_id` or a voter's id, and other database
    errors answer 500 without their details.

Client:

12. Each row in the voting-area table is shown in its state, in that order, and
    the counts show in all of them.
13. Voting moves the counts correctly: none to support is +1 support; support to
    oppose is -1 support and +1 oppose; pressing the selected button is -1.
14. After a vote the cards stay in the same order. After loading the page again
    they are in ranked order.
15. A double click sends one request, also when the first one is answered before
    the second click.
16. After a failed vote the old selection and counts are still there and the
    reason is shown. After a 404 the card is gone and the reason is announced.
17. A new suggestion appears in its ranked place with "ההצעה שלך".
18. The writing area shows the new texts, in spec 10's order.
19. Voting, changing and removing work by keyboard, and focus stays on the
    button. The selected button is announced as pressed, and is recognisable
    without colour.
20. At 320px in RTL the counts and buttons wrap without horizontal scrolling,
    also with four-digit counts.

Checks: typecheck, lint, format check, tests and build pass.
`supabase/tests/participation_checks.sql` already covers the vote rules and
counts in the database. It passes on an **isolated** database, and so does a
manual run with two users: vote, change, remove, try your own, and vote after
the start. Nothing is written to the shared project.

## Open questions

None block building. Needed before `TALKBACK_WRITE` is turned on, together with
the [open questions of spec 10](10-session-suggestions.md#open-questions):

1. **Throwaway accounts (NB-3):** one vote per user doesn't stop one person with
   many accounts from moving the ranking. What do we do about it, if anything,
   before launch?
2. **The shared database:** PR #9 didn't confirm that the triggers there match
   the migrations. Check the two `talkback_votes` triggers in the same read-only
   query.

For later:

3. Final wording and design of the buttons and counts, from the designers.
4. Does ranked order give new suggestions a fair chance to be seen? If not, let
   readers also sort by newest.

Known limits:

- Counts don't update live. Other people's votes show the next time the list
  loads. Voting in two tabs can show a count that is off by one until then.
- If a suggestion is deleted in the middle of a vote, the trigger reports a
  closed session, so the user may see that message instead of "already deleted".
  Nothing is saved, and the card disappears when the list loads again.
