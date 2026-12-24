import {
  committeeIdParamSchema,
  committeeListQuerySchema,
  committeeSchema,
} from "@shared/schemas/committees";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { createAdminClient } from "../lib/supabase";
import { showDemoData } from "../lib/visibility";

const columns =
  "id,knesset_num,name,type_id,type_desc,category_desc,parent_committee_id,start_date,finish_date,is_demo";

export const committees = new Hono<AppEnv>()
  .get("/", validate("query", committeeListQuerySchema), async (c) => {
    const db = createAdminClient(c.env);
    let { knesset_num } = c.req.valid("query");
    if (!knesset_num) {
      const latest = await db
        .from("sync_runs")
        .select("published_knesset_num")
        .eq("status", "ok")
        .not("published_knesset_num", "is", null)
        .order("finished_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (latest.error)
        return fail(c, 500, "database_error", "Could not load committees.");
      knesset_num = latest.data?.published_knesset_num;
      if (knesset_num === undefined || knesset_num === null) {
        const legacy = await db
          .from("committees")
          .select("knesset_num")
          .eq("is_demo", false)
          .order("knesset_num", { ascending: false })
          .limit(1)
          .maybeSingle();
        if (legacy.error)
          return fail(c, 500, "database_error", "Could not load committees.");
        knesset_num = legacy.data?.knesset_num;
      }
    }
    let query = db.from("committees").select(columns);
    if (!showDemoData(c.env)) query = query.eq("is_demo", false);
    if (knesset_num !== undefined) query = query.eq("knesset_num", knesset_num);
    const { data, error } = await query.order("id");
    const parsed = committeeSchema.array().safeParse(data);
    if (error || !parsed.success)
      return fail(c, 500, "database_error", "Could not load committees.");
    return c.json(parsed.data);
  })
  .get("/:id", validate("param", committeeIdParamSchema), async (c) => {
    let query = createAdminClient(c.env)
      .from("committees")
      .select(columns)
      .eq("id", c.req.valid("param").id);
    if (!showDemoData(c.env)) query = query.eq("is_demo", false);
    const { data, error } = await query.maybeSingle();
    if (error)
      return fail(c, 500, "database_error", "Could not load committee.");
    if (!data) return fail(c, 404, "not_found", "Committee not found.");
    const parsed = committeeSchema.safeParse(data);
    if (!parsed.success)
      return fail(c, 500, "database_error", "Could not load committee.");
    return c.json(parsed.data);
  });
