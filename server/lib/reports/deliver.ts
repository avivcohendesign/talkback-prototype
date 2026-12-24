import type { Bindings } from "../../env";
import { getEmailProvider } from "../email";
import { renderReportEmail } from "./email";
import { loadLiveReport, loadReportSession, type Db } from "./session";

/*
 * Sends a session's report to REPORT_RECIPIENT, and only there (NB-4). Used by
 * the staff route and by the post-lock hook.
 */

export type DeliveryFailure =
  | "report_not_configured"
  | "not_found"
  | "session_cancelled"
  | "nothing_to_report"
  | "already_sent"
  | "email_failed"
  | "not_recorded";

export type DeliveryResult =
  | { ok: true; provider: string; provider_message_id: string; sent_at: string }
  | { ok: false; code: DeliveryFailure };

/** Throws only when the database can't be read. Every other problem is a code. */
export async function deliverReport(
  env: Bindings,
  db: Db,
  sessionId: number,
  { origin, resend }: { origin: string; resend: boolean },
): Promise<DeliveryResult> {
  const recipient = env.REPORT_RECIPIENT;
  if (!recipient) return { ok: false, code: "report_not_configured" };

  const session = await loadReportSession(db, sessionId);
  if (!session || session.is_classified)
    return { ok: false, code: "not_found" };
  const locked = session.session_reports;
  if (session.is_cancelled && locked?.status !== "locked")
    return { ok: false, code: "session_cancelled" };
  if (session.report_deliveries?.status === "sent" && !resend)
    return { ok: false, code: "already_sent" };
  const report = locked ?? (await loadLiveReport(db, sessionId));
  if (!report.ranked_points.length)
    return { ok: false, code: "nothing_to_report" };

  /** One row per session: the latest attempt. False when it wasn't saved. */
  const record = async (
    attempt:
      | { status: "failed"; provider: string; error: string }
      | {
          status: "sent";
          provider: string;
          provider_message_id: string;
          sent_at: string;
        },
  ) => {
    const { error } = await db.from("report_deliveries").upsert(
      {
        session_id: sessionId,
        recipient,
        top5_snapshot: report.ranked_points,
        attempted_at: new Date().toISOString(),
        provider_message_id: null,
        error: null,
        sent_at: null,
        ...attempt,
      },
      { onConflict: "session_id" },
    );
    if (error)
      console.error("report delivery not recorded", { code: error.code });
    return !error;
  };

  // Replaced by the provider's own name, unless there is no such provider.
  let provider = env.EMAIL_PROVIDER || "mock";
  try {
    const email = getEmailProvider(env);
    provider = email.name;
    const { id } = await email.send({
      to: recipient,
      ...renderReportEmail(session, report, origin),
    });
    const sent = {
      provider: email.name,
      provider_message_id: id,
      sent_at: new Date().toISOString(),
    };
    return (await record({ status: "sent", ...sent }))
      ? { ok: true, ...sent }
      : { ok: false, code: "not_recorded" };
  } catch (error) {
    // Only the error's name: a provider's message can quote the recipient.
    const name = error instanceof Error ? error.name : "Error";
    console.error("report email failed", { sessionId, name });
    await record({ status: "failed", provider, error: name });
    return { ok: false, code: "email_failed" };
  }
}
