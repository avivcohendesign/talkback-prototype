/*
 * A point that was tapped while signed out. It waits here until its form
 * appears after signing in: only in this tab, and never in an address
 * (specs/16-personalization.md, "Points and the suggestion form").
 */

const KEY = "talkback:point";

/** `point` is null after "משהו אחר", which only leads back to the form. */
export type PendingPoint = { session_id: number; point: string | null };

// Storage can be blocked by browser settings. Then the form just opens empty.

export function savePoint(pending: PendingPoint) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(pending));
  } catch {
    // See above.
  }
}

/** What waits for the form of this session, if anything. */
export function readPoint(sessionId: number): PendingPoint | null {
  try {
    const pending = JSON.parse(
      sessionStorage.getItem(KEY) ?? "null",
    ) as PendingPoint | null;
    return pending?.session_id === sessionId ? pending : null;
  } catch {
    return null;
  }
}

/** Leaves alone a point that waits for another session. */
export function clearPoint(sessionId: number) {
  if (!readPoint(sessionId)) return;
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // See above.
  }
}
