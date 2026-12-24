import { z } from "zod";
import { timestamp } from "./common";
import { reportViewerSchema } from "./report";

/*
 * The Personal Area (Track C), specs/13-personal-area.md.
 *   GET /api/me/activity?limit=&offset=     login
 *
 * PRIVACY: everything here is about the caller. No other person's id or email,
 * and no text of a suggestion.
 */

export const ACTIVITY_PAGE_SIZE = 20;

export const activityQuerySchema = z.object({
  limit: z.coerce
    .number({ error: "ערך לא תקין" })
    .int("ערך לא תקין")
    .min(1, "ערך לא תקין")
    .max(50, "אפשר לבקש עד 50 פריטים")
    .default(ACTIVITY_PAGE_SIZE),
  offset: z.coerce
    .number({ error: "ערך לא תקין" })
    .int("ערך לא תקין")
    .min(0, "ערך לא תקין")
    .max(100_000, "ערך לא תקין")
    .default(0),
});

const sessionFields = {
  session_id: z.number().int(),
  committee_id: z.number().int(),
  committee_name: z.string(),
  /** The first agenda item, or the session's note. */
  title: z.string().nullable(),
  starts_at: timestamp,
};

/** A session the caller wrote or voted on, whose report isn't locked yet. */
export const openSessionSchema = z.object({
  ...sessionFields,
  lock_at: timestamp,
  has_authored: z.boolean(),
  has_supported: z.boolean(),
  /** Any vote, also "oppose" and "unsure". */
  has_voted: z.boolean(),
  is_live_draft: z.boolean(),
  /** The time to lock has come, and the report isn't locked yet. */
  is_locking_pending: z.boolean(),
});

export const historyItemSchema = z.object({
  ...sessionFields,
  entry_type: z.enum(["locked", "insufficient_data", "cancelled_before_lock"]),
  role_tier: reportViewerSchema.shape.role_tier,
  /** Null for a session that was cancelled before its lock, like locked_at. */
  participants_count: z.number().int().nullable(),
  locked_at: timestamp.nullable(),
  is_cancelled: z.boolean(),
  rescheduled_after_lock: z.boolean(),
  /** Does /sessions/:id/report still exist for the public? */
  has_page: z.boolean(),
});

/** What public.get_user_report_history() returns. */
export const reportHistorySchema = z.object({
  locked_count: z.number().int().nonnegative(),
  in_top5_count: z.number().int().nonnegative(),
  items: z.array(historyItemSchema),
  has_more: z.boolean(),
});

export const activitySchema = z.object({
  /** Over all pages. Only real reports count, never "insufficient_data". */
  summary: reportHistorySchema.pick({
    locked_count: true,
    in_top5_count: true,
  }),
  open_sessions: z.array(openSessionSchema),
  history: reportHistorySchema.pick({ items: true, has_more: true }),
});

export type OpenSession = z.infer<typeof openSessionSchema>;
export type HistoryItem = z.infer<typeof historyItemSchema>;
export type Activity = z.infer<typeof activitySchema>;
