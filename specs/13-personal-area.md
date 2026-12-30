# 13: Personal Area

- **Status:** Implemented
- **Product reference:** `docs/PRODUCT.md` §5.9, §6, §10
- **Extends:** specs 05 (preferences) and 12 (committee report)

## Goal

Someone who wrote or voted can see where they can still influence a report, and
what became of the reports they took part in.

## Scope

### In

- `/mine` becomes the single Personal Area. There is no `/me` page.
- Open sessions and report history for the signed-in reader.
- An invitation for guests, in place of the redirect to sign-in.

### Out

Notifications, in any channel, and a notification bell. The header and the
preferences block leave room for them.

## Privacy and tone

- Only the signed-in reader sees their activity. `GET /api/me/activity` takes
  the user id from the verified token and from nowhere else. There is no public
  profile, and the response holds nobody else's id or email.
- The database stays closed to the browser. Only the Worker may call the two
  functions.
- A calm journal, not a game: no success rates, percentages, points or streaks.
- One vertical page. There is no separate Top 5 tab.
- A locked report isn't necessarily a sent one, so the page says "נחתמו" and
  never claims that a report reached the Knesset.

## User flow and screens

The link "אזור אישי" is in the header for everyone.

**Guest:** a short invitation and a button to `/signin`, which returns to
`/mine`. Under it, "הגדרות" with "מה מתאר אותי", as below.

**Signed in, top to bottom:**

1. **Title,** the email address and "התנתקות". When `locked_count > 0`, one
   line: "השתתפת ב-4 דו״חות שנחתמו • ב-2 מהם הקול שלך נכנס ל-5 המובילות". The
   second half appears only when `in_top5_count > 0`.
2. **הנושאים והוועדות שלי:** what the reader follows, and "עריכה", which opens
   the existing editor. Closing it keeps unsaved choices. It's a component of
   its own, and works also when the activity fails to load.
3. **פתוחות עכשיו:** hidden when empty. The soonest session first. A card has
   the committee, the title, the time left, a link to the session and a link to
   the report.

   | Badge             | When                                                        |
   | ----------------- | ----------------------------------------------------------- |
   | `בתהליך חתימה...` | `is_locking_pending`, or the countdown reached zero         |
   | `טיוטה חיה`       | `is_live_draft`: enough people and one supported suggestion |
   | `פתוחה להצבעה`    | Otherwise. This is the report page's `early_draft`          |

   | Involvement    | When                            |
   | -------------- | ------------------------------- |
   | `כתבת הצעה`    | Wrote a suggestion              |
   | `תמכת בהצעה`   | Didn't write, and supported one |
   | `הצבעת בישיבה` | Only voted `oppose` or `unsure` |

4. **היסטוריית דו״חות:** newest first, with "טען עוד".

   | Entry                   | Look                                                                                                       |
   | ----------------------- | ---------------------------------------------------------------------------------------------------------- |
   | `locked`                | Full card: participants and the reader's part. Says when the session was cancelled or moved after the lock |
   | `insufficient_data`     | Quiet card, `לא הופק דו״ח`                                                                                 |
   | `cancelled_before_lock` | Quiet card, `הישיבה בוטלה`                                                                                 |

   Cards link to `/sessions/:id/report`. A cancelled session without a report
   has no page once it leaves the public Knesset data (`has_page` is false), so
   its card isn't a link.

   The chips `הכול` and `נכנסו לדו״ח` appear only when the reader has both a Top
   5 report and another entry. They filter what is already loaded.

5. **הגדרות:** **מה מתאר אותי**
   ([spec 16](16-personalization.md#choosing-what-describes-me)) and "התנתקות".
   What a person chose is kept only on the device, and the page says that
   something is saved, not what.

**Empty:** an explanation and a link to the weekly board. **Loading:**
skeletons. **Error:** a message and "נסו שוב". If only a refresh or "טען עוד"
fails, the loaded data stays, with a message.

## Data model changes

`20261219191354_personal_activity.sql` adds two read-only functions. No tables.
Both take `p_show_demo`, which follows `SHOW_DEMO_DATA` (D-21).

- `get_user_open_sessions(p_user_id, p_min_participants, p_show_demo)`: sessions
  the reader wrote or voted on, not cancelled, not classified, without a report,
  **and public right now**. The last condition is the same as the sweep's: a
  session that left the public data is never locked, so it would say "בתהליך
  חתימה..." forever.
- `get_user_report_history(p_user_id, p_limit, p_offset, p_show_demo)`: one JSON
  object with the page, `has_more` and the counters.
  - `locked_count` counts only `status = 'locked'`, never `insufficient_data`
    and never a cancelled session. `in_top5_count` is the part of those where
    the reader wrote or supported a point in the Top 5.
  - Closed reports sort by `locked_at`, and sessions cancelled before the lock
    by `source_updated_at`, or `starts_at` without it.

## Shared schemas

`shared/schemas/activity.ts`.

## API

`GET /api/me/activity?limit=20&offset=0`: login required, `private, no-store`.
`limit` is 1-50. The minimum number of people is `REPORT_MIN_PARTICIPANTS`, the
same as for the report itself.

```json
{
  "summary": { "locked_count": 4, "in_top5_count": 2 },
  "open_sessions": [],
  "history": { "items": [], "has_more": false }
}
```

A session locked between the two database calls is shown only in the history.
Errors: 400 `invalid_input`, 401, 500 `database_error`.

In the browser the key is `["private", "activity", userId]`, so it's cleared
when the account changes. Writing or deleting a suggestion and every vote
invalidate it.

## Affects other tracks

- Track A: `/mine` is no longer behind `<RequireAuth>`, and the preference
  editor opens from a button.
- The migration must be applied before the code is deployed. Until then the
  activity part of `/mine` shows its error state.

## Acceptance criteria

`supabase/tests/activity_checks.sql` covers the database. Route and page tests
cover the rest.

## Open questions

None.
