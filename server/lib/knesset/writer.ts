import { z } from "zod";
import type { Bindings } from "../../env";
import { createAdminClient } from "../supabase";
import type { SyncWriter } from "./types";

export class SyncRunning extends Error {}

const changedCount = z.object({
  sessions_changed: z.number().int().nonnegative(),
});
const runId = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

export function createSyncWriter(
  env: Bindings,
  fetcher: typeof fetch,
  finalFetcher: typeof fetch,
): SyncWriter {
  const db = createAdminClient(env, fetcher);
  const finalDb = createAdminClient(env, finalFetcher);

  return {
    async startRun() {
      const { data, error } = await db.rpc("claim_knesset_sync");
      if (error) throw new Error("Database sync failed: claim");
      if (data === null) throw new SyncRunning();
      const parsed = runId.safeParse(data);
      if (!parsed.success)
        throw new Error("Database sync failed: invalid lease");
      return parsed.data;
    },
    async publish(id, snapshot) {
      const { data, error } = await db.rpc("publish_knesset_snapshot", {
        p_run: id,
        p_knesset: snapshot.knesset_num,
        p_committees: snapshot.committees,
        p_sessions: snapshot.sessions,
        p_items: snapshot.items,
      });
      const parsed = changedCount.safeParse(data);
      if (error || !parsed.success)
        throw new Error("Database sync failed: publish");
      return parsed.data.sessions_changed;
    },
    async refreshTags(id) {
      const { data, error } = await db.rpc("refresh_session_tags", {
        p_run: id,
      });
      if (error || data !== true)
        throw new Error("Topics and groups were not refreshed");
    },
    async fail(id, reason) {
      const { data, error } = await finalDb.rpc("fail_knesset_sync", {
        p_run: id,
        p_error: reason,
      });
      if (error || typeof data !== "boolean")
        throw new Error("Database sync failed: record failure");
      return data;
    },
  };
}
