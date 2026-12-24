import type { Bindings } from "../../env";
import { minParticipants, type Db } from "../reports/session";

/*
 * Creating notifications (specs/14-notifications.md). Owner: Track C.
 *
 * The database functions decide who is told, write the text and make sure that
 * nobody is told twice. One request each. They never throw: a notification must
 * not break the lock or the vote it is about.
 */

/** Tells everyone who took part that the session's report was locked. */
export async function notifyReportLocked(db: Db, sessionId: number) {
  try {
    const { error } = await db.rpc("enqueue_report_locked_notifications", {
      p_session_id: sessionId,
    });
    if (error) throw new Error();
  } catch {
    console.error("report notifications failed", { sessionId });
  }
}

/** After a support vote: tells the author if it's now in the Top 5. */
export async function notifyIfInTop5(
  env: Pick<Bindings, "REPORT_MIN_PARTICIPANTS">,
  db: Db,
  talkbackId: string,
) {
  try {
    const { error } = await db.rpc("maybe_enqueue_top5_notification", {
      p_talkback_id: talkbackId,
      p_min_participants: minParticipants(env),
    });
    if (error) throw new Error();
  } catch {
    console.error("Top 5 notification failed");
  }
}
