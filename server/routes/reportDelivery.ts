import {
  reportSessionParamSchema,
  sendReportBodySchema,
} from "@shared/schemas/report";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import {
  deliverReport,
  type DeliveryFailure,
  type DeliveryResult,
} from "../lib/reports/deliver";
import { lockReport } from "../lib/reports/lock";
import { isLockDue, loadReportSession } from "../lib/reports/session";
import { lockDueReports } from "../lib/reports/sweep";
import { createAdminClient } from "../lib/supabase";
import { requireSecret } from "../middleware/secret";

/*
 * /api/internal/reports - for staff and for the sync workflow. Owner:
 * Track C. Protected by its OWN secret: a SYNC_SECRET does not open it.
 *
 *   POST /:sessionId/send   emails the report to REPORT_RECIPIENT (D-19)
 *   POST /lock-due          locks the reports that are due. A Cron
 *                           Trigger does the same (server/scheduled.ts)
 *
 *   curl -X POST -H "Authorization: Bearer $REPORT_SECRET" \
 *     -H "Content-Type: application/json" -d '{}' \
 *     https://<app>.workers.dev/api/internal/reports/<sessionId>/send
 *
 * The answers are in specs/12-committee-report.md. Sending before the lock is
 * allowed, and sends the draft.
 */

const FAILURES: Record<DeliveryFailure, [404 | 409 | 500 | 502 | 503, string]> =
  {
    report_not_configured: [503, "REPORT_RECIPIENT is not set on the server."],
    not_found: [404, "Session not found."],
    session_cancelled: [409, "The session was cancelled and has no report."],
    nothing_to_report: [409, "There are no points to report."],
    already_sent: [
      409,
      'Already sent. Use { "resend": true } to send it again.',
    ],
    email_failed: [502, "The email provider could not send the report."],
    not_recorded: [
      500,
      "The email was sent, but saving that failed. Check the inbox before sending again.",
    ],
  };

export const reportDelivery = new Hono<AppEnv>()
  .use(requireSecret("REPORT_SECRET"))
  .post(
    "/:sessionId/send",
    validate("param", reportSessionParamSchema),
    validate("json", sendReportBodySchema),
    async (c) => {
      const { sessionId } = c.req.valid("param");
      const { resend = false } = c.req.valid("json");
      const { origin } = new URL(c.req.url);
      const answer = (result: DeliveryResult) => {
        if (!result.ok) {
          const [status, message] = FAILURES[result.code];
          return fail(c, status, result.code, message);
        }
        return c.json({
          session_id: sessionId,
          status: "sent",
          provider: result.provider,
          provider_message_id: result.provider_message_id,
          sent_at: result.sent_at,
        });
      };
      if (!c.env.REPORT_RECIPIENT)
        return answer({ ok: false, code: "report_not_configured" });

      const db = createAdminClient(c.env);
      try {
        // After the cutoff, only the locked report is sent. Locking it can
        // already email it (REPORT_AUTO_SEND), and then that is the answer.
        const session = await loadReportSession(db, sessionId);
        if (session && isLockDue(session)) {
          const { email } = await lockReport(c.env, db, sessionId, origin);
          if (email) return answer(email);
        }
        return answer(
          await deliverReport(c.env, db, sessionId, { origin, resend }),
        );
      } catch {
        console.error("report delivery could not read the database");
        return fail(c, 500, "database_error", "Could not load the report.");
      }
    },
  )
  .post("/lock-due", async (c) => {
    try {
      const { origin } = new URL(c.req.url);
      return c.json(
        await lockDueReports(c.env, createAdminClient(c.env), origin),
      );
    } catch {
      return fail(c, 500, "database_error", "Could not find due reports.");
    }
  });
