/*
 * The participation rules (D-14, D-15, D-16), mirrored from the database so
 * the UI can disable buttons and the API can answer with a friendly error
 * before the DB trigger does. The DATABASE is the source of truth:
 * `public.session_is_open()` and the triggers in
 * supabase/migrations/20261201120000_foundation.sql. Change both together.
 */

export const TALKBACK_MIN_LENGTH = 10;
export const TALKBACK_MAX_LENGTH = 1000;
export const MAX_TALKBACKS_PER_SESSION = 3;
/** In any rolling 24 hours, across all sessions. Counted in the route only. */
export const MAX_TALKBACKS_PER_DAY = 10;
export const TOP_TALKBACKS_LIMIT = 5;
/**
 * Participation closes, and the report is locked, this long before the start
 * (specs/12-committee-report.md). The SQL says `interval '2 hours'`.
 */
export const REPORT_LOCK_LEAD_HOURS = 2;
/** Fewer people than this make no report. REPORT_MIN_PARTICIPANTS overrides it. */
export const REPORT_MIN_PARTICIPANTS = 5;

/** Error codes the participation endpoints answer with. */
export const PARTICIPATION_ERROR = {
  CLOSED: "participation_closed", // 409
  LIMIT_REACHED: "limit_reached", // 409
  OWN_TALKBACK: "own_talkback", // 403
  DAILY_LIMIT: "daily_limit_reached", // 429
  POSTING_DISABLED: "posting_disabled", // 503
} as const;

/** When participation closes and the report is locked. */
export function reportLockAt(startsAt: string): Date {
  return new Date(Date.parse(startsAt) - REPORT_LOCK_LEAD_HOURS * 3_600_000);
}

/**
 * Is the session open for posting, voting and deleting? (D-16, amended)
 * Open = not cancelled, not classified, more than 2 hours before the start, and
 * without a report. A session that moved after its report was locked is closed.
 */
export function isParticipationOpen(
  session: {
    is_cancelled: boolean;
    is_classified?: boolean;
    starts_at: string;
    has_report?: boolean;
  },
  now: Date = new Date(),
): boolean {
  return (
    !session.is_cancelled &&
    !session.is_classified &&
    !session.has_report &&
    now.getTime() < reportLockAt(session.starts_at).getTime()
  );
}

type Rankable = {
  id: string;
  support_count: number;
  oppose_count: number;
  created_at: string;
};

/**
 * A timestamp in microseconds, the precision Postgres stores and sorts by.
 * `Date` alone would drop everything after the milliseconds.
 */
function toMicroseconds(iso: string): number {
  const fraction = /\.(\d+)/.exec(iso)?.[1] ?? "";
  const wholeSeconds = Date.parse(iso.replace(/\.\d+/, ""));
  return wholeSeconds * 1000 + Number(fraction.slice(0, 6).padEnd(6, "0"));
}

/**
 * The ranking (D-15), for `Array.sort`: best first. The suggestions list uses
 * it for every suggestion, and the Top 5 only for the supported ones.
 */
export function compareTalkbacks(a: Rankable, b: Rankable): number {
  return (
    b.support_count - b.oppose_count - (a.support_count - a.oppose_count) ||
    b.support_count - a.support_count ||
    toMicroseconds(a.created_at) - toMicroseconds(b.created_at) ||
    // Lowercase-hex uuid strings sort the same way Postgres sorts uuids.
    (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  );
}

/**
 * The Top 5 (D-15), mirroring the SQL:
 *
 *   where support_count >= 1
 *   order by score desc, support_count desc, created_at asc, id asc
 *   limit 5
 *
 * The report and the email use the SQL, in public.session_report_data(). This
 * copy marks what is in the report on the session page, and serves the tests.
 */
export function rankTop5<T extends Rankable>(talkbacks: readonly T[]): T[] {
  return talkbacks
    .filter((t) => t.support_count >= 1)
    .sort(compareTalkbacks)
    .slice(0, TOP_TALKBACKS_LIMIT);
}

/**
 * Did talkback `id` move into the Top 5 between two states of the same list?
 * Used to tell a voter that their support did it.
 */
export function enteredTop5<T extends Rankable>(
  before: readonly T[],
  after: readonly T[],
  id: string,
): boolean {
  const has = (list: readonly T[]) => rankTop5(list).some((t) => t.id === id);
  return !has(before) && has(after);
}
