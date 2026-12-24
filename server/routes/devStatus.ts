import { Hono } from "hono";
import type { AppEnv } from "../env";
import { createAdminClient } from "../lib/supabase";
import { showDemoData } from "../lib/visibility";

import { localDiagnosticsOnly } from "../middleware/localDiagnostics";

export const devStatus = new Hono<AppEnv>().get(
  "/",
  localDiagnosticsOnly,
  async (c) => {
    const gemini =
      c.env.GEMINI_API_KEY &&
      /^gemini-[a-z0-9.-]+$/.test(c.env.GEMINI_MODEL ?? "")
        ? "configured"
        : c.env.GEMINI_API_KEY
          ? "missing_model"
          : "missing_key";
    const status = {
      backend: "ok",
      gemini,
      provider: c.env.AI_PROVIDER === "gemini" ? "gemini" : "mock",
      show_demo: showDemoData(c.env),
      sync_write_enabled: c.env.KNESSET_SYNC_WRITE === "true",
    };
    if (!c.env.SUPABASE_URL || !c.env.SUPABASE_SECRET_KEY)
      return c.json({ ...status, database: "unconfigured" });
    const db = createAdminClient(c.env);
    const now = new Date().toISOString();
    const counts = await Promise.all(
      [false, true].map(async (demo) => {
        const [committees, sessions, upcoming, items] = await Promise.all([
          db
            .from("committees")
            .select("id", { count: "exact", head: true })
            .eq("is_demo", demo),
          db
            .from("sessions")
            .select("id", { count: "exact", head: true })
            .eq("is_demo", demo)
            .eq("is_classified", false),
          db
            .from("sessions")
            .select("id", { count: "exact", head: true })
            .eq("is_demo", demo)
            .eq("is_classified", false)
            .gt("starts_at", now),
          db
            .from("session_items")
            .select("id,sessions!inner(id)", { count: "exact", head: true })
            .eq("sessions.is_demo", demo)
            .eq("sessions.is_classified", false)
            .is("removed_at", null),
        ]);
        return [committees, sessions, upcoming, items].map((result) =>
          result.error ? null : result.count,
        );
      }),
    );
    const [last, lastSuccess] = await Promise.all([
      db
        .from("sync_runs")
        .select("status,started_at,finished_at,error")
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from("sync_runs")
        .select("finished_at,sessions_upserted,items_upserted")
        .eq("status", "ok")
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);
    const lastRun = last.data;
    const error = lastRun?.error;
    const syncError = !error
      ? null
      : error.startsWith("Database sync failed:")
        ? "database"
        : error.includes("budget exhausted")
          ? "budget"
          : error === "Concurrent sync"
            ? "overlap"
            : error.includes("timed out") || error.includes("timeout")
              ? "timeout"
              : error.includes("Knesset")
                ? "source"
                : "unknown";
    const completedAt = lastSuccess.data?.finished_at;
    return c.json({
      ...status,
      database:
        counts.flat().includes(null) || last.error || lastSuccess.error
          ? "error"
          : "ok",
      counts,
      last_sync: lastRun
        ? {
            status: lastRun.status,
            started_at: lastRun.started_at,
            finished_at: lastRun.finished_at,
            error: syncError,
          }
        : null,
      last_successful_sync: lastSuccess.data,
      data_age_minutes: completedAt
        ? Math.max(
            0,
            Math.floor((Date.parse(now) - Date.parse(completedAt)) / 60_000),
          )
        : null,
      sync_read_ok: !last.error && !lastSuccess.error,
    });
  },
);
