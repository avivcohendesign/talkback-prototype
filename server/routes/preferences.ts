import {
  preferencesSchema,
  updatePreferencesSchema,
} from "@shared/schemas/preferences";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { createAdminClient } from "../lib/supabase";
import { showDemoData } from "../lib/visibility";

export async function readPreferences(
  db: ReturnType<typeof createAdminClient>,
  userId: string,
  includeDemo: boolean,
) {
  const [committees, topics] = await Promise.all([
    db
      .from("user_committee_prefs")
      .select("committee_id")
      .eq("user_id", userId)
      .order("committee_id"),
    db
      .from("user_topic_prefs")
      .select("topic_id,topics(active)")
      .eq("user_id", userId)
      .order("topic_id")
      .overrideTypes<
        { topic_id: string; topics: { active: boolean } }[],
        { merge: false }
      >(),
  ]);
  const prefs = preferencesSchema.safeParse({
    committee_ids: committees.data
      ?.map((row) => row.committee_id)
      .filter((id) => id > 0 || includeDemo),
    // A tab from before a topic became inactive may still save it. Leaving it
    // out here means that the next save removes it.
    topic_ids: topics.data
      ?.filter((row) => row.topics.active)
      .map((row) => row.topic_id),
  });

  return committees.error || topics.error || !prefs.success ? null : prefs.data;
}

/*
 * /api/me/preferences - the "שלי" committees and topics. AUTH. Owner: Track A.
 *
 * Personal data: every query filters by c.get("user").id.
 */
export const preferences = new Hono<AppEnv>()

  // GET /api/me/preferences
  .get("/", async (c) => {
    const db = createAdminClient(c.env);
    const userId = c.get("user").id;
    const prefs = await readPreferences(db, userId, showDemoData(c.env));
    if (!prefs)
      return fail(c, 500, "database_error", "Could not load preferences.");
    return c.json(prefs);
  })

  // PUT /api/me/preferences - replaces both lists.
  .put("/", validate("json", updatePreferencesSchema), async (c) => {
    const prefs = c.req.valid("json");
    const { data, error } = await createAdminClient(c.env).rpc(
      "replace_user_preferences",
      {
        p_user_id: c.get("user").id,
        p_committee_ids: prefs.committee_ids,
        p_topic_ids: prefs.topic_ids,
        p_show_demo: showDemoData(c.env),
      },
    );
    if (!error && data === false)
      return fail(
        c,
        400,
        "invalid_input",
        "אחת הוועדות או אחד הנושאים שנבחרו אינם זמינים.",
      );
    if (error || data !== true)
      return fail(c, 500, "database_error", "Could not save preferences.");
    return c.json(prefs);
  });
