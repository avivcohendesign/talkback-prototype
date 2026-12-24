import { sessionIdParamSchema } from "@shared/schemas/sessions";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { loadReport } from "../lib/reports/load";
import { createAdminClient } from "../lib/supabase";
import { optionalAuth } from "../middleware/auth";

/*
 * GET /api/sessions/:id/report - the public committee report. Owner: Track C.
 * See specs/12-committee-report.md.
 *
 * Public, with an optional login that fills `viewer` for the caller only.
 * Never return an author or a voter (D-12/D-13).
 */
export const report = new Hono<AppEnv>().get(
  "/",
  validate("param", sessionIdParamSchema),
  optionalAuth,
  async (c) => {
    const { id } = c.req.valid("param");
    // Typed as always there, but optionalAuth leaves it out for a guest.
    const user = c.get("user") as AppEnv["Variables"]["user"] | undefined;
    try {
      const found = await loadReport(c.env, createAdminClient(c.env), id, {
        origin: new URL(c.req.url).origin,
        userId: user?.id,
      });
      return found
        ? c.json(found)
        : fail(c, 404, "not_found", "Session not found.");
    } catch (error) {
      console.error("report failed", error instanceof Error && error.name);
      return fail(c, 500, "database_error", "Could not load the report.");
    }
  },
);
