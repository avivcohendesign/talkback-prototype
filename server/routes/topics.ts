import { topicSchema } from "@shared/schemas/topics";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail } from "../lib/errors";
import { createAdminClient } from "../lib/supabase";

/** The topics that are offered today, in order. Null when they can't be read. */
export async function readTopics(db: ReturnType<typeof createAdminClient>) {
  const { data, error } = await db
    .from("topics")
    .select("id,name_he,examples_he,sort_order")
    .eq("active", true)
    .order("sort_order");
  const parsed = topicSchema.array().safeParse(data);
  return error || !parsed.success ? null : parsed.data;
}

export const topics = new Hono<AppEnv>().get("/", async (c) => {
  const list = await readTopics(createAdminClient(c.env));
  if (!list) return fail(c, 500, "database_error", "Could not load topics.");
  return c.json(list);
});
