# 00 — Feasibility & Repo Audit (Phase 0)

- **Project:** טוקבק (Talkback), for The Public Knowledge Workshop (הסדנא לידע
  ציבורי)
- **Status:** Findings. Nothing here is a decision yet. See
  [Open questions](#7-open-questions).
- **Probed on:** 2026-11-30, from Node 24 `fetch` and from a throwaway Worker
  running in local `workerd` (`wrangler@4.136.0`,
  `compatibility_date 2026-09-21`, `nodejs_compat`). Both gave the same results.

## TL;DR

1. **The official Knesset OData v4 API is usable.** It returns clean JSON with
   no auth and no special headers, from a plain `fetch`, including inside
   workerd.
2. **Upcoming sessions are published.** On the probe date there were 30 sessions
   with `StartDate ≥ today`, up to **8 days ahead** (furthest: 2026-12-08). At
   least one of them had existed for **≥19 days**, so the Knesset publishes
   sessions well before they happen.
3. **Cancellations are explicit** (`StatusID 193 "מבוטלת"`). Cancelled sessions
   stay in the feed; they are not deleted. **Postponements and agenda changes
   have no field of their own.** We will only see them by keeping snapshots and
   diffing them.
4. **Public source URL:** every session has a `SessionUrl` on
   `main.knesset.gov.il`. That site is behind a bot challenge (HTTP 247), so a
   person can open the link but our server can't fetch or check it.
5. **Timing:** the Knesset 26 was sworn in on **2026-11-10**. Volume is low
   right now (~50 sessions/month) compared with a normal month (~300–390). Most
   committees for Knesset 26 don't exist yet: only 15 committees have
   `KnessetNum = 26`.
6. **Open Knesset pipelines** are a weaker fallback. They are daily CSV dumps
   (the sessions file is 33 MB) with uneven freshness, and they're too heavy to
   parse inside a Worker.

---

## 1. Starter-kit audit: conventions our specs must follow

### 1.1 The five layers (from `docs/05-adding-a-feature.md`, `events` example)

| #   | Layer      | File(s) in the example                                     | Rules to keep                                                                                                                                                                                                                                                                                                                       |
| --- | ---------- | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Migrations | `supabase/migrations/20260921120000_events.sql`            | Timestamped filenames. **Never edit a migration that has run; add a new one.** Write invariants as constraints. Index the columns you filter or sort by. **RLS on, with no policies**: the browser key can read nothing, and all access goes through the server.                                                                    |
| 2   | Schemas    | `shared/schemas/events.ts`                                 | Zod 4. Types come only from `z.infer`, never written by hand. Error messages are for people. **Don't re-export schemas from `shared/index.ts`**, because that would put Zod in every page bundle. Code in `shared/` can't use DOM or Workers-only APIs.                                                                             |
| 3   | Routes     | `server/routes/events.ts`, registered in `server/index.ts` | A `new Hono<AppEnv>()` chain. Use `validate(target, schema)` for input and `fail(c, status, code, message)` for every error. List columns explicitly (`COLUMNS`) so private columns can't leak. Call `createAdminClient(c.env)` **inside each request**. The server key bypasses RLS, **so route code is the only access control**. |
| 4   | Hooks      | `client/features/events/hooks.ts`                          | TanStack Query with a query-key factory (`eventKeys`). Mutations invalidate or `setQueryData`. Use `api()` from `client/lib/api.ts` for our own server; it attaches the bearer token. Calling `fetch` directly is only OK for third-party public APIs (see `features/budget`).                                                      |
| 5   | Pages      | `client/pages/events/*`, lazy routes in `client/App.tsx`   | `export default`. Pages that need a login go inside `<RequireAuth>`. **Every page handles all four states: loading, error, empty, data.** Use `client/components/` (Base UI) first.                                                                                                                                                 |

### 1.2 Middleware and error behaviour (`server/index.ts`, `server/middleware/auth.ts`, `server/lib/errors.ts`)

- **Order matters.** Routes registered **above**
  `app.use("/api/*", requireAuth)` are public. Right now that's only
  `/api/health`. **A public, anonymous sessions feed must be registered above
  that line,** which is a Phase-1 decision (see Q1).
- `requireAuth` checks the Supabase JWT locally against a cached JWKS. It
  returns 401 `unauthorized` when the token is bad, and 503 `auth_unavailable`
  when the JWKS can't be fetched. It sets `c.get("user") = { id, email }`.
- Error body is always `{ error: { code, message, fields? } }`. Validation
  failures are 400 `invalid_input` with per-field `fields`. Unknown `/api/*`
  returns 404 `not_found`. Uncaught errors return 500 `internal_error`, and
  `app.onError` logs them.
- `server/env.ts` `Bindings` has only `SUPABASE_URL` and `SUPABASE_SECRET_KEY`.
  New secrets go in `.env` (no `VITE_` prefix), in `Bindings`, and in the
  Cloudflare dashboard.

### 1.3 Cloudflare Workers constraints

- No filesystem and no native modules (`AGENTS.md`). `nodejs_compat` is on.
- **No module-level state across requests**, except caches it's harmless to lose
  (the JWKS cache is the documented exception). That rules out an in-memory
  cache of Knesset data. Persist it in Supabase instead.
- **CPU budget is about 10 ms per request on the free plan** (noted in
  `server/routes/uploads.ts`). Waiting on the network doesn't count. Parsing a
  100-row OData page is cheap; parsing a 33 MB CSV is not.
- **No scheduled job exists.** `wrangler.jsonc` has no `triggers.crons`, and
  `server/index.ts` does `export default app`, which handles fetch only. A sync
  job needs **either** a Workers Cron Trigger (change the export to
  `{ fetch: app.fetch, scheduled }` and add `triggers` to `wrangler.jsonc`)
  **or** a GitHub Action calling a protected endpoint, like
  `.github/workflows/keepalive.yml` already does. See Q3.
- Per Cloudflare's documentation (**I didn't verify this live**), Workers have a
  limit on outbound `fetch` calls per invocation. It's 50 on the free plan. A
  full backfill of Knesset 25 sessions takes about 109 pages of 100 rows, so it
  would have to be split across invocations. A daily "upcoming + recently
  changed" sync takes only a few calls.
- `/api/health` queries the `events` table. If we remove `events`, health and
  the keep-alive must point at one of our tables instead.

### 1.4 Other things to note

- `client/lib/config.ts` is `DIRECTION = "ltr"`, `LANG = "en"`,
  `APP_NAME = "Starter Kit"`. Talkback is Hebrew, so switch to `rtl`/`he` and
  update `client/index.html` `lang` too.
- `SHOW_DEMOS` must be `false` before handover.
- `.github/workflows/keepalive.yml` pings `/api/health` twice a week so free
  Supabase doesn't pause.
- Commands to keep green: `npm run typecheck && npm run lint && npm test`.
  Dependencies are **not installed** in this checkout yet (`node_modules` is
  missing).

---

## 2. Data sources tested

| Source                  | Base URL                                           | Result                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------- | -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Knesset OData v4** ✅ | `https://knesset.gov.il/OdataV4/ParliamentInfo/`   | 200, `application/json; odata.metadata=minimal`, about 130–700 ms per page. 47 entity sets.                                                                                                                                                                                                                                                                   |
| Knesset OData v3        | `https://knesset.gov.il/Odata/ParliamentInfo.svc/` | 200. Default is Atom/XML, and JSON works with `$format=json` or `Accept: application/json`. Same tables, except `KNS_BroadcastCommitteSession` exists only in v4. **No reason to use it.**                                                                                                                                                                    |
| Open Knesset pipelines  | `https://production.oknesset.org/pipelines/data/`  | 200, an nginx directory of CSV and `datapackage.json` files. `knesset/` has **no** committee tables. `committees/kns_committee/` and `committees/kns_cmtsessionitem/` were refreshed today. `committees/kns_committeesession/` was last refreshed **2025-09-06** (stale). `committees/kns_committeesession_dataservice/` was refreshed today, but it's 33 MB. |

### 2.1 Relevant OData v4 entity sets

| Entity set                                             | Exists  | Used for                                                                                 |
| ------------------------------------------------------ | ------- | ---------------------------------------------------------------------------------------- |
| `KNS_Committee`                                        | ✅      | Committees                                                                               |
| `KNS_CommitteeSession`                                 | ✅      | Sessions, including future ones and status                                               |
| `KNS_CmtSessionItem`                                   | ✅      | Agenda items per session                                                                 |
| `KNS_Status`                                           | ✅      | Status lookup (session statuses are `TypeID 12`)                                         |
| `KNS_ItemType`                                         | ✅      | Item-type lookup (incomplete, see §3.3)                                                  |
| `KNS_DocumentCommitteeSession`                         | ✅      | Session documents: background material, and later protocols (PDF on `fs.knesset.gov.il`) |
| `KNS_PersonToPosition` + `KNS_Person` + `KNS_Position` | ✅      | Committee members: chair 41, member 42/66, substitute 67                                 |
| `KNS_JointCommittee`                                   | ✅      | Joint-committee participants                                                             |
| `KNS_BroadcastCommitteSession`                         | ✅ (v4) | Broadcast links. `BroadcastUrl` was null on every session I sampled.                     |
| `KNS_KnessetDates`                                     | ✅      | Current Knesset number and assembly dates                                                |
| **Invitees (מוזמנים)**                                 | ❌      | **No table.** Not available from this API.                                               |

---

## 3. Field mappings (from `$metadata`, all values verified)

`!` = non-nullable. All dates are `Edm.DateTimeOffset` and come back as ISO
strings with the Israel offset, e.g. `2026-12-08T09:00:00+02:00`.

### 3.1 `KNS_Committee`

`Id:Int32!`, `Name`, `CategoryID:Int16`, `CategoryDesc`, `KnessetNum:Int32`,
`CommitteeTypeID`, `CommitteeTypeDesc` (ועדה ראשית / ועדה מיוחדת / ועדת משנה /
ועדה משותפת / ועדת הכנסת), `Email`, `StartDate`, `FinishDate`,
`AdditionalTypeID`, `AdditionalTypeDesc`, `ParentCommitteeID`,
`CommitteeParentName`, `IsCurrent:Boolean`, `LastUpdatedDate`.

> ⚠️ **`IsCurrent` can't be trusted.** 431 committees have `IsCurrent = true`,
> including Knesset 15's ועדת הכספים (Id 2). To find current committees, use
> `KnessetNum eq <current>`, where the current number comes from
> `KNS_KnessetDates?$filter=IsCurrent eq true`.

### 3.2 `KNS_CommitteeSession`

| Field                 | Type            | Notes                                                                                                                             |
| --------------------- | --------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `Id`                  | Int32!          | Stable key. Also the `ItemID` in `SessionUrl`.                                                                                    |
| `Number`              | Int32?          | The session's number within the committee. **Often null for future sessions** (8 of 30 had one), and mostly filled in afterwards. |
| `KnessetNum`          | Int32           |                                                                                                                                   |
| `TypeID/TypeDesc`     | Int32/String    | `161 פתוחה` (open), `160 חסויה` (classified)                                                                                      |
| `CommitteeID`         | Int32           | Foreign key to `KNS_Committee.Id`                                                                                                 |
| `StatusID/StatusDesc` | Int32/String    | `192 פעילה` (active), `193 מבוטלת` (cancelled). Also `190`/`191 פעילה`, which I never saw on a session.                           |
| `Location`            | String          | Free-text room                                                                                                                    |
| `SessionUrl`          | String          | `http://main.knesset.gov.il/Activity/committees/Pages/AllCommitteesAgenda.aspx?Tab=3&ItemID={Id}`                                 |
| `BroadcastUrl`        | String?         | Null in every sample                                                                                                              |
| `StartDate`           | DateTimeOffset  |                                                                                                                                   |
| `FinishDate`          | DateTimeOffset? | Null until the session happens                                                                                                    |
| `Note`                | String?         | Free text, Hebrew, contains `\n` (e.g. "ישיבה חסויה…", "הישיבה תמשך עד שעה 16:00")                                                |
| `LastUpdatedDate`     | DateTimeOffset  |                                                                                                                                   |

### 3.3 `KNS_CmtSessionItem`

| Field                | Type            | Notes                                                                                                                                                                                                                      |
| -------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Id`                 | Int32!          | Key of the session–item link                                                                                                                                                                                               |
| `ItemID`             | Int32           | The underlying item: a bill, a topic, and so on. **The same `ItemID` shows up across sessions**, and that's how we can follow a topic when it's rescheduled.                                                               |
| `CommitteeSessionID` | Int32           | Foreign key to the session                                                                                                                                                                                                 |
| `Ordinal`            | Int32           | Order on the agenda                                                                                                                                                                                                        |
| `StatusID`           | Int32?          | **The status of the underlying item, not of the agenda row.** For bills it's the bill stage (106 "בוועדת הכנסת לקביעת הוועדה המטפלת", 108 "הכנה לקריאה ראשונה", 109, 113 "הכנה לקריאה שנייה ושלישית"). Null for type 6000. |
| `Name`               | String          | Hebrew title                                                                                                                                                                                                               |
| `ItemTypeID`         | Int32           | `2` bill, `6000` action by law, `11` committee topic. **Type 11 is missing from `KNS_ItemType`**; I worked out its meaning from `KNS_Status.TypeID 11 = "פריט ועדה"`.                                                      |
| `LastUpdatedDate`    | DateTimeOffset! |                                                                                                                                                                                                                            |

### 3.4 `KNS_DocumentCommitteeSession`

`Id`, `CommitteeSessionID`, `GroupTypeID:Byte`, `GroupTypeDesc` (I saw "חומר
רקע" and "חומר רקע - גורמים חיצוניים"), `DocumentName`, `ApplicationID`,
`ApplicationDesc` ("PDF"), `FilePath` (e.g.
`https://fs.knesset.gov.il/26/Committees/26_cs_bg_16529247.pdf`, which returns
**200 application/pdf with no bot challenge**), `LastUpdatedDate`. 9 of the 30
upcoming sessions already had background documents.

### 3.5 Sample records (real, trimmed)

Upcoming open session, with committee and agenda expanded (3 of 7 items shown):

```json
{
  "Id": 2247765,
  "Number": 8,
  "KnessetNum": 26,
  "TypeID": 161,
  "TypeDesc": "פתוחה",
  "CommitteeID": 4288,
  "StatusID": 192,
  "StatusDesc": "פעילה",
  "Location": "אולם ועדת הכנסת (קומה 3, אגף הוועדות)",
  "SessionUrl": "http://main.knesset.gov.il/Activity/committees/Pages/AllCommitteesAgenda.aspx?Tab=3&ItemID=2247765",
  "BroadcastUrl": null,
  "StartDate": "2026-11-30T09:00:00+02:00",
  "FinishDate": null,
  "Note": null,
  "LastUpdatedDate": "2026-11-30T12:33:36.583+02:00",
  "KNS_Committee": {
    "Id": 4288,
    "Name": "הוועדה המסדרת",
    "CommitteeTypeDesc": "ועדת הכנסת",
    "IsCurrent": true
  },
  "KNS_CmtSessionItem": [
    {
      "Id": 927637,
      "ItemID": 2247849,
      "CommitteeSessionID": 2247765,
      "Ordinal": 1,
      "StatusID": null,
      "Name": "פניית יושב ראש הכנסת לקביעת ישיבת כנסת מיוחדת לבחירת מבקר המדינה…",
      "ItemTypeID": 6000,
      "LastUpdatedDate": "2026-11-30T12:34:09.74+02:00"
    },
    {
      "Id": 927605,
      "ItemID": 2247079,
      "CommitteeSessionID": 2247765,
      "Ordinal": 3,
      "StatusID": 106,
      "Name": "הצעת חוק-יסוד: הממשלה (תיקון - סייגים לכהונת ראש ממשלה)",
      "ItemTypeID": 2,
      "LastUpdatedDate": "2026-11-25T14:45:37.54+02:00"
    },
    {
      "Id": 927606,
      "ItemID": 2245509,
      "CommitteeSessionID": 2247765,
      "Ordinal": 6,
      "StatusID": 106,
      "Name": "הצעת חוק ועדת חקירה ממלכתית לעניין טבח 7 באוקטובר 2023, התשפ\"ז-2026",
      "ItemTypeID": 2,
      "LastUpdatedDate": "2026-11-30T15:02:59.093+02:00"
    }
  ]
}
```

Upcoming session that has been cancelled:

```json
{
  "Id": 2247826,
  "Number": null,
  "KnessetNum": 26,
  "TypeID": 161,
  "TypeDesc": "פתוחה",
  "CommitteeID": 4293,
  "StatusID": 193,
  "StatusDesc": "מבוטלת",
  "StartDate": "2026-12-01T09:00:00+02:00",
  "FinishDate": null,
  "Note": "הישיבה תמשך עד שעה 16:00\nותתחדש לאחר סיום מליאת הכנסת ",
  "LastUpdatedDate": "2026-11-30T14:23:08.563+02:00",
  "KNS_CmtSessionItem": [
    {
      "Id": 927611,
      "ItemID": 2245767,
      "Ordinal": 1,
      "StatusID": 113,
      "ItemTypeID": 2,
      "Name": "הצעת חוק התקשורת (שידורים) (תיקון - ביטול החוק), התשפ\"ז-2026"
    }
  ]
}
```

---

## 4. Answers to the feasibility questions

### a. Do upcoming sessions appear? How far in advance?

**Yes.** `StartDate ge 2026-11-30T00:00:00Z` returned **30 sessions**: 9 on
11-30, 13 on 12-01, 5 on 12-02, then one each on 12-03, 12-07 and 12-08. The
furthest was **8 days out**.

I can't measure exactly how far ahead sessions are published, because the API
has no creation timestamp. `StartDate − LastUpdatedDate` gives a lower bound,
since a row exists at least from its last update. For the 30 upcoming sessions
that bound ranged from 0 to **19 days** (the 12-08 session was last touched on
11-19). So: about 1 week of visibility, with some sessions known about 3 weeks
ahead. This comes from the start of a new Knesset, so a normal week may differ
(Q5).

Monthly volume (`$count=true&$top=0`): 2025-11: 264, 2025-12: 365, 2026-01: 374,
2026-02: 390, 2026-03: 351, **2026-04: 71**, 2026-05: 299, 2026-06: 377,
2026-07: 211, **2026-08: 14, 2026-09: 22, 2026-10: 24**, 2026-11: 51. The low
months are recess and the election period.

### b. Fields and types

See §3. Everything is typed and documented in `$metadata`
(`https://knesset.gov.il/OdataV4/ParliamentInfo/$metadata`, 56 KB EDMX XML).

### c. JSON, headers, paging, WAF/TLS/timeouts

- **Clean JSON by default** from v4. Headers made no difference: no headers, an
  empty `User-Agent`, a browser `User-Agent`, a custom bot `User-Agent`,
  `Accept: application/json` and `Accept: application/xml` **all returned 200
  JSON**. No auth or key.
- **Server-driven paging at 100 rows.** `$top=5000` still returns 100 rows plus
  `@odata.nextLink`, which is an absolute URL with `$skip`. Follow `nextLink`
  until it's missing.
- Query options that worked: `$filter` (`ge`, `lt`, `eq`, `ne`, `and`, `or`,
  **`in (…)`**), `$orderby`, `$select`, `$top`, `$count=true`, and **nested
  `$expand`** (`KNS_CmtSessionItem($orderby=Ordinal)`,
  `KNS_Committee($select=…)`).
- ❌ The `/$count` path segment returns **404**. Use `?$count=true&$top=0`
  instead.
- **Latency:** about 130–700 ms for a simple page and about 1 s for a full
  100-row page (43 KB). **`$expand` is slow: about 7.7 s** for 30 sessions with
  items, committee and documents. Prefer separate flat queries joined in code,
  e.g. `KNS_CmtSessionItem?$filter=CommitteeSessionID in (…)`.
- **WAF:** responses carry `x-l11-trace: ffm14-lb*`, which points to a
  Link11/Reblaze edge in Frankfurt. The OData host is **not** challenged.
  `main.knesset.gov.il` **is** challenged: it returns HTTP **247** with a JS
  page (`window.rbzns…`), whatever the User-Agent.
- **TLS:** no problems. HSTS is on. No timeouts across about 300 requests.
- **CORS:** there's no `Access-Control-Allow-Origin`, and preflight returns
  `OPTIONS → 405`. **The browser can't call OData directly**, so every call goes
  through our Worker. That fits the starter kit's model anyway.
- **Workers:** it ran inside local `workerd`. That proves the runtime is
  compatible, but the traffic still left from my machine's IP. **I haven't
  verified how the WAF treats Cloudflare's own egress IPs** (Q2).

### d. Public source URL for a session

Use the API's own `SessionUrl`, upgraded to https. It's the same as building:

```
https://main.knesset.gov.il/Activity/committees/Pages/AllCommitteesAgenda.aspx?Tab=3&ItemID={KNS_CommitteeSession.Id}
```

All 30 upcoming sessions had a `SessionUrl` in this format. The http version
gets the same challenge as the https one. **I couldn't confirm what the page
shows** because of the bot challenge. Someone needs to open one in a real
browser (Q4). For documents, `FilePath` on `fs.knesset.gov.il` is reachable
directly.

### e. How agenda changes, postponements and cancellations appear

| Event             | How it shows in the data                                                                                                                                                                                                                                                                                                                                | Confidence                      |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| **Cancellation**  | `StatusID` changes from 192 to **193 "מבוטלת"** and the row stays (13 of 88 in the last 90 days; **22.8%** in March 2026). `LastUpdatedDate` changes.                                                                                                                                                                                                   | High                            |
| **Postponement**  | **There's no "postponed" status or "new date" field.** What I saw: the session is cancelled and a new session (new `Id`) carries the same `ItemID`. In 13 of the first 25 cancelled March sessions that had items, the item came back in a later session of the same committee. In-place edits to `StartDate` are possible but I couldn't observe them. | Medium. Needs snapshot diffing. |
| **Agenda change** | Items are separate rows, so additions show up as new rows with a newer `LastUpdatedDate`, and reordering shows as `Ordinal` changes. **Whether a removed item is deleted or kept is unknown.** Diffing snapshots is the only reliable way to tell.                                                                                                      | Medium                          |
| **Delta sync**    | `$filter=LastUpdatedDate ge <t>` works (56 sessions and 160 items changed between 11-29 and the probe). Old rows get touched too: a session from **1950** was updated today, and many cancelled 2026 sessions share one bulk timestamp (`2026-11-04T09:59:24.443`). So `LastUpdatedDate` says "something changed", not "this session was rescheduled".  | High                            |

**Recommendation:** sync **"upcoming window + changed since the last sync"**
into Supabase, and keep the previous state so we can **diff** it to produce
change events (new session, cancelled, time moved, item added or removed).

---

## 5. Queries that worked (copy-paste)

```text
# Current Knesset number
KNS_KnessetDates?$filter=IsCurrent eq true

# Upcoming sessions (compute "today" in Asia/Jerusalem, send as UTC)
KNS_CommitteeSession?$filter=StartDate ge 2026-11-29T22:00:00Z&$orderby=StartDate

# Agenda items for a batch of sessions (fast, flat)
KNS_CmtSessionItem?$filter=CommitteeSessionID in (2247765,2247826)&$orderby=CommitteeSessionID,Ordinal

# Committees of the current Knesset (do NOT use IsCurrent)
KNS_Committee?$filter=KnessetNum eq 26

# Committee members
KNS_PersonToPosition?$filter=KnessetNum eq 26 and CommitteeID ne null and PositionID in (41,42,66,67)&$expand=KNS_Person($select=FirstName,LastName)

# Session documents
KNS_DocumentCommitteeSession?$filter=CommitteeSessionID in (…)

# Delta since last sync
KNS_CommitteeSession?$filter=LastUpdatedDate ge 2026-11-29T00:00:00Z

# Counting
KNS_CommitteeSession?$filter=…&$count=true&$top=0
```

All of these are relative to `https://knesset.gov.il/OdataV4/ParliamentInfo/`.
`fetch` percent-encodes the spaces itself. Always follow `@odata.nextLink`.

---

## 6. Risks and limitations

| #   | Risk                                                                                                                                                                          | Impact | Mitigation                                                                                                                      |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | ------------------------------------------------------------------------------------------------------------------------------- |
| R1  | The Link11/Reblaze WAF might challenge **Cloudflare egress IPs**. I couldn't test this.                                                                                       | High   | Deploy a tiny probe route early in Phase 1. Fallback: sync from a GitHub Action (runs on GitHub's IPs) that writes to Supabase. |
| R2  | No first-class "postponed" or "agenda changed" signal                                                                                                                         | Medium | Store snapshots and diff them. Follow `ItemID` across sessions.                                                                 |
| R3  | Low volume right now (new Knesset 26, only 15 committees). Demos may look empty.                                                                                              | Medium | Seed data, or allow a "recent past" view. Volume should rise as committees form.                                                |
| R4  | `$expand` is slow (about 8 s)                                                                                                                                                 | Low    | Use flat queries with `in (…)` and join in the Worker.                                                                          |
| R5  | The per-invocation subrequest limit on Workers' free plan (50, per Cloudflare docs, unverified)                                                                               | Low    | Keep each sync to a few pages. Spread backfills over several runs.                                                              |
| R6  | No CORS on OData                                                                                                                                                              | None   | It's server-side by design.                                                                                                     |
| R7  | Invitees aren't in the API                                                                                                                                                    | Medium | Out of scope, or scrape protocols/PDFs later (heavy, not for Workers).                                                          |
| R8  | Data-quality quirks: `KNS_Committee.IsCurrent` is wrong, `ItemTypeID 11` is missing from its lookup, `Number` is null on future sessions, `LastUpdatedDate` gets bulk-touched | Low    | Document the quirks in the Phase-1 data spec and handle them in code.                                                           |
| R9  | Hebrew text with `\n`, quotes (`התשפ"ז`) and RTL                                                                                                                              | Low    | Switch the app to `rtl`/`he`. Render `Note` with `white-space: pre-line`.                                                       |
| R10 | Time zones: values carry `+02:00`/`+03:00` (DST)                                                                                                                              | Low    | Store as `timestamptz`. Compute "today" in `Asia/Jerusalem`.                                                                    |

**Fallback:** the Open Knesset `committees/kns_committeesession_dataservice` CSV
(daily, 33 MB) plus `committees/kns_cmtsessionitem` (daily, 13 MB). It has the
same fields as the KNS tables. It's only useful as a bulk backfill outside
Workers, or if OData is blocked from Cloudflare. **It's not suitable for
real-time "upcoming" data, and not for parsing inside a Worker.**

---

## 7. Open questions

1. **Public vs. logged-in:** Should the upcoming-sessions feed be readable
   without logging in? If yes, its routes go above `requireAuth` in
   `server/index.ts`.
2. **Egress check:** May we deploy a temporary probe route (or a branch deploy)
   to confirm that OData answers Cloudflare's IPs? This is R1, and it's the one
   thing local testing can't prove.
3. **Sync mechanism:** a Workers Cron Trigger (needs `scheduled` in
   `server/index.ts` and `triggers` in `wrangler.jsonc`), or a GitHub Action
   that calls a secret-protected endpoint? Also, how often?
4. **Session link:** Can someone on the team open
   `https://main.knesset.gov.il/Activity/committees/Pages/AllCommitteesAgenda.aspx?Tab=3&ItemID=2247765`
   in a browser and confirm it shows that session? We can't check it from a
   server.
5. **Scope of "change":** Which changes should Talkback show users: cancellation
   only, time moved, items added or removed? Each one costs more snapshot logic.
6. **Historical depth:** Upcoming sessions only, or also past sessions and
   Knesset 25 history? This affects backfill design and DB size.
7. **Classified sessions** (`TypeID 160 חסויה`): show them, mark them, or hide
   them?
8. **Starter-kit cleanup:** Should Phase 1 remove the `events` example and
   demos? If so, health and the keep-alive have to point at a new table.
