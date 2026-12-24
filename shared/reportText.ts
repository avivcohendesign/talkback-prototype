/* Sentences that the report page and the report email both use. */

/** Says what the numbers are, and what they are not. */
export const reportDisclaimer = (participants: number) =>
  `הדו״ח משקף את דעתם של ${participants} משתתפים בפלטפורמת טוקבק לפני הדיון, ואינו סקר סטטיסטי מייצג.`;

/** "12 תומכים • 40% מהמשתתפים" */
export const supportLine = (point: {
  support_count: number;
  support_pct: number;
}) =>
  `${point.support_count === 1 ? "תמיכה אחת" : `${point.support_count} תומכים`} • ${point.support_pct}% מהמשתתפים`;
