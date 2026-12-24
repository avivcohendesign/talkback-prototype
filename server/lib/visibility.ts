import type { Context } from "hono";
import type { AppEnv, Bindings } from "../env";
import { fail } from "./errors";
import { createAdminClient } from "./supabase";

/*
 * THE public visibility rule for sessions, written once (D-10, D-21).
 *
 * Every public read of sessions, and of anything hanging off a session
 * (items, explanation, talkbacks, report), goes through these helpers.
 * Tracks never write the filters by hand.
 *
 *   - Classified sessions are NEVER public (S-4).
 *   - Real sessions must be verified in the latest complete snapshot.
 *   - Demo sessions (negative ids) require an explicit opt-in.
 *   - A hidden session answers 404, not 403, so we don't reveal it exists.
 */

/** Safe for production when the flag is missing. */
export function showDemoData(env: Pick<Bindings, "SHOW_DEMO_DATA">): boolean {
  return env.SHOW_DEMO_DATA === "true";
}

/** Anything with Supabase's `.eq()` filter, e.g. `supabase.from("sessions").select()`. */
type Filterable<Q> = {
  eq(column: string, value: boolean): Q;
  or(filters: string): Q;
};

/**
 * Adds the public visibility filters to a query on `sessions`.
 *
 *     const query = applyPublicSessionFilter(
 *       supabase.from("sessions").select(COLUMNS),
 *       c.env,
 *     );
 */
export function applyPublicSessionFilter<Q extends Filterable<Q>>(
  query: Q,
  env: Pick<Bindings, "SHOW_DEMO_DATA">,
): Q {
  const filtered = query.eq("is_classified", false);
  return showDemoData(env)
    ? filtered.or("is_demo.eq.true,snapshot_public.eq.true")
    : filtered.eq("is_demo", false).eq("snapshot_public", true);
}

/**
 * Loads one session if, and only if, the public may see it. `data` is null
 * for a missing OR hidden session: answer both with the same 404.
 *
 *     const { data, error } = await findPublicSession(supabase, c.env, id);
 *     if (error) return fail(c, 500, "database_error", "...");
 *     if (!data) return fail(c, 404, "not_found", "...");
 */
export async function findPublicSession(
  supabase: ReturnType<typeof createAdminClient>,
  env: Pick<Bindings, "SHOW_DEMO_DATA">,
  id: number,
  columns = "id",
) {
  const query = supabase.from("sessions").select(columns).eq("id", id);
  return applyPublicSessionFilter(query, env).maybeSingle();
}

/**
 * For routes under /api/sessions/:id/...: answers 404 unless the public may
 * see session `id`, and returns null when it may.
 *
 *     const hidden = await ensurePublicSession(c, id);
 *     if (hidden) return hidden;
 */
export async function ensurePublicSession(c: Context<AppEnv>, id: number) {
  const { data, error } = await findPublicSession(
    createAdminClient(c.env),
    c.env,
    id,
  );
  if (error) {
    console.error("session visibility check failed");
    return fail(c, 500, "database_error", "Could not load the session.");
  }
  if (!data) return fail(c, 404, "not_found", "Session not found.");
  return null;
}
