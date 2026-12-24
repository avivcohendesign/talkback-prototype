import { israelDayRange, sessionSourceUrl } from "@shared/knesset";
import {
  sessionDetailSchema,
  sessionIdParamSchema,
  sessionItemSchema,
  sessionListItemSchema,
  sessionListQuerySchema,
  type Session,
  type SessionItem,
} from "@shared/schemas/sessions";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { createAdminClient } from "../lib/supabase";
import { applyPublicSessionFilter, showDemoData } from "../lib/visibility";
import { requireAuth } from "../middleware/auth";
import { readPreferences } from "./preferences";

const sessionColumns =
  "id,committee_id,knesset_num,number,starts_at,finished_at,location,note,knesset_status_id,is_cancelled,is_demo,change_state,changed_fields,changed_at,committees(name),session_reports(status)";
const agendaColumns =
  "id,item_id,ordinal,name,item_type_id,item_status_id,removed_at";
type SessionRow = Session & {
  committees: { name: string } | null;
  session_items: SessionItem[];
  session_reports: { status: string } | null;
};

export const sessions = new Hono<AppEnv>()
  .get(
    "/",
    validate("query", sessionListQuerySchema),
    (c, next) => (c.req.valid("query").mine ? requireAuth(c, next) : next()),
    async (c) => {
      const filters = c.req.valid("query");
      const db = createAdminClient(c.env);
      const prefs = filters.mine
        ? await readPreferences(db, c.get("user").id, showDemoData(c.env))
        : undefined;
      if (prefs === null)
        return fail(c, 500, "database_error", "Could not load preferences.");
      if (prefs && !prefs.committee_ids.length && !prefs.topic_ids.length)
        return c.json([]);
      // Filter a separate embed so the card still receives every assigned topic.
      const topicJoin = filters.topic_id?.length
        ? ",matching_topics:session_topics!inner(topic_id)"
        : "";
      const selection =
        sessionColumns +
        ",session_topics(topic_id)" +
        topicJoin +
        ",session_items(" +
        agendaColumns +
        ")";
      const selected = db
        .from("sessions")
        .select(selection)
        .is("session_items.removed_at", null);
      let query = applyPublicSessionFilter(selected, c.env);
      if (filters.from)
        query = query.gte(
          "starts_at",
          israelDayRange(filters.from).start.toISOString(),
        );
      if (filters.to)
        query = query.lt(
          "starts_at",
          israelDayRange(filters.to).end.toISOString(),
        );
      if (filters.committee_id?.length)
        query = query.in("committee_id", filters.committee_id);
      if (filters.topic_id?.length)
        query = query.in("matching_topics.topic_id", filters.topic_id);
      const { data, error } = await query
        .order("starts_at")
        .order("id")
        .overrideTypes<
          (SessionRow & { session_topics: { topic_id: string }[] })[],
          { merge: false }
        >();
      const parsed = sessionListItemSchema.array().safeParse(
        data?.map((row) => ({
          ...row,
          committee_name: row.committees?.name,
          source_url: sessionSourceUrl(row.committee_id, row.id),
          report_status: row.session_reports?.status ?? null,
          topic_ids: row.session_topics?.map((topic) => topic.topic_id),
          agenda: row.session_items?.sort(
            (a, b) => a.ordinal - b.ordinal || a.id - b.id,
          ),
        })),
      );
      if (error || !parsed.success)
        return fail(c, 500, "database_error", "Could not load sessions.");
      // One pass over the ordered feed keeps both kinds of matches unique.
      return c.json(
        prefs
          ? parsed.data.filter(
              (session) =>
                prefs.committee_ids.includes(session.committee_id) ||
                session.topic_ids.some((id) => prefs.topic_ids.includes(id)),
            )
          : parsed.data,
      );
    },
  )
  .get("/:id", validate("param", sessionIdParamSchema), async (c) => {
    const { id } = c.req.valid("param");
    const { data, error } = await applyPublicSessionFilter(
      createAdminClient(c.env)
        .from("sessions")
        .select(sessionColumns + ",session_items(" + agendaColumns + ")")
        .eq("id", id),
      c.env,
    )
      .maybeSingle()
      .overrideTypes<SessionRow, { merge: false }>();
    if (error) return fail(c, 500, "database_error", "Could not load session.");
    if (!data) return fail(c, 404, "not_found", "Session not found.");
    const items = sessionItemSchema.array().safeParse(data.session_items);
    const parsed = sessionDetailSchema.safeParse({
      ...data,
      committee_name: data.committees?.name,
      source_url: sessionSourceUrl(data.committee_id, id),
      report_status: data.session_reports?.status ?? null,
      items: items.success
        ? items.data.sort((a, b) => a.ordinal - b.ordinal || a.id - b.id)
        : undefined,
    });
    if (!parsed.success)
      return fail(c, 500, "database_error", "Could not load session.");
    return c.json(parsed.data);
  });
