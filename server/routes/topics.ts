import { topicSchema } from "@shared/schemas/topics";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail } from "../lib/errors";
import { createAdminClient } from "../lib/supabase";

export const topics = new Hono<AppEnv>().get("/", async (c) => {
  const { data, error } = await createAdminClient(c.env)
    .from("topics")
    .select("id,name_he,sort_order")
    .order("sort_order");
  const parsed = topicSchema.array().safeParse(data);
  if (error || !parsed.success)
    return fail(c, 500, "database_error", "Could not load topics.");
  return c.json(parsed.data);
});
