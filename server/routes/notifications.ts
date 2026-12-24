import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  deletePushSubscriptionSchema,
  notificationIdParamSchema,
  notificationItemSchema,
  notificationPreferencesSchema,
  notificationsQuerySchema,
  pushSubscriptionSchema,
  type NotificationsListResponse,
  type PushConfig,
} from "@shared/schemas/notifications";
import { Hono } from "hono";
import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../env";
import { fail, validate } from "../lib/errors";
import { isPushEndpoint } from "../lib/push/endpoint";
import { loadVapid } from "../lib/push/webPush";
import { createAdminClient } from "../lib/supabase";

/*
 * /api/me/notifications, /api/me/notification-preferences, /api/me/push-config
 * and /api/me/push-subscriptions. AUTH.
 * Owner: Track C. Spec: specs/14-notifications.md.
 *
 * Personal data: every query filters by c.get("user").id. The notifications
 * themselves are created in server/lib/notifications/.
 */

const itemColumns = "id,type,title,body,url,is_read,created_at";
const preferenceColumns = "participation_updates,topic_reminders";

const neverCached = createMiddleware<AppEnv>(async (c, next) => {
  c.header("Cache-Control", "private, no-store");
  await next();
});

export const notifications = new Hono<AppEnv>()
  .use(neverCached)

  // GET /api/me/notifications - newest first.
  .get("/", validate("query", notificationsQuerySchema), async (c) => {
    const { limit, offset } = c.req.valid("query");
    const userId = c.get("user").id;
    const db = createAdminClient(c.env);
    const [list, unread] = await Promise.all([
      db
        .from("notifications")
        .select(itemColumns)
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        // One more than asked for, to know whether there are more.
        .range(offset, offset + limit),
      db
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", userId)
        .eq("is_read", false),
    ]);
    const items = notificationItemSchema.array().safeParse(list.data);
    if (list.error || unread.error || unread.count === null || !items.success)
      return fail(c, 500, "database_error", "Could not load notifications.");
    return c.json({
      items: items.data.slice(0, limit),
      unread_count: unread.count,
      has_more: items.data.length > limit,
    } satisfies NotificationsListResponse);
  })

  // POST /api/me/notifications/read-all
  .post("/read-all", async (c) => {
    const { error } = await createAdminClient(c.env)
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", c.get("user").id)
      .eq("is_read", false);
    if (error)
      return fail(c, 500, "database_error", "Could not update notifications.");
    return c.body(null, 204);
  })

  // POST /api/me/notifications/:id/read - someone else's is a 404 too.
  .post(
    "/:id/read",
    validate("param", notificationIdParamSchema),
    async (c) => {
      const { data, error } = await createAdminClient(c.env)
        .from("notifications")
        .update({ is_read: true })
        .eq("id", c.req.valid("param").id)
        .eq("user_id", c.get("user").id)
        .select("id");
      if (error)
        return fail(
          c,
          500,
          "database_error",
          "Could not update the notification.",
        );
      if (!data.length)
        return fail(c, 404, "not_found", "Notification not found.");
      return c.body(null, 204);
    },
  );

export const notificationPreferences = new Hono<AppEnv>()
  .use(neverCached)

  // GET /api/me/notification-preferences
  .get("/", async (c) => {
    const { data, error } = await createAdminClient(c.env)
      .from("notification_preferences")
      .select(preferenceColumns)
      .eq("user_id", c.get("user").id)
      .maybeSingle();
    const saved = notificationPreferencesSchema.safeParse(
      data ?? DEFAULT_NOTIFICATION_PREFERENCES,
    );
    if (error || !saved.success)
      return fail(c, 500, "database_error", "Could not load preferences.");
    return c.json(saved.data);
  })

  // PUT /api/me/notification-preferences - replaces both.
  .put("/", validate("json", notificationPreferencesSchema), async (c) => {
    const preferences = c.req.valid("json");
    const { error } = await createAdminClient(c.env)
      .from("notification_preferences")
      .upsert(
        {
          ...preferences,
          user_id: c.get("user").id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id" },
      );
    if (error)
      return fail(c, 500, "database_error", "Could not save preferences.");
    return c.json(preferences);
  });

export const pushConfig = new Hono<AppEnv>()
  .use(neverCached)

  // GET /api/me/push-config
  .get("/", (c) => {
    const vapid = loadVapid(c.env);
    return c.json({
      supported_by_server: vapid !== null,
      vapid_public_key: vapid?.publicKey ?? null,
    } satisfies PushConfig);
  });

export const pushSubscriptions = new Hono<AppEnv>()
  .use(neverCached)

  // POST /api/me/push-subscriptions - this device. A device belongs to one
  // person, so it moves to whoever subscribed it last.
  .post("/", validate("json", pushSubscriptionSchema), async (c) => {
    const { endpoint, keys, user_agent = null } = c.req.valid("json");
    if (!isPushEndpoint(endpoint))
      return fail(c, 400, "invalid_input", "Unknown push service.");
    const { error } = await createAdminClient(c.env)
      .from("push_subscriptions")
      .upsert(
        {
          endpoint,
          p256dh: keys.p256dh,
          auth: keys.auth,
          user_agent,
          user_id: c.get("user").id,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "endpoint" },
      );
    if (error)
      return fail(c, 500, "database_error", "Could not save the device.");
    return c.body(null, 204);
  })

  // DELETE /api/me/push-subscriptions - 204 also when it's already gone.
  .delete("/", validate("json", deletePushSubscriptionSchema), async (c) => {
    const { error } = await createAdminClient(c.env)
      .from("push_subscriptions")
      .delete()
      .eq("endpoint", c.req.valid("json").endpoint)
      .eq("user_id", c.get("user").id);
    if (error)
      return fail(c, 500, "database_error", "Could not remove the device.");
    return c.body(null, 204);
  });
