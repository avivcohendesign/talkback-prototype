import { addDays, israelToday } from "@shared/knesset";
import { formatLongDate } from "../../lib/dates";
import type { PushSheetView } from "./PushSheet";

/* The notifications' wording that depends on data. */

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** "עכשיו", "לפני 5 דק׳", "לפני 3 שע׳", "אתמול", or the date in Israel. */
export function relativeTime(iso: string, now: Date): string {
  const then = new Date(iso);
  const ago = now.getTime() - then.getTime();
  if (ago < MINUTE) return "עכשיו";
  if (ago < HOUR) return `לפני ${Math.floor(ago / MINUTE)} דק׳`;
  if (ago < 24 * HOUR) return `לפני ${Math.floor(ago / HOUR)} שע׳`;
  if (israelToday(then) === addDays(israelToday(now), -1)) return "אתמול";
  return formatLongDate(iso);
}

/** After someone answered "block" to the browser's question. */
export const PUSH_BLOCKED =
  "ההתראות חסומות כרגע בדפדפן. אפשר לשנות זאת בכל עת בהגדרות האתר — ובינתיים כל העדכונים יחכו לך בפעמון שבאפליקציה.";

/** The heading of the push sheet, and of the same content outside a sheet. */
export function sheetTitle(view: PushSheetView): string {
  switch (view.kind) {
    case "offer":
      return view.title;
    case "ios-install":
      return "כדי לקבל התראות באייפון";
    case "ios-in-app":
      return "כדי להפעיל התראות, פותחים קודם ב-Safari";
  }
}

export const bellLabel = (unread: number) =>
  unread > 0 ? `התראות (${unread} שלא נקראו)` : "התראות";

export const badgeText = (unread: number) =>
  unread > 9 ? "9+" : String(unread);
