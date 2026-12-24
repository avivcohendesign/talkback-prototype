import type { StoredReport } from "@shared/schemas/report";
import type { Bindings } from "../../env";
import { notifyReportLocked } from "../notifications/create";
import { deliverReport, type DeliveryResult } from "./deliver";
import type { Db } from "./session";

/**
 * Runs once per report, right after lock_session_report() stored it, in
 * whichever request locked it: a reader's, or the scheduled sweep's.
 *
 * Never throws: the report is locked whatever happens here. Returns what
 * happened to the automatic email, or null when none was due.
 */
export async function onReportLocked(
  env: Bindings,
  db: Db,
  report: StoredReport,
  origin: string,
): Promise<DeliveryResult | null> {
  if (report.status === "locked") {
    // Inside this `if`, so insufficient_data never notifies anyone.
    await notifyReportLocked(db, report.session_id);

    if (env.REPORT_AUTO_SEND === "true") {
      try {
        // `resend`: staff may have emailed the draft before the lock.
        const result = await deliverReport(env, db, report.session_id, {
          origin,
          resend: true,
        });
        if (!result.ok)
          console.error("automatic report email not sent", result.code);
        return result;
      } catch {
        console.error("automatic report email failed");
        return { ok: false, code: "email_failed" };
      }
    }
  }
  return null;
}
