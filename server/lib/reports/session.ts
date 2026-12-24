import { REPORT_MIN_PARTICIPANTS, reportLockAt } from "@shared/participation";
import {
  deliveryStatusSchema,
  reportDataSchema,
  storedReportSchema,
  type ReportData,
} from "@shared/schemas/report";
import { z } from "zod";
import type { Bindings } from "../../env";
import type { createAdminClient } from "../supabase";
import { showDemoData } from "../visibility";

/*
 * Reading a session together with its report. Owner: Track C.
 * The rules are in specs/12-committee-report.md.
 */

export type Db = ReturnType<typeof createAdminClient>;

const columns =
  "id,committee_id,note,starts_at,is_cancelled,is_classified,is_demo,snapshot_public," +
  "committees(name),session_items(id,ordinal,name,removed_at)," +
  "session_reports(session_id,status,locked_at,locked_session_starts_at,participants_count,talkbacks_count,qualifying_talkbacks_count,ranked_points)," +
  "report_deliveries(status,provider,sent_at,top5_snapshot)";

const reportSessionSchema = z.object({
  id: z.number(),
  committee_id: z.number(),
  note: z.string().nullable(),
  starts_at: z.string(),
  is_cancelled: z.boolean(),
  is_classified: z.boolean(),
  is_demo: z.boolean(),
  snapshot_public: z.boolean(),
  committees: z.object({ name: z.string() }),
  session_items: z.array(
    z.object({
      id: z.number(),
      ordinal: z.number(),
      name: z.string(),
      removed_at: z.string().nullable(),
    }),
  ),
  session_reports: storedReportSchema.nullable(),
  report_deliveries: z
    .object({
      status: deliveryStatusSchema,
      provider: z.string().nullable(),
      sent_at: z.string().nullable(),
      top5_snapshot: z.unknown(),
    })
    .nullable(),
});
export type ReportSession = z.infer<typeof reportSessionSchema>;

/** The session, also a hidden one, or null when missing. Throws on a database error. */
export async function loadReportSession(
  db: Db,
  id: number,
): Promise<ReportSession | null> {
  const { data, error } = await db
    .from("sessions")
    .select(columns)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error("Could not load the report's session");
  return data ? reportSessionSchema.parse(data) : null;
}

/**
 * May the public see this session's report? The same as the session itself
 * (server/lib/visibility.ts), except that a report outlives the 7 days that
 * the Knesset sync keeps a session public.
 */
export function isReportPublic(
  session: ReportSession,
  env: Pick<Bindings, "SHOW_DEMO_DATA">,
): boolean {
  if (session.is_classified) return false;
  if (session.is_demo) return showDemoData(env);
  return session.snapshot_public || session.session_reports !== null;
}

/** Should this session's report have been locked by now? */
export const isLockDue = (session: ReportSession) =>
  !session.session_reports &&
  !session.is_classified &&
  !session.is_cancelled &&
  Date.now() >= reportLockAt(session.starts_at).getTime();

export function minParticipants(
  env: Pick<Bindings, "REPORT_MIN_PARTICIPANTS">,
): number {
  const value = Number(env.REPORT_MIN_PARTICIPANTS || REPORT_MIN_PARTICIPANTS);
  if (Number.isSafeInteger(value) && value >= 1) return value;
  console.error("REPORT_MIN_PARTICIPANTS is not a positive whole number");
  return REPORT_MIN_PARTICIPANTS;
}

/** The counts and the Top 5 as they are right now. */
export async function loadLiveReport(db: Db, id: number): Promise<ReportData> {
  const { data, error } = await db.rpc("session_report_data", {
    p_session_id: id,
  });
  if (error) throw new Error("Could not compute the live report");
  return reportDataSchema.parse(data);
}

/** The first agenda item, as on the session's card. */
export const reportTitle = (session: ReportSession) =>
  session.session_items
    .filter((item) => !item.removed_at)
    .sort((a, b) => a.ordinal - b.ordinal || a.id - b.id)[0]?.name ?? null;

/**
 * What the public may know about sending this locked report. The mock provider
 * delivers nothing, so it counts only where demo data is shown. An email with
 * the draft, from before the lock, isn't this report.
 */
export function publicDelivery(
  session: ReportSession,
  env: Pick<Bindings, "SHOW_DEMO_DATA">,
) {
  const { session_reports: report, report_deliveries: delivery } = session;
  if (!delivery || report?.status !== "locked") return null;
  if (delivery.provider === "mock" && !showDemoData(env)) return null;
  const sent = reportDataSchema.shape.ranked_points.safeParse(
    delivery.top5_snapshot,
  );
  if (JSON.stringify(sent.data) !== JSON.stringify(report.ranked_points))
    return null;
  return { status: delivery.status, sent_at: delivery.sent_at };
}
