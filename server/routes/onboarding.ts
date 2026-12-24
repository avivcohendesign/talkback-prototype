import {
  onboardingStateSchema,
  type OnboardingState,
} from "@shared/schemas/onboarding";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../env";
import { fail } from "../lib/errors";
import { createAdminClient } from "../lib/supabase";

/*
 * /api/me/onboarding - whether the caller finished the first-run flow. AUTH.
 * Owner: Track C. Spec: specs/15-onboarding.md.
 *
 * Personal data: the only user id used here is c.get("user").id. Nothing in
 * the address or in a body says whose row it is.
 */

const neverCached = createMiddleware<AppEnv>(async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  await next();
});

/** No row means "not yet". Null when the database failed. */
async function readState(
  db: ReturnType<typeof createAdminClient>,
  userId: string,
): Promise<OnboardingState | null> {
  const { data, error } = await db
    .from("user_onboarding")
    .select("completed_at")
    .eq("user_id", userId)
    .maybeSingle();
  const state = onboardingStateSchema.safeParse(data ?? { completed_at: null });
  return error || !state.success ? null : state.data;
}

export const onboarding = new Hono<AppEnv>()
  .use(neverCached)

  // GET /api/me/onboarding
  .get("/", async (c) => {
    const state = await readState(createAdminClient(c.env), c.get("user").id);
    if (!state)
      return fail(c, 500, "database_error", "Could not load onboarding.");
    return c.json(state);
  })

  // POST /api/me/onboarding/complete - no body. The first call stores the time,
  // and every later one answers with that same time.
  .post("/complete", async (c) => {
    const db = createAdminClient(c.env);
    const userId = c.get("user").id;
    const { data, error } = await db
      .from("user_onboarding")
      .insert({ user_id: userId })
      .select("completed_at")
      .maybeSingle();
    // unique_violation: this person already finished, here or on another device.
    const state =
      error?.code === "23505"
        ? await readState(db, userId)
        : error
          ? null
          : (onboardingStateSchema.safeParse(data).data ?? null);
    if (!state?.completed_at) {
      console.error("onboarding complete failed", { code: error?.code });
      return fail(c, 500, "database_error", "Could not save onboarding.");
    }
    return c.json(state);
  });
