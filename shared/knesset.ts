/*
 * Knesset constants and helpers, shared by the browser and the server.
 * Owned by Track A after Phase 1. No Zod here, so the browser can import it
 * cheaply. See specs/00-feasibility.md for where each value comes from.
 */

/** The official Knesset OData v4 endpoint. Server-side only (no CORS). */
export const KNESSET_ODATA_BASE =
  "https://knesset.gov.il/OdataV4/ParliamentInfo/";

/** `KNS_CommitteeSession.StatusID` values we act on. */
export const KNESSET_STATUS = {
  ACTIVE: 192,
  CANCELLED: 193,
} as const;

/** `KNS_CommitteeSession.TypeID`. Classified sessions are never public. */
export const SESSION_TYPE = {
  CLASSIFIED: 160,
  OPEN: 161,
} as const;

/** `KNS_CmtSessionItem.ItemTypeID`. 11 is missing from KNS_ItemType. */
export const ITEM_TYPE = {
  BILL: 2,
  COMMITTEE_TOPIC: 11,
  ACTION_BY_LAW: 6000,
} as const;

/** Hebrew labels for the item types above, for the UI. */
export const ITEM_TYPE_LABEL_HE: Record<number, string> = {
  [ITEM_TYPE.BILL]: "הצעת חוק",
  [ITEM_TYPE.COMMITTEE_TOPIC]: "נושא לדיון",
  [ITEM_TYPE.ACTION_BY_LAW]: "פעולה מכוח חוק",
};

/** Demo rows use negative ids (D-21); real Knesset ids are always positive. */
export function isDemoId(id: number): boolean {
  return id < 0;
}

/**
 * Parses a Knesset id from a URL segment ("123", "-5"). Returns undefined for
 * anything that isn't a non-zero 32-bit integer, the same rule as
 * sessionIdParamSchema on the server.
 */
export function parseKnessetId(value: string | undefined): number | undefined {
  if (!value || !/^-?\d{1,10}$/.test(value)) return undefined;
  const id = Number(value);
  if (id === 0 || id < -2147483648 || id > 2147483647) return undefined;
  return id;
}

/**
 * The public Knesset page for a session (D-4, S-4). Built here rather than
 * stored, so a format change is one line with no backfill. Our server never
 * fetches it (the site is behind a bot challenge).
 *
 * Returns null for demo sessions: they have no Knesset page.
 */
export function sessionSourceUrl(
  committeeId: number,
  sessionId: number,
): string | null {
  if (isDemoId(sessionId) || isDemoId(committeeId)) return null;
  return `https://main.knesset.gov.il/apps/committees/${committeeId}/sessions/${sessionId}`;
}

// ---------------------------------------------------------------------------
// Israel time. "Today" and "this week" are ALWAYS computed in Asia/Jerusalem,
// never in the Worker's UTC (§2.8). Uses Intl only, so it works in the
// browser, in Workers and in Node.
// ---------------------------------------------------------------------------

export const ISRAEL_TIME_ZONE = "Asia/Jerusalem";

const israelParts = new Intl.DateTimeFormat("en-US", {
  timeZone: ISRAEL_TIME_ZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

function partsOf(instant: Date) {
  const parts: Record<string, number> = {};
  for (const part of israelParts.formatToParts(instant)) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  return parts as {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
    second: number;
  };
}

/** Israel's offset from UTC at `instant`, in ms (+2h winter, +3h summer). */
function israelOffsetMs(instant: Date): number {
  const p = partsOf(instant);
  const asUtc = Date.UTC(
    p.year,
    p.month - 1,
    p.day,
    p.hour,
    p.minute,
    p.second,
  );
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Today's date in Israel, as "YYYY-MM-DD". */
export function israelToday(now: Date = new Date()): string {
  const p = partsOf(now);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** The UTC instant of midnight, Israel time, on `date` ("YYYY-MM-DD"). */
function israelMidnight(date: string): Date {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) throw new Error(`Expected a YYYY-MM-DD date, got "${date}"`);
  const wallClock = Date.UTC(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  );
  // Guess with the offset at the wall-clock time, then correct once. Israel
  // changes clocks at 02:00, so midnight always exists and is unambiguous.
  let utc = wallClock - israelOffsetMs(new Date(wallClock));
  utc = wallClock - israelOffsetMs(new Date(utc));
  return new Date(utc);
}

/** Adds `days` calendar days to a "YYYY-MM-DD" date. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * The half-open UTC range [start, end) covering `date` in Israel. A day is
 * 23 or 25 hours long when the clocks change.
 */
export function israelDayRange(date: string): { start: Date; end: Date } {
  return { start: israelMidnight(date), end: israelMidnight(addDays(date, 1)) };
}
