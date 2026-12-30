# טוקבק | ייצוב התשתית לפני פריסה

דוח זה מתעד את ההכנה לפריסה. סטטוס הייצור והמסירה העדכני מופיע
ב־[PROJECT_CONTEXT.md](PROJECT_CONTEXT.md).

7 בדצמבר 2026 · `feat/working-baseline`

דוח זה מתעד את תיקוני ה־MVP בעקבות [דוח הביקורת](PRE_RELEASE_REVIEW.md). העדכון
בקוד מקומי. בעלת הפרויקט החילה בהצלחה את שתי המיגרציות על Supabase המשותף ואימתה
שכל שבע המיגרציות מופיעות ב־Local וב־Remote.

בדיקת קטלוג בקריאה בלבד ב־Supabase המשותף אימתה את שתי העמודות, את טבלת
`explanation_attempts` ואת כל ששת ה־RPCs. ל־`service_role` יש הרשאת ביצוע,
ול־`anon` אין. בדיקת החשיפה דרך OpenAPI של PostgREST לא הושלמה עם הגישה הזמינה.

| מסלול                         | הערכה                           | תנאי שחרור                                                                                                                                       |
| ----------------------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| פריסת קריאה בלבד              | READY WITH CONDITIONS           | המיגרציות הוחלו. להמתין ל־CI ירוק ב־PR, לאמת את ה־API ולהריץ smoke לאחר הפריסה. ללא פרסום אטומי מאומת ראשון, דיוני אמת והסברי v1 מוסתרים במכוון. |
| Google ו־Email Authentication | REQUIRES EXTERNAL CONFIGURATION | לאמת פרויקט, מפתחות חתימה, אישור מייל, JWT, callbacks ומעבר חשבונות בשני טאבים. זרימת OAuth נשארה כבעבר.                                         |
| סנכרון אוטומטי כותב           | READY WITH CONDITIONS           | RPCs עברו PostgreSQL אמיתי. נדרש אימות Worker ו־PostgREST, וריצה מבוקרת לפני הפעלת התזמון. אין להפעיל את הכותב הישן במקביל.                      |
| Gemini generation             | BLOCKED                         | נדרש אישור מדיניות, תחולה בקהל היעד, תנאי שימוש, מכסה וחשבון, ובדיקת איכות. הפקה כבויה בקוד ובתצורת הייצור.                                      |

## הממצאים

| ID  | חומרה מקורית | סטטוס                           | תיקון שבוצע                                                                                                | ראיה                                                                         | בדיקות                                                                      | סיכון שנותר                                                                                             | האם חוסם פריסה                   |
| --- | ------------ | ------------------------------- | ---------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- | -------------------------------- |
| S01 | High         | RESOLVED                        | נעילה טרנזקציונית, שעון DB, run ID כבעלות ותפוגה.                                                          | claim, publish ו־fail משתמשים באותה נעילה. publish בודק תוקף גם בסיום.       | PostgreSQL בשני חיבורים ובדיקת lease פג.                                    | נדרש rollout מתואם של ה־RPC והכותב.                                                                     | לפני הפעלת כתיבה                 |
| S02 | High         | RESOLVED                        | upsert של ועדות, דיונים, פריטים וסימון הצלחה בטרנזקציה אחת. כשל נכתב ב־RPC נפרד.                           | `publish_knesset_snapshot`, `fail_knesset_sync`.                             | PostgreSQL, כשל אחרי כתיבות ביניים, rollback ו־upsert חוזר.                 | אם התגובה אבדה אחרי commit, ה־HTTP עשוי להיכשל אף שהמסד מציג הצלחה.                                     | אימות פריסה לפני כתיבה           |
| S03 | High         | RESOLVED                        | שורות שנעלמו או יצאו מהחלון מוסתרות אחרי קריאה כפולה תואמת. סוג, סטטוס או ועדה לא מאומתים אינם ציבוריים.   | `snapshot_public`, מיפוי status ושערי נראות משותפים. הסטטוס הרשמי נשמר.      | PostgreSQL לסיווג מחדש, היעלמות ומעבר כנסת. Vitest לסוג וסטטוס.             | אם המקור לא זמין, צילום המצב האחרון נשאר עם חיווי טריות; אין אפשרות לראות שינוי מקור שטרם הגיע.         | לפני פתיחת קריאה לנתונים מאומתים |
| S04 | High         | RESOLVED                        | API טריות, הודעה בפיד ובדיקת freshness מתוזמנת ונפרדת מהכתיבה.                                             | `/api/freshness`, `FreshnessNotice`, בדיקת :27.                              | fixtures קיץ וחורף, grace וללא פרסום.                                       | outage של GitHub יכול לעכב גם את ההתראה עד שחוזרת מסירה. יש לאמת GitHub notifications.                  | לפני פתיחת התזמון                |
| S05 | Medium       | PARTIALLY RESOLVED              | שתי קריאות תואמות, count ותחום מלאים, תקרות גודל וכמות, ורישום כשל בלי כתיבה חלקית.                        | `collectStableKnesset`, `requestBudget`, RPC.                                | Vitest לדף חסר, שינוי בין קריאות, רשת ותקציב.                               | OData אינו מספק snapshot token. שתי תשובות חסרות אך עקביות הן מגבלת מקור. CPU ו־egress בפועל טרם אומתו. | אימות בקיבולת אמת לפני תזמון     |
| S06 | Medium       | RESOLVED                        | probe, dry run ו־dev status תלויים בבניית פיתוח ו־loopback, ומסלולי OData דורשים סוד אבחון נפרד.           | `localDiagnosticsOnly`, נסיונות ה־API מחזירים 404 בייצור.                    | בדיקות נתיבים ומפת נכסי build.                                              | dry run תפעולי בייצור אינו חלק מה־MVP.                                                                  | שערי production                  |
| A01 | High         | RESOLVED                        | סוד AI נפרד, בדיקת שימוש חוזר בסוד sync, ספק ומודל מפורשים, דמו ומוק חסומים לדיון אמיתי.                   | `generateExplanation` ו־`requireSecret`.                                     | Vitest לסוד שגוי, מצב כבוי והסבר שמור.                                      | סודות נפרדים דורשים הגדרה חיצונית.                                                                      | רק להפעלת AI                     |
| A02 | High         | BLOCKED                         | allowlist אופציונלי של digest, השמטת מיילים, הערות ונתוני משתמש, ותוקף מקור של שעתיים להפקה.               | `EXPLANATION_APPROVED_HASHES`, RPC שמוודא מקור ציבורי בזמן claim ובעת כתיבה. | PostgreSQL לדחיית סיווג או שינוי באמצע.                                     | חלון קצר קיים בין בדיקת ה־DB לבקשה החיצונית. נדרש אישור מדיניות, תנאים וחשבון.                          | כן, ל־AI                         |
| A03 | Medium       | RESOLVED                        | claim יחיד לכל דיון, תקרת ניסיונות מתגלגלת, cooldown של שתי דקות בכשל ושמירה מותנית בקלט.                  | `claim_explanation`, `publish_explanation`, 429/503/504 ללא retry.           | PostgreSQL בשני חיבורים ולמכסה, כשל קלט ו־cache. בדיקות ספק עם fetch מדומה. | איכות והיצמדות לאג׳נדה דורשות בדיקה אנושית. המכסה המקומית אינה תחליף לבקרת חיוב.                        | אישור לפני AI                    |
| A04 | Medium       | RESOLVED                        | hash כולל גרסת הנחיות וקלט, ספק ומודל, revalidation ברקע ובחזרה לטאב, והסתרה אחרי שתי דקות ללא תשובה חדשה. | נתיב GET וה־hooks של הסברים.                                                 | Vitest להסבר שמור ולפסילה אחרי שינויים.                                     | דפדפן שמשהה טאב יכול לעכב טיימרים עד לחזרה.                                                             | לא                               |
| U01 | Medium       | REQUIRES EXTERNAL CONFIGURATION | שגיאת OAuth מסירה query ו־fragment ומציגה הודעה. המסך בוחר יעד פנימי קבוע. תועדו הגדרות מייל, TTL ו־JWKS.  | AuthCallbackPage ומדריך הכניסה.                                              | בדיקות JWT קיימות. בדיקת Google דו־טאב חיה נותרה לסבב שחרור.                | PKCE נדחה לשינוי נפרד עם בדיקות אימות מייל. Access JWT תקף עד תפוגה.                                    | כן, לפתיחת הרשמה                 |
| U02 | Medium       | RESOLVED                        | שיוך בקשה לזהות צפויה, ביטול משותף, ניקוי cache ומוטציות בפרטיות והצגת 401 ב־QueryState.                   | `AuthProvider` מאזין לאירועי Supabase, כולל אירועים בין טאבים.               | Vitest מבטל בקשה ממתינה ודוחה טוקן מחשבון חדש.                              | smoke שני טאבים נחוץ לאימות E2E של הספרייה והדפדפן.                                                     | אימות לפני פתיחת Auth            |
| F01 | Medium       | RESOLVED                        | דמו מצריך opt-in מקומי בלקוח ובשרת, ו־Wrangler מגדיר false לייצור.                                         | build נטול נתיבי דמו, סינון מזהים שליליים.                                   | בדיקות visibility וה־API.                                                   | יש לבדוק bindings בגרסה שמפרסמים.                                                                       | לפני פריסה                       |
| F02 | Medium       | PARTIALLY RESOLVED              | הוועדות קוראות את מספר הכנסת מהפרסום האחרון ודיונים ישנים נעשים בלתי נראים באותו commit.                   | `published_knesset_num`, התעדכנות `snapshot_public`.                         | PostgreSQL למעבר כנסת, Vitest לתחום מקור.                                   | pagination ל־API ציבורי נדחה.                                                                           | לא ל־MVP                         |
| D01 | Medium       | REQUIRES EXTERNAL CONFIGURATION | פורמט תוקן במסמכים ששונו, הוסר whitespace עודף, ונבדק עותק LF של המועמדים ל־Git.                           | בדיקות האיכות להלן.                                                          | Prettier ממוקד ובעותק מבודד.                                                | הגנת main והטריגר של Workers Builds דורשים אימות חיצוני.                                                | כן לפני Merge                    |
| D02 | Medium       | RESOLVED                        | הסוד נשלח רק לכתובת המאושרת המדויקת, עם בדיקת ענף, concurrency והרשאות ריקות.                              | `.github/workflows/knesset-sync.yml`.                                        | סקירת תנאי job ו־curl.                                                      | יש לבחור סוד ייעודי ולהשאיר את הדגל כבוי עד אימות.                                                      | לפני תזמון                       |
| F03 | Low          | DEFERRED                        | cancellation בנתיבים אישיים ובנתיבי דיונים והסברים.                                                        | hooks ו־API client.                                                          | Vitest ל־AbortSignal.                                                       | retry ממוקד ליתר נתיבי ציבור, UX ותוכנית bundle ב־backlog.                                              | לא                               |
| T01 | Medium       | PARTIALLY RESOLVED              | בדיקות SQL לטרנזקציה והרשאות, בדיקה בשני חיבורים ל־sync ו־AI, ובדיקות Node ל־OData ול־Auth.                | `supabase/tests/pre_release_checks.sql`, `sync_concurrency.mjs`.             | PostgreSQL 18.6 מבודד ו־Vitest.                                             | PostgREST/Worker פרוס ו־OAuth בדפדפן טרם נוסו עבור גרסה זו.                                             | אימות לפני הפעלת המסלול הרלוונטי |

## שינויים ארכיטקטוניים ומיגרציות

ה־Worker אוסף ומאמת. PostgreSQL אחראי לנעילה, לפרסום ולסיום. אין תור חדש, שירות
צד שלישי חדש או סביבת staging קבועה. אין שינוי בחוזי תגובות הפיד ובעיצוב. סטטוס
הטריות נפרד מ־health.

- `20261207084103_atomic_knesset_sync.sql` מוסיפה `sessions.snapshot_public`
  ו־`sync_runs.published_knesset_num`. ה־lease מקצה מזהה ריצה בדיד אחרי שניקה
  ריצות שפגו. נעילה קצרה נשמרת רק בזמן פעולת המסד. פרסום מאמת את האסימון, מבצע
  upsert, מסתיר דיון שאינו בטווח הנוכחי, ומסמן הצלחה רק אחרי השלמת כל הכתיבות.
  שינוי סדר יום מחושב מול הפרסום הקודם. ה־hash הישן מאופס בהשוואה הראשונה
  ונשמרים סימוני שינוי קיימים.
- `20261207084200_explanation_claims.sql` מוסיפה טבלת ניסיונות, RLS ואינדקסים
  קטנים, ושלושה RPCs לקריאת המקור, שמירת מקום ופרסום. ניסיון נכשל נספר בתקציב.
  כל RPC מנהלי הוא SECURITY INVOKER עם search_path קבוע ו־EXECUTE ל־service_role
  בלבד.
- שתי המיגרציות תוספתיות. שורות קיימות נשמרות. דיונים אמיתיים מתחילים כלא
  מאומתים ב־Worker החדש עד פרסום תקין. דמו שלילי מקומי ממשיך לעבוד ב־opt-in.
  הסברי v1 נשארים במסד ומוסתרים מה־API החדש בגלל שינוי חוזה הגיבוב. אין להפעיל
  מחדש כותב ישן אחרי הפרסום הראשון.
- פריסת קוד קודם יכולה להתבצע עם הסכמה המורחבת. יש לבחור כגרסת חזרה גרסה שמתאימה
  למדיניות הנראות. חתך לפני הייצוב עלול להחזיר חשיפה של רשומות שבעקבות הפרסום
  החדש אינן מאומתות, ולכן יש להשהות מסלולי קריאה פגועים אם אין גרסה אחורה שמכבדת
  את הדגל.

## מדיניות פרטיות לשימוש ב־Gemini

- אין צורך לבדוק פרטים אישיים לפני שליחה ל־Gemini. שם הוועדה וכותרות סדר היום הם
  מידע רשמי שהכנסת כבר פרסמה, והם נשלחים אוטומטית אחרי כל סנכרון, גם כשמופיעים
  בהם שמות. אין סינון אוטומטי של פרטים אישיים. מיילים, הערות ונתוני משתמשים אינם
  נשלחים.
- `EXPLANATION_APPROVED_HASHES` היא רשימת אישור אופציונלית. כשהיא ריקה, מותר
  להפיק הסבר לכל סדר יום ציבורי. כשהיא מוגדרת, מופק הסבר רק ל־digest שברשימה,
  ושינוי בקלט מחייב digest חדש. אין להזין כותרות או פלט פרטי ללוגים.
- לפני הפעלה בודקים את תנאי השירות ביחס לקהל, לגיל ולאזור, מדיניות עיבוד והכשרה,
  הרשאות החשבון, מסלול החיוב ומכסה. אם המסלול אינו מתאים למיזם, משאירים את ההפקה
  כבויה. מתחילים במכסה 1–3 ב־24 שעות ורק אחרי אישור. לאחר הפקה מבוקרת מאמתים
  ניסוח ניטרלי והתאמה למקור. כדי לעצור מיידית מכבים `EXPLANATION_WRITE`.
- להפקת digest לרשימה האופציונלית, קוראים באמצעות כלי DB מורשה את
  `public.explanation_source(session_id)`. מחשבים SHA-256 ל־UTF-8 של
  `JSON.stringify([8,"gemini",model,prompt,{committee,items,terms,document:null}])`.
  הערך `prompt` הוא `"personal"` או `"previous"`, לפי `EXPLANATION_PROMPT`. השדה
  `committee` הוא `committee_name` בדיוק כפי שה־RPC מחזיר, ובכל פריט שומרים סדר
  מפתחות `name,itemTypeId`. השדה `terms` הוא ההגדרות המאושרות של מונחים שמופיעים
  בסדר היום, כפי שמחזירה `termsIn`. שעת הישיבה כבר לא בחישוב. מכניסים רק את
  הגיבוב לרשימת `EXPLANATION_APPROVED_HASHES`. הרשימה מופרדת בפסיקים.
  [תנאי Gemini API](https://aistudio.google.com/docs/terms)

## בדיקות מבודדות

נבדק PostgreSQL 18.6 אמיתי, על loopback, באמצעות בינארי זמני מחוץ לריפו. במסד
בדיקה חדש הוחלו מיגרציות foundation, grants ושתי המיגרציות החדשות. Supabase Auth
הוחלף ב־fixture של `auth.users` ותפקידי PostgreSQL תואמים. בדיקות ההרשאות, RLS,
rollback, סיווג, היעלמות, מעבר כנסת, כתיבה חוזרת והפקה עסקו בנתונים סינתטיים.
בדיקת שני חיבורים אימתה המתנה לנעילת sync ושמירת מקום אחת לשתי בקשות AI מקבילות.
PostgREST, Auth מרוחק ו־Cloudflare פרוס לא היו חלק מבדיקת המסד.

### הוראות הרצה

1. להפעיל PostgreSQL מקומי חד־פעמי על `127.0.0.1` בפורט נפרד, עם מסד ריק, ללא
   tunnel וללא פרויקט Supabase מקושר. להתקין `psql`. חלופה מקובלת היא Supabase
   CLI מקומי עם Docker, ורק דרך מסד הפיתוח שלו.
2. ב־PostgreSQL נקי ובתפקיד owner להריץ
   `create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;`.
   במסד החדש להריץ
   `create schema auth; create table auth.users (id uuid primary key);`. אין
   להריץ את האתחול הזה בפרויקט Supabase קיים.
3. בעזרת `psql` ו־`-v ON_ERROR_STOP=1`, להחיל לפי הסדר את
   `20261201120000_foundation.sql`, `20261201130000_grant_service_role.sql`,
   `20261207084103_atomic_knesset_sync.sql`
   ו־`20261207084200_explanation_claims.sql` מתוך `supabase/migrations`. בתשתית
   Supabase מקומית שכבר החילה את המיגרציות, עוברים ישר לבדיקות. יש להשתמש ב־Unix
   socket של קונטיינר DB אם חיבור ה־TCP של Docker מזוהה במסד ככתובת גשר.
4. באותו מסד להפעיל
   `psql -v ON_ERROR_STOP=1 -f supabase/tests/pre_release_checks.sql` עם הגדרות
   ההתחברות המקומיות. הבדיקות מנקות את הנתונים באמצעות rollback.
5. להתקין `pg` בתיקייה זמנית עם `npm install --prefix <temp-directory> pg`.
   להגדיר `TALKBACK_TEST_PG` לנתיב המוחלט של `<temp-directory>/node_modules/pg`
   ו־`TALKBACK_TEST_DATABASE_URL` ל־URL מקומי עם פורט מפורש. להריץ
   `node supabase/tests/sync_concurrency.mjs`. התסריט יוצר ומנקה fixtures במסד
   הבדיקה. לכבות את המסד הזמני בסיום.

## הגדרות חיצוניות ופריסה מדורגת

1. GitHub CI פעיל. הצוות יאכוף ידנית PR ואישור job `check` לפני Merge.
   `KNESSET_SYNC_URL` מוגדר, `KNESSET_SYNC_ENABLED=false` וסוד הסנכרון קיים
   ב־GitHub וב־Cloudflare. התאמת הערכים טרם אומתה.
2. Cloudflare מחובר ל־`main` עם `npm run deploy` וללא Cron Triggers. משתני
   Supabase לבנייה ול־Runtime הוגדרו. להשאיר `VITE_SHOW_DEMOS=false`,
   `SHOW_DEMO_DATA=false` ו־`KNESSET_SYNC_WRITE=false`. `EXPLANATION_WRITE=true`
   מוגדר ב־`wrangler.jsonc`. יש לאמת דגלים בכל פריסה. ה־build משמר ברירות מחדל
   סגורות ויכול לאפס override שהוגדר ידנית. אין צורך ב־DIAGNOSTICS_SECRET
   בייצור.
3. שתי המיגרציות הוחלו ב־Supabase המשותף. לתעד על ה־PR תווית `db-migration` ואת
   השלמת ההחלה. לאמת את ה־RPCs דרך PostgREST, ואז לפרוס לקריאה בלבד. לבדוק
   health, טריות, deep links, דמו, auth ונתיבי אבחון. היעדר דיוני אמת לפני
   הפרסום הראשון צפוי.
4. להגדיר סוד sync זהה אצל GitHub וה־Worker. באישור נפרד לבצע פרסום אחד מבוקר
   כשהתזמון כבוי. להשוות counts, נראות, כנסת נוכחית, זמני ריצה ולוג sync, ואז
   להפעיל את GitHub. לבדוק את הרצת :07 הראשונה ואת בדיקת :27. דגל
   `SYNC_STALE_SLOTS` מאפשר לכוון את סף ההתראה.
5. לפתוח AI בנפרד ורק אם אושר. להגדיר במפורש `AI_PROVIDER=gemini`,
   `GEMINI_MODEL`, `GEMINI_API_KEY`, `EXPLANATION_SECRET` נפרד, רשימת digest
   אופציונלית ומכסה נמוכה. לעקוב אחרי 429, משך תגובה ומכסת החשבון.

## Rollback

לכבות תחילה GitHub sync, כתיבת Worker והפקת AI. לבדוק אם ריצה פעילה; כיבוי
התזמון אינו מבטל טרנזקציה שכבר הושלמה. להחזיר גרסת Worker מתועדת ששומרת על
מדיניות נראות ולוודא שאוטומציית הפריסה אינה דורסת אותה. ניתן להשאיר את שתי
המיגרציות במקום. החזרת קוד אינה משחזרת נתונים או מבטלת תעבורה שכבר נשלחה
ל־Gemini. תיקוני מסד דורשים בדיקה ואישור נפרדים.

## תוצאות בדיקות איכות

| בדיקה                                | תוצאה                                                                                                                                                     |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run typecheck` ו־`npm run lint` | עברו                                                                                                                                                      |
| `npm test`                           | 168 בדיקות עברו ב־14 קבצים. נתיבי DB ב־Vitest משתמשים ב־Fake; OData, JWKS ו־Gemini נבדקו ב־fixtures ובקריאות רשת מדומות.                                  |
| `npm run build`                      | עבר. הבנייה אינה כוללת נכסי דפי דמו ואבחון. קיימת אזהרת chunk ראשי של כ־620 KB ללא דחיסה.                                                                 |
| Prettier ממוקד                       | עבר בקבצים שטופלו.                                                                                                                                        |
| Prettier בעותק LF מבודד              | עבר עבור הקבצים שבמעקב ומועמדים ל־Git. תוצאת Windows מהביקורת כללה סיומות CRLF בעותק העבודה וגם חריגה אמיתית במסמך PROJECT_CONTEXT. לא בוצע format רוחבי. |
| `git diff main --check`              | עבר                                                                                                                                                       |
| PostgreSQL 18.6 מקומי                | המיגרציות, תפקידי DB, RLS, rollback ושתי בדיקות המקביליות עברו. השרת הזמני כובה.                                                                          |
| HTTP מול production preview מקומי    | 404 ל־dev status, probe ו־dry run. 503 לנתיבי הכתיבה ללא הגדרות סוד. 401 ל־/api/me ללא JWT.                                                               |
| סריקת סודות                          | לא נמצאו התאמות לתבניות מפתחות נפוצות או קובצי dotenv ב־dist. הסריקה מציגה שמות בלבד. תוצר Wrangler שומר את שלושת דגלי ההגנה בערך false.                  |

מגבלת 40 הקריאות, שמירת קריאה לסיום, גודל עמוד וכמות שורות כוסו עם fixtures.
מגבלות CPU של Workers Free בייצור, latency של PostgREST והתנהגות מול נפח OData
אמיתי דורשים מדידה לפני תזמון. תיעוד Cloudflare מציין 10ms CPU ו־50 בקשות משנה
לבקשה ב־Free. לא בוצעו רשת חיה ל־OData או Gemini, מיגרציה או כתיבה למסד משותף,
תזמון, deploy או פעולות Git לכתיבה. `gh` לא מותקן מקומית, ולכן מצב PRs מקבילים
המסומנים db-migration והגנות הענף נותרו לא מאומתים.
[מגבלות Cloudflare Workers](https://developers.cloudflare.com/workers/platform/limits/)

## Backlog

Pagination ציבורי מלא, טיפול retry מפורט ליתר הנתיבים, בדיקת מעבר ל־PKCE ו־CSP,
אופטימיזציית bundle, והתראות מעבר למנגנון GitHub הקיים. השתתפות, המלצות אישיות,
הצבעות ודוחות נשארים מחוץ לסבב זה.

## קבצים שטופלו בסבב הייצוב

```text
.env.example
.github/workflows/knesset-sync.yml
.gitignore
CLAUDE.md
client/App.tsx
client/components/QueryState/QueryState.tsx
client/features/explanations/ExplanationPanel.tsx
client/features/explanations/hooks.ts
client/features/preferences/hooks.ts
client/features/sessions/FreshnessNotice.tsx
client/features/sessions/hooks.ts
client/features/talkbacks/hooks.ts
client/lib/api.test.ts
client/lib/api.ts
client/lib/auth.tsx
client/lib/config.ts
client/pages/auth/AuthCallbackPage.tsx
client/pages/feed/FeedPage.tsx
client/pages/mine/MinePage.tsx
docs/03-google-sign-in.md
docs/04-deploy.md
docs/ARCHITECTURE.md
docs/PRE_RELEASE_REMEDIATION.md
docs/PROJECT_CONTEXT.md
server/env.ts
server/index.test.ts
server/index.ts
server/lib/ai/gemini.ts
server/lib/ai/index.ts
server/lib/knesset/freshness.test.ts
server/lib/knesset/freshness.ts
server/lib/knesset/run.test.ts
server/lib/knesset/run.ts
server/lib/knesset/source.ts
server/lib/knesset/types.ts
server/lib/knesset/writer.test.ts
server/lib/knesset/writer.ts
server/lib/providers.test.ts
server/lib/visibility.test.ts
server/lib/visibility.ts
server/middleware/localDiagnostics.ts
server/middleware/secret.ts
server/routes/committees.ts
server/routes/devStatus.ts
server/routes/explanations.ts
server/routes/freshness.ts
server/routes/health.ts
server/routes/probe.test.ts
server/routes/probe.ts
server/routes/sync.ts
server/test/fakeSupabase.ts
specs/01-foundation.md
supabase/migrations/20261207084103_atomic_knesset_sync.sql
supabase/migrations/20261207084200_explanation_claims.sql
supabase/tests/pre_release_checks.sql
supabase/tests/sync_concurrency.mjs
wrangler.jsonc
```

## פלט Git בסיום

```text
## feat/working-baseline
 M .env.example
 M .gitignore
 M CLAUDE.md
 M client/App.tsx
 M client/components/QueryState/QueryState.tsx
 M client/features/explanations/ExplanationPanel.tsx
 M client/features/explanations/hooks.ts
 M client/features/preferences/hooks.ts
 M client/features/sessions/SessionHeader.tsx
 M client/features/sessions/hooks.ts
 M client/features/talkbacks/hooks.ts
 M client/lib/api.ts
 M client/lib/auth.tsx
 M client/lib/config.ts
 M client/pages/Layout.tsx
 M client/pages/auth/AuthCallbackPage.tsx
 M client/pages/committees/CommitteeDetailPage.tsx
 M client/pages/committees/CommitteesPage.tsx
 M client/pages/feed/FeedPage.module.css
 M client/pages/feed/FeedPage.tsx
 M client/pages/mine/MinePage.tsx
 M client/pages/signin/SignInPage.tsx
 M docs/03-google-sign-in.md
 M docs/04-deploy.md
 M docs/ARCHITECTURE.md
 M server/env.ts
 M server/index.test.ts
 M server/index.ts
 M server/lib/ai/index.ts
 M server/lib/hash.ts
 M server/lib/knesset/types.ts
 M server/lib/providers.test.ts
 M server/lib/supabase.ts
 M server/lib/visibility.test.ts
 M server/lib/visibility.ts
 M server/middleware/auth.test.ts
 M server/middleware/auth.ts
 M server/middleware/secret.ts
 M server/routes/committees.ts
 M server/routes/explanations.ts
 M server/routes/health.ts
 M server/routes/probe.test.ts
 M server/routes/probe.ts
 M server/routes/sessions.ts
 M server/routes/sync.ts
 M server/routes/topics.ts
 M server/test/fakeSupabase.ts
 M shared/schemas/sessions.ts
 M specs/01-foundation.md
 M vite.config.ts
 M wrangler.jsonc
?? .github/workflows/knesset-sync.yml
?? client/features/sessions/FreshnessNotice.tsx
?? client/lib/api.test.ts
?? client/lib/authSettings.ts
?? client/pages/DevStatusPage.tsx
?? docs/PRE_RELEASE_REMEDIATION.md
?? docs/PRE_RELEASE_REVIEW.md
?? docs/PROJECT_CONTEXT.md
?? server/lib/ai/gemini.test.ts
?? server/lib/ai/gemini.ts
?? server/lib/knesset/freshness.test.ts
?? server/lib/knesset/freshness.ts
?? server/lib/knesset/run.test.ts
?? server/lib/knesset/run.ts
?? server/lib/knesset/source.ts
?? server/lib/knesset/writer.test.ts
?? server/lib/knesset/writer.ts
?? server/middleware/localDiagnostics.ts
?? server/routes/devStatus.ts
?? server/routes/freshness.ts
?? supabase/migrations/20261207084103_atomic_knesset_sync.sql
?? supabase/migrations/20261207084200_explanation_claims.sql
?? supabase/tests/pre_release_checks.sql
?? supabase/tests/sync_concurrency.mjs
```
