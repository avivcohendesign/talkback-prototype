import type {
  Activity,
  HistoryItem,
  OpenSession,
} from "@shared/schemas/activity";

/*
 * The Personal Area's wording that depends on data. No percentages, points or
 * streaks: see "Privacy and tone" in specs/13-personal-area.md.
 */

/** Null when there is nothing to say: no real report yet. */
export function summaryText({
  locked_count: reports,
  in_top5_count: top5,
}: Activity["summary"]): string | null {
  if (reports <= 0) return null;
  if (reports === 1)
    return `השתתפת בדו״ח אחד שנחתם${top5 > 0 ? " • הקול שלך נכנס בו ל-5 המובילות" : ""}`;
  const entered =
    top5 === 1
      ? " • באחד מהם הקול שלך נכנס ל-5 המובילות"
      : ` • ב-${top5} מהם הקול שלך נכנס ל-5 המובילות`;
  return `השתתפת ב-${reports} דו״חות שנחתמו${top5 > 0 ? entered : ""}`;
}

/** What the reader did. Writing says more than supporting, and that more than voting. */
export function involvementText(session: OpenSession): string {
  if (session.has_authored) return "כתבת הצעה";
  if (session.has_supported) return "תמכת בהצעה";
  return "הצבעת בישיבה";
}

/** Did the reader's voice enter a real report's Top 5? */
export const isInReport = (item: HistoryItem) =>
  item.entry_type === "locked" && item.role_tier !== "participated_only";

export function historyPill(item: HistoryItem): string {
  if (item.entry_type === "insufficient_data") return "לא הופק דו״ח";
  if (item.entry_type === "cancelled_before_lock") return "הישיבה בוטלה";
  switch (item.role_tier) {
    case "authored_in_top5":
      return "הנקודה שכתבת נכנסה לדו״ח ✓";
    case "supported_in_top5":
      return "הקול שלך נכנס לדו״ח ✓";
    case "participated_only":
      return "השתתפת בדו״ח";
  }
}

/** What happened to the session around the lock, if anything did. */
export function historyNote(item: HistoryItem): string | null {
  if (item.entry_type === "cancelled_before_lock")
    return "הישיבה בוטלה לפני חתימת הדו״ח";
  if (item.entry_type === "insufficient_data") return null;
  if (item.is_cancelled) return "הישיבה בוטלה לאחר חתימת הדו״ח";
  if (item.rescheduled_after_lock) return "מועד הישיבה השתנה לאחר חתימת הדו״ח";
  return null;
}
