-- Demo data for Talkback (טוקבק). specs/01-foundation.md §2.7, D-21.
--
-- SAFE ON THE SHARED / PRODUCTION PROJECT:
--   * Every committee, session and agenda item uses a NEGATIVE id. Real
--     Knesset ids are always positive, so the sync can never collide with or
--     overwrite these rows.
--   * Idempotent: run it as often as you like (on conflict ... do update).
--   * SHOW_DEMO_DATA="false" hides it from the public; supabase/demo-cleanup.sql
--     deletes it.
--   * Topics are NOT inserted here: the foundation migration owns them (D-17).
--
-- All times are relative to now(), in Israel time, so it always looks current.
--
-- Participation (talkbacks and votes) uses the first users in auth.users.
-- Sign up once (better: two or more accounts) before running it; with no
-- users that part does nothing.
--
-- Run it in the Supabase SQL editor, or: npx supabase db execute -f supabase/seed.sql

begin;

-- ===========================================================================
-- Committees (Knesset 26)
-- ===========================================================================
insert into public.committees
  (id, knesset_num, name, type_id, type_desc, category_desc, parent_committee_id, start_date)
values
  (-1, 26, 'ועדת הכספים',                          70, 'ועדה ראשית', 'כספים',  null, now() - interval '20 days'),
  (-2, 26, 'ועדת החינוך, התרבות והספורט',          70, 'ועדה ראשית', 'חינוך',  null, now() - interval '20 days'),
  (-3, 26, 'ועדת העבודה והרווחה',                  70, 'ועדה ראשית', 'רווחה',  null, now() - interval '20 days'),
  (-4, 26, 'ועדת הבריאות',                         70, 'ועדה ראשית', 'בריאות', null, now() - interval '20 days'),
  (-5, 26, 'ועדת החוקה, חוק ומשפט',                70, 'ועדה ראשית', 'משפט',   null, now() - interval '20 days'),
  (-6, 26, 'ועדת הכלכלה',                          70, 'ועדה ראשית', 'כלכלה',  null, now() - interval '20 days'),
  (-7, 26, 'ועדת המשנה לתחבורה ציבורית',           72, 'ועדת משנה',  'תחבורה', -6,   now() - interval '15 days'),
  (-8, 26, 'הוועדה המשותפת לתקציב הביטחון',         73, 'ועדה משותפת', 'ביטחון', null, now() - interval '15 days')
on conflict (id) do update set
  knesset_num = excluded.knesset_num,
  name = excluded.name,
  type_id = excluded.type_id,
  type_desc = excluded.type_desc,
  category_desc = excluded.category_desc,
  parent_committee_id = excluded.parent_committee_id,
  start_date = excluded.start_date,
  synced_at = now();


-- ===========================================================================
-- Sessions: -7 to +10 days around today (Israel time)
--   cancelled:            -104, -109
--   classified (hidden):  -111
--   updated {starts_at}:  -107
--   updated {agenda}:     -108 (with a removed item)
--   empty agenda:         -112
--   long multi-line note: -113
--   past, frozen Top 5:   -101 (tie cases)
--   open, with talkbacks: -110
-- ===========================================================================
with s (id, committee_id, day, hhmm, status, classified, location, note, change_state, changed_fields) as (
  values
    (-101, -1, -3, '10:00', 192, false, 'חדר ועדת הכספים, קומה 2', null, 'none', '{}'::text[]),
    (-102, -2, -5, '11:00', 192, false, 'חדר 3750, אגף הוועדות', null, 'none', '{}'),
    (-103, -3, -7, '09:30', 192, false, 'חדר 2740, אגף הוועדות', null, 'none', '{}'),
    (-104, -4, -2, '13:00', 193, false, 'חדר 3710, אגף הוועדות', null, 'none', '{}'),
    (-105, -5, -1, '10:00', 192, false, 'אולם ועדת החוקה, קומה 2', null, 'none', '{}'),
    (-106, -6, -1, '14:00', 192, false, 'חדר 3720, אגף הוועדות', null, 'none', '{}'),
    (-107, -1,  1, '11:30', 192, false, 'חדר ועדת הכספים, קומה 2', null, 'updated', '{starts_at}'),
    (-108, -2,  1, '12:00', 192, false, 'חדר 3750, אגף הוועדות', null, 'updated', '{agenda}'),
    (-109, -3,  2, '09:00', 193, false, 'חדר 2740, אגף הוועדות', 'הישיבה בוטלה עקב שינוי בלוח הזמנים של המליאה', 'none', '{}'),
    (-110, -4,  2, '11:30', 192, false, 'חדר 3710, אגף הוועדות', null, 'none', '{}'),
    (-111, -5,  3, '10:00', 192, true,  'חדר 4720', 'ישיבה חסויה', 'none', '{}'),
    (-112, -6,  3, '13:00', 192, false, 'חדר 3720, אגף הוועדות', null, 'none', '{}'),
    (-113, -7,  4, '09:00', 192, false, 'חדר 1500, אגף הוועדות',
       E'הישיבה תימשך עד השעה 12:00\nותתחדש לאחר סיום ישיבת המליאה.\nהציבור מוזמן לצפות בשידור החי באתר הכנסת.\nמשתתפים: נציגי משרד התחבורה, הרשות הארצית לתחבורה ציבורית וארגוני נוסעים.',
       'none', '{}'),
    (-114, -8,  4, '11:00', 192, false, 'חדר הוועדה המשותפת, קומה 3', null, 'none', '{}'),
    (-115, -1,  5, '10:00', 192, false, 'חדר ועדת הכספים, קומה 2', null, 'none', '{}'),
    (-116, -2,  6, '12:00', 192, false, 'חדר 3750, אגף הוועדות', null, 'none', '{}'),
    (-117, -3,  7, '09:30', 192, false, 'חדר 2740, אגף הוועדות', null, 'none', '{}'),
    (-118, -4,  7, '14:00', 192, false, 'חדר 3710, אגף הוועדות', null, 'none', '{}'),
    (-119, -5,  8, '10:00', 192, false, 'אולם ועדת החוקה, קומה 2', null, 'none', '{}'),
    (-120, -6,  8, '11:00', 192, false, 'חדר 3720, אגף הוועדות', null, 'none', '{}'),
    (-121, -7,  9, '10:00', 192, false, 'חדר 1500, אגף הוועדות', null, 'none', '{}'),
    (-122, -1, 10, '09:00', 192, false, 'חדר ועדת הכספים, קומה 2', null, 'none', '{}'),
    (-123, -2, -6, '10:00', 192, false, 'חדר 3750, אגף הוועדות', null, 'none', '{}'),
    (-124, -3, -4, '12:00', 192, false, 'חדר 2740, אגף הוועדות', null, 'none', '{}'),
    (-125, -6,  5, '13:00', 192, false, 'חדר 3720, אגף הוועדות', null, 'none', '{}')
),
timed as (
  select s.*,
    ((date_trunc('day', now() at time zone 'Asia/Jerusalem')
        + make_interval(days => s.day) + s.hhmm::time)
      at time zone 'Asia/Jerusalem') as starts_at
  from s
)
insert into public.sessions
  (id, committee_id, knesset_num, number, starts_at, finished_at, location, note,
   knesset_status_id, is_classified, change_state, changed_fields, changed_at,
   content_hash)
select
  id, committee_id, 26,
  case when day < 0 and status = 192 then abs(id) - 100 else null end,
  starts_at,
  case when day < 0 and status = 192 then starts_at + interval '2 hours' else null end,
  location, note, status, classified, change_state, changed_fields,
  case when change_state = 'updated' then now() - interval '1 day' else null end,
  'seed'
from timed
on conflict (id) do update set
  committee_id = excluded.committee_id,
  knesset_num = excluded.knesset_num,
  number = excluded.number,
  starts_at = excluded.starts_at,
  finished_at = excluded.finished_at,
  location = excluded.location,
  note = excluded.note,
  knesset_status_id = excluded.knesset_status_id,
  is_classified = excluded.is_classified,
  change_state = excluded.change_state,
  changed_fields = excluded.changed_fields,
  changed_at = excluded.changed_at,
  content_hash = excluded.content_hash,
  synced_at = now();


-- ===========================================================================
-- Agenda items (60). Types: 2 bill, 11 committee topic, 6000 action by law.
-- ===========================================================================
insert into public.session_items
  (id, session_id, item_id, ordinal, name, item_type_id, item_status_id, removed_at)
values
  (-1001, -101, -50001, 1, 'הצעת חוק ההסדרים במשק המדינה (תיקוני חקיקה), התשפ"ז-2026', 2, 108, null),
  (-1002, -101, -50002, 2, 'העברות תקציביות - פנייה מס'' 12', 6000, null, null),
  (-1003, -102, -50003, 1, 'היערכות מערכת החינוך לחורף', 11, null, null),
  (-1004, -102, -50004, 2, 'הצעת חוק חינוך חובה (תיקון - הארכת יום הלימודים), התשפ"ז-2026', 2, 108, null),
  (-1005, -103, -50005, 1, 'מיצוי זכויות קשישים בביטוח הלאומי', 11, null, null),
  (-1006, -103, -50006, 2, 'צו הרחבה לעובדי ניקיון', 6000, null, null),
  (-1007, -103, -50007, 3, 'הצעת חוק שכר מינימום (תיקון), התשפ"ז-2026', 2, 109, null),
  (-1008, -104, -50008, 1, 'קיצור התורים לניתוחים בבתי החולים', 11, null, null),
  (-1009, -104, -50009, 2, 'הצעת חוק ביטוח בריאות ממלכתי (תיקון - סל התרופות), התשפ"ז-2026', 2, 108, null),
  (-1010, -105, -50010, 1, 'הצעת חוק-יסוד: השפיטה (תיקון)', 2, 106, null),
  (-1011, -105, -50011, 2, 'הצעת חוק סדר הדין הפלילי (תיקון - חקירת חשודים), התשפ"ז-2026', 2, 113, null),
  (-1056, -105, -50056, 3, 'הליכי מינוי שופטים', 11, null, null),
  (-1012, -106, -50012, 1, 'יוקר המחיה ומחירי המזון', 11, null, null),
  (-1013, -106, -50013, 2, 'תקנות הגנת הצרכן (סימון מחירים)', 6000, null, null),
  (-1014, -107, -50014, 1, 'הצעת חוק מס הכנסה (תיקון - נקודות זיכוי להורים), התשפ"ז-2026', 2, 108, null),
  (-1015, -107, -50015, 2, 'דוח בנק ישראל על היציבות הפיננסית', 11, null, null),
  (-1016, -108, -50016, 1, 'אלימות בבתי הספר', 11, null, null),
  (-1017, -108, -50017, 2, 'תוכנית לאומית לבינה מלאכותית בחינוך', 11, null, null),
  (-1018, -108, -50018, 3, 'הצעת חוק הזנה בבתי הספר (תיקון), התשפ"ז-2026', 2, 108, now() - interval '1 day'),
  (-1019, -109, -50019, 1, 'תעסוקת אנשים עם מוגבלות', 11, null, null),
  (-1020, -109, -50020, 2, 'הצעת חוק הגנה על עובדים בשעת חירום (תיקון), התשפ"ז-2026', 2, 113, null),
  (-1021, -110, -50021, 1, 'המחסור ברופאים בפריפריה', 11, null, null),
  (-1022, -110, -50022, 2, 'בריאות הנפש: זמני ההמתנה לטיפול', 11, null, null),
  (-1023, -110, -50023, 3, 'צו פיקוח על מחירי תרופות', 6000, null, null),
  (-1024, -111, -50024, 1, 'דיון חסוי', 11, null, null),
  (-1025, -113, -50025, 1, 'תדירות קווי האוטובוס בשכונות הצפון', 11, null, null),
  (-1026, -113, -50026, 2, 'הצעת חוק תחבורה ציבורית בסופי שבוע (תיקון), התשפ"ז-2026', 2, 106, null),
  (-1027, -113, -50027, 3, 'הנגשת תחנות לאנשים עם מוגבלות', 11, null, null),
  (-1028, -114, -50028, 1, 'תקציב הביטחון לשנת 2027', 11, null, null),
  (-1029, -114, -50029, 2, 'העברה תקציבית לתגמול משרתי המילואים', 6000, null, null),
  (-1057, -114, -50057, 3, 'מיגון ומוכנות לסייבר', 11, null, null),
  (-1030, -115, -50030, 1, 'הצעת חוק התכנון והבנייה (תיקון - דיור בר השגה), התשפ"ז-2026', 2, 108, null),
  (-1031, -115, -50031, 2, 'שכר הדירה ומחירי הדיור', 11, null, null),
  (-1058, -115, -50058, 3, 'הלוואות בערבות המדינה לעסקים קטנים', 11, null, null),
  (-1032, -116, -50032, 1, 'השכלה גבוהה בפריפריה', 11, null, null),
  (-1033, -116, -50033, 2, 'הצעת חוק הספורט (תיקון - ספורט נשים), התשפ"ז-2026', 2, 108, null),
  (-1034, -117, -50034, 1, 'פיקוח על מעונות היום', 11, null, null),
  (-1035, -117, -50035, 2, 'עדכון קצבאות הנכות', 6000, null, null),
  (-1036, -118, -50036, 1, 'היערכות בתי החולים לחורף', 11, null, null),
  (-1037, -118, -50037, 2, 'הצעת חוק זכויות החולה (תיקון), התשפ"ז-2026', 2, 108, null),
  (-1059, -118, -50059, 3, 'רפואה דחופה בגליל', 11, null, null),
  (-1038, -119, -50038, 1, 'הצעת חוק הגנת הפרטיות (תיקון - מאגרי מידע), התשפ"ז-2026', 2, 113, null),
  (-1039, -119, -50039, 2, 'יישום חוק חופש המידע', 11, null, null),
  (-1040, -119, -50040, 3, 'תקנות בתי המשפט (סדרי דין)', 6000, null, null),
  (-1041, -120, -50041, 1, 'התחרות בשוק התקשורת', 11, null, null),
  (-1042, -120, -50042, 2, 'הצעת חוק משק החשמל (תיקון - אנרגיה מתחדשת), התשפ"ז-2026', 2, 108, null),
  (-1043, -120, -50043, 3, 'זיהום האוויר במפרץ חיפה', 11, null, null),
  (-1044, -121, -50044, 1, 'לוחות הזמנים של הרכבת הקלה', 11, null, null),
  (-1045, -121, -50045, 2, 'תקנות התעבורה (נהג חדש)', 6000, null, null),
  (-1046, -122, -50046, 1, 'תקציבי הרשויות המקומיות', 11, null, null),
  (-1047, -122, -50047, 2, 'הצעת חוק מיסוי מקרקעין (תיקון), התשפ"ז-2026', 2, 108, null),
  (-1060, -122, -50060, 3, 'החוב הממשלתי והגירעון', 11, null, null),
  (-1048, -123, -50048, 1, 'תוצאות מבחני המיצ"ב', 11, null, null),
  (-1049, -123, -50049, 2, 'הצעת חוק הפיקוח על בתי ספר (תיקון), התשפ"ז-2026', 2, 109, null),
  (-1050, -124, -50050, 1, 'פיטורי עובדים בתעשייה', 11, null, null),
  (-1051, -124, -50051, 2, 'צו הרחבה בענף הבנייה', 6000, null, null),
  (-1052, -125, -50052, 1, 'הטבות מס לחברות הזנק וחדשנות', 11, null, null),
  (-1053, -125, -50053, 2, 'הצעת חוק הגנת הצרכן (תיקון - ביטול עסקה), התשפ"ז-2026', 2, 108, null),
  (-1054, -125, -50054, 3, 'יבוא מזון והורדת מחירים', 11, null, null),
  (-1055, -107, -50055, 3, 'הנחות בארנונה למשפחות', 11, null, null)
on conflict (id) do update set
  session_id = excluded.session_id,
  item_id = excluded.item_id,
  ordinal = excluded.ordinal,
  name = excluded.name,
  item_type_id = excluded.item_type_id,
  item_status_id = excluded.item_status_id,
  removed_at = excluded.removed_at,
  synced_at = now();


-- ===========================================================================
-- Topics per session (from the migration's curated list, D-17)
-- ===========================================================================
insert into public.session_topics (session_id, topic_id, source, confidence)
values
  (-101, 'economy', 'ai', 0.9),
  (-102, 'education', 'ai', 0.9),
  (-103, 'welfare', 'ai', 0.85),
  (-104, 'health', 'ai', 0.9),
  (-105, 'justice', 'ai', 0.95),
  (-106, 'economy', 'ai', 0.8),
  (-107, 'economy', 'ai', 0.9),
  (-107, 'local-gov', 'ai', 0.5),
  (-108, 'education', 'ai', 0.9),
  (-108, 'science-tech', 'manual', null),
  (-109, 'welfare', 'ai', 0.85),
  (-110, 'health', 'ai', 0.95),
  (-113, 'transport', 'ai', 0.95),
  (-114, 'security', 'ai', 0.9),
  (-114, 'economy', 'ai', 0.6),
  (-115, 'housing', 'ai', 0.9),
  (-115, 'economy', 'ai', 0.6),
  (-116, 'education', 'ai', 0.8),
  (-116, 'culture-sport', 'ai', 0.8),
  (-117, 'welfare', 'ai', 0.85),
  (-118, 'health', 'ai', 0.9),
  (-119, 'justice', 'ai', 0.9),
  (-120, 'environment', 'ai', 0.8),
  (-120, 'economy', 'ai', 0.6),
  (-121, 'transport', 'ai', 0.9),
  (-122, 'economy', 'ai', 0.85),
  (-122, 'local-gov', 'ai', 0.7),
  (-123, 'education', 'ai', 0.9),
  (-124, 'welfare', 'ai', 0.8),
  (-125, 'science-tech', 'ai', 0.8),
  (-125, 'economy', 'ai', 0.7)
on conflict (session_id, topic_id) do update set
  source = excluded.source,
  confidence = excluded.confidence;


-- ===========================================================================
-- Mock explanations for about half the sessions
-- ===========================================================================
insert into public.session_explanations (session_id, summary_he, provider, model, input_hash)
values
  (-101, 'ועדת הכספים דנה בחוק ההסדרים: חבילת שינויי חקיקה שמלווה את תקציב המדינה. בנוסף יאושרו העברות בין סעיפי תקציב.', 'mock', 'mock-1', 'seed'),
  (-102, 'ועדת החינוך בודקת אם בתי הספר מוכנים לחורף, ודנה בהצעה להאריך את יום הלימודים.', 'mock', 'mock-1', 'seed'),
  (-105, 'ועדת החוקה דנה בשינוי בחוק-יסוד השפיטה ובכללים חדשים לחקירת חשודים במשטרה.', 'mock', 'mock-1', 'seed'),
  (-107, 'ועדת הכספים דנה בהגדלת נקודות הזיכוי במס להורים, ושומעת את בנק ישראל על מצב הכלכלה.', 'mock', 'mock-1', 'seed'),
  (-108, 'ועדת החינוך דנה באלימות בבתי הספר ובתוכנית ללימודי בינה מלאכותית. חוק ההזנה הוסר מסדר היום.', 'mock', 'mock-1', 'seed'),
  (-110, 'ועדת הבריאות דנה במחסור ברופאים מחוץ למרכז, בזמני ההמתנה לטיפול נפשי ובפיקוח על מחירי תרופות.', 'mock', 'mock-1', 'seed'),
  (-113, 'ועדת המשנה לתחבורה ציבורית בודקת כמה אוטובוסים מגיעים לשכונות הצפון, ודנה בהנגשת תחנות.', 'mock', 'mock-1', 'seed'),
  (-115, 'ועדת הכספים דנה בהצעה לעודד דיור בר השגה ובמחירי שכר הדירה.', 'mock', 'mock-1', 'seed'),
  (-116, 'ועדת החינוך דנה בהשכלה גבוהה מחוץ למרכז ובקידום ספורט נשים.', 'mock', 'mock-1', 'seed'),
  (-119, 'ועדת החוקה דנה בהגנה על מידע אישי במאגרי מידע ובאופן שבו משרדי הממשלה עונים לבקשות חופש מידע.', 'mock', 'mock-1', 'seed'),
  (-120, 'ועדת הכלכלה דנה בתחרות בשוק התקשורת, באנרגיה מתחדשת ובזיהום האוויר במפרץ חיפה.', 'mock', 'mock-1', 'seed'),
  (-125, 'ועדת הכלכלה דנה בהטבות מס לחברות הזנק, בזכות לבטל עסקה ובהורדת מחירי מזון מיובא.', 'mock', 'mock-1', 'seed')
on conflict (session_id) do update set
  summary_he = excluded.summary_he,
  provider = excluded.provider,
  model = excluded.model,
  input_hash = excluded.input_hash,
  generated_at = now();


-- ===========================================================================
-- Talkbacks and votes
--
-- The participation-window triggers (D-16) reject talkbacks and votes on
-- sessions that have started, but the demo needs past sessions with a frozen
-- Top 5. Hosted Supabase's `postgres` role is not a superuser, so
-- `session_replication_role = replica` is rejected. Instead we disable ONLY
-- our own participation triggers, BY NAME, inside this transaction. FK and
-- check constraints, and the vote-count trigger, stay active throughout.
--
-- The data still follows the rules the triggers would enforce: no
-- self-votes, at most 3 talkbacks per user per session, 10-1000 characters.
-- ===========================================================================
alter table public.talkbacks disable trigger talkbacks_before_insert;
alter table public.talkback_votes disable trigger talkback_votes_before_write;

do $$
declare
  users uuid[];
begin
  -- Authors are the first two users; voters are the first five.
  select array_agg(id order by created_at, id) into users
    from (select id, created_at from auth.users order by created_at, id limit 5) u;

  if users is null then
    raise notice 'seed: no users in auth.users, skipping talkbacks and votes';
    return;
  end if;

  -- (id, session, author slot, minutes before session start, body)
  -- Author slot 1 = users[1], slot 2 = users[2]. Rows whose author doesn't
  -- exist are skipped.
  with t (id, session_id, author_slot, minutes_before, body) as (
    values
      -- -101 (past, frozen): Top 5 tie cases (D-15)
      ('d0000000-0000-4000-8000-000000000101'::uuid, -101, 1, 2000, 'חוק ההסדרים צריך להתפצל: אי אפשר להצביע על עשרות רפורמות בבת אחת בלי דיון אמיתי.'),
      ('d0000000-0000-4000-8000-000000000102'::uuid, -101, 2, 1900, 'מבקשת שהוועדה תפרסם מראש את כל סעיפי החוק ותאפשר לציבור להגיב לפחות שבוע לפני ההצבעה.'),
      ('d0000000-0000-4000-8000-000000000103'::uuid, -101, 1, 2500, 'כל העברה תקציבית צריכה לכלול הסבר פשוט: מאיפה הכסף נלקח ולאן הוא הולך.'),
      ('d0000000-0000-4000-8000-000000000104'::uuid, -101, 2, 1800, 'צריך לבטל לגמרי את חוק ההסדרים. ככה לא מחוקקים.'),
      ('d0000000-0000-4000-8000-000000000105'::uuid, -101, 2, 1700, 'חשוב לבדוק איך הקיצוצים ישפיעו על הפריפריה לפני שמאשרים אותם.'),
      ('d0000000-0000-4000-8000-000000000106'::uuid, -101, 1, 1600, 'שאלה: האם יש סעיף שמשנה את מס הרכישה על דירה ראשונה?'),
      -- -102 (past)
      ('d0000000-0000-4000-8000-000000000201'::uuid, -102, 1, 3000, 'הארכת יום הלימודים חייבת להגיע עם תקציב למורים, אחרת זה רק עוד שעות שמירה.'),
      ('d0000000-0000-4000-8000-000000000202'::uuid, -102, 2, 2900, 'בבית הספר של הילדים שלי אין חימום בכיתות. מי בודק את זה?'),
      -- -104 (cancelled): read-only
      ('d0000000-0000-4000-8000-000000000401'::uuid, -104, 1, 4000, 'חבל שהישיבה בוטלה. התורים לניתוחים הם בעיה דחופה.'),
      -- -110 (upcoming, open)
      ('d0000000-0000-4000-8000-000000001001'::uuid, -110, 1, 600, 'בצפון מחכים חודשים לרופא מומחה. צריך תמריצים אמיתיים לרופאים שעוברים לפריפריה.'),
      ('d0000000-0000-4000-8000-000000001002'::uuid, -110, 2, 500, 'זמני ההמתנה לפסיכולוג בקופות הם מעל חצי שנה. זה מסוכן.'),
      ('d0000000-0000-4000-8000-000000001003'::uuid, -110, 2, 400, 'מציע לפרסם כל חודש את זמני ההמתנה בכל קופה, כדי שאפשר יהיה להשוות.')
  )
  insert into public.talkbacks (id, session_id, author_id, body, created_at)
  select t.id, t.session_id, users[t.author_slot], t.body,
         s.starts_at - make_interval(mins => t.minutes_before)
    from t
    join public.sessions s on s.id = t.session_id
   where users[t.author_slot] is not null
  on conflict (id) do nothing;

  -- (talkback, voter slot, vote). Votes by a voter who doesn't exist, or by
  -- the talkback's own author, are skipped (no self-votes, D-14).
  with v (talkback_id, voter_slot, vote) as (
    values
      -- -101 tie cases: with five users the ranking is
      --   106 (+4) > 102 (+2, 3 support) > 103 (+2, 2 support, older)
      --   > 101 (+2, 2 support, newer) > 105 (+1) > 104 (-1, 1 support)
      -- so the Top 5 leaves out 104. With only two users every qualifying
      -- talkback has +1 and the order falls back to created_at.
      ('d0000000-0000-4000-8000-000000000101'::uuid, 2, 'support'),
      ('d0000000-0000-4000-8000-000000000101'::uuid, 3, 'support'),
      ('d0000000-0000-4000-8000-000000000102'::uuid, 1, 'support'),
      ('d0000000-0000-4000-8000-000000000102'::uuid, 3, 'support'),
      ('d0000000-0000-4000-8000-000000000102'::uuid, 4, 'support'),
      ('d0000000-0000-4000-8000-000000000102'::uuid, 5, 'oppose'),
      ('d0000000-0000-4000-8000-000000000103'::uuid, 2, 'support'),
      ('d0000000-0000-4000-8000-000000000103'::uuid, 4, 'support'),
      ('d0000000-0000-4000-8000-000000000104'::uuid, 1, 'oppose'),
      ('d0000000-0000-4000-8000-000000000104'::uuid, 3, 'oppose'),
      ('d0000000-0000-4000-8000-000000000104'::uuid, 4, 'support'),
      ('d0000000-0000-4000-8000-000000000105'::uuid, 1, 'support'),
      ('d0000000-0000-4000-8000-000000000105'::uuid, 3, 'unsure'),
      ('d0000000-0000-4000-8000-000000000106'::uuid, 2, 'support'),
      ('d0000000-0000-4000-8000-000000000106'::uuid, 3, 'support'),
      ('d0000000-0000-4000-8000-000000000106'::uuid, 4, 'support'),
      ('d0000000-0000-4000-8000-000000000106'::uuid, 5, 'support'),
      -- -102
      ('d0000000-0000-4000-8000-000000000201'::uuid, 2, 'support'),
      ('d0000000-0000-4000-8000-000000000202'::uuid, 1, 'unsure'),
      -- -104
      ('d0000000-0000-4000-8000-000000000401'::uuid, 2, 'support'),
      -- -110
      ('d0000000-0000-4000-8000-000000001001'::uuid, 2, 'support'),
      ('d0000000-0000-4000-8000-000000001002'::uuid, 1, 'support'),
      ('d0000000-0000-4000-8000-000000001003'::uuid, 1, 'oppose')
  )
  insert into public.talkback_votes (talkback_id, user_id, vote)
  select v.talkback_id, users[v.voter_slot], v.vote
    from v
    join public.talkbacks t on t.id = v.talkback_id
   where users[v.voter_slot] is not null
     and users[v.voter_slot] <> t.author_id
  on conflict (talkback_id, user_id) do update set vote = excluded.vote;
end;
$$;

alter table public.talkbacks enable trigger talkbacks_before_insert;
alter table public.talkback_votes enable trigger talkback_votes_before_write;

-- Recount: make the denormalised counts exactly match talkback_votes
-- (invariant 3), whatever happened on earlier runs.
update public.talkbacks t set
  support_count = c.support,
  oppose_count  = c.oppose,
  unsure_count  = c.unsure
from (
  select tb.id,
         count(v.*) filter (where v.vote = 'support')::int as support,
         count(v.*) filter (where v.vote = 'oppose')::int  as oppose,
         count(v.*) filter (where v.vote = 'unsure')::int  as unsure
    from public.talkbacks tb
    left join public.talkback_votes v on v.talkback_id = tb.id
   where tb.session_id < 0
   group by tb.id
) c
where t.id = c.id
  and (t.support_count, t.oppose_count, t.unsure_count)
      is distinct from (c.support, c.oppose, c.unsure);

commit;
