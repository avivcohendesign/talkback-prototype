import { z } from "zod";
import type { Bindings } from "../../env";
import { lockReport } from "./lock";
import type { Db } from "./session";

/** Each lock makes up to 6 requests, and a Worker on the free plan may make 50. */
const LOCK_BATCH = 6;

/**
 * Locks some of the reports that are due. Runs on a Cron Trigger, and through
 * POST /api/internal/reports/lock-due. Both at once are safe: the database locks
 * each report once. Throws only when the due sessions can't be read.
 */
export async function lockDueReports(env: Bindings, db: Db, origin: string) {
  // One more than we lock, to know whether another call is needed.
  const { data, error } = await db.rpc("due_report_sessions", {
    p_limit: LOCK_BATCH + 1,
  });
  if (error) throw new Error("Could not find due reports");
  const due = z.array(z.number()).parse(data);

  const summary = {
    locked: 0,
    insufficient_data: 0,
    auto_sent: 0,
    failed: 0,
    remaining: due.length > LOCK_BATCH,
  };
  for (const id of due.slice(0, LOCK_BATCH)) {
    // One failing session doesn't stop the others.
    try {
      const { newly_locked, report, email } = await lockReport(
        env,
        db,
        id,
        origin,
      );
      if (newly_locked && report) summary[report.status] += 1;
      if (email) summary[email.ok ? "auto_sent" : "failed"] += 1;
    } catch {
      console.error("report lock failed", { sessionId: id });
      summary.failed += 1;
    }
  }
  return summary;
}
