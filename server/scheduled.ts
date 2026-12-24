import type { Bindings } from "./env";
import {
  isQuietTime,
  runProactiveNotifications,
} from "./lib/notifications/schedule";
import { deliverPendingPushes } from "./lib/push/deliver";
import { lockDueReports } from "./lib/reports/sweep";
import { createAdminClient } from "./lib/supabase";

/*
 * The Cron Triggers (D-24, amended by specs/14-notifications.md). Owner: Track C.
 *
 * One job per trigger, so that each has its own 50 requests and 10 ms of CPU,
 * and a failing job doesn't stop the others. Cron runs in UTC: the jobs that
 * care about the hour check it in Israel. The free plan allows 5 triggers.
 *
 * The keys are exactly the `triggers.crons` in wrangler.jsonc.
 */
type Db = ReturnType<typeof createAdminClient>;
type Job = {
  name: string;
  run: (env: Bindings, db: Db, now: Date) => Promise<object>;
};

export const CRON_JOBS: Record<string, Job> = {
  "*/5 * * * *": {
    name: "push",
    run: (env, db, now) =>
      deliverPendingPushes(env, db, { proactive: !isQuietTime(now) }),
  },
  "3-59/10 * * * *": {
    name: "report locks",
    run: (env, db) => {
      // The address in the report's email. A request would bring its own.
      if (!env.APP_URL) throw new Error("APP_URL is not set");
      return lockDueReports(env, db, env.APP_URL);
    },
  },
  "0,30 * * * *": {
    name: "proactive notifications",
    run: (_env, db, now) => runProactiveNotifications(db, now),
  },
};

export async function scheduled(
  { cron, scheduledTime }: Pick<ScheduledController, "cron" | "scheduledTime">,
  env: Bindings,
) {
  const job = CRON_JOBS[cron];
  if (!job) throw new Error(`No job for the cron "${cron}"`);
  try {
    // The planned time, so that a late start doesn't move anyone's 09:00.
    const now = new Date(scheduledTime);
    const result = await job.run(env, createAdminClient(env), now);
    console.log("cron finished", { job: job.name, ...result });
  } catch (error) {
    console.error("cron failed", { job: job.name });
    // Cloudflare then shows the run as failed.
    throw error;
  }
}
