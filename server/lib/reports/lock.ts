import { storedReportSchema } from "@shared/schemas/report";
import { z } from "zod";
import type { Bindings } from "../../env";
import { onReportLocked } from "./postLock";
import { minParticipants, type Db } from "./session";

const lockResultSchema = z.object({
  outcome: z.enum([
    "newly_locked",
    "already_locked",
    "not_found",
    "cancelled",
    "not_due",
  ]),
  newly_locked: z.boolean(),
  report: storedReportSchema.nullable(),
});

/**
 * Locks one report and runs the post-lock hook. Safe to call at the same time
 * from two places: the database locks once, and only that caller runs the hook.
 * Throws when the database fails.
 */
export async function lockReport(
  env: Bindings,
  db: Db,
  sessionId: number,
  origin: string,
) {
  const { data, error } = await db.rpc("lock_session_report", {
    p_session_id: sessionId,
    p_min_participants: minParticipants(env),
  });
  if (error) throw new Error("Could not lock the report");
  const result = lockResultSchema.parse(data);
  const email =
    result.newly_locked && result.report
      ? await onReportLocked(env, db, result.report, origin)
      : null;
  return { ...result, email };
}
