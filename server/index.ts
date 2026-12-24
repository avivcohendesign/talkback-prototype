import { Hono } from "hono";
import type { ApiError } from "@shared/index";
import type { AppEnv } from "./env";
import { fail } from "./lib/errors";
import { requireAuth } from "./middleware/auth";
import { activity } from "./routes/activity";
import { freshness } from "./routes/freshness";
import { localDiagnosticsOnly } from "./middleware/localDiagnostics";
import { committees } from "./routes/committees";
import { devStatus } from "./routes/devStatus";
import { explanations, generateExplanation } from "./routes/explanations";
import { health } from "./routes/health";
import { me } from "./routes/me";
import {
  notificationPreferences,
  notifications,
  pushConfig,
  pushSubscriptions,
} from "./routes/notifications";
import { onboarding } from "./routes/onboarding";
import { preferences } from "./routes/preferences";
import { probe } from "./routes/probe";
import { report } from "./routes/report";
import { reportDelivery } from "./routes/reportDelivery";
import { reportPage } from "./routes/reportPage";
import { sessions } from "./routes/sessions";
import { sync } from "./routes/sync";
import { sessionTalkbacks, talkbacks } from "./routes/talkbacks";
import { topics } from "./routes/topics";
import { scheduled } from "./scheduled";

/**
 * This is the server. It runs on Cloudflare Workers, NOT in the browser.
 *
 * Everything it handles lives under /api/*. Every other URL is served by the
 * browser app in client/ (see wrangler.jsonc), except that the report page gets
 * its link preview here.
 *
 * Every route of the MVP is registered here in Phase 1 (D-3), so no track
 * needs to edit this file. Each track fills in its own file in routes/.
 */
const app = new Hono<AppEnv>();

// ---------------------------------------------------------------------------
// 1. Public routes. No login required.
// IMPORTANT: these must stay ABOVE the `app.use` line below. Hono runs things
// in the order you register them, and that order is what makes these public.
//
// The session sub-routes are mounted BEFORE /api/sessions, so
// /api/sessions/:id/talkbacks is never swallowed by /api/sessions/:id.
// ---------------------------------------------------------------------------
app.use("/api/*", async (c, next) => {
  c.header("Cache-Control", "no-store");
  await next();
});
app.route("/api/health", health);
app.route("/api/freshness", freshness);
app.route("/api/dev/status", devStatus);
app.route("/api/committees", committees);
app.route("/api/topics", topics);
app.route("/api/sessions/:id/explanation", explanations);
app.route("/api/sessions/:id/talkbacks", sessionTalkbacks);
app.route("/api/sessions/:id/report", report);
app.route("/api/sessions", sessions);

// ---------------------------------------------------------------------------
// 2. Machine and staff routes. No user login: each router checks its OWN
// bearer secret with requireSecret() (D-8), and fails closed when unset.
// Also ABOVE the `app.use` line, because curl and the GitHub Action have no
// Supabase user.
// ---------------------------------------------------------------------------
app.use("/api/internal/probe-knesset", localDiagnosticsOnly);
app.route("/api/internal/probe-knesset", probe); // DIAGNOSTICS_SECRET
app.route("/api/internal/sync", sync); // SYNC_SECRET
app.route("/api/internal/sessions/:id/explanation", generateExplanation);
app.route("/api/internal/reports", reportDelivery); // REPORT_SECRET

// ---------------------------------------------------------------------------
// 3. Everything registered BELOW this line requires a logged-in user.
// Requests without a valid token get a 401 and never reach the handler.
// ---------------------------------------------------------------------------
app.use("/api/*", requireAuth);

app.route("/api/me/preferences", preferences);
app.route("/api/me/activity", activity);
app.route("/api/me/notifications", notifications);
app.route("/api/me/notification-preferences", notificationPreferences);
app.route("/api/me/push-config", pushConfig);
app.route("/api/me/push-subscriptions", pushSubscriptions);
app.route("/api/me/onboarding", onboarding);
app.route("/api/me", me);
app.route("/api/talkbacks", talkbacks);

// Any /api/* URL we did not define above. Without this, an unknown API URL
// would fall through and return the HTML page, which is very confusing to debug.
app.all("/api/*", (c) =>
  fail(c, 404, "not_found", "There is no such address on the server."),
);

// ---------------------------------------------------------------------------
// 4. Pages. Only the paths in `run_worker_first` (wrangler.jsonc) get here.
// ---------------------------------------------------------------------------
app.get("/sessions/:id/report", reportPage);
app.get("*", (c) => c.env.ASSETS?.fetch(c.req.raw) ?? c.notFound());

app.onError((err, c) => {
  console.error("Unhandled API error", err.name);
  return fail(c, 500, "internal_error", "Something went wrong on the server.");
});

// Proves the @shared alias resolves in the Workers build as well as the browser.
export type { ApiError };

// `scheduled` runs the Cron Triggers. `request` is how the tests call the app.
export default { fetch: app.fetch, scheduled, request: app.request };
