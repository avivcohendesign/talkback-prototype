# Open Knesset — הקשר טכני ומצב המימוש

**תאריך הסקירה** 2 בדצמבר 2026, Asia/Jerusalem

**ענף** `main`

**Commit** `13601a98679578de0dd051c09df259bb0d8bf7f3`

העדכון האחרון הוא [דוח ייצוב התשתית](PRE_RELEASE_REMEDIATION.md). התיאורים
המוקדמים משומרים כתיעוד של Phase 1 ושל האימותים שקדמו לייצוב.

## מסירת התשתית לצוות · 8 בדצמבר 2026

- PR #3 ו־PR #4 מוזגו ל־`main`. האתר עובד ב־Cloudflare ומציג נתוני אמת מהכנסת.
  כל שבע המיגרציות הוחלו ב־Supabase המשותף. Google OAuth והרשמה במייל אומתו
  מקומית ובאתר הפרוס לפי בדיקות הצוות.
- סנכרון אטומי ראשון הצליח בייצור. ריצה 2 פרסמה 33 ועדות, 50 דיונים ו־66 פריטי
  סדר יום. התזמון מופעל לפי הגדרת בעלת הפרויקט. בבדיקת המסירה GitHub Actions
  דיווח על אפס הרצות מתוזמנות ל־workflow ב־`main`, וב־Supabase ריצה 2 עדיין
  הייתה האחרונה. הצלחת הרצה מתוזמנת טרם אומתה.
- תיקון PR #4 משמר את דגל הכתיבה בתוצר Workers Builds של `main`. בנייה מקומית
  ו־Preview משאירות את הדגל כבוי כברירת מחדל. Gemini אומת בבקשה מקומית לצוות
  הבוגר בלבד והפקתו בייצור כבויה.
- בבדיקה האחרונה עברו 168 טסטים וכן typecheck, lint ו־build. מסירת התיעוד אינה
  סבב בדיקות קוד חדש.
- [README](../README.md) הוא נקודת ההתחלה לשלושת המפתחים. כל משימה מתחילה בענף
  אישי מתוך `main` המעודכן ונכנסת דרך PR, סקירה ו־CI ירוק. אין לדחוף ישירות
  ל־`main` או לפרוס ידנית ללא תיאום.
- פיתוח מקומי, בדיקות יחידה, build וקריאות בלבד הם פעולות שוטפות. חיבור Worker
  מקומי ל־Supabase המשותף אינו מבודד כתיבות. יש להשתמש במסד מבודד לניסויי כתיבה,
  ולתאם מיגרציות, seed, ניקוי, שינויי Auth, יצירת חשבונות בדיקה וסנכרון כותב
  כשמדובר בסביבה המשותפת.

## בדיקת Gemini מבודדת · 8 בדצמבר 2026

- דיון ציבורי `2247410` אומת מחדש מול ה־API הפרוס. שם הוועדה ופריט סדר היום
  התאימו לקלט שאושר ול־SHA-256 בגרסה 2. הקלט כלל נושא מדיניות ציבורית אחד, ללא
  שמות או פרטים אישיים או מבצעיים.
- בוצעה בקשת Gemini אחת מהמחשב המקומי, עם `gemini-3.1-flash-lite`. התוצאה התקבלה
  ב־HTTP 200 לאחר כ־894 מילישניות. הספק דיווח על 113 טוקני קלט ו־44 טוקני פלט,
  בסך הכול 157. הפלט עבר את אימות התגובה, סכמת `summaryHe` ובדיקת העברית של הספק
  הקיים. לא בוצע ניסיון נוסף.
- הבדיקה אימתה הפקה ואימות פלט לצוות הבוגר בלבד. ההסבר לא נשמר במסד המשותף ולא
  פורסם באתר. `EXPLANATION_WRITE=false` בייצור לא שונה ונתיב הכתיבה בייצור לא
  נבדק בניסוי זה.
- במימוש הנוכחי, הפקה דרך Worker הייצור שומרת את ההסבר וה־API הציבורי יכול להציג
  אותו אם הוא עדכני ומתאים למודל. כיבוי דגל ההפקה לאחר מכן אינו מסתיר הסבר שכבר
  נשמר. לפני פתיחה לציבור נדרשת החלטה על התאמת הקהל והמסלול לתנאי הספק, לרבות
  מגבלות גיל ואזור, ובקרה על פרטיות הקלט והצגת הפלט.
  [תנאי Gemini API](https://aistudio.google.com/docs/terms)

## עדכון ייצוב · 7 בדצמבר 2026

- שתי המיגרציות `20261207084103_atomic_knesset_sync` ו־
  `20261207084200_explanation_claims` הוחלו בהצלחה ב־Supabase המשותף. בעלת
  הפרויקט אימתה שכל שבע הגרסאות מופיעות ב־Local וב־Remote.
- GitHub CI פעיל. לפני מיזוג ממתינים ידנית ל־CI ירוק ולאישור ה־PR. מיזוג
  ל־`main` מפעיל את Cloudflare באמצעות `npm run deploy`. `VITE_SHOW_DEMOS=false`
  מוגדר, וב־Cloudflare אין Cron Triggers.
- הענף מוזג ל־`main` ונפרס. גרסת Worker `6a603fcd` קודמה ל־100% מהתעבורה. אחרי
  קידום הגרסה, ריצה ידנית יחידה דרך ה־Worker אימתה את הסוד בייצור.
- ריצה 2 ב־`sync_runs` הסתיימה ב־`ok` ב־23:22:42 שעון ישראל. פורסמו 33 ועדות, 50
  דיונים ו־66 פריטי סדר יום של הכנסת ה־26 בטרנזקציה אחת. הערכים תאמו את המסד, עם
  חותמת פרסום משותפת וללא פריטי סדר יום מחוץ לדיון ציבורי. ה־API החזיר 45 דיונים
  אמיתיים, ובדיקת פרטים לדיון חסוי החזירה 404. `/api/freshness` עבר ל־`fresh`.
  הריצה ארכה כ־4.1 שניות ב־Worker וצרכה 12 בקשות משנה.
- בעלת הפרויקט הפעילה `KNESSET_SYNC_ENABLED=true` ב־GitHub אחרי הריצה הידנית.
  בבדיקה ב־23:28 שעון ישראל, ריצה 2 הייתה עדיין האחרונה במסד. GitHub Actions לא
  הציג הרצות מתוזמנות ל־workflow בענף `main`. חלון הכתיבה הבא מתוכנן ל־8 בדצמבר
  ב־06:07. הפקת Gemini כבויה.
- תיקון התצורה המקומי משאיר `KNESSET_SYNC_WRITE=false` ב־Wrangler. Vite כותב
  `true` לתוצר הפריסה רק כאשר Workers Builds בונה את `main` עם `WORKERS_CI=1`.
  בניית Preview מענף אחר ובנייה מקומית משאירות את הדגל כבוי. פקודת הפריסה נשארת
  `npm run deploy`. התיקון טרם נפרס.

- PostgreSQL מנעיל ומפרסם סנכרון באופן אטומי. שתי קריאות OData תואמות נדרשות
  לפני הפרסום. דיונים שהציבוריות שלהם לא אומתה בפרסום האחרון מוסתרים.
  `/api/freshness` מספק גיל צילום מצב ומצב עדכניות.
- דמו והפקת Gemini כבויים כברירת מחדל. כתיבות סנכרון בייצור כפופות לתצורה ולסוד.
  למשימות כתיבה והפקה יש סודות נפרדים. נתיבי אבחון מקומיים בלבד.
- השרת מפריד הרשאות AI, תקציב ניסיונות ובדיקת קלט בעת שמירה. מעבר חשבון מבטל
  בקשות אישיות ומנקה cache פרטי. זרימת ההתחברות נשמרת.

## תוכן עניינים

1. [תמונת מצב ומקורות](#snapshot)
2. [טכנולוגיות וארכיטקטורה](#architecture)
3. [Frontend](#frontend)
4. [Backend וחוזי API](#backend)
5. [Supabase ומודל הנתונים](#database)
6. [Shared Layer](#shared)
7. [סטטוס הפיצ׳רים](#features)
8. [הרצה, פריסה ובדיקות](#operations)
9. [פערים והשלב הבא](#gaps)
10. [עץ קבצים והיקף הסקירה](#inventory)

<a id="snapshot"></a>

## 1. תמונת מצב ומקורות

Open Knesset הוא מוצר אזרחי בעברית. המשתמש אמור למצוא ישיבת ועדה, להבין את סדר
היום, לכתוב תגובה, להצביע על תגובות ולראות מה קיבל עדיפות. שם המותג בקוד הוא
**טוקבק**. מסמכי המוצר משתמשים גם בשם Al HaPerek, ו־README ו־package.json שומרים
על שם Starter Kit.

Phase 1 הקים מסד, חוזים, מעטפת React ומנגנוני גישה. מרבית פעולות הדומיין עוצרות
ב־HTTP 501. יש קוד קונקרטי לבריאות, זיהוי המשתמש ואבחון גישה ל־OData, אבל הסקירה
היא סטטית. הצלחת ה־probe בפרודקשן ב־30 בנובמבר 2026 מתועדת ב־spec בלבד כעדות
היסטורית.

חלוקת הבעלות המתוכננת היא Track A לנתוני הכנסת, Feed והעדפות, Track B לקטלוג,
סיווג והסברים, ו־Track C לתגובות, הצבעות ודוחות. `SessionDetailPage` מחבר slot
מכל מסלול. חברי ועדה ומסמכי ישיבה נדחו מעבר ל־MVP לפי D-18.
[Phase 1, חלוקת אחריות והחלטות](../specs/01-foundation.md#L591)

| Git                  | מצב בתחילת הסקירה                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------- |
| Working tree         | נקי ב־`git status --short --branch`, בלי שינויים staged, unstaged או קבצים לא מנוהלים שאינם מוחרגים     |
| ענפים מקומיים        | `main`                                                                                                  |
| Remote-tracking refs | `origin/main` באותו commit, `origin/HEAD` מצביע אליו, `origin/feat/phase-1-foundation` ב־`06d56e9`      |
| מיזוג                | HEAD הוא Merge PR #2. היסטוריית HEAD כוללת `be06055` (F1–F9), `6ea4a38` (grants) ו־`06d56e9` (הכרעת R1) |
| אימות מרחוק          | הנתונים מבוססים על refs מקומיים. לא בוצע fetch                                                          |

| מסמך                                                                                                                                                                 | שימוש בסקירה                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [PRODUCT](PRODUCT.md)                                                                                                                                                | משתמשים, מסלול מוצר, אנונימיות, דירוג ועדיפויות MVP. Rate limiting וסינון תוכן הם דרישות          |
| [ARCHITECTURE](ARCHITECTURE.md)                                                                                                                                      | גבול אמון, runtime, sync, ספקים וחלוקת מסלולים. מיקום ה־sync המתואר שם קודם ל־D-24                |
| [Phase 0](../specs/00-feasibility.md)                                                                                                                                | מיפוי OData, שדות ודוגמאות היסטוריות, pagination, זמנים, WAF ומגבלות דיוק                         |
| [Phase 1](../specs/01-foundation.md)                                                                                                                                 | F1–F9, החלטות D-1–D-24, קריטריוני קבלה, סעיפים נדחים ו־NB-5                                       |
| [README](../README.md), [CLAUDE](../CLAUDE.md)                                                                                                                       | ניווט בריפוזיטורי, פקודות, מוסכמות והנחיות לפיתוח                                                 |
| [Quickstart](01-quickstart.md), [Supabase](02-supabase-setup.md), [Google](03-google-sign-in.md), [Deploy](04-deploy.md), [Adding a feature](05-adding-a-feature.md) | מדריכי Starter Kit. דוגמאות `events` ומסך הפתיחה הישן היסטוריים                                   |
| `.claude/settings.json`, `.claude/skills/`                                                                                                                           | הגדרות עוזר וכללי עבודה ל־spec ול־migration. תבנית spec כוללת מטרה, התנהגות, תלויות, החלטות וקבלה |

<a id="architecture"></a>

## 2. טכנולוגיות וארכיטקטורה

הגרסאות הן הגרסאות המוצהרות ב־[package.json](../package.json).
`package-lock.json` מקבע את פתרון התלויות, ו־`.node-version` קובע Node 24.

| תחום            | מימוש                                                                                                  |
| --------------- | ------------------------------------------------------------------------------------------------------ |
| Frontend        | React ו־React DOM 19.3.0, TypeScript 5.9.3, Vite 8.3.0 ותוסף React 6.1.1                               |
| UI              | CSS Modules ו־CSS Custom Properties, Base UI 1.8.0, React Day Picker 10.0.1, Recharts 3.10.1 לדוגמה    |
| Routing ו־state | React Router 7.18.4, TanStack Query 5.103.2, React Context ו־useState                                  |
| Backend         | Hono 4.13.8 על Cloudflare Workers, Cloudflare Vite plugin 1.57.0 ו־Wrangler 4.136.0                    |
| Authentication  | Supabase JS 2.116.0 ו־Supabase Auth, ספק Google לפי הגדרה, jose 6.2.12 לאימות JWKS                     |
| Authorization   | Middleware של JWT או סוד פנימי נפרד, RLS והרשאות PostgreSQL. גישה פר־משתמש לדומיין מתוכננת בנתיבי Hono |
| Database        | Supabase PostgreSQL דרך Data API ו־`service_role`. גרסת ה־DB המרוחק לא קבועה בריפו                     |
| Validation      | Zod 4.6.5 ו־`@hono/zod-validator` 0.9.1                                                                |
| External APIs   | OData v4 של הכנסת ב־probe, obudget.org בהדגמה, Supabase Auth/Data API                                  |
| AI ו־Email      | ספקים מקומיים דטרמיניסטיים בלבד. Gemini וספק דואר אמיתי מתוכננים. אישור הרשמה שייך ל־Supabase Auth     |
| איכות ופריסה    | Vitest 5.0.1, ESLint 10.11.0, Prettier 3.9.8, GitHub Actions, פריסת Cloudflare לפי מדריך               |

### ארכיטקטורה כללית

```mermaid
flowchart LR
  U[Browser] --> A[Cloudflare static SPA]
  U -->|Auth| S[Supabase Auth]
  U -->|Same-origin API| W[Hono Worker]
  W -->|JWKS| S
  W -->|Admin Data API| D[(Supabase PostgreSQL)]
  W -->|Protected probe| K[Knesset OData]
  U -->|Visualization demo| B[Open Budget]
  C[Shared schemas and rules] --- U
  C --- W
```

### לקוח ושרת

```mermaid
sequenceDiagram
  participant P as React page
  participant Q as TanStack Query
  participant A as api()
  participant H as Hono
  P->>Q: Read or mutation
  Q->>A: Path, method, optional JSON
  A->>A: Read current Supabase session
  A->>H: /api request with Bearer when present
  H->>H: Route-specific auth, validation and visibility
  H-->>A: JSON, 204, or error
  A-->>Q: Typed payload or ApiRequestError
  Q-->>P: Data or query state
```

### שרת ומסד

```mermaid
sequenceDiagram
  participant H as Hono handler
  participant C as createAdminClient
  participant P as Supabase Data API
  participant D as PostgreSQL
  H->>C: Build client from Worker bindings
  C->>P: Table query as service_role
  P->>D: Execute with role privileges
  D-->>H: Rows or error via client
  Note over H,D: Current DB consumers are health and session visibility
```

### Authentication

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Supabase Auth
  participant G as Google
  participant H as Hono
  alt Email/password
    B->>S: signUp or signInWithPassword
    S-->>B: Session or confirmation required
  else Google OAuth
    B->>S: signInWithOAuth
    S->>G: Consent
    G-->>S: OAuth callback
    S-->>B: /auth/callback
  end
  B->>H: Protected request with access token
  H->>S: Fetch JWKS on cache miss
  H->>H: Verify signature, issuer and subject
  H-->>B: Handler result or auth error
```

### מידע מהכנסת

```mermaid
flowchart LR
  O[Knesset OData] --> P[Protected diagnostic probe]
  P --> R[Diagnostics to operator]
  O -. planned fetch .-> S[Sync module]
  S -. planned upserts .-> D[(Committees, sessions and items)]
  E[Optional SQL seed] --> D
  D -. planned reads .-> A[Feed and detail APIs]
  A -->|Currently 501| F[React screens]
```

ב־Phase 0 מופו `KNS_KnessetDates` (כנסת נוכחית), `KNS_Committee`,
`KNS_CommitteeSession`, `KNS_CmtSessionItem` וכן ישויות עזר כגון מסמכים. תכנון A
מעדיף שליפה שטוחה באצוות, scope לפי מספר כנסת במקום `IsCurrent` של ועדות, זמני
ישראל ו־hash לזיהוי שינוי בשעה, מקום ואג׳נדה. `LastUpdatedDate` עשוי להשתנות
באופן גורף, ולכן הוא אות מידע בלבד. פריט שנעלם מסומן ב־`removed_at`. `probe.ts`
שולח שתי בקשות קבועות במקביל, עם timeout של 10 שניות, ומחזיר מדדים במקום payload
הכנסת. תוצאת NB-5 ההיסטורית הייתה HTTP 200 ו־JSON לשתי הבקשות. היא אינה מאמתת
pagination, נפח מלא או כתיבה למסד. [Phase 0 §2–6](../specs/00-feasibility.md),
[Phase 1 §2.3a ו־NB-5](../specs/01-foundation.md#23a-sync-boundary-d-24)

### השתתפות בדיון

```mermaid
flowchart TD
  U[Signed-in user] -. planned controls .-> Q[Mutation hooks]
  Q --> A[JWT and Zod]
  A --> H[Route currently returns 501]
  H -. planned ownership and writes .-> D[(Talkbacks and votes)]
  D --> T[Window, limit and vote triggers]
  T --> C[Score and counters]
  C -. planned query .-> R[Public Top 5]
  R -. planned staff delivery .-> E[Mock email and delivery snapshot]
```

<a id="frontend"></a>

## 3. Frontend

[client/index.html](../client/index.html) מגדיר `lang=he`, `dir=rtl`, manifest
ונקודת root. [main.tsx](../client/main.tsx) מרנדר React StrictMode וטוען CSS
גלובלי. [App.tsx](../client/App.tsx#L54) מוסיף QueryClient, DirectionProvider,
TooltipProvider, ToastProvider, BrowserRouter ו־AuthProvider. כל עמוד נטען
ב־lazy import. `Layout.tsx` מרנדר כותרת, ניווט, כניסה או יציאה, Outlet בתוך
Suspense וקרדיטים. Sign-in ו־callback מוצגים מחוצה לו. `/mine` מוגן באמצעות
`RequireAuth`.

| נתיב וקובץ תחת `client/pages`                            | תוכן, פעולות ותלויות                                                                                                                                                                                                    | מצב                                                       |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| `/` · `feed/FeedPage.tsx`                                | לוח שבועי, קישורים לישיבות, תוויות ביטול ונתוני דמו. `useSessions` שולח היום ועד היום +7, `GET /api/sessions`                                                                                                           | מעטפת קריאה, כיום 501                                     |
| `/committees` · `committees/CommitteesPage.tsx`          | רשימה וקישורי ועדות דרך `useCommittees`                                                                                                                                                                                 | 501                                                       |
| `/committees/:id` · `committees/CommitteeDetailPage.tsx` | שם ועדה וישיבות מקושרות. `useCommittee` ו־`useSessions` לפי ועדה. ID שגוי מציג NotFound                                                                                                                                 | 501                                                       |
| `/sessions/:id` · `sessions/SessionDetailPage.tsx`       | שלושה slots עצמאיים. `SessionHeader` מציג ועדה, מועד, מקום, הערה, ביטול, שינוי, דמו, אג׳נדה וקישור מקור. `ExplanationPanel` מציג הסבר. `TalkbackPanel` מציג תגובות אנונימיות, ספירות וקישור לדוח. ID שגוי מציג NotFound | שלוש קריאות נפרדות, 501 לישיבה גלויה, 404 לחסרה או מוסתרת |
| `/sessions/:id/report` · `report/SessionReportPage.tsx`  | חזרה לישיבה, רשימת Top 5 ומוני תמיכה והתנגדות, הודעת אפס תגובות. `useSessionReport`                                                                                                                                     | 501 אחרי בדיקת נראות                                      |
| `/mine` · `mine/MinePage.tsx`                            | מספר ועדות ונושאים או empty state. `usePreferences`                                                                                                                                                                     | 501 אחרי JWT. אין טופס עריכה                              |
| `/signin` · `signin/SignInPage.tsx`                      | דוא״ל וסיסמה, הרשמה, Google, busy, שגיאה והודעת אישור. `useAuth` ו־Supabase Auth                                                                                                                                        | מימוש תלוי הגדרה, ללא אימות הרצה                          |
| `/auth/callback` · `auth/AuthCallbackPage.tsx`           | ממתין ל־AuthProvider ומפנה לבית או כניסה                                                                                                                                                                                | מימוש תלוי Supabase                                       |
| `/design` · `design/DesignPage.tsx`                      | עמוד פתוח לעיצוב עתידי, עם כותרת ונתיב קובץ                                                                                                                                                                             | Placeholder                                               |
| `/components` · `components/ComponentsPage.tsx`          | גלריית tokens ורכיבים, דוגמאות אינטראקטיביות והחלפת RTL/LTR                                                                                                                                                             | דמו מקומי                                                 |
| `/demos` · `demos/DemosPage.tsx`                         | ניווט לשלוש דוגמאות                                                                                                                                                                                                     | דמו מקומי                                                 |
| `/demos/blank` · `demos/BlankDemoPage.tsx`               | תבנית עמוד                                                                                                                                                                                                              | דמו מקומי                                                 |
| `/demos/elements` · `demos/ElementsDemoPage.tsx`         | HTML סמנטי, טפסים, טיפוגרפיה ו־RTL                                                                                                                                                                                      | דמו מקומי                                                 |
| `/demos/viz` · `demos/VizDemoPage.tsx`                   | `BudgetChart` ו־`useBudgetIncome` שולפים נתוני הכנסות תקציב 2023 ב־fetch ישיר וממפים אותם ל־Recharts                                                                                                                    | שירות חיצוני אמיתי בקוד                                   |
| `*` · `NotFoundPage.tsx`                                 | הודעת עמוד חסר וקישור לבית                                                                                                                                                                                              | מעטפת מקומית                                              |

`VITE_SHOW_DEMOS=false` מסיר את הגלריה והדמואים מהנתיבים. הוא עצמאי
מ־`SHOW_DEMO_DATA` בצד השרת. פונקציות תחת `client/features/*/hooks.ts` ממפות
query keys ונתיבים. `sessions` מקודד פרמטרים חוזרים, `committees` טוען רשימה
ופריט, `report` ו־`explanations` טוענים לפי ישיבה, `topics` מצהיר על `useTopics`
ללא מסך מחובר. `preferences` מצהיר גם על PUT ומעדכן cache ומבטל שאילתות ישיבות.
`talkbacks` מצהיר על קריאת הנתונים האישיים ומוטציות יצירה, מחיקה, הצבעה והסרה.
הצלחה מבטלת את cache הרשימה, ההשתתפות האישית והדוח. כפתורי הכתיבה עוד אינם
מחוברים.

| שכבה                                           | תפקיד וקוראים                                                                                                                                             |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `lib/auth.tsx`                                 | AuthContext, מנוי לשינויי session, sign-in, sign-up, sign-out, Google ו־RequireAuth. נצרך ב־App, בלייאאוט, במסכי כניסה וב־talkback hooks                  |
| `lib/supabase.ts`                              | לקוח Auth ציבורי, התמדה, refresh וזיהוי callback. נצרך ב־auth וב־api                                                                                      |
| `lib/api.ts`                                   | `api<T>` קורא session, מצרף Bearer, שולח JSON או FormData ותומך ב־AbortSignal. ממפה 204 ל־undefined ו־JSON שגיאה ל־ApiRequestError. טיפוס התשובה הוא cast |
| `lib/config.ts`, `vite-env.d.ts`               | משתני Vite, flags, מותג, שפה וכיוון. נקראים מ־App, SignIn, Layout והגדרות Supabase                                                                        |
| `lib/dates.ts`, `lib/cx.ts`                    | עיצוב מועד בעברית לפי Asia/Jerusalem לתצוגות הדיונים, ושילוב מחלקות CSS לרכיבים                                                                           |
| `styles/reset.css`, `tokens.css`, `global.css` | reset, צבעים/ריווח/טיפוגרפיה ויישום גלובלי. CSS Modules משרתים את הרכיב או המסך בעל אותו שם                                                               |
| `components/QueryState`                        | pending, 501 כמצב בנייה, 404, שגיאה עם retry, empty לפי predicate והצלחה. משתמש ב־Card, Spinner, Button ו־ApiRequestError                                 |

מרבית הרכיבים בנויים על פרימיטיבים של Base UI. לכל תיקיית רכיב יש קובץ TSX,
מודול CSS ו־`index.ts` לייצוא דרך barrel מרכזי. הגלריה היא צרכן מרכזי עבור רכיבי
החיווי והקלט.

| רכיבים                                               | אחריות ותלויות                                                                                            |
| ---------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Button, IconButton, Card, Spinner, Separator         | פעולות, כפתור אייקון, מעטפת, המתנה וקו הפרדה. משמשים בגלריה ובחלק ממסכי המוצר, במיוחד SignIn ו־QueryState |
| Field, Input, Textarea, Checkbox, Switch, RadioGroup | שדות ותוויות, קלט, טקסט רב־שורות ומצבי בחירה. Field ו־Input משמשים גם בכניסה                              |
| Select, Combobox, Menu, Tabs                         | אפשרויות, חיפוש, תפריטים וחלוקה ללשוניות; זמינים בגלריה                                                   |
| Dialog, AlertDialog, Popover                         | שכבות אינטראקטיביות. AlertDialog משתמש ב־Button ו־DatePicker ב־Popover                                    |
| DatePicker, Calendar                                 | פתיחה עצלה של לוח יום מבוסס DayPicker עם locale וכיוון                                                    |
| Avatar, Tooltip, Toast                               | תצוגת זהות, רמזים ומשוב. ToastProvider ו־TooltipProvider שייכים ל־App                                     |
| QueryState                                           | מעטפת מצבי רשת לכל מסכי הדומיין                                                                           |

RTL מתקבל דרך ה־HTML ו־DirectionProvider, CSS משתמש במאפיינים לוגיים, וטקסטי
מוצר ותאריכים מוצגים בעברית. חלק ממסכי תשתית, דמו וטעינת auth באנגלית. גלריה
ו־CSS מתייחסים לגמישות פריסה ול־reduced motion. לא בוצעה בדיקת viewport, מקלדת
או קורא מסך.

<a id="backend"></a>

## 4. Backend וחוזי API

[server/index.ts](../server/index.ts#L32) רושם נתיבים ציבוריים, routers פנימיים
עם סוד משלהם, ואז `requireAuth` ל־`/api/*` והנתיבים האישיים. subroutes של ישיבה
רשומים לפני נתיב הפרטים. fallback מחזיר JSON 404 לאחר middleware ולכן נתיב לא
מוכר ללא JWT עשוי להסתיים ב־401. `onError` מדפיס לוג ומחזיר 500 כללי. `env.ts`
מגדיר Bindings ואת משתמש הבקשה.

- [auth.ts](../server/middleware/auth.ts#L61) מאמת חתימה ו־issuer ב־`jwtVerify`,
  דורש subject מסוג string, ומוסיף `id` ו־`email` להקשר. JWKS נשמר לפי URL
  לפרויקט, עם cache של עשר דקות, cooldown של 30 שניות ו־timeout של 5 שניות.
  שגיאות JOSE מטופלות כ־401 ושגיאות אחרות כ־503.
- [secret.ts](../server/middleware/secret.ts) משתמש ב־Bearer, SHA-256 והשוואת
  digest באמצעות XOR. סוד חסר בשרת מחזיר 503, וסוד חסר או שגוי בבקשה מחזיר 401.
- [visibility.ts](../server/lib/visibility.ts#L34) מסנן `is_classified=false`
  ותלוי ב־`SHOW_DEMO_DATA` עבור `is_demo`. `ensurePublicSession` מחזיר אותו 404
  לחסרה ומוסתרת ו־500 בשגיאת Data API. מחובר לארבעה נתיבי פרטי ישיבה. רשימת
  ישיבות ואכיפת נראות בכתיבה יידרשו בהמשך.
- [errors.ts](../server/lib/errors.ts) מוסיף `fail`, `notImplemented`,
  `validate` ו־`failValidation`. שגיאה רגילה היא `{error:{code,message}}`, ו־400
  של Zod מוסיף `fields`. Health משתמש בצורה תפעולית נפרדת.
- [supabase.ts](../server/lib/supabase.ts) בונה לקוח Admin לבקשה.
  `lib/knesset/types.ts` מצהיר על `SyncWriter`, `SyncDeps`, `SyncResult`,
  `RunSync`, צורות upsert ותקציב 40 subrequests. אין מימוש writer/runner, נעילת
  ריצות או תזמון sync.
- `lib/ai/types.ts` מגדיר הסבר עברי וסיווג topics. `ai/index.ts` מחזיק factory
  ו־`mock.ts` מייצר טקסט משמות פריטי אג׳נדה ומסווג לפי מילות מפתח, עד שלושה
  topics או fallback ל־`other`. אין קריאת מודל חיצוני או חיבור לנתיב.
- `lib/email/types.ts` מגדיר נמענים, נושא, HTML וטקסט. ה־factory מאפשר `mock`;
  ה־mock יוצר מזהה מ־`fnv1a` וכותב לניטור נמען ונושא בלי שליחה. `lib/hash.ts`
  הוא hash דטרמיניסטי לשימושים לא קריפטוגרפיים.

לפי D-24, `runSync(deps, now)` עתידי יקבל `fetch`, ממשק כתיבה ו־logger. הוא
מיועד לקרוא ועדות בכנסת הנוכחית וישיבות מהיום בישראל פחות שבעה ימים ללא גבול
עליון, לטפל ב־`nextLink`, לטעון פריטים באצוות לפי `CommitteeSessionID` ולשמור על
תקציב 40 בקשות כולל Supabase. האפיון מתכנן קבוצת concurrency ב־GitHub ובדיקת
ריצה פעילה בשרת, עם סימון כישלון אחרי 10 דקות. סדר פעולות זה עדיין מתוכנן.
[D-24](../specs/01-foundation.md#L406)

### טבלת Endpoints

קבצי היישום בטבלה תחת `server/routes/`. עבור 501, העמודה ״פלט ומקור״ מתארת את
התשובה בפועל ואז את החוזה המיועד. בכל endpoint עם validation, קלט שגוי יכול
לעצור ב־400. בקבוצת ״נראות״ השירות דורש Supabase וסכמת Phase 1 ומחזיר 404 למקור
חסר או מוסתר ו־500 בשגיאת DB. `id` של הכנסת הוא מספר int32 שאינו אפס. `id` של
תגובה הוא UUID. הציבור אינו חייב JWT.

| Method ונתיב                                 | קובץ                 | שימוש וקלט                                                              | הרשאה                                 | פלט ומקור                                                                                                            | צרכן וחסם                                                                     |
| -------------------------------------------- | -------------------- | ----------------------------------------------------------------------- | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| GET `/api/health`                            | health.ts:19         | בדיקת בריאות ללא קלט                                                    | ציבורי                                | 200 `{ok:true,database:"ok"}` או 503 `not_configured/unreachable`. select של ID מ־committees, limit 1                | מפעיל, keepalive. מימוש קיים, תלוי bindings, schema ו־grants                  |
| GET `/api/committees`                        | committees.ts:19     | רשימה, `knesset_num?` חיובי                                             | ציבורי                                | 501, מיועד `Committee[]` מ־committees                                                                                | CommitteesPage. חסרה שאילתה וסינון דמו                                        |
| GET `/api/committees/:id`                    | committees.ts:24     | ועדה לפי id                                                             | ציבורי                                | 501, מיועד Committee מ־committees                                                                                    | CommitteeDetailPage. חסרה שליפה                                               |
| GET `/api/topics`                            | topics.ts:11         | רשימת קטלוג                                                             | ציבורי                                | 501, מיועד Topic[] מ־topics                                                                                          | useTopics. חסר מימוש קריאה                                                    |
| GET `/api/sessions`                          | sessions.ts:25       | feed לפי `from/to` ימים כוללים, `committee_id/topic_id` חוזרים, `mine?` | ציבורי בעיקרון, סינון mine תלוי זיהוי | 501, מיועד Session[] מ־sessions, committees, session_topics/preferences                                              | FeedPage ו־CommitteeDetailPage. חסרים joins, נראות ו־mine                     |
| GET `/api/sessions/:id`                      | sessions.ts:30       | פרטי ישיבה ואג׳נדה                                                      | ציבורי                                | נראות ואז 501. מיועד SessionDetail מ־sessions, committees, session_items                                             | SessionHeader. חסרים payload ואג׳נדה                                          |
| GET `/api/sessions/:id/explanation`          | explanations.ts:13   | הסבר ישיבה                                                              | ציבורי                                | נראות ואז 501. מיועד SessionExplanation מ־session_explanations                                                       | ExplanationPanel. חסר קורא וייצור                                             |
| GET `/api/sessions/:id/talkbacks`            | talkbacks.ts:33      | תגובות לישיבה                                                           | ציבורי                                | נראות ואז 501. מיועד Talkback[] מ־talkbacks בלי author_id                                                            | TalkbackPanel. חסרה קריאה                                                     |
| GET `/api/sessions/:id/report`               | report.ts:19         | Top 5, סיכומים ומצב מסירה                                               | ציבורי                                | נראות ואז 501. מיועד SessionReport מ־talkbacks ו־report_deliveries                                                   | SessionReportPage. חסרה שאילתה ודירוג                                         |
| GET `/api/me`                                | me.ts:11             | זהות נוכחית                                                             | JWT                                   | `{id,email}` מ־claims                                                                                                | כלי אבחון ומפתח. אין צרכן פעיל במסכים                                         |
| GET `/api/me/preferences`                    | preferences.ts:14    | החזרת רשימות המשתמש                                                     | JWT                                   | 501. מיועד `{committee_ids,topic_ids}` מטבלאות prefs                                                                 | MinePage. חסרה קריאה scoped                                                   |
| PUT `/api/me/preferences`                    | preferences.ts:17    | החלפת שתי הרשימות, עד 100 ועדות ו־50 topics, בלי כפילויות               | JWT                                   | 501. מיועד Preferences                                                                                               | useUpdatePreferences ללא UI. חסרה כתיבה עקבית                                 |
| POST `/api/talkbacks`                        | talkbacks.ts:48      | `{session_id,body}`, 10–1000 אחרי trim                                  | JWT                                   | 501. מיועד Talkback מ־talkbacks                                                                                      | useCreateTalkback ללא UI. חסרה אכיפה ידידותית וכתיבה                          |
| GET `/api/talkbacks/mine`                    | talkbacks.ts:53      | `session_id`                                                            | JWT                                   | 501. מיועד `{talkback_ids,votes}` מ־talkbacks/votes                                                                  | useMyParticipation ללא UI. חסרה שליפה scoped                                  |
| DELETE `/api/talkbacks/:id`                  | talkbacks.ts:58      | מחיקת תגובה                                                             | JWT, מיועד בעלים                      | 501. hook מצפה 204                                                                                                   | useDeleteTalkback ללא UI. חסרה בעלות ומחיקה                                   |
| PUT `/api/talkbacks/:id/vote`                | talkbacks.ts:63      | `{vote: support/oppose/unsure}`                                         | JWT                                   | 501. hook מצפה 204, מיועד upsert ל־talkback_votes                                                                    | useCastVote ללא UI. חסרים כתיבה ובדיקת חלון                                   |
| DELETE `/api/talkbacks/:id/vote`             | talkbacks.ts:71      | הסרת הצבעה                                                              | JWT                                   | 501. מיועד 204 גם כשאין הצבעה                                                                                        | useRemoveVote ללא UI. חסרה מחיקה scoped                                       |
| GET `/api/internal/probe-knesset`            | probe.ts:118         | שתי בדיקות קבועות, ללא קלט חיצוני                                       | SYNC_SECRET                           | 200 עם `ok,checked_at,results` כולל status, ms, content_type, is_json, waf_challenge ו־count/error כשיש. OData אמיתי | מפעיל. תוצאה היסטורית ב־spec, ללא אימות בסקירה                                |
| POST `/api/internal/sync`                    | sync.ts:20           | התנעת sync, ללא validation של גוף בשלב זה                               | SYNC_SECRET                           | 501. יעד OData אל טבלאות mirror ו־sync_runs                                                                          | GitHub Action מתוכנן. חסרים runner, writer ו־workflow                         |
| POST `/api/internal/reports/:sessionId/send` | reportDelivery.ts:32 | שליחה ידנית, JSON `{resend?:boolean}`                                   | REPORT_SECRET                         | 501. יעד דירוג, MockEmailProvider ו־report_deliveries                                                                | צוות באמצעות HTTP. חסרים pipeline, recipient check, retries ומדיניות כפילויות |

<a id="database"></a>

## 5. Supabase ומודל הנתונים

### סדר migrations

| גרסה                                    | פעולה                                                                                                                                                                 |
| --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `20260921120000_events.sql`             | טבלת Starter Kit בשם `events` עם בעלים מ־auth.users, אינדקס בעלים/מועד ו־RLS                                                                                          |
| `20260921130000_storage.sql`            | bucket פרטי `event-images`, מגבלת 5 MB וסוגי JPEG/PNG/WebP/GIF, בלי policies שהמיגרציה מוסיפה                                                                         |
| `20261201110000_remove_events.sql`      | DROP של `public.events`. ה־bucket נשאר מחוץ להסרה זו. האפיון מתעד הסרה ידנית בנפרד                                                                                    |
| `20261201120000_foundation.sql`         | 12 טבלאות, קטלוג topics, indexes, constraints, triggers ו־RLS                                                                                                         |
| `20261201130000_grant_service_role.sql` | מעניק usage לסכמה וגישה לטבלאות, sequences ופונקציות, כולל default grants ל־service_role עבור יוצר האובייקטים. מבטל גישה לטבלאות ול־sequences עבור anon/authenticated |

### עמודות ומפתחות

הטבלה מתארת את ה־DDL לאחר סדר המיגרציות. `?` מציין nullable, `ts` הוא
timestamptz, `int` הוא integer, `PK` מפתח ראשי ו־`FK` מפתח זר. שאר העמודות
נדרשות. השורה של `auth.users` ב־ERD מתארת את יעד ה־FK בשירות המנוהל.

| טבלה                 | עמודות, ברירות מחדל, קשרים ואילוצים                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| committees           | `id int PK`, `knesset_num int`, `name text`, `type_id int?`, `type_desc text?`, `category_desc text?`, `parent_committee_id int?` ללא FK, `start_date ts?`, `finish_date ts?`, `source_updated_at ts?`, `synced_at ts=now()`, `is_demo bool` מחושב מ־id שלילי                                                                                                                                                                                                                                                                 |
| sessions             | `id int PK`, `committee_id int FK committees` ללא cascade, `knesset_num int`, `number int?`, `starts_at ts`, `finished_at ts?`, `location text?`, `note text?`, `knesset_status_id int`, `is_cancelled bool` מחושב מ־193, `is_classified bool` ללא default, `is_demo bool` מחושב מ־id שלילי, `change_state text='none'` הערכים none/updated, `changed_fields text[]='{}'` תת־קבוצה starts_at/location/agenda, `changed_at ts?`, `content_hash text?`, `source_updated_at ts?`, `first_seen_at ts=now()`, `synced_at ts=now()` |
| session_items        | `id int PK`, `session_id int FK sessions CASCADE`, `item_id int` מזהה מקור שאינו unique, `ordinal int`, `name text`, `item_type_id int`, `item_status_id int?`, `removed_at ts?`, `source_updated_at ts?`, `synced_at ts=now()`                                                                                                                                                                                                                                                                                               |
| sync_runs            | `id bigint identity PK`, `started_at ts=now()`, `finished_at ts?`, `status text='running'` מתוך running/ok/failed, `sessions_upserted int?`, `items_upserted int?` שניהם לא שליליים, `error text?`                                                                                                                                                                                                                                                                                                                            |
| topics               | `id text PK` slug לפי regex, `name_he text UNIQUE`, `sort_order int`                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| session_topics       | `session_id int FK sessions CASCADE`, `topic_id text FK topics`, PK על שניהם, `source text` מתוך ai/manual, `confidence real?` בין 0 ל־1                                                                                                                                                                                                                                                                                                                                                                                      |
| session_explanations | `session_id int PK/FK sessions CASCADE`, `summary_he text`, `provider text`, `model text?`, `input_hash text`, `generated_at ts=now()`                                                                                                                                                                                                                                                                                                                                                                                        |
| talkbacks            | `id uuid PK=gen_random_uuid()`, `session_id int FK sessions CASCADE`, `author_id uuid FK auth.users CASCADE`, `body text` באורך 10–1000 אחרי btrim, `support_count int=0`, `oppose_count int=0`, `unsure_count int=0` לא שליליים, `score int` מחושב כתמיכה פחות התנגדות, `created_at ts=now()`                                                                                                                                                                                                                                |
| talkback_votes       | `talkback_id uuid FK talkbacks CASCADE`, `user_id uuid FK auth.users CASCADE`, PK משולב, `vote text` מתוך support/oppose/unsure, `created_at ts=now()`, `updated_at ts=now()`                                                                                                                                                                                                                                                                                                                                                 |
| report_deliveries    | `session_id int PK/FK sessions CASCADE`, `recipient text`, `status text` מתוך sent/failed, `provider text`, `provider_message_id text?`, `top5_snapshot jsonb`, `error text?`, `attempted_at ts=now()`, `sent_at ts?` חובה ל־sent                                                                                                                                                                                                                                                                                             |
| user_committee_prefs | `user_id uuid FK auth.users CASCADE` ו־`committee_id int FK committees CASCADE`, PK משולב                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| user_topic_prefs     | `user_id uuid FK auth.users CASCADE` ו־`topic_id text FK topics`, PK משולב                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

```mermaid
erDiagram
  COMMITTEES ||--o{ SESSIONS : hosts
  SESSIONS ||--o{ SESSION_ITEMS : has
  SESSIONS ||--o{ SESSION_TOPICS : tagged
  TOPICS ||--o{ SESSION_TOPICS : categorizes
  SESSIONS ||--o| SESSION_EXPLANATIONS : explains
  SESSIONS ||--o{ TALKBACKS : receives
  AUTH_USERS ||--o{ TALKBACKS : writes
  TALKBACKS ||--o{ TALKBACK_VOTES : receives
  AUTH_USERS ||--o{ TALKBACK_VOTES : casts
  SESSIONS ||--o| REPORT_DELIVERIES : latest_delivery
  AUTH_USERS ||--o{ USER_COMMITTEE_PREFS : follows
  COMMITTEES ||--o{ USER_COMMITTEE_PREFS : selected
  AUTH_USERS ||--o{ USER_TOPIC_PREFS : follows
  TOPICS ||--o{ USER_TOPIC_PREFS : selected
  SYNC_RUNS {
    bigint id PK
    text status
  }
```

### אינדקסים, פונקציות ושערי גישה

בנוסף לאינדקסים הנגזרים מ־PK/UNIQUE,
[מיגרציית Foundation](../supabase/migrations/20261201120000_foundation.sql)
כוללת אינדקסים על committees(knesset_num), sessions(starts_at) חלקי לגלויות,
sessions(committee_id, starts_at), session_items(session_id, ordinal),
sync_runs(status, started_at DESC), session_topics(topic_id),
talkbacks(session_id, created_at), talkbacks(session_id, score DESC,
support_count DESC, created_at ASC, id), talkbacks(author_id, session_id),
talkback_votes(user_id) ו־user_committee_prefs(committee_id). המיגרציות אינן
מגדירות views של הדומיין.

| פונקציה ו־trigger                                                | התנהגות                                                                                                                 |
| ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `session_is_open(int)`                                           | SQL stable. true רק לישיבה קיימת, עתידית, גלויה ופעילה במובן שאינה מבוטלת                                               |
| `talkbacks_before_insert_fn` / `talkbacks_before_insert`         | BEFORE INSERT. חלון פתוח ונעילת transaction advisory לפי ישיבה ומחבר, ואז מכסה של שלוש תגובות פעילות                    |
| `talkback_votes_before_write_fn` / `talkback_votes_before_write` | BEFORE INSERT/UPDATE/DELETE. חלון פתוח, איסור הצבעה עצמית בכתיבה, updated_at בשינוי. מחיקות cascade מורשות כשהחלון סגור |
| `talkback_votes_count_fn` / `talkback_votes_count`               | AFTER INSERT/UPDATE/DELETE. מזיז ספירות באותה טרנזקציה, ו־score מחושב אוטומטית                                          |

ה־triggers משתמשים ב־`P0001` ובקודים `participation_closed`, `limit_reached`,
`own_talkback`. דירוג Top 5 בחוזה דורש לפחות תמיכה אחת וממיין לפי score יורד,
תמיכות יורד, created_at עולה ו־UUID עולה. האינדקס וה־helper קיימים, ושאילתת הדוח
עדיין חסרה. מחיקה עצמית של תגובה אפשרית לפי האפיון גם אחרי סגירה. בדיקת בעלות
וקביעת immutability ברמת HTTP תלויות במימוש הנתיבים, וה־DDL אינו אוסר UPDATE
ישיר של גוף תגובה באמצעות תפקיד מורשה.

RLS מופעל בלי policies על 12 טבלאות Phase 1. הרשאות `anon` ו־`authenticated`
נשללות על טבלאות ו־sequences קיימים, ו־EXECUTE על ארבע פונקציות Foundation נשלל
גם מ־PUBLIC. ה־Worker משתמש ב־service_role עם grants ויכולת לעקוף RLS, ולכן נושא
באחריות להפרדת משתמשים ולבחירת עמודות תגובה. המיגרציה לתיקון grants מתעדת כשל
42501 קודם ב־health. מצב המיגרציות, ה־bucket, האובייקטים והנתונים במסד מרוחק לא
נבדק.

### נתוני קטלוג, Seed וניקוי

- המיגרציה מכניסה 14 topics, בסדר economy, health, education, security, justice,
  welfare, housing, environment, transport, local-gov, foreign-affairs,
  science-tech, culture-sport, other. שינוי תווית שייך ל־migration עתידי. Slugs
  משמשים FK.
- [seed.sql](../supabase/seed.sql) מגדיר 8 ועדות ו־25 ישיבות במזהים שליליים, עם
  ימי עבר ועתיד ביחס ליום הריצה בישראל, אג׳נדות ותיוג והסברים לדוגמה. מכסה
  ישיבות מבוטלות או מעודכנות, ישיבה חסויה ופריט שהוסר. נתוני תגובות וקולות
  תלויים במשתמשים קיימים ב־auth.users ובכללי החלון. הטקסטים והתיוגים הם fixtures
  גם כאשר נשמרים ב־Supabase אמיתי.
- [demo-cleanup.sql](../supabase/demo-cleanup.sql) מוחק נתוני דמו בסדר שמתחשב
  ב־FK וב־cascade ומדווח ספירות. זוהי פעולה משנה נתונים.
- ה־seed בוחר עד חמישה משתמשי Auth לפי סדר יצירה ומזהה. השניים הראשונים משמשים
  ככותבים. הוא משבית בתוך טרנזקציה את שני triggers של חלון ההשתתפות ומפעיל אותם
  מחדש, ומשאיר את טריגר הספירות ואת ה־FK פעילים. כך אפשר להכין Top 5 היסטורי
  בישיבה `-101`. [Seed, השתתפות ודירוג](../supabase/seed.sql#L270)
- [participation_checks.sql](../supabase/tests/participation_checks.sql) דורש
  שני משתמשים, יוצר fixtures זמניים, מפעיל asserts בתוך transaction ומסיים
  ב־ROLLBACK. בדיקת הדירוג על נתוני seed אופציונלית.

<a id="shared"></a>

## 6. Shared Layer

`@shared` הוא alias משותף ב־Vite/TS, ו־Vitest מגדיר אותו בנפרד. השרת מפעיל Zod
על חלקי קלט לפני handlers, והלקוח מייבא בעיקר טיפוסים הנגזרים ב־`z.infer`. שינוי
schema משפיע על שני הצדדים, אך `api<T>` אינו מבצע parse לתשובות ולכן תאימות
runtime נשענת על handler ובדיקות.

| קובץ                      | חוזה ותלויות                                                                                                                                                                                                                                                      |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`                | `ApiError` ו־`isApiError` המשמשים ב־api.ts ובטיפוס השרת                                                                                                                                                                                                           |
| `knesset.ts`              | OData base, סטטוס 192/193, סוג ישיבה חסוי 160 ופתוח 161, סוגי אג׳נדה 2/11/6000 ותוויות. `parseKnessetId`, `isDemoId`, `sessionSourceUrl`, `israelToday`, `israelDayRange`, `addDays` לשימוש UI, probe ומימוש A עתידי. ליום DST טווח UTC חצי־פתוח של 23 או 25 שעות |
| `participation.ts`        | מגבלות אורך, מספר תגובות, Top 5 וקודי שגיאה. `isParticipationOpen` ו־`rankTop5` משקפים כללים מ־SQL. `talkbacks.ts` ו־`report.ts` מייבאים מגבלות                                                                                                                   |
| `schemas/common.ts`       | int32 לא־אפס, coercion ל־URL ומספר JSON ממש, timestamp כמחרוזת, פרמטרים חוזרים עד 50. משותף לסכמות דומיין                                                                                                                                                         |
| `schemas/committees.ts`   | Committee, מזהה ו־knesset_num. קוראים route ו־committee hooks                                                                                                                                                                                                     |
| `schemas/sessions.ts`     | Session, SessionDetail, SessionItem, changed fields, מזהים וסינוני feed. תלוי common/topics. קוראים hooks/handlers                                                                                                                                                |
| `schemas/topics.ts`       | Topic ומבנה slug. קיום בקטלוג נאכף ע״י תלויות DB בכתיבה. קוראים topics, preferences ו־sessions                                                                                                                                                                    |
| `schemas/preferences.ts`  | Preferences והחלפת רשימות עם מכסה וייחודיות. קוראים route ו־hooks                                                                                                                                                                                                 |
| `schemas/explanations.ts` | SessionExplanation, summary_he, provider/model ו־generated_at. צרכן hook B                                                                                                                                                                                        |
| `schemas/talkbacks.ts`    | Talkback ציבורי, יצירה trimmed, UUID ו־MyParticipation עם מזהי תגובות והצבעות. תלוי common/participation/votes                                                                                                                                                    |
| `schemas/votes.ts`        | CastVoteInput ושלוש אפשרויות. קוראים talkbacks route ו־hooks                                                                                                                                                                                                      |
| `schemas/report.ts`       | SessionReport עם top, total_talkbacks, qualifying_talkbacks ו־delivery מצומצם, מזהה ו־resend. קוראים report hook ו־reportDelivery route                                                                                                                           |

<a id="features"></a>

## 7. סטטוס הפיצ׳רים

הסיווג מתייחס למסלול המוצר כולו. בטור ״מה ממומש״ מצוינים רכיבים קיימים גם אם
המסלול טרם הושלם. אין סיווג של **Implemented and runtime verified** על בסיס הרצה
בסקירה זו. **Unable to verify** מציין היבט חיצוני לקוד, כגון פריסה או נתונים
קיימים.

| רכיב                                | תפקיד                | קבצים מרכזיים                                     | מה ממומש                                          | סטטוס                                | מה חסר                                                   | תלויות                     |
| ----------------------------------- | -------------------- | ------------------------------------------------- | ------------------------------------------------- | ------------------------------------ | -------------------------------------------------------- | -------------------------- |
| הרשמה, כניסה, יציאה                 | זהות                 | client/lib/auth.tsx, SignInPage, AuthCallbackPage | Auth אמיתי באמצעות Supabase, דוא״ל/סיסמה ו־Google | Implemented but not runtime verified | אימות OAuth, אישור דוא״ל ובדיקת redirect                 | Supabase/Auth/Google       |
| ניהול משתמשים                       | זהות עצמית           | me.ts, auth.ts                                    | GET me מ־JWT. מסד משתמשים מנוהל ב־Supabase        | Partially implemented                | מסכי פרופיל, איפוס/ניהול חשבון לפי צורך                  | Supabase                   |
| Authentication / Authorization      | גבולות גישה          | middleware, visibility, grants                    | JWT, סודות נפרדים, הגנת mine, נראות מפורשת        | Partially implemented                | הרשאות דומיין, mine ציבורי מותנה, בדיקות כתיבה           | JWKS, RLS, role            |
| ועדות                               | ניווט                | committees.ts, pages/committees, DDL              | schema + pages + 501                              | Placeholder                          | שאילתות, נראות דמו, נתוני mirror                         | Track A                    |
| דיונים ופרטי דיון                   | מועד ואג׳נדה         | sessions.ts, SessionHeader, DDL                   | נראות ב־detail, תצוגה לשלושה slots                | Partially implemented                | payload ונתונים אמיתיים                                  | A, Supabase                |
| Feed                                | גילוי ישיבות         | FeedPage, sessions hooks/route                    | לוח וטווח תאריכים, 501                            | Placeholder                          | שליפה, פעולות סינון ותצוגת ״שלי״                         | A                          |
| Topics                              | קטלוג וסיווג         | migration, topics.ts, topics hooks                | קטלוג ב־DDL, schema, endpoint 501                 | Infrastructure only                  | GET, שיוך ושימוש UI                                      | A/B                        |
| Preferences                         | התאמה אישית          | preferences hooks/route, MinePage                 | schema, טבלאות, GET/PUT 501                       | Infrastructure only                  | CRUD scoped, UI, טרנזקציה ועדכון feed                    | A, Auth                    |
| Talkbacks                           | תגובות               | TalkbackPanel, talkbacks route/hooks, DDL         | קריאה ב־UI, חוזים ו־trigger SQL                   | Partially implemented                | handlers, כתיבה, מחיקה, הגנות ותוכן                      | C                          |
| Votes                               | דירוג                | votes schema, talkbacks hooks/route, DDL          | triggers, ספירות, upsert/delete בחוזה             | Infrastructure only                  | controls, handlers ו־HTTP error mapping                  | C                          |
| Participation                       | כללי חלון ובעלות     | participation.ts, triggers, SQL checks            | חלון, מכסה, איסור הצבעה עצמית ב־DDL               | Partially implemented                | חיבור מה־UI לכתיבה והצגת מצבי closed                     | C                          |
| AI Explanations                     | הסבר וסיווג          | lib/ai, explanations route/feature                | mock ו־panel                                      | Mock                                 | cache/input_hash, יצירה, GET. Gemini עתידי               | B                          |
| Reports                             | Top 5 ציבורי         | report route/hooks/page, rankTop5                 | דירוג helper ו־DDL, עמוד 501                      | Partially implemented                | SQL read, counts, תצוגת delivery לפי צורך                | C                          |
| Report Delivery                     | שליחה לצוות          | reportDelivery.ts, report_deliveries              | secret ו־validation, 501                          | Infrastructure only                  | snapshot, idempotency, סטטוס/שגיאה וחיבור ספק            | C                          |
| Email                               | מסירת דוח            | lib/email                                         | mock דטרמיניסטי מקומי                             | Mock                                 | ספק שליחה אמיתי בהמשך. Email confirmation נפרד           | C                          |
| Knesset probe                       | אבחון egress         | probe.ts, spec NB-5                               | fetch אמיתי, היסטוריית בדיקה ב־spec               | Implemented but not runtime verified | בדיקה עדכנית לפי צורך                                    | Worker, OData, SYNC_SECRET |
| סנכרון                              | טעינת נתונים אמיתיים | sync.ts, lib/knesset/types.ts, sync_runs          | boundaries וטבלאות                                | Infrastructure only                  | נרמול, pagination, upserts, שינוי/ביטול, run lock        | A                          |
| חיפוש וסינון                        | ניווט בתוכן          | sessions schema/hooks, FeedPage                   | חוזה לסינון וטווח קבוע, 501                       | Partially implemented                | UI ושאילתות. חיפוש טקסט טרם קיים                         | A                          |
| תזמון                               | פעולות תחזוקה        | keepalive.yml, spec D-24                          | health ping מתוזמן לפי הגדרה                      | Partially implemented                | תזמון sync ותיאום ריצות                                  | GitHub Actions, Worker     |
| טיפול בשגיאות                       | חיווי עקבי           | errors.ts, api.ts, QueryState                     | מעטפת JSON ומצבי טעינה/שגיאה                      | Implemented but not runtime verified | מיפוי שגיאות דומיין ככל שיתווספו handlers                | Hono, Query                |
| Abuse/content                       | איכות השתתפות        | PRODUCT, SQL constraints                          | מגבלות אורך וכמות בלבד בשכבות קיימות              | Planned but not implemented          | rate limiting וסינון תוכן MVP                            | C                          |
| נוטיפיקציות, moderation, סגירת מעגל | הרחבות מוצר          | PRODUCT                                           | תכנון/החרגות בלבד                                 | Not implemented                      | החלטות עתידיות לפי scope                                 | מוצר                       |
| מסד ופריסה חיצוניים                 | סביבה בפועל          | wrangler, migrations, workflows                   | הגדרות והערות היסטוריות                           | Unable to verify                     | אימות גרסת Worker, grants, נתונים ו־CI/protection פעילים | גישה לסביבות               |

<a id="operations"></a>

## 8. הרצה, פריסה ובדיקות

### פקודות ותלויות

Node 24 ומעלה, npm ו־Git נדרשים לפי `package.json` ו־Quickstart. Supabase CLI
וסביבת Supabase נדרשים לניהול סכמות. Vite מפעיל SPA ו־Worker באותו origin בפורט
**3000** עם strictPort. כתובת preview עשויה להופיע מהכלי לפי ברירת המחדל שלו,
ואין כאן port ייעודי ל־preview. אין שרת DB מקומי מחויב בריפו ואין
`supabase/config.toml` מנוהל.

| פקודה                                                                                         | שימוש                                             |
| --------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| `npm install` / `npm ci`                                                                      | התקנה מקומית / התקנה נעולה ב־CI                   |
| `npm run dev`                                                                                 | Vite + Worker                                     |
| `npm run build`                                                                               | `dist/client` ו־`dist/server`                     |
| `npm run preview`                                                                             | build ואז Vite preview                            |
| `npm run typecheck`, `npm run lint`, `npm run format:check`                                   | בדיקות איכות                                      |
| `npm test`, `npm run test:watch`                                                              | Vitest חד־פעמי/מעקב                               |
| `npm run format`, `npm run lint:fix`, `npm run cf-typegen`                                    | פקודות שכותבות לקבצים                             |
| `npx supabase login`, `npx supabase link --project-ref <PROJECT_REF>`, `npx supabase db push` | תהליך קישור ופריסה של migrations לסביבה שנבחרה    |
| `npm run deploy`                                                                              | build ואז Wrangler עם `dist/server/wrangler.json` |

### הגדרות לפי שם

| צד                        | שמות ותפקיד                                                                                                                                                                                                          |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Vite public build         | `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` ל־Auth, `VITE_SHOW_DEMOS` לגלריה                                                                                                                                |
| Worker runtime            | `SUPABASE_URL`, `SUPABASE_SECRET_KEY` ל־Admin/JWKS, `SYNC_SECRET` ל־probe ול־sync, `REPORT_SECRET` ל־send, `REPORT_RECIPIENT` בחוזה המשלוח, `SHOW_DEMO_DATA` לסינון דמו, `AI_PROVIDER`, `EMAIL_PROVIDER` לבחירת mock |
| GitHub Actions variable   | `DEPLOY_URL` ל־keepalive                                                                                                                                                                                             |
| Google/Supabase Dashboard | הגדרת ספק OAuth, client ID/secret שם, Site URL ו־Redirect URL שמאפשר `/auth/callback`. ה־redirect URI ב־Google הוא callback של Supabase                                                                              |

ב־dev, `.env` בשורש מיועד להגדרות שמות מתוך `.env.example`. משתמשים במפתחות
מאותו Supabase project. יש להחיל סדר migrations מלא בסביבת פיתוח ייעודית בעת
הקמה, ולוודא asymmetric JWT signing keys המסופקים ב־JWKS, אישור דוא״ל לפי
מדיניות הפרויקט ו־Google provider אם צריך. health מאמת קריאה מינימלית, ו־me מאמת
את שרשרת ה־JWT. Seed אופציונלי וכולל כתיבות.

`wrangler.jsonc` משתמש בשם `open-knesset`, Worker entry, `nodejs_compat`,
compatibility date 2026-09-21, SPA fallback ו־Worker first תחת `/api/*`.
Observability מופעלת. `vite.config.ts` מגדיר root client ו־aliases, וב־build
מעתיק URL ציבורי ל־`SUPABASE_URL` בתצורת ה־Worker הבנויה. מדריך הפריסה קובע
Cloudflare Workers Builds מול `main`, פקודת deploy מותאמת ומשתני Vite נפרדים
מסודות runtime. מדריך GitHub CI מדגיש שה־checks חוסמים merge רק אם הוגדרה דרישת
branch protection. [Deploy](04-deploy.md), [CI](../.github/workflows/ci.yml)

### בדיקות

| קובץ                                      | רמה, כיסוי וקלט מדומה                                                                                                                               |
| ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `shared/knesset.test.ts`                  | Unit למזהים, URL מקור, תאריכי ישראל, DST ומעבר שנה/חודש                                                                                             |
| `shared/participation.test.ts`            | Unit לסגירה במועד, ביטול/סיווג, דירוג, דרישת תמיכה ואי־שינוי קלט                                                                                    |
| `shared/schemas/schemas.test.ts`          | Unit לחוזי כל הדומיינים, מזהים, תאריכים, פרמטרים חוזרים, עברית, פרטיות ו־resend                                                                     |
| `server/index.test.ts`                    | Integration בתוך Hono. public/auth/secret, stubs, ניתוב subroutes, נראות, health ו־fallback. נשען על `server/test/fakeSupabase.ts` ועולם DB מדומה   |
| `server/routes/probe.test.ts`             | Integration ברמת Hono עם fetch מדומה. סודות, URLs קבועים, JSON, WAF, timeout ושגיאות רשת                                                            |
| `server/middleware/auth.test.ts`          | Middleware ו־JWT חתומים בבדיקה מול JWKS מדומה. תקין, חסר, פגום, פג תוקף, issuer או key אחר                                                          |
| `server/middleware/secret.test.ts`        | Middleware ו־helper. סוד חסר, שגוי, fail closed והפרדת סודות                                                                                        |
| `server/lib/visibility.test.ts`           | Unit לפילטרי classified/demo ולברירת מחדל                                                                                                           |
| `server/lib/providers.test.ts`            | Unit ל־AI/Email mocks, דטרמיניזם, allowlist, fallback ו־provider לא מוכר                                                                            |
| `supabase/tests/participation_checks.sql` | DB integration ידני לאחר migrations. פתוח/סגור/חסר, אורך, ספירות insert/update/upsert/delete, self-vote, מכסה, סגירה, cascade ודירוג seed אופציונלי |

[ci.yml](../.github/workflows/ci.yml) רץ ב־Ubuntu על PR ו־push ל־main, עם
concurrency, checkout/setup-node, npm ci, typecheck, lint, format:check, tests
ו־build ללא secrets. [keepalive.yml](../.github/workflows/keepalive.yml) רץ בימי
שני וחמישי ב־07:00 UTC ואפשר להפעילו ידנית. הוא מדלג אם `DEPLOY_URL` חסר. הוא
קורא health בלבד.

אין בדיקות browser E2E, live service, מסכי React או OAuth, וה־SQL checks מחוץ
ל־CI. חסר כיסוי לתחרות אמיתית בכתיבה, מגבלות API/GitHub בסביבת פריסה, ולקבלת
payload וזרימות הדומיין העתידיות. הבדיקות, ה־build וה־SQL לא הורצו בסקירה זו.

<a id="gaps"></a>

## 9. פערים והשלב הבא

| חומרה             | ממצא                                                                                                                                                                              | השפעה וחסימה                                                                                                              |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| גבוהה             | רוב APIs מחזירים 501 גם כשהסכמה קיימת. ה־seed אינו מחליף את נתיבי הקריאה                                                                                                          | חוסם סיור פונקציונלי במוצר. מעטפת, גלריה ו־Auth ניתנים לבדיקה בנפרד                                                       |
| גבוהה             | ה־probe בודק שתי בקשות בלבד, ו־sync, writer, logs בפועל, נעילה ותזמון חסרים                                                                                                       | חוסם נתוני כנסת אמיתיים במסכים. D-24 בוחר Worker ראשי, בעוד ARCHITECTURE מציין `scripts/sync/` ומסלול ישן. אין תיקייה כזו |
| גבוהה             | service_role עוקף RLS. נראות חלה ב־detail/subroutes, ואכיפת בעלות ושדות מצומצמים נדרשת בכל נתיב חדש                                                                               | חוסם חשיפה בטוחה של נתוני מוצר עד שמימוש ובדיקות מכסים classified, demo, author_id וסקופ משתמש                            |
| גבוהה לפני פיילוט | אין rate limiting או סינון תוכן בצד שרת. אין controls של השתתפות                                                                                                                  | חוסם פתיחת השתתפות ציבורית לפי דרישות MVP. אפשר לפתח קריאה במקביל                                                         |
| בינונית           | cache של `preferences` ו־`talkbacks/mine` אינו מופרד לפי user ID, ו־signOut אינו מנקה אותו                                                                                        | לפני חיבור הנתונים האישיים יש למנוע הצגת תוצאות מהחשבון הקודם באותו דפדפן. כיום התוצאות האישיות הן 501                    |
| בינונית           | `requireAuth` בודק חתימה ו־issuer בלי audience או role מפורשים. מסלול 401 כולל שגיאות JOSE, שעשויות לכלול כשלי JWKS                                                               | לפני הוספת נתיבים בעלי כתיבה יש לאשר את מדיניות claims וסיווג תקלות מול סביבת Auth                                        |
| בינונית           | `mine` הוא פרמטר בנתיב ציבורי שרשום לפני middleware מחייב. החלפת prefs כוללת שתי טבלאות                                                                                           | יש להגדיר אימות מותנה וחוזה עקבי לשאילתת mine ולהחלפה אטומית של העדפות                                                    |
| בינונית           | דוח שומר שורה אחרונה בלבד. החוזה מתאר מניעת שליחה חוזרת, resend ותיעוד כישלון, ללא מימוש                                                                                          | לפני משלוח יש להגדיר תחרות, מצב שירות שנשלח לפני כשל כתיבה, ותיחום לוגי mock                                              |
| בינונית           | מסך Top 5 מציג את אורך top במקרה קצר. החוזה כולל גם qualifying/total/delivery, ודרישת מוצר מזכירה ספירת משתתפים                                                                   | צריך להחליט אילו ספירות ומידע נדרשים בפועל במסך ובדוח                                                                     |
| בינונית           | Open Knesset מול Al HaPerek/טוקבק, ושלושה מדריכים עדיין מזכירים events, upload או home היסטורי. מדריך Google משתמש בדפוס חזרה כללי, בעוד הקוד משתמש ב־`/auth/callback` ומפנה לבית | עלול להטעות בהקמה ותיאום עיצוב. הקוד וה־spec של Phase 1 מספקים מיפוי מדויק יותר                                           |
| בינונית           | טווח Feed הוא היום עד +7. חוזה כולל את שני הקצוות, ולכן מדובר בשמונה תאריכי לוח אפשריים. לאימות מזהי URL יש regex בלקוח ו־coercion רחב יותר בשרת                                  | יש ליישר ציפיות range וייצוגים לפני נעילת קריטריוני קבלה                                                                  |
| בינונית           | D-24 מציין ש־cron של 03:00–21:00 UTC מכסה 06:00–23:00 בישראל בשתי העונות. בפועל הוא שקול ל־05:00–23:00 בחורף ו־06:00–00:00 בקיץ                                                   | לפני יצירת workflow יש להכריע אם שעות הקצה העודפות רצויות או לסנן לפי שעון ישראל                                          |
| בינונית           | כללי participation משוכפלים במכוון בין SQL ל־TypeScript. נרמול וספירת תווים ב־JavaScript וב־PostgreSQL עשויים להבדיל בתווי Unicode או whitespace                                  | יש לשמור התאמה ולבדוק גבולות בעת חיבור הטופס. `SessionHeader` מקפיא זמן לרגע mount עבור תווית שינוי                       |
| נמוכה             | תשובות API typed באמצעות cast, מצבי runtime מתורגמים באופן חלקי, gallery פתוחה כברירת מחדל                                                                                        | אפשר לפתח מעטפת. לפני פיילוט נדרשות בדיקות payload, RTL, מובייל ותצורת דמו                                                |

### מוכנות לפרונטנד ראשוני

אפשר לפתוח את הניווט, גלריית הרכיבים, מסכי הדמו, מסך כניסה ועמוד עיצוב. אפשר
לבדוק guard, הרשמה וכניסה כשסביבת Auth מוגדרת, לזהות תגובות 501 ולראות מצבי
טעינה, כשל או נראות. ב־`/demos/viz` קיים מסלול לנתונים תקציביים אמיתיים, בכפוף
לזמינות הספק. אין מסלול מוצר פעיל לקריאת ועדות, הצגת אג׳נדה, כתיבה, הצבעה, שינוי
העדפות או הפקת דוחות. OData נגיש דרך probe בלבד לפי הקוד, ונתוני עבר ב־spec הם
תיעוד. נתוני seed ו־AI/email mocks צריכים להישאר מזוהים כנתוני דמו. מסך עריכת
העדפות, טופס תגובה ופקדי הצבעה חסרים, וגם לוח עם סינון, תצוגת הדוח המלאה ועיצוב
המוצר עדיין חלקיים.

סדר עבודה מוצע לשלב הבא:

1. להקים סביבת Supabase לפיתוח ולהריץ את רשימת הבדיקות והפקודות בסעיף 8. לאמת
   schema/grants, `/api/health`, כניסה ו־`/api/me`, ו־probe לפי הצורך.
2. להזין seed בסביבה זו, ואז לחבר מסלול קריאה אחד מלא מ־`/api/sessions` ל־Feed
   ול־SessionHeader. לאמת ישיבות רגילות, ביטול, שינוי, הסרה, classified
   ו־`SHOW_DEMO_DATA`. להוסיף קריאת ועדות וקטלוג topics לניסוי ניווט.
3. לחבר סנכרון אמיתי בתחום A, עם pagination, נרמול, זמנים, ניטור והגנת חפיפה.
   להשוות את התצוגה מול מקור הכנסת ולהשאיר fixtures לשחזור מצבי קצה.
4. להוסיף Preferences ו־Participation מקצה לקצה עם אימות הרשאה, הפרדת cache,
   בדיקות SQL ובדיקות דפדפן לשני משתמשים. להציג חלון סגור, בקשת התחברות, מכסה
   ושגיאות פעולות.
5. לחבר AI mock ו־Top 5, ולאחריהם שליחת mock עם snapshot ובדיקת כפילויות. לסיים
   בבדיקת RTL, viewport, מקלדת, deep links ופריסה. ספקים אמיתיים הם שלב נפרד.

<a id="inventory"></a>

## 10. עץ קבצים והיקף הסקירה

העץ כולל נתיבים מנוהלים ב־HEAD ואת המסמך הנוכחי. התפקידים, הצרכנים והתלויות של
קובצי המוצר מתוארים בסעיפים 3–8. `tsconfig.json` מחבר את תצורות
client/server/node. ה־client כולל DOM, ה־server משתמש
ב־`worker-configuration.d.ts` שנוצר באמצעות Wrangler, וה־node מיועד לקובצי כלים.
ESLint מגדיר גבולות import וכללי React, ו־Prettier מוגדר ב־package.json ובקובץ
ההחרגות. `.vscode/extensions.json` מציע כלי עריכה.
`.github/pull_request_template.md` מיועד לתיאור ולבדיקות PR. `client/public`
משמש ל־manifest, סמלי אתר ולוגואים. קובצי CSS מקומיים ו־barrels צמודים לרכיב שהם
משרתים.

```text
open-knesset/
├── .claude/
│   ├── settings.json
│   └── skills/
│       ├── db-migration/
│       │   └── SKILL.md
│       └── write-spec/
│           ├── SKILL.md
│           └── template.md
├── .env.example
├── .github/
│   ├── pull_request_template.md
│   └── workflows/
│       ├── ci.yml
│       └── keepalive.yml
├── .gitignore
├── .node-version
├── .prettierignore
├── .vscode/
│   └── extensions.json
├── CLAUDE.md
├── README.md
├── client/
│   ├── App.tsx
│   ├── components/
│   │   ├── AlertDialog/
│   │   │   ├── AlertDialog.module.css
│   │   │   ├── AlertDialog.tsx
│   │   │   └── index.ts
│   │   ├── Avatar/
│   │   │   ├── Avatar.module.css
│   │   │   ├── Avatar.tsx
│   │   │   └── index.ts
│   │   ├── Button/
│   │   │   ├── Button.module.css
│   │   │   ├── Button.tsx
│   │   │   └── index.ts
│   │   ├── Card/
│   │   │   ├── Card.module.css
│   │   │   ├── Card.tsx
│   │   │   └── index.ts
│   │   ├── Checkbox/
│   │   │   ├── Checkbox.module.css
│   │   │   ├── Checkbox.tsx
│   │   │   └── index.ts
│   │   ├── Combobox/
│   │   │   ├── Combobox.module.css
│   │   │   ├── Combobox.tsx
│   │   │   └── index.ts
│   │   ├── DatePicker/
│   │   │   ├── Calendar.tsx
│   │   │   ├── DatePicker.module.css
│   │   │   ├── DatePicker.tsx
│   │   │   └── index.ts
│   │   ├── Dialog/
│   │   │   ├── Dialog.module.css
│   │   │   ├── Dialog.tsx
│   │   │   └── index.ts
│   │   ├── Field/
│   │   │   ├── Field.module.css
│   │   │   ├── Field.tsx
│   │   │   └── index.ts
│   │   ├── IconButton/
│   │   │   ├── IconButton.module.css
│   │   │   ├── IconButton.tsx
│   │   │   └── index.ts
│   │   ├── Input/
│   │   │   ├── Input.module.css
│   │   │   ├── Input.tsx
│   │   │   └── index.ts
│   │   ├── Menu/
│   │   │   ├── Menu.module.css
│   │   │   ├── Menu.tsx
│   │   │   └── index.ts
│   │   ├── Popover/
│   │   │   ├── Popover.module.css
│   │   │   ├── Popover.tsx
│   │   │   └── index.ts
│   │   ├── QueryState/
│   │   │   ├── QueryState.module.css
│   │   │   ├── QueryState.tsx
│   │   │   └── index.ts
│   │   ├── RadioGroup/
│   │   │   ├── RadioGroup.module.css
│   │   │   ├── RadioGroup.tsx
│   │   │   └── index.ts
│   │   ├── Select/
│   │   │   ├── Select.module.css
│   │   │   ├── Select.tsx
│   │   │   └── index.ts
│   │   ├── Separator/
│   │   │   ├── Separator.module.css
│   │   │   ├── Separator.tsx
│   │   │   └── index.ts
│   │   ├── Spinner/
│   │   │   ├── Spinner.module.css
│   │   │   ├── Spinner.tsx
│   │   │   └── index.ts
│   │   ├── Switch/
│   │   │   ├── Switch.module.css
│   │   │   ├── Switch.tsx
│   │   │   └── index.ts
│   │   ├── Tabs/
│   │   │   ├── Tabs.module.css
│   │   │   ├── Tabs.tsx
│   │   │   └── index.ts
│   │   ├── Textarea/
│   │   │   ├── Textarea.module.css
│   │   │   ├── Textarea.tsx
│   │   │   └── index.ts
│   │   ├── Toast/
│   │   │   ├── Toast.module.css
│   │   │   ├── Toast.tsx
│   │   │   └── index.ts
│   │   ├── Tooltip/
│   │   │   ├── Tooltip.module.css
│   │   │   ├── Tooltip.tsx
│   │   │   └── index.ts
│   │   └── index.ts
│   ├── features/
│   │   ├── budget/
│   │   │   ├── BudgetChart.tsx
│   │   │   └── hooks.ts
│   │   ├── committees/
│   │   │   └── hooks.ts
│   │   ├── explanations/
│   │   │   ├── ExplanationPanel.tsx
│   │   │   └── hooks.ts
│   │   ├── preferences/
│   │   │   └── hooks.ts
│   │   ├── report/
│   │   │   └── hooks.ts
│   │   ├── sessions/
│   │   │   ├── SessionHeader.module.css
│   │   │   ├── SessionHeader.tsx
│   │   │   └── hooks.ts
│   │   ├── talkbacks/
│   │   │   ├── TalkbackPanel.module.css
│   │   │   ├── TalkbackPanel.tsx
│   │   │   └── hooks.ts
│   │   └── topics/
│   │       └── hooks.ts
│   ├── index.html
│   ├── lib/
│   │   ├── api.ts
│   │   ├── auth.tsx
│   │   ├── config.ts
│   │   ├── cx.ts
│   │   ├── dates.ts
│   │   └── supabase.ts
│   ├── main.tsx
│   ├── pages/
│   │   ├── Layout.module.css
│   │   ├── Layout.tsx
│   │   ├── NotFoundPage.tsx
│   │   ├── auth/
│   │   │   └── AuthCallbackPage.tsx
│   │   ├── committees/
│   │   │   ├── CommitteeDetailPage.tsx
│   │   │   └── CommitteesPage.tsx
│   │   ├── components/
│   │   │   ├── ComponentsPage.module.css
│   │   │   └── ComponentsPage.tsx
│   │   ├── demos/
│   │   │   ├── BlankDemoPage.module.css
│   │   │   ├── BlankDemoPage.tsx
│   │   │   ├── DemosPage.module.css
│   │   │   ├── DemosPage.tsx
│   │   │   ├── ElementsDemoPage.tsx
│   │   │   └── VizDemoPage.tsx
│   │   ├── design/
│   │   │   ├── DesignPage.module.css
│   │   │   └── DesignPage.tsx
│   │   ├── feed/
│   │   │   ├── FeedPage.module.css
│   │   │   └── FeedPage.tsx
│   │   ├── mine/
│   │   │   └── MinePage.tsx
│   │   ├── report/
│   │   │   └── SessionReportPage.tsx
│   │   ├── sessions/
│   │   │   ├── SessionDetailPage.module.css
│   │   │   └── SessionDetailPage.tsx
│   │   └── signin/
│   │       ├── SignInPage.module.css
│   │       └── SignInPage.tsx
│   ├── public/
│   │   ├── bezalel.svg
│   │   ├── huji.svg
│   │   ├── icons/
│   │   │   ├── favicon.png
│   │   │   ├── icon-180.png
│   │   │   └── icon-192.png
│   │   └── manifest.json
│   ├── styles/
│   │   ├── global.css
│   │   ├── reset.css
│   │   └── tokens.css
│   └── vite-env.d.ts
├── docs/
│   ├── 01-quickstart.md
│   ├── 02-supabase-setup.md
│   ├── 03-google-sign-in.md
│   ├── 04-deploy.md
│   ├── 05-adding-a-feature.md
│   ├── ARCHITECTURE.md
│   ├── PRODUCT.md
│   └── PROJECT_CONTEXT.md
├── eslint.config.js
├── package-lock.json
├── package.json
├── server/
│   ├── env.ts
│   ├── index.test.ts
│   ├── index.ts
│   ├── lib/
│   │   ├── ai/
│   │   │   ├── index.ts
│   │   │   ├── mock.ts
│   │   │   └── types.ts
│   │   ├── email/
│   │   │   ├── index.ts
│   │   │   ├── mock.ts
│   │   │   └── types.ts
│   │   ├── errors.ts
│   │   ├── hash.ts
│   │   ├── knesset/
│   │   │   └── types.ts
│   │   ├── providers.test.ts
│   │   ├── supabase.ts
│   │   ├── visibility.test.ts
│   │   └── visibility.ts
│   ├── middleware/
│   │   ├── auth.test.ts
│   │   ├── auth.ts
│   │   ├── secret.test.ts
│   │   └── secret.ts
│   ├── routes/
│   │   ├── committees.ts
│   │   ├── explanations.ts
│   │   ├── health.ts
│   │   ├── me.ts
│   │   ├── preferences.ts
│   │   ├── probe.test.ts
│   │   ├── probe.ts
│   │   ├── report.ts
│   │   ├── reportDelivery.ts
│   │   ├── sessions.ts
│   │   ├── sync.ts
│   │   ├── talkbacks.ts
│   │   └── topics.ts
│   └── test/
│       └── fakeSupabase.ts
├── shared/
│   ├── index.ts
│   ├── knesset.test.ts
│   ├── knesset.ts
│   ├── participation.test.ts
│   ├── participation.ts
│   └── schemas/
│       ├── committees.ts
│       ├── common.ts
│       ├── explanations.ts
│       ├── preferences.ts
│       ├── report.ts
│       ├── schemas.test.ts
│       ├── sessions.ts
│       ├── talkbacks.ts
│       ├── topics.ts
│       └── votes.ts
├── specs/
│   ├── 00-feasibility.md
│   └── 01-foundation.md
├── supabase/
│   ├── demo-cleanup.sql
│   ├── migrations/
│   │   ├── 20260921120000_events.sql
│   │   ├── 20260921130000_storage.sql
│   │   ├── 20261201110000_remove_events.sql
│   │   ├── 20261201120000_foundation.sql
│   │   └── 20261201130000_grant_service_role.sql
│   ├── seed.sql
│   └── tests/
│       └── participation_checks.sql
├── tsconfig.client.json
├── tsconfig.json
├── tsconfig.node.json
├── tsconfig.server.json
├── vite.config.ts
├── vitest.config.ts
├── worker-configuration.d.ts
└── wrangler.jsonc
```

### מה נסקר ומגבלות

הסקירה התבססה על Git, README, CLAUDE, כלל docs ו־specs הקיימים, תצורת .claude
המנוהלת, קוד client/server/shared, migrations, seed, cleanup, בדיקות, הגדרות
runtime/build וכללי CI. עבור הגדרות סביבה תועדו שמות מתוך הדוגמה והקוד. קובצי
תמונה ולוגו מופיעים במלאי, והתוכן הגרפי שלהם לא נותח. `node_modules`, `dist`,
`.wrangler`, תוכן צד שלישי ותצורות מקומיות/סודות מחוץ להיקף. הגדרות חתימה,
Supabase מרוחק, פרודקשן Cloudflare, נתונים בפועל, OAuth, זמינות OData ו־Actions
פעילים לא נבדקו באופן ישיר. ה־scope היה סקירה סטטית בלבד. לא הותקנו תלויות, לא
שונו סביבה או מסד, ולא הופעלו הבדיקות או האפליקציה.

## Working baseline update — 2026-12-03

The earlier inventory describes the Phase 1 checkout before implementation. The
working branch now adds the following:

- `POST /api/internal/sync?dry_run=true` reads official OData and reports
  normalization and mapping issues, with no Supabase operations. The write path
  uses the existing tables and requires both `SYNC_SECRET` and
  `KNESSET_SYNC_WRITE=true`. The hourly GitHub workflow additionally requires
  `KNESSET_SYNC_ENABLED=true`, `KNESSET_SYNC_URL` and its own `SYNC_SECRET`
  configuration. The write path uses multiple PostgREST requests, so a failed
  run may be partially written and can be retried. The runner reserves a request
  for finalizing its log and limits all outbound requests to 40.
- The public committees, topics, sessions and stored explanation routes read
  from Supabase. Feed filters use Israel calendar dates and support committees
  and topics. The feed includes an active agenda preview. The personal session
  filter still returns 501. Classified sessions and hidden demo sessions use the
  shared visibility rule. The RTL home, committee and session pages show agenda
  data, changes and demo labels. Talkbacks and reports still use their existing
  placeholders where backend handlers are incomplete.
- The local development page at `/dev/status` queries backend health, table
  counts, the latest sync, and public and authenticated routes. Database counts
  include only public sessions and their active items. The Gemini indicator
  checks Worker bindings without spending API quota.
- The Gemini provider uses server-side REST and validated JSON output with
  bounded input/output, a timeout and no automatic retry. Mock remains the
  default. The Worker config selects `gemini-3.1-flash-lite`, which may be
  overridden via `GEMINI_MODEL`. With approval, a secret-protected
  `POST /api/internal/sessions/:id/explanation` can use `AI_PROVIDER=gemini` and
  `EXPLANATION_WRITE=true` to populate `session_explanations`. Its cache hashes
  the provider, model, prompt version and official input. Free-text notes, user
  content and user data are excluded. Public GET only serves saved explanations.
  Topic classification is available in the provider; automatic classification
  and writes to `session_topics` are deferred.

**Locally verified.** The Worker served the five public read APIs with HTTP 200
and the unauthenticated `/api/me` request returned 401. The shared DB showed 8
demo committees, 24 demo sessions, 13 non-cancelled demo sessions from today and
58 active demo agenda items. No real/public data or sync runs were present. The
local Gemini key binding was present and the model configured. The production
build was checked for the key and local secret files. Use `npm run dev` for
local testing with the bindings in `.env`. No calls to Gemini were made because
the project's billing tier could not be verified. The shared database was read
only.

**Official data dry run.** Knesset 26 returned 16 committees, 51 sessions, 9
future sessions including 4 public active ones, and 70 agenda items in 5 OData
requests. There were 15 cancelled sessions and 5 classified sessions, with zero
unmapped sessions. Example: OData gave session 2247410 as public and active,
scheduled for 16 December at 09:00 Israel time. Its normalized start is
`2026-12-16T07:00:00.000Z`. A write run would upsert real rows by official IDs
in `committees`, `sessions`, and `session_items`, mark removed agenda rows
within the fetched scope, and log in `sync_runs`. Live persistence and the
production schedule have not been exercised.

## Live verification — 2026-12-03

On `feat/working-baseline`, the team confirmed that the shared development
Supabase project also serves the deployed site and explicitly authorized one
sync to that project. The local Worker dry run returned 16 committees, 51
sessions and 70 agenda items from Knesset 26 with zero unmapped sessions. Before
writing, the active sync check returned zero rows. Agenda fetching now requests
the OData count and refuses to mark removals when paging is incomplete, the
count is missing or inconsistent, or an item ID is repeated. A regression test
verifies an incomplete agenda stops before content writes.

Run 1 completed successfully at 22:23:40 Israel time, using 15 subrequests. The
single write request invoked the built Worker route in-process with a
request-scoped write binding. Read-only comparison against a fresh OData
snapshot confirmed all 16 committees, 51 sessions and 70 agenda items, with zero
mismatched rows, duplicate IDs, orphaned relations or removed items. Normalized
timestamps matched by UTC instant. The stored snapshot included 9 future
sessions, 6 future active sessions (4 public), 15 cancelled sessions and 5
classified sessions. No tables outside the four sync tables were written.

Local `SHOW_DEMO_DATA=false` hides demos from public reads. The local app
reports 16 committees and 46 public sessions, with 68 agenda items visible under
those sessions. All five read routes returned HTTP 200 with validated response
shapes. Missing and classified details, plus hidden demo details, returned 404.
A public cancelled session returned 200 with the cancellation flag. The combined
committee and date filter returned session 2247410 on 16 December, outside the
default feed. Anonymous `/api/me` returned 401. Developer diagnostics use the
current time to count future public sessions and label the Gemini indicator as a
configuration check.

Google lists Gemini 3.1 Flash-Lite text input and output on the Free Tier, and
the user confirmed the project billing tier. The sole live generation request
used the official public agenda for upcoming session 2247410 and returned
HTTP 503. There was no retry, generated explanation or database write. The app
remains on the Mock provider. Windows browser inspection did not finish because
the automation tool could not verify the active URL. The local frontend entry
points and their backing API responses were checked over HTTP.

## Gemini integration verification ? 2026-12-03

The earlier HTTP 503 was observed directly on the Google generateContent fetch
in Node before the provider converted it into a service error. The original
response body was not retained, so its Google status and message cannot be
recovered from the earlier test. The application write gate can return an
unrelated 503, while generation failures normally map to HTTP 502 and quota
failures to HTTP 429.

Authenticated GET /v1beta/models returned HTTP 200 and 67 models. The catalog
advertised generateContent for the configured stable Gemini 3.1 Flash-Lite
model, and Google's model and pricing references confirm structured output and
Free Tier text input/output. Gemini 3.5 Flash-Lite also appeared in the catalog
and was not invoked. ListModels advertises the method, while structured-output
support and billing tiers are checked against Google documentation.

The provider now keeps upstream HTTP and Google error codes, distinguishes
transport failures, and removes potential secrets from the bounded diagnostic
message. Application logs include only failure categories and codes. The wire
schema omits the JSON Schema dialect marker and unsupported string length
constraints, which remain enforced locally with Zod.

One authorized generateContent call on Gemini 3.1 Flash-Lite succeeded in local
workerd at 22:42:47 Israel time. Input was the reviewed committee name and
single agenda item for public Supabase session 2247410. The Hebrew result passed
the existing sessionExplanationSchema and introduced no details beyond the
official agenda. The result and input hash are retained in the ignored local
.wrangler artifact for a separately approved database save. There were no
retries, synchronization or database writes. The public explanation stays
unavailable until the stored result is approved and saved. The previous failure
is consistent with upstream unavailability; the successful probe does not
establish the exact original cause.

## Authentication infrastructure verification ? 2026-12-03

The shared Supabase Auth settings returned HTTP 200: email/password enabled,
sign-ups allowed, email auto-confirm on, and Google disabled. The project's
public JWKS advertises ES256. One synthetic password login returned HTTP 400
with `invalid_credentials`, and Google's authorize endpoint returned 400 while
its provider was disabled. No test user was created or email sent. A successful
live login, email delivery, session restoration and logout still need a manual
test with a consenting account.

The existing forms now distinguish sign-in and registration, validate fields
before submitting, and show Hebrew feedback. A signup without a session gets a
neutral confirmation notice because Supabase may return that result for existing
accounts. The callback displays an error when a session cannot be established.
Auth state follows the SDK's initial session and later events, and sign-out uses
the current session's scope. The protected page verifies identity through
`GET /api/me`. Personal preferences and participation queries are scoped by user
ID. Development diagnostics read provider settings from Supabase, and display
the separate result of the signed-in or anonymous Backend check.

JWT verification uses the project's issuer and JWKS and requires an
authenticated audience and role, expiration, and a user UUID. Protected
responses are private and uncached. Anonymous and malformed-token calls returned
401 on all three personal routes checked locally. The browser redirected
anonymous `/mine` access to `/signin`, showed the Google button disabled and
rendered the registration form. Isolated JWT tests confirmed that expired and
invalid tokens are rejected and that `/api/me` returns the caller's identity for
each of two signed subjects regardless of a user ID in the URL. The client test
confirmed token forwarding, including a refreshed token and no bearer after
logout.

Foreign keys use `auth.users.id` for ownership. RLS is enabled, and both
preference tables rejected anonymous direct reads. The preference and
participation handlers still return 501 when authenticated, so live two-user
data isolation for those features is pending. The schema, RLS and shared
settings were left as they were.

For manual verification, start logged out, open `/mine`, choose account creation
in `/signin` and use an address you own. The current configuration
auto-confirms. If a project administrator later enables Confirm email, verify
`http://localhost:3000/auth/callback` is allowlisted, and open the email link.
Check that `/mine` identifies the same account after refresh, sign out, check
the protected redirect again, and sign in with the same account. See
[Google sign-in](03-google-sign-in.md) for OAuth client setup and the callback
paths.

## Automatic sync and freshness verification ? 2026-12-07

The project owner confirmed a successful live Google OAuth sign-in, account
verification through the Backend, persistence after refresh, logout, and the
protected-route redirect after logout. The owner also supplied the existing
deployment URL, https://open-knesset.open-knesset.workers.dev. This work did not
change OAuth.

D-24 uses GitHub Actions to schedule the sync. The scheduled and manual entry
points call the same HTTPS Worker route. The cron runs at 06:07 through 23:07
Israel time, hourly. The job is gated to the default branch and to
`KNESSET_SYNC_ENABLED=true`. A shared concurrency group serializes the workflow,
and the Worker checks and confirms ownership in `sync_runs` before writing.
Simultaneous contenders can both back off. A stale run is marked failed after
ten minutes. Cron Triggers run other jobs (`server/scheduled.ts`), not the sync.
GitHub schedule delivery can be delayed or dropped, and private repositories
must check their included runner minutes and billing settings.

The Worker requires `SYNC_SECRET`, a write gate, and its existing Supabase URL
and secret. Each sync counts OData and Supabase requests against a limit of 40
and reserves a slot for the result log. Normal requests have a ten-second
timeout and a 90-second run network deadline; final logging has its own timeout.
OData pagination must match counts, term and session scope, with unique IDs.
Failed or partial reads do not update public data. A write failure can leave
already committed REST operations visible; the next authorized run reconciles by
primary key. There is no cross-table transaction. An unavailable database or an
interrupted Worker can prevent final logging. Record absence never marks a
session cancelled; cancellation and classification come from the source. Past
versus future is derived from starts_at independently of the official status.
The current-term window starts seven Israeli calendar days back. Rows outside it
are retained, and source changes outside the window are not observed by this
job.

The public explanation GET checks the saved hash against the latest public
session and active agenda using the original versioned input representation. The
hash includes the stored provider/model, committee, start time and ordered
agenda. Notes are excluded. A stale or cancelled explanation is omitted without
generating or deleting anything. Refresh and sync make no provider calls. Before
introducing automatic generation, use a separately approved, bounded job that
only considers eligible public sessions with missing or stale hashes. Review
agenda titles for personal information before sending them, cap requests and
tokens against the confirmed free quotas, stop on quota errors, and keep the job
disabled by default. Official titles can themselves include names; excluding
notes and account fields does not sanitize all agenda text.

A local Worker dry run returned HTTP 200 with 16 committees, 49 sessions, 67
agenda items, 3 future sessions (1 public active), 13 cancelled, 5 classified
and zero unmapped records, in five source requests. The local diagnostics
returned the most recent success on 3 December at 22:23:40 Israel time, 51
sessions and 70 agenda items written in that historical run, and confirmed the
local write gate is disabled. The saved Gemini explanation for session 2247410
still returned HTTP 200 after the freshness change. No new shared writes, Gemini
calls, remote workflow runs or deployments were performed.

Public checks against the existing deployed Worker returned HTTP 200 for
`/api/health` with Supabase healthy and HTTP 401 for `/api/dev/status`. These
checks did not exercise the branch's scheduled job.

### Enablement after approval

Before merging into the default branch, confirm `KNESSET_SYNC_ENABLED` and the
remote `KNESSET_SYNC_WRITE` are absent or off. A merge may trigger the existing
Cloudflare Git deployment independently of those gates. Confirm the deployed
Worker has its existing `SUPABASE_URL` and `SUPABASE_SECRET_KEY`. Configure the
same `SYNC_SECRET` as a Worker secret and GitHub Actions secret. Set GitHub's
`KNESSET_SYNC_URL` to `https://open-knesset.open-knesset.workers.dev`. Remote
secret values, cron dashboard settings and Actions variables were not inspected.

After deploying the reviewed code, test a protected dry run while writes are
off. After explicit approval to write, enable `KNESSET_SYNC_WRITE=true` on the
Worker and `KNESSET_SYNC_ENABLED=true` on GitHub. This enables the next
scheduled slot as well as manual dispatch. For a first manual run, enable the
gates between schedule slots, dispatch on the default branch, and compare the
returned run ID with the successful `sync_runs` row. Confirm the next scheduled
run independently by matching its ID and counts, then check the public API and
local diagnostics for freshness. Disable the GitHub variable and Worker write
gate to pause writes.
