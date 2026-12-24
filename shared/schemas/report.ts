import { z } from "zod";
import { TOP_TALKBACKS_LIMIT } from "../participation";
import { knessetIdParam, timestamp } from "./common";

/*
 * The committee report (Track C), specs/12-committee-report.md.
 *   GET  /api/sessions/:id/report                  public, optional login
 *   POST /api/internal/reports/:sessionId/send     REPORT_SECRET (D-19)
 *   POST /api/internal/reports/lock-due            REPORT_SECRET
 *
 * PRIVACY (D-12, D-13): nothing here names a person. `viewer` is about the
 * caller only, and is null for everyone else.
 */

export const reportStatusSchema = z.enum(["locked", "insufficient_data"]);
export const reportStateSchema = z.enum([
  "early_draft",
  "live_draft",
  ...reportStatusSchema.options,
]);
export const deliveryStatusSchema = z.enum(["sent", "failed"]);

/** One ranked point, as public.session_report_data() builds it. */
export const reportPointSchema = z.object({
  rank: z.number().int().min(1).max(TOP_TALKBACKS_LIMIT),
  talkback_id: z.uuid(),
  text: z.string(),
  support_count: z.number().int(),
  oppose_count: z.number().int(),
  unsure_count: z.number().int(),
  score: z.number().int(),
  /** Supporters out of all participants, 0-100. */
  support_pct: z.number().int().min(0).max(100),
  source_talkback_ids: z.array(z.uuid()),
});

export const reportCountsSchema = z.object({
  /** Unique people who wrote or voted. */
  participants_count: z.number().int().nonnegative(),
  talkbacks_count: z.number().int().nonnegative(),
  /** Talkbacks with at least one support. */
  qualifying_talkbacks_count: z.number().int().nonnegative(),
});

const pointsSchema = z.array(reportPointSchema).max(TOP_TALKBACKS_LIMIT);

/** What public.session_report_data() returns: the report as it is right now. */
export const reportDataSchema = reportCountsSchema.extend({
  ranked_points: pointsSchema,
});

/** A row of public.session_reports: the immutable snapshot. */
export const storedReportSchema = reportDataSchema.extend({
  session_id: z.number().int(),
  status: reportStatusSchema,
  locked_at: timestamp,
  locked_session_starts_at: timestamp,
});

export const reportViewerSchema = z.object({
  role_tier: z.enum([
    "authored_in_top5",
    "supported_in_top5",
    "participated_only",
  ]),
  authored_top5_ids: z.array(z.uuid()),
  supported_top5_ids: z.array(z.uuid()),
  /** In a live draft: every point above that is mine right now. */
  live_top5_match_ids: z.array(z.uuid()),
});

export const sessionReportSchema = reportCountsSchema.extend({
  state: reportStateSchema,
  session: z.object({
    id: z.number().int(),
    committee_id: z.number().int(),
    committee_name: z.string(),
    /** The first agenda item. Null until the agenda is published. */
    title: z.string().nullable(),
    note: z.string().nullable(),
    /** The current time, which may be later than the one in the report. */
    starts_at: timestamp,
    lock_at: timestamp,
    is_cancelled: z.boolean(),
    source_url: z.url().nullable(),
    rescheduled_after_lock: z.boolean(),
    locked_session_starts_at: timestamp.nullable(),
  }),
  locked_at: timestamp.nullable(),
  /** 0-5 points in D-15 order. Empty unless live_draft or locked. */
  top: pointsSchema,
  /** Only when this locked report was really sent. See the spec. */
  delivery: z
    .object({ status: deliveryStatusSchema, sent_at: timestamp.nullable() })
    .nullable(),
  committee_x_handle: z.string().nullable(),
  viewer: reportViewerSchema.nullable(),
});

/** :sessionId in /api/internal/reports/:sessionId/send */
export const reportSessionParamSchema = z.object({ sessionId: knessetIdParam });

/** The body of the send request. `resend: true` sends again after "sent". */
export const sendReportBodySchema = z.object({
  resend: z.boolean({ error: "ערך לא תקין" }).optional(),
});

export type ReportState = z.infer<typeof reportStateSchema>;
export type ReportPoint = z.infer<typeof reportPointSchema>;
export type ReportData = z.infer<typeof reportDataSchema>;
export type StoredReport = z.infer<typeof storedReportSchema>;
export type ReportViewer = z.infer<typeof reportViewerSchema>;
export type SessionReport = z.infer<typeof sessionReportSchema>;
export type SendReportBody = z.infer<typeof sendReportBodySchema>;
