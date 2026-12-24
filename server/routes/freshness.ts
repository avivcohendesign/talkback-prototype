import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail } from "../lib/errors";
import { snapshotFreshness } from "../lib/knesset/freshness";
import { createAdminClient } from "../lib/supabase";

export const freshness = new Hono<AppEnv>().get("/", async (c) => {
  const { data, error } = await createAdminClient(c.env)
    .from("sync_runs")
    .select("finished_at")
    .eq("status", "ok")
    .not("published_knesset_num", "is", null)
    .order("finished_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error)
    return fail(
      c,
      503,
      "freshness_unavailable",
      "Could not check data freshness.",
    );
  return c.json(
    snapshotFreshness(
      data?.finished_at ?? null,
      new Date(),
      c.env.SYNC_STALE_SLOTS,
    ),
  );
});
