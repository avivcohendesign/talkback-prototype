import type { Db } from "../reports/session";

/*
 * When the proactive notifications go out: the weekly digest and the 24-hour
 * reminder (specs/14-notifications.md). Everything here is Israel time. What
 * people did themselves (a locked report, the Top 5) is never held back.
 */

const israelClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "Asia/Jerusalem",
  weekday: "short",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The clock in Israel, in winter (UTC+2) and in summer (UTC+3). */
export function israelTime(now: Date) {
  const parts = Object.fromEntries(
    israelClock.formatToParts(now).map(({ type, value }) => [type, value]),
  );
  return {
    /** "Sun", "Mon", ... */
    weekday: parts.weekday!,
    /** Minutes since midnight. */
    minute: Number(parts.hour) * 60 + Number(parts.minute),
    /** YYYY-MM-DD */
    date: `${parts.year}-${parts.month}-${parts.day}`,
  };
}

const at = (hour: number, minute = 0) => hour * 60 + minute;

/** 21:00 to 08:30 every day, and from Friday 16:00 to Sunday 09:00. */
export function isQuietTime(now: Date): boolean {
  const { weekday, minute } = israelTime(now);
  return (
    minute < at(8, 30) ||
    minute >= at(21) ||
    (weekday === "Fri" && minute >= at(16)) ||
    weekday === "Sat" ||
    (weekday === "Sun" && minute < at(9))
  );
}

/**
 * Creates what is due now. The database makes sure nobody gets the same thing
 * twice, or two on one day, so a late or repeated run is safe.
 *
 * On Sunday between 09:00 and 10:00 the digest goes first. If it fails it
 * throws, and the next run tries again before any reminder uses up the day.
 */
export async function runProactiveNotifications(db: Db, now: Date) {
  if (isQuietTime(now)) return { quiet: true, digests: 0, reminders: 0 };
  const { weekday, minute, date } = israelTime(now);
  const digests =
    weekday === "Sun" && minute < at(10)
      ? await enqueue(db, "enqueue_weekly_digest_notifications", date)
      : 0;
  const reminders = await enqueue(
    db,
    "enqueue_24h_reminder_notifications",
    date,
  );
  return { quiet: false, digests, reminders };
}

async function enqueue(db: Db, name: string, p_israel_date: string) {
  const { data, error } = await db.rpc(name, { p_israel_date });
  if (error) throw new Error(`${name} failed`);
  return Number(data);
}
