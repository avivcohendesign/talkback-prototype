# 15: Onboarding

- **Status:** Released. The topics step in the design of December 30, and the
  step "מה מתאר אותך?", are implemented on `onboarding-design` and not released
- **Owner:** Amir (Track C)
- **Product reference:** `docs/PRODUCT.md` §5.15, §5.9, §5.10
- **Extends:** specs 05 (preferences), 06 ("mine" feed) and 14 (notifications)

## Goal

Someone who signs in for the first time learns in under a minute how Talkback
works, picks the topics they care about, and can turn on reminders. From then on
the "שלי" feed and the reminders work without a visit to the Personal Area
first.

The topics a person picks are all the app knows about their interests. This spec
also fixes how later features may use them: see
[Personalization](#personalization).

## Scope

### In

- A record per account that onboarding was finished, and two routes for it.
- The page `/onboarding`: an intro, topic selection, what describes the person
  ([spec 16](16-personalization.md#onboarding)), a reserved place for phone
  verification, and notifications.
- Sending a signed-in person who hasn't finished to that page.
- Offering push when the installed app is opened with push off. Without it the
  iPhone path ends at "add to the Home Screen", and push never gets turned on.

### Out

- Phone verification by SMS, and requiring it before a suggestion or a vote. It
  gets its own spec (PRODUCT §5.10, NB-3). Here it has only a place in the order
  and a preview for development.
- Changes to the topic catalog or to topic assignment (Track B).
- Choosing committees during onboarding. They stay in the Personal Area.
- Explanations that differ from one reader to another.
- An intro for guests, an Android install prompt and usage statistics.
- The consent line "בהרשמה את מסכימה לכללי הכתיבה". The rules it links to aren't
  written yet (NB-7).

## Decisions

| Decision                                                                                              | Why                                                                                                                                                                    |
| ----------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Whether someone needs onboarding is a row in the database, not the event of a first sign-in.          | It holds for Google, a password and an email link alike, on a second device, and in the app on an iPhone's Home Screen, where the person usually signs in again.       |
| Onboarding comes before the page the person was heading to.                                           | Decided by the feature's owner. Skipping takes at most four taps, and the person then lands on that page.                                                              |
| Every step can be skipped, and no topic is required. Skipping to the end counts as finished.          | Sessions are open for a few days only. Someone who signed in to vote must get back to the session quickly.                                                             |
| Onboarding asks for topics, and not for committees.                                                   | People think in issues, and the committee picker already exists in `/mine`. A session is matched by its own topics, so no list of committees per topic is needed.      |
| The topics are the catalog as it is, without `other`.                                                 | Sessions are already tagged with these IDs (D-17). The wireframe's list is different, and changing the catalog also changes topic assignment, so it's a separate spec. |
| The verification step isn't shown in production.                                                      | A screen that asks for a phone number without checking it would mislead people, and would collect a number for nothing.                                                |
| Accounts that exist today see onboarding once, on their next visit, with their saved topics selected. | One rule for everyone. To exempt them instead, the migration inserts a row for every existing account.                                                                 |

## Personalization

Onboarding stores a person's interests where they already live:
`user_topic_prefs`, through `PUT /api/me/preferences`. It adds no second store.
Later features may rely on that, and must keep to these rules:

- A session is relevant to a person when it has one of their topics, or belongs
  to a committee they follow. That is what `GET /api/sessions?mine=true` and the
  notification jobs already do.
- Personalization decides what a person sees first and what they're notified
  about. It never changes the order of suggestions or a report, and the server
  sends everyone the same explanation. The "הכול" tab is the same for everyone.
- Interests come only from what a person chose. Nothing is inferred from their
  votes or suggestions.
- No personal attributes are collected: no age, city, occupation or family
  status. What a person says about themselves stays on their device, and only
  there it decides which lines of an explanation they see
  ([spec 16](16-personalization.md#privacy)).

In onboarding itself, topics appear in the catalog's order with equal weight.
None is selected in advance, and none is marked as popular or recommended.

## User flow and screens

Wireframes: the
[wireframe page](https://www.figma.com/design/gcxKU7wFVhWS69QXUjqdsy/?node-id=87-5139),
section "ווירפריימס · אחרי UX2". The intro is in `621:1468`, `621:1529` and
`621:1587`, topics in `621:260`, verification in `621:381` and notifications in
`621:426`. They document the original UX. The implemented editorial site is the
visual reference. Where their text differs from how the app works, the app wins,
and the notes at each step say where. All Hebrew text below is provisional until
the designers confirm it.

### When it opens

1. **After signing in.** `/signin` (password) and `/auth/callback` (Google, or
   the link from a confirmation email) first read the onboarding state, showing
   "משלים את ההתחברות…". A person who hasn't finished goes to `/onboarding`, and
   the return path goes along in the router's `state.from`. Anyone else goes to
   the return path, as today.
2. **On any page inside `Layout`.** A signed-in person who hasn't finished is
   sent to `/onboarding`, with the current path as the return path. This catches
   accounts that were already signed in when the feature shipped, and people who
   left in the middle. It happens once per browser tab: after that the person
   can leave the flow with Back and stay where they are. The page isn't held
   back while the state loads.
3. **Failing open.** When the state can't be read, nobody is redirected, and
   signing in ends on the return path.
4. `/onboarding` sends a guest to `/signin`, and a person who has finished to
   the destination below.

The tab remembers in `sessionStorage`, per user ID, that the flow was shown. If
storage is blocked, rule 2 doesn't apply at all. Rule 1 still does.

### Steps

| Step            | Shown                                        | Leaves with                                                            |
| --------------- | -------------------------------------------- | ---------------------------------------------------------------------- |
| `intro`         | Always                                       | "הבא" twice, then "בואו נתחיל". "דילוג" goes straight to the next step |
| `topics`        | When the catalog has a topic besides `other` | "המשך", or "דילוג" without saving                                      |
| `situations`    | When the device can keep the answer          | "המשך" or "סיום", or "דילוג" without saving                            |
| `verify`        | Only with the development preview flag       | "המשך"                                                                 |
| `notifications` | When push can be offered on this device      | Turning push on, "הבנתי", or "אולי אחר כך"                             |

The step is in the address (`/onboarding?step=topics`), so Back and a reload
work. An unknown or unavailable step opens the first one. "חזרה" goes to the
previous step. "שלב X מתוך N" counts the steps after the intro that will be
shown, and is hidden when there is only one.

Leaving in the middle records nothing. The next visit in a new tab starts at the
intro, with the saved topics selected.

### Finishing

Leaving the last step, also with "דילוג" or "אולי אחר כך", calls
`POST /api/me/onboarding/complete` and then opens the destination:

1. The return path, when `safeReturnPath()` allows it and it isn't `/`: a
   session, report, committee list or detail, `/mine` or `/?view=mine`. Only
   known section anchors and the Mine feed query are retained.
2. Otherwise `/?view=mine`, when the person follows at least one topic or
   committee.
3. Otherwise `/`.

If the request fails: "לא הצלחנו לסיים. אפשר לנסות שוב.", with "נסו שוב" and
"להמשיך בכל זאת". The second opens the destination without a record, so the flow
returns in the next tab.

### Intro

Static, with no requests. The three slides are inside the one step, and the
slide isn't in the address.

| Slide | Title                          | Text                                                                         |
| ----- | ------------------------------ | ---------------------------------------------------------------------------- |
| 1     | בכל שבוע מתכנסות ועדות הכנסת   | הן דנות בנושאים שנוגעים לחיים של כולנו, וסדר היום מתפרסם רק כמה ימים מראש.   |
| 2     | אפשר להשמיע קול!               | לפני כל ישיבה אפשר להציע מה חשוב שהוועדה תדון בו, ולהצביע על הצעות של אחרים. |
| 3     | 5 המובילות נכנסות לדו״ח לוועדה | חמש ההצעות המובילות נכנסות לדו״ח, שנחתם שעתיים לפני הישיבה.                  |

The titles of slides 1 and 2 are the wireframe's. The rest is adapted, because
the wireframe differs from the app in four places:

| Wireframe                              | App                                                                                              | Source      |
| -------------------------------------- | ------------------------------------------------------------------------------------------------ | ----------- |
| "3 המובילות"                           | The Top 5                                                                                        | D-15        |
| "280 תווים"                            | 10 to 1,000 characters                                                                           | Spec 10     |
| "מגיעות לוועדה", "נשלחות לוועדה"       | The report is locked. Sending is still off and mocked, so nothing may say it reached a committee | Specs 12-14 |
| "«גם אני»" for supporting a suggestion | The votes are תומך/ת, מתנגד/ת and לא בטוח/ה                                                      | Spec 11     |

The wireframe's link "כבר יש לי חשבון" has no use here, because the person is
signed in. "דילוג" takes its place.

### Topics

The visual reference for this step and the next one is the design of December 30
(Figma `1219:1687`).

- Title "מה מעניין אותך?", text "בחרו את הנושאים שחשובים לכם, כדי שנוכל לעדכן
  אתכם כשהם עולים על הפרק."
- The list is `useTopics()` without `other`, in `sort_order`, as circles
  (`TopicPicker`): grey, and in the topic's colour with a check mark when
  chosen. The Personal Area uses the same component.
- Selected at first: the person's saved topics. For a new person, none.
- The main button is grey and reads "בחרו נושא אחד לפחות" while there is nothing
  to save, and then "המשך". It saves only when the selection changed. A person
  who takes back every saved topic can save that too. During a write, Back,
  Skip, Continue and the topics are disabled. A failed save unlocks them and
  retains the draft.
- Saving is `PUT /api/me/preferences`, which replaces both lists. So the request
  carries the selected topics, a followed `other` if there was one, and the
  person's `committee_ids` unchanged. The step therefore waits for
  `GET /api/me/preferences` before it lets anyone continue.

| State                                 | Shows                                                                                                                                     |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Loading                               | A spinner. "דילוג" works                                                                                                                  |
| Catalog or preferences failed to load | The usual `QueryState` message with "נסו שוב". "דילוג" works                                                                              |
| No topic to offer                     | The step is left out                                                                                                                      |
| Data                                  | The topics                                                                                                                                |
| Saving                                | The button is loading, and the topics are disabled                                                                                        |
| Saving failed                         | The editor's message: "לא הצלחנו לשמור את ההעדפות. הבחירות נשארו בטופס ואפשר לנסות שוב." The selection stays. The person retries or skips |

Where the two steps differ from the design, on purpose:

| In the design                                 | In the app                                   | Why                                                                                   |
| --------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------- |
| At least 3 topics, and at least one situation | No minimum, and "דילוג" on both              | Every step can be skipped, and what describes a person is a personal question         |
| 15 topics                                     | The catalog's 18                             | The model assigns these, and changing them changes the assignment too                 |
| 20 situations, disability among them          | All 26, the sensitive ones in the closed box | The list that the model knows, and nobody sees a sensitive question without asking to |
| Pills 29px high                               | 36px, and 44px to touch                      | Touch targets                                                                         |
| Black                                         | `--brand-ink`                                | The app's colour                                                                      |
| "בחר את הנושאים"                              | "בחרו את הנושאים"                            | The form of address of the rest of the screen                                         |

### What describes the person

The step `situations` is specified in
[spec 16](16-personalization.md#onboarding). It keeps the answer on the device
only, and makes no request.

### Verification (reserved)

The step sits right before notifications, so that the order is settled now. It's
rendered only when `SHOW_VERIFY_PREVIEW` is on: a development build with
`VITE_ONBOARDING_VERIFY_PREVIEW=true`, read in `client/lib/config.ts` the way
`SHOW_DEMOS` is. A production build never shows it.

The preview is the wireframe's screen with its texts, disabled fields and
"המשך". A line on top says "תצוגה מקדימה: האימות עדיין לא פעיל. שום דבר לא נשלח
ולא נשמר." It makes no request and keeps nothing.

### Notifications

The view depends on `useDevicePush()`:

| Device status                                                              | The step                                             |
| -------------------------------------------------------------------------- | ---------------------------------------------------- |
| `off`                                                                      | The offer below                                      |
| `ios-install`, `ios-in-app`                                                | The existing guide (`PushSheetContent`), and "הבנתי" |
| `on`, `denied`, `unsupported`, `unavailable`, or the status failed to load | Left out                                             |
| Still loading when the person arrives                                      | A spinner, then one of the above                     |

The device offer asks "לקבל התראות במכשיר הזה?". Both this screen and the
installed-app sheet distinguish browser permission from the notification
categories in the Personal Area. They read the existing notification
preferences.

- Describe reminders and the Sunday digest only with `topic_reminders` on and at
  least one follow. Without follows, explain how to choose them.
- Mention report and top-five updates only with `participation_updates` on.
- If both categories are off, explain where to enable them. If settings cannot
  be read, explain that without promising any delivery. Permission is optional
  in every case and never changes either account preference.

The wireframe says "ושוב כשהדו״ח נשלח. לא יותר מזה." Neither half holds in the
app: the notification is about locking, and there is also a weekly digest.

"כן, לשלוח לי התראות" calls `useEnablePush()`. The browser's own question comes
only after this click (spec 14).

| Result      | Then                              |
| ----------- | --------------------------------- |
| `enabled`   | Finish                            |
| `denied`    | `PUSH_BLOCKED`, and "המשך"        |
| `dismissed` | The offer stays                   |
| An error    | The hook's toast. The offer stays |

"אולי אחר כך" and "הבנתי" call `snoozePrompt()`, so the push sheet doesn't ask
again for 7 days, as after any other "not now".

### In the installed app

On an iPhone the step above can only explain how to add Talkback to the Home
Screen. Push is turned on later, inside the installed app. So `Layout` offers
the existing `PushSheet` when all of these hold:

- The app runs as an installed app: `display-mode: standalone`, or
  `navigator.standalone` on iOS. `detectPlatform()` in `push.ts` already works
  this out, and it becomes an exported helper.
- The person is signed in and has finished onboarding.
- Push on the device is `off`, and `mayPrompt()` allows asking.

The title is "להפעיל התראות במכשיר הזה?", with the same text as the offer above.
Closing the sheet in any way snoozes it for 7 days.

## Data model changes

`supabase/migrations/<utc>_user_onboarding.sql`, with the `db-migration` skill:

```sql
create table public.user_onboarding (
  user_id uuid primary key references auth.users (id) on delete cascade,
  -- When the flow was finished or skipped to its end.
  completed_at timestamptz not null default now()
);

alter table public.user_onboarding enable row level security;

revoke all on public.user_onboarding
  from public, anon, authenticated, service_role;
grant select, insert on public.user_onboarding to service_role;
```

- No row means the person hasn't finished, like `notification_preferences`,
  where no row means the defaults.
- It isn't a profile. Nothing in it describes the person, so D-12 stands.
- It's additive and nothing on `main` reads it, so it can be applied ahead of
  the code. It must be applied before the code is deployed.

## Shared schemas

`shared/schemas/onboarding.ts`:

```ts
export const onboardingStateSchema = z.object({
  /** When the flow was finished or skipped to its end. Null: not yet. */
  completed_at: z.string().nullable(),
});

export type OnboardingState = z.infer<typeof onboardingStateSchema>;
```

## API

`server/routes/onboarding.ts`, registered in `server/index.ts` below
`requireAuth` and above `/api/me`. Both routes need a login, answer
`private, no-store`, and take the user ID from the verified token only.

| Route                              | Answer                                                                                                      |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `GET /api/me/onboarding`           | 200 `{ "completed_at": null }`, or the timestamp                                                            |
| `POST /api/me/onboarding/complete` | 200 with the timestamp. No body. It inserts the row when it's missing. A repeat returns the first timestamp |

Errors: 401, 500 `database_error`.

In the browser the key is `["private", "onboarding", userId]`, so it's cleared
when the account changes. The state is fetched once per page load. `complete`
writes its answer into the cache before navigating, so the redirect never fires
on the way out.

## Client

- `client/features/onboarding/hooks.ts`: `onboardingKeys`, `useOnboarding()` and
  `useCompleteOnboarding()`.
- `client/features/onboarding/steps.ts`: every decision as a pure function. The
  list of steps and the destination, what the topics step saves, and when the
  flow and the installed-app offer open. They carry most of the tests.
- `client/features/onboarding/`: a component per step, `AfterSignIn` (rule 1),
  `OnboardingRedirect` (rule 2) and `InstalledPushOffer`. `shown.ts` holds the
  tab's mark, and `text.ts` the copy.
- `client/pages/onboarding/OnboardingPage.tsx`: full screen like `/signin`,
  routed in `App.tsx` outside `Layout` and inside `RequireAuth`.
- Changed: `SignInPage.tsx` and `AuthCallbackPage.tsx` render `AfterSignIn`
  where they navigate today. `Layout.tsx` renders `OnboardingRedirect` and the
  installed-app offer. In `features/notifications`, `push.ts` exports
  `isInstalledApp()`, and `sheetTitle()` moved from `PushSheet.tsx` to `text.ts`
  so that the step can show the guide's heading. Neither changes behavior.

Reused as they are: `safeReturnPath()` and `MINE_FEED_PATH`, `usePreferences()`
and `useUpdatePreferences()`, `useTopics()`, `useDevicePush()` and
`useEnablePush()`, `PushSheet` and `PushSheetContent`, `mayPrompt()` and
`snoozePrompt()`, `PUSH_BLOCKED`, and `QueryState`.

## Affects other tracks

- **Track A:** `SignInPage`, `AuthCallbackPage`, `Layout` and `App.tsx` gain the
  redirect. `PUT /api/me/preferences` gets a second caller, with the same
  contract.
- **Track B:** onboarding shows the topic catalog as it is. A topic that is
  added, renamed or reordered changes this screen at once.
- **Notifications (spec 14):** two more moments offer push, the onboarding step
  and the installed app. Both keep the 7-day snooze. The implementing PR updates
  the "On the device" list in spec 14.
- **Everyone:** the migration must be applied before the code is deployed. Until
  then the state can't be read, so the app fails open and shows no onboarding.
  `.env.example` gains `VITE_ONBOARDING_VERIFY_PREVIEW`.

## Acceptance criteria

`server/routes/onboarding.test.ts` and `server/index.test.ts` cover the routes,
and `supabase/tests/onboarding_checks.sql` the database. The client tests in
`client/features/onboarding/` cover every decision and the first render of each
screen. They run without a browser, so clicks and navigation are checked in one:
see [Manual checks](#manual-checks).

**Server and database**

1. Both routes answer 401 without a valid token. They are added to `AUTH_ROUTES`
   in `server/index.test.ts`.
2. An account without a row gets `{ "completed_at": null }`.
3. After `POST /api/me/onboarding/complete`, `GET` returns a timestamp. A second
   `POST` returns the same timestamp.
4. One account finishing never changes another account's answer. A `user_id` in
   the query string or in a body is ignored.
5. A database error answers 500 `database_error`.
6. In the database: RLS is on with no policies, `anon` and `authenticated` have
   no privileges on the table, and deleting the account deletes its row.

**When it opens**

7. A person without a row who signs in with a password, with Google, or through
   a confirmation link lands on `/onboarding`, and sees no other page first.
8. After finishing they return to the allowed page they came from, including
   committee and report pages. Otherwise on `/?view=mine` when they follow
   something, and on `/` when they don't.
9. A person with a row is never sent to `/onboarding`, and opening `/onboarding`
   sends them on.
10. A signed-in person without a row who opens a page in `Layout` is sent to
    `/onboarding` once per tab. After leaving the flow with Back they stay where
    they are.
11. When `GET /api/me/onboarding` fails, signing in ends on the return path, and
    no page redirects.
12. A guest is never redirected, and `/onboarding` sends a guest to `/signin`.

**Steps**

13. "דילוג" on every step moves on without saving that step. Skipping through
    the last step still records that onboarding was finished.
14. The topic list has every catalog topic except `other`, in `sort_order`. A
    person with no saved topics sees none selected.
15. Continuing saves the selected topics. The person's committees and a followed
    `other` are the same afterwards. Continuing without a change sends no
    request.
16. When saving fails, the selection stays, and the person can retry or skip.
17. The notification step follows the device status table above. It's left out
    for `on`, `denied`, `unsupported` and `unavailable`.
18. "אולי אחר כך" and "הבנתי" keep the push sheet from asking for 7 days.
19. A production build never shows the verification step, whatever the
    environment says. In development with the flag it appears right before
    notifications, makes no request and stores nothing.
20. Leaving in the middle records nothing. In a new tab the flow starts at the
    intro, with the saved topics selected.

**In the installed app**

21. The push sheet opens when the app is installed, the person is signed in and
    has finished onboarding, push is `off`, and it isn't snoozed. It doesn't
    open when any of these is missing.

**Quality**

22. Every screen meets the
    [responsive acceptance criteria](07-editorial-foundations.md): no horizontal
    scrolling at 320px in RTL, keyboard order, visible focus and touch targets.
23. Typecheck, lint, format check, tests and build pass. The database checks run
    on an isolated database only.

### Manual checks

Run on an isolated database, signed in with a password, with an account that has
no row in `user_onboarding`. Delete the row to repeat.

| Criteria   | Check                                                                                                                                                                                                                                                                                                                                |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 7, 8       | Open a session as a guest and sign in: the flow opens with no page in between, and finishing lands on the session. From `/mine` it lands on `/mine`. From the feed it lands on `/?view=mine` with a topic followed, and on `/` with none                                                                                             |
| 7, 9, 11   | Through `/auth/callback`: open a sign-in link made by the local auth server's admin API (`generate_link`), for a new account and for an existing one. Without a row the page shows "משלים את ההתחברות…" and then the flow, with no page in between. With a row, or with `GET /api/me/onboarding` blocked, it ends on the return path |
| 9, 12      | With a row, no page redirects and `/onboarding` sends on. A guest is never redirected, and `/onboarding` opens `/signin`                                                                                                                                                                                                             |
| 10, 20     | Signed in without a row, open `/committees` in a new tab: the flow opens. Back returns to the page and stays, also after a reload. Leave in the middle: no row. Another new tab starts at the intro, with the saved topics selected                                                                                                  |
| 11         | Block `GET /api/me/onboarding` in the browser's developer tools: signing in ends on the return path, and no page redirects                                                                                                                                                                                                           |
| 13, 15, 16 | Skip every step: only `POST /api/me/onboarding/complete` is sent. Select topics and continue: one `PUT /api/me/preferences`, with the committees and a followed `other` unchanged. Block it: the message shows, the selection stays, and retrying and skipping both work                                                             |
| 17, 18     | Notifications not yet answered: the offer. Blocked in the browser: no step. An iPhone's Safari and an app's built-in browser, by user agent: the two guides. "אולי אחר כך" and closing a guide set `talkback:push-prompt-dismissed-at`                                                                                               |
| 19         | With `VITE_ONBOARDING_VERIFY_PREVIEW=true`, `npm run dev` shows the preview right before notifications, and it sends nothing. After `npm run build` with the same variable, nothing in `dist/` contains "תצוגה מקדימה", and the built app opens the intro at `/onboarding?step=verify`                                               |
| 21         | Installed, signed in, finished, push off and not snoozed: the sheet opens. With any one of them missing it doesn't                                                                                                                                                                                                                   |
| 22         | At 320px and the other widths of spec 07, in RTL: no sideways scrolling. Tab goes through the choices in order, and nothing that has the focus is under the buttons                                                                                                                                                                  |

Google (criterion 7) needs the deployed Auth settings, so its own screen can't
be checked locally. It comes back to `/auth/callback` like a confirmation link
does, with the return path waiting in `sessionStorage`, and that arrival is the
check above. Both end in `AfterSignIn`, the same component as the password.

Last run on 2026-12-21, in headless Chrome against a local Supabase stack. The
installed app and the iPhone were simulated there, not real devices.

## Implementation notes

Choices made while building. Like the copy, they are provisional and can change
with the design.

- **A step that was still loading.** A step whose data is loading counts as
  shown, with a spinner. When the person moved on to it and it then has nothing
  to show, the flow goes on to the next step, or finishes. When its address was
  opened directly, it opens the first step, like any step that isn't offered:
  nothing is recorded unless the person leaves the last step themselves.
- **After the answer "block"** the step stays, with `PUSH_BLOCKED` and "המשך",
  although the device status is `denied` by then.
- **The guide for an app's built-in browser** is reused as it is, so it closes
  with its own "סגירה" and not "הבנתי". It snoozes the same way.
- **When finishing fails**, Back from the message returns to the steps.
- **Layout.** The standalone flow uses the editorial site’s masthead, paper
  surfaces, shared actions and illustrated topics. On screens at least 30rem
  tall, the choices scroll within their own area above the controls and save
  errors. Shorter screens scroll as one page.
- **The verification preview** leaves out the prototype's note about typing any
  number.

## Open questions

Needed before release, but not before building:

1. **Copy and visuals.** The designers confirm the texts above, the grammatical
   form of address, the illustrations (the wireframe's "280 תווים" among them)
   and the differences from the design of December 30.
2. **The consent line.** It needs the terms and privacy text for posting (NB-7).

For later specs:

3. **The topic catalog.** The wireframe has ten issue topics, three of them new
   to the catalog: גיוס ומילואים, דת ומדינה and שוויון וזכויות. It has none for
   the environment, local government, foreign affairs, science or culture. Track
   B and the designers decide the long-term list, together with the keywords
   that assign it.
4. **Phone verification.** Whether it's required before the first suggestion or
   vote instead of during onboarding, whether only a keyed hash of the number is
   kept, and which provider sends the code at what cost.
