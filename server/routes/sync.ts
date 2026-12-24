import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail } from "../lib/errors";
import { requestBudget, runSync } from "../lib/knesset/run";
import { collectStableKnesset } from "../lib/knesset/source";
import { createSyncWriter, SyncRunning } from "../lib/knesset/writer";
import { localDiagnosticsOnly } from "../middleware/localDiagnostics";
import { requireSecret } from "../middleware/secret";

export const sync = new Hono<AppEnv>()
  .post(
    "/dry-run",
    localDiagnosticsOnly,
    requireSecret("DIAGNOSTICS_SECRET"),
    async (c) => {
      const budget = requestBudget(fetch);
      try {
        const source = await collectStableKnesset(budget.fetch, new Date());
        return c.json({
          dry_run: true,
          knesset_num: source.knesset_num,
          ...source.counts,
          unmapped_count: source.unmapped.length,
          subrequests: budget.count(),
        });
      } catch {
        return fail(
          c,
          502,
          "knesset_unavailable",
          "Could not verify the source snapshot.",
        );
      }
    },
  )
  .post("/", requireSecret("SYNC_SECRET"), async (c) => {
    if (c.req.query("dry_run") !== undefined)
      return fail(
        c,
        400,
        "invalid_input",
        "Use the local diagnostics route for dry runs.",
      );
    if (c.env.KNESSET_SYNC_WRITE !== "true")
      return fail(c, 503, "sync_write_disabled", "Sync writes are disabled.");

    const budget = requestBudget(fetch, true);
    try {
      return c.json(
        await runSync(
          {
            fetch: budget.fetch,
            db: createSyncWriter(c.env, budget.fetch, budget.finishFetch),
            subrequests: budget.count,
            log: console.error,
          },
          new Date(),
        ),
      );
    } catch (error) {
      if (error instanceof SyncRunning)
        return fail(c, 409, "sync_running", "A sync is already running.");
      if (error instanceof Error && error.message.startsWith("Database"))
        return fail(c, 500, "database_error", "Could not save Knesset data.");
      return fail(
        c,
        502,
        "knesset_unavailable",
        "Could not complete the sync.",
      );
    }
  });
