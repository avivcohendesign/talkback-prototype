import type { NotificationPreferences } from "@shared/schemas/notifications";

/*
 * The wording of onboarding (specs/15-onboarding.md). All of it is provisional
 * until the designers confirm it. Where the wireframe says something the app
 * doesn't do, the spec's text is used. The spec lists the differences.
 */

export const SIGNING_IN = "משלים את ההתחברות…";

export const INTRO_SLIDES = [
  {
    title: "מה שקורה בכנסת משפיע עליך",
    text: "בכל שבוע הוועדות דנות בנושאים כמו דיור, חינוך ובריאות.",
  },
  {
    title: "כל הדיונים בשפה פשוטה",
    text: "אפשר לבחור מה מעניין אותך, ולראות מתי מדברים על זה.",
  },
  {
    title: "התגובות החזקות נכנסות לדו״ח",
    text: "5 המובילות, אלה עם הכי הרבה תמיכה, יופיעו בדו״ח לוועדה לפני הדיון.",
  },
] as const;

export const TOPICS_TITLE = "מה מעניין אותך?";
export const TOPICS_TEXT =
  "בחרו את הנושאים שחשובים לכם, כדי שנוכל לעדכן אתכם כשהם עולים על הפרק.";

export const SITUATIONS_TITLE = "מה מתאר אותך?";
export const SITUATIONS_TEXT =
  "לא חובה. כך נוכל להתאים לכם את ההסברים, ולהראות איך דיון יכול להשפיע עליכם.";
export const SITUATIONS_NOTE =
  "הבחירה נשמרת רק במכשיר הזה ולא נשלחת אלינו. אפשר לשנות בכל זמן באזור האישי.";

export const CONTINUE = "המשך";
export const FINISH = "סיום";
/** On the grey button, while there is nothing to save. */
export const CHOOSE_TOPICS = "בחרו נושא אחד לפחות";
export const CHOOSE_SITUATIONS = "בחרו מה שמתאים לכם";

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
