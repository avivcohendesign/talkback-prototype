import type { NotificationPreferences } from "@shared/schemas/notifications";

/*
 * The wording of onboarding (specs/15-onboarding.md). All of it is provisional
 * until the designers confirm it. Where the wireframe says something the app
 * doesn't do, the spec's text is used. The spec lists the differences.
 */

export const SIGNING_IN = "משלים את ההתחברות…";

export const INTRO_SLIDES = [
  {
    title: "בכל שבוע מתכנסות ועדות הכנסת",
    text: "הן דנות בנושאים שנוגעים לחיים של כולנו, וסדר היום מתפרסם רק כמה ימים מראש.",
  },
  {
    title: "אפשר להשמיע קול!",
    text: "לפני כל ישיבה אפשר להציע מה חשוב שהוועדה תדון בו, ולהצביע על הצעות של אחרים.",
  },
  {
    title: "5 המובילות נכנסות לדו״ח לוועדה",
    text: "חמש ההצעות המובילות נכנסות לדו״ח, שנחתם שעתיים לפני הישיבה.",
  },
] as const;

export const TOPICS_TITLE = "מה מעניין אותך?";
export const TOPICS_TEXT =
  "אפשר לבחור כמה שרוצים. לפי זה נדע על אילו ישיבות לעדכן אותך.";

/** "המשך · 3 נבחרו", or "המשך" when nothing is selected. */
export const continueLabel = (selected: number) =>
  selected > 0 ? `המשך · ${selected} נבחרו` : "המשך";

/** The same message as the editor in the Personal Area. */
export const TOPICS_SAVE_FAILED =
  "לא הצלחנו לשמור את ההעדפות. הבחירות נשארו בטופס ואפשר לנסות שוב.";

export const stepCounter = (current: number, total: number) =>
  `שלב ${current} מתוך ${total}`;

export const PUSH_OFFER_TITLE = "לקבל התראות במכשיר הזה?";
export const INSTALLED_OFFER_TITLE = "להפעיל התראות במכשיר הזה?";

export const PERMISSION_HINT =
  "האישור בדפדפן חל על המכשיר הזה בלבד. את סוגי ההתראות בוחרים באזור האישי.";

/** Browser permission never changes the categories enabled in the account. */
export function pushOfferText(
  follows: boolean,
  settings: NotificationPreferences | undefined,
) {
  if (!settings) return "לא הצלחנו לבדוק אילו התראות מופעלות בחשבון שלך.";
  const messages = [];
  if (settings.topic_reminders) {
    messages.push(
      follows
        ? "נשלח תזכורת יום לפני ישיבה במעקב וסיכום שבועי ביום ראשון, לא יותר מתזכורת אחת ביום."
        : "כדי לקבל תזכורות וסיכום שבועי, יש לבחור נושאים או ועדות למעקב באזור האישי.",
    );
  }
  if (settings.participation_updates)
    messages.push(
      "נעדכן כשדו״ח שהשתתפת בו נחתם, וכשהצעה שלך נכנסת ל־5 המובילות.",
    );
  return (
    messages.join(" ") ||
    "כל סוגי ההתראות כבויים בחשבון שלך. כדי לקבל עדכונים, יש להפעיל אותם באזור האישי."
  );
}

export const FINISH_FAILED = "לא הצלחנו לסיים. אפשר לנסות שוב.";
