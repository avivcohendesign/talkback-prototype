/*
 * The life situations that a session can concern (specs/16-personalization.md).
 * Plain data, used by the client and the server.
 *
 * What a person marks stays on their device. It never reaches the server.
 *
 * - IDs are never renamed, because devices keep them.
 * - The order matters: when several fit, the first one wins.
 * - Neutral words only: "אנשים עם מוגבלות", never "סובלים מ". Never ask for more
 *   detail, and add no groups by religion, politics, country of origin or salary.
 * - After a change to an `id` or an `audience_he`, or a new situation, raise
 *   EXPLANATION_VERSION in server/routes/explanations.ts, so that the texts are
 *   written again with the new list.
 */

/** In the order they are shown. */
export const SITUATION_FAMILIES = [
  { id: "home", name_he: "בית" },
  { id: "family", name_he: "משפחה" },
  { id: "work", name_he: "עבודה ולימודים" },
  { id: "army", name_he: "צבא" },
  { id: "more", name_he: "עוד" },
] as const;
export type SituationFamily = (typeof SITUATION_FAMILIES)[number]["id"];

export type Situation = {
  id: string;
  /** Sent to the model, and shown as the name of the group. */
  audience_he: string;
  /** What a person marks. */
  label_he: string;
  /** The heading under which it is asked. Null in the closed box. */
  family: SituationFamily | null;
  /** Asked only in the closed box, and never named on the page. */
  sensitive: boolean;
};

export const SITUATIONS: readonly Situation[] = [
  {
    id: "homeowner",
    audience_he: "בעלי דירות",
    label_he: "בעל/ת דירה",
    family: "home",
    sensitive: false,
  },
  {
    id: "home-seeker",
    audience_he: "שוכרים ומי שמחפשים דירה",
    label_he: "שוכר/ת או מחפש/ת דירה",
    family: "home",
    sensitive: false,
  },
  {
    id: "driver",
    audience_he: "נהגים",
    label_he: "נוהג/ת",
    family: "more",
    sensitive: false,
  },
  {
    id: "transit-rider",
    audience_he: "נוסעים בתחבורה ציבורית",
    label_he: "נוסע/ת בתחבורה ציבורית",
    family: "more",
    sensitive: false,
  },
  {
    id: "toddler-parent",
    audience_he: "הורים לילדים בגיל הרך",
    label_he: "הורה לילד/ה בגיל הרך",
    family: "family",
    sensitive: false,
  },
  {
    id: "pupil-parent",
    audience_he: "הורים לתלמידים",
    label_he: "הורה לתלמיד/ה",
    family: "family",
    sensitive: false,
  },
  {
    id: "student",
    audience_he: "סטודנטים",
    label_he: "סטודנט/ית",
    family: "work",
    sensitive: false,
  },
  {
    id: "teacher",
    audience_he: "עובדי הוראה",
    label_he: "עובד/ת הוראה",
    family: "work",
    sensitive: false,
  },
  {
    id: "employee",
    audience_he: "שכירים",
    label_he: "שכיר/ה",
    family: "work",
    sensitive: false,
  },
  {
    id: "business-owner",
    audience_he: "עצמאים ובעלי עסקים",
    label_he: "עצמאי/ת או בעל/ת עסק",
    family: "work",
    sensitive: false,
  },
  {
    id: "job-seeker",
    audience_he: "מחפשי עבודה",
    label_he: "חיפוש עבודה",
    family: "work",
    sensitive: false,
  },
  {
    id: "retiree",
    audience_he: "אנשים בפנסיה או לקראתה",
    label_he: "בפנסיה או לקראתה",
    family: "work",
    sensitive: false,
  },
  {
    id: "serving",
    audience_he: "חיילים, משרתי מילואים ובני המשפחה שלהם",
    label_he: "שירות או מילואים, שלי או במשפחה",
    family: "army",
    sensitive: false,
  },
  {
    id: "health-worker",
    audience_he: "עובדי מערכת הבריאות",
    label_he: "עובד/ת במערכת הבריאות",
    family: "work",
    sensitive: false,
  },
  {
    id: "north",
    audience_he: "תושבי הצפון",
    label_he: "גר/ה בצפון",
    family: "more",
    sensitive: false,
  },
  {
    id: "south",
    audience_he: "תושבי הדרום",
    label_he: "גר/ה בדרום",
    family: "more",
    sensitive: false,
  },
  {
    id: "farmer",
    audience_he: "חקלאים",
    label_he: "חקלאי/ת",
    family: "work",
    sensitive: false,
  },
  {
    id: "new-immigrant",
    audience_he: "עולים חדשים",
    label_he: "עולה חדש/ה",
    family: "more",
    sensitive: false,
  },
  {
    id: "women",
    audience_he: "נשים",
    label_he: "אישה",
    family: "more",
    sensitive: false,
  },
  {
    id: "patient",
    audience_he: "חולים ומי שמטפלים בקרוב משפחה",
    label_he: "מצב בריאותי, שלי או של קרוב משפחה",
    family: null,
    sensitive: true,
  },
  {
    id: "disability",
    audience_he: "אנשים עם מוגבלות והורים לילדים עם מוגבלות",
    label_he: "מוגבלות, שלי או של הילד/ה",
    family: null,
    sensitive: true,
  },
  {
    id: "hardship",
    audience_he: "מקבלי קצבאות ואנשים בקושי כלכלי",
    label_he: "קצבה או קושי כלכלי",
    family: null,
    sensitive: true,
  },
  {
    id: "crime-victim",
    audience_he: "נפגעי עבירה",
    label_he: "נפגע/ת עבירה",
    family: null,
    sensitive: true,
  },
  {
    id: "war-affected",
    audience_he: "נפגעי המלחמה ומפונים",
    label_he: "נפגע/ת המלחמה או מפונה",
    family: null,
    sensitive: true,
  },
  {
    id: "arab-society",
    audience_he: "החברה הערבית",
    label_he: "מהחברה הערבית",
    family: null,
    sensitive: true,
  },
  {
    id: "lgbt",
    audience_he: 'להט"ב',
    label_he: 'מקהילת הלהט"ב',
    family: null,
    sensitive: true,
  },
];
