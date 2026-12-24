# 14: Notifications

- **Status:** Phases 1 and 2 implemented. Push is on.
- **Product reference:** `docs/PRODUCT.md` §5.9, §5.13
- **Extends:** specs 05 (preferences), 06 ("mine" feed), 12 (report), 13
  (Personal Area)

## Goal

Someone who took part hears when it mattered: their report was locked, or their
suggestion entered the Top 5. Later also reminders about sessions they follow.

## Scope

| Phase                             | What                                                                                        |
| --------------------------------- | ------------------------------------------------------------------------------------------- |
| 1: `feat/notifications-core`      | The full schema, the two participation notifications, the bell, the settings, `/?view=mine` |
| 2: `feat/notifications-push-cron` | Service worker, Web Push, weekly digest, 24-hour reminder, Cloudflare Cron                  |

Phase 2 adds database functions, and no tables. Out of scope for both: email,
Telegram, offline use.

## Data model

`20261219214006_notifications.sql`. RLS is on with no policies: only the Worker
reads and writes, and every query filters by the verified user's id.

- `notification_preferences`: two switches, both on. No row means the defaults.
- `push_subscriptions`: devices. Empty until phase 2.
- `notifications`: the in-app list and the push queue. `push_status` is
  `pending` only when the person has a device at that moment, otherwise
  `skipped`. `url` is always a path inside the app.
- `notification_logs`: one unique `dedupe_key` per thing a person was told. It
  outlives the notification, so nothing repeats.

### `enqueue_report_locked_notifications(p_session_id)`

Once per person and session, for everyone in `session_report_participants`. Only
for `status = 'locked'`: never `insufficient_data`, and never a session that was
cancelled before its lock. The text depends on `role_tier`.

The text says that a report was locked, never that it was sent: sending is still
off and mocked. `to_committee()` builds "לוועדת הכספים" from the committee's
name, like `toCommittee()` on the report page.

### `maybe_enqueue_top5_notification(p_talkback_id, p_min_participants)`

Once per suggestion, for its author. All of these, checked in one statement:

1. The session is open, and the draft is a `live_draft`.
2. More than 5 suggestions have support. Otherwise everyone is in the Top 5.
3. The suggestion has at least 2 supporters.
4. It's in the Top 5 now, in the D-15 order.

It runs after a `support` vote for this suggestion. A suggestion that moves up
because another one fell is noticed only at its own next support vote.

## API

All need a login, answer `private, no-store`, and see only the caller's rows.

| Route                                  | Answer                                                                |
| -------------------------------------- | --------------------------------------------------------------------- |
| `GET /api/me/notifications`            | `?limit=20&offset=0`, limit 1-50. `{ items, unread_count, has_more }` |
| `POST /api/me/notifications/:id/read`  | 204. 404 when missing or someone else's                               |
| `POST /api/me/notifications/read-all`  | 204                                                                   |
| `GET /api/me/notification-preferences` | `{ participation_updates, topic_reminders }`                          |
| `PUT /api/me/notification-preferences` | Replaces both, and returns them                                       |

Creating notifications is a side effect, and never fails or delays anything:

- `onReportLocked()` makes one request. An error is logged, and the report is
  still locked and emailed. If the Worker stops exactly there, nobody is told:
  call the function again by hand.
- The vote route uses `waitUntil`, after the vote was saved.
- The sweep locks 6 reports per call instead of 8, to stay well under the free
  plan's 50 requests.

## User flow and screens

**Bell:** next to the logo, outside `<nav>`, only when signed in. A badge with
the unread count, up to `9+`. It opens a panel with the list, "סימון הכול כנקרא"
(only when something is unread), "הצגת התראות קודמות" and links to the settings
and notification history. Choosing a notification marks it read and opens its
page. Escape, a click outside and navigation close the panel. The list refreshes
every 2 minutes and when the window gets focus.

**History:** the bell opens a modal panel anchored to the reading edge. The full
list is also available at `/mine#notifications` after settings. Both views use
the same account-scoped notification pages, read actions and pagination.
Following the history link opens and focuses its disclosure.

**Settings:** a card in `/mine`, at `#notification-settings`, between the
preferences and the activity. A switch saves at once, and goes back with a
message if saving failed. When reminders are on but nothing is followed, a hint
says so.

**`/?view=mine`** opens the "שלי" tab. `/` stays the address of the first tab.
Signing in returns there.

Both also show push on this device, see phase 2.

## Phase 2

### Scheduling: amends D-24

GitHub Actions starts only a few of its hourly runs. These jobs therefore run on
Cloudflare Cron Triggers (`server/scheduled.ts`). The Knesset sync and the
explanations stay on GitHub Actions. Its `lock-due` step stays as a backup, and
running both at once is safe.

| Cron (UTC)        | Job                                                |
| ----------------- | -------------------------------------------------- |
| `*/5 * * * *`     | Send waiting pushes, 5 notifications at a time     |
| `3-59/10 * * * *` | Lock the reports that are due, 6 at a time         |
| `0,30 * * * *`    | Create the weekly digest and the 24-hour reminders |

Each job has its own trigger, so it has its own 50 requests and 10 ms of CPU,
and a failure stops only itself. The free plan allows 5 triggers. Jobs use the
planned time and check the clock in Israel with `Intl`, so daylight saving needs
no care. Everything is safe to repeat.

### Proactive notifications

For `topic_reminders`. They match sessions in a followed topic **or** committee
where the person hasn't written or voted, also not "opposed" or "unsure". Only
sessions that are public now (`snapshot_public`) and have no report. They're
saved in-app for everyone, with or without push.

- **Weekly digest:** Sunday 09:00-09:59. Sessions that start 2 hours to 7 days
  from now. Nobody gets an empty one.
- **24-hour reminder:** participation closes 3 to 24 hours from now. One
  notification for all of a person's sessions, and each session once. It says
  "היום" instead of "מחר" when that is the day it closes.
- **One a day:** the `proactive_daily` log entry covers both.
- **Quiet hours**, `Asia/Jerusalem`: 21:00-08:30 every day, and Friday 16:00 to
  Sunday 09:00. Nothing proactive is created or sent then. Weekend reminders
  aren't moved to Sunday 08:30: the 09:00 digest covers them.
- On Sunday the digest runs first. If it fails, no reminder goes out before the
  next attempt.
- A session early on Sunday, whose participation closes before 09:00, gets no
  reminder after Friday 16:00.

A locked report and the Top 5 are about what the person did. They are never held
back by quiet hours.

### Sending

- `claim_pending_push_notifications()` takes the oldest ones and counts the
  attempt. A claim holds for 10 minutes, so parallel runs never send the same
  one twice. At most 3 attempts.
- A run takes 5 notifications, and stops early once they have 5 devices
  together. That is at most 9 messages and 24 requests.
- Encryption is RFC 8291 (`aes128gcm`) with Web Crypto, tested against the
  example in the RFC. The VAPID token is signed with `jose`. No new dependency.
- Only `https` endpoints of Google, Mozilla, Apple and Windows are accepted,
  both when saved and before sending, and redirects aren't followed. Chrome,
  Edge on Android, Opera, Brave and Samsung Internet use Google's.
- 404 or 410 deletes the device. One accepted message means `sent`, and no
  device left means `skipped`. Any other failure is tried again, then `failed`.
- A digest or a reminder that waited 12 hours is no longer sent.
- `PUSH_DRY_RUN="true"`, or missing keys, sends nothing and marks what is
  waiting `skipped`. Notifications created meanwhile never become pushes.
- Endpoints and keys are never logged.

| Route                               | Answer                                              |
| ----------------------------------- | --------------------------------------------------- |
| `GET /api/me/push-config`           | `{ supported_by_server, vapid_public_key }`         |
| `POST /api/me/push-subscriptions`   | 204. The device moves to whoever subscribed it last |
| `DELETE /api/me/push-subscriptions` | 204, also when it's already gone                    |

### On the device

- `sw.js` handles push and clicks only. It has no cache, so nobody is stuck on
  an old version.
- While the server has no keys, nothing about push is shown.
- The browser asks for permission only after a click, never on page load.
- Push is offered after publishing a suggestion and after the first vote in a
  session, in a sheet. Closing the sheet hides it for 7 days. The panel has a
  quiet banner, and `/mine` has a switch for the device.
- Onboarding ([spec 15](15-onboarding.md)) offers push at two more moments: in
  its notifications step, and in this sheet when the installed app is opened by
  someone who finished onboarding with push off. Both keep the 7-day rule. In
  the step, "אולי אחר כך" and closing the iPhone guide hide the sheet for 7
  days, and so does closing the sheet.
- An iPhone needs the app on the Home Screen, so Safari gets the steps, and an
  app's built-in browser is sent to Safari first.
- Signing out removes the device first, for at most 3 seconds. If that failed,
  the next person's visit removes the leftover.

## Affects other tracks

- Track A: the header, `/mine`, and the "שלי" tab is now in the URL.
- Both migrations must be applied before the code is deployed. Without the
  second one the two notification jobs fail and are logged. The rest keeps
  working.
- Track A: the sync must keep setting `snapshot_public`, or sessions drop out of
  the digest and the reminders.

## Acceptance criteria

`supabase/tests/notification_checks.sql` and `notification_job_checks.sql` cover
the database. Route and page tests cover the rest.

## Open questions

- The offer after publishing says "כשהדו״ח יישלח לוועדה", but the notification
  is about locking, and sending is still off and mocked.
- The app icons are still the starter's star. `icon-512.png` and `badge-72.png`
  are drawn after it. Replace all of them with Talkback's own.
