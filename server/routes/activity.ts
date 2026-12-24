import {
  activityQuerySchema,
  openSessionSchema,
  reportHistorySchema,
  type Activity,
} from "@shared/schemas/activity";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { minParticipants } from "../lib/reports/session";
import { createAdminClient } from "../lib/supabase";
import { showDemoData } from "../lib/visibility";

/*
 * /api/me/activity - the caller's open sessions and report history. AUTH.
 * Owner: Track C. Spec: specs/13-personal-area.md.
 *
 * Personal data: the only user id used here is c.get("user").id.
 */
export const activity = new Hono<AppEnv>().get(
  "/",
  validate("query", activityQuerySchema),
  async (c) => {
    c.header("Cache-Control", "private, no-store");
    const { limit, offset } = c.req.valid("query");
    const db = createAdminClient(c.env);
    const caller = {
      p_user_id: c.get("user").id,
      p_show_demo: showDemoData(c.env),
    };
    const [open, closed] = await Promise.all([
      db.rpc("get_user_open_sessions", {
        ...caller,
        p_min_participants: minParticipants(c.env),
      }),
      db.rpc("get_user_report_history", {
        ...caller,
        p_limit: limit,
        p_offset: offset,
      }),
    ]);
    const sessions = openSessionSchema.array().safeParse(open.data);
    const history = reportHistorySchema.safeParse(closed.data);
    if (open.error || closed.error || !sessions.success || !history.success) {
      console.error("Could not load the personal activity");
      return fail(c, 500, "database_error", "Could not load your activity.");
    }

    const { items, has_more, locked_count, in_top5_count } = history.data;
    // A report may have been locked between the two calls.
    const closedIds = new Set(items.map((item) => item.session_id));
    return c.json({
      summary: { locked_count, in_top5_count },
      open_sessions: sessions.data.filter((s) => !closedIds.has(s.session_id)),
      history: { items, has_more },
    } satisfies Activity);
  },
);
