import { z } from "zod";
import { timestamp } from "./common";

/*
 * Notifications (Track C), specs/14-notifications.md. All need a login:
 *   GET  /api/me/notifications?limit=&offset=
 *   POST /api/me/notifications/:id/read
 *   POST /api/me/notifications/read-all
 *   GET  /api/me/notification-preferences
 *   PUT  /api/me/notification-preferences
 *   GET  /api/me/push-config
 *   POST, DELETE  /api/me/push-subscriptions
 */

export const NOTIFICATIONS_PAGE_SIZE = 20;

export const notificationsQuerySchema = z.object({
  limit: z.coerce
    .number({ error: "ערך לא תקין" })
    .int("ערך לא תקין")
    .min(1, "ערך לא תקין")
    .max(50, "אפשר לבקש עד 50 פריטים")
    .default(NOTIFICATIONS_PAGE_SIZE),
  offset: z.coerce
    .number({ error: "ערך לא תקין" })
    .int("ערך לא תקין")
    .min(0, "ערך לא תקין")
    .max(100_000, "ערך לא תקין")
    .default(0),
});

export const notificationIdParamSchema = z.object({
  id: z.uuid("מזהה לא תקין"),
});

export const notificationItemSchema = z.object({
  id: z.uuid(),
  type: z.enum([
    "report_locked",
    "entered_top5",
    "weekly_digest",
    "reminder_24h",
  ]),
  title: z.string(),
  body: z.string(),
  /** A path inside the app. Never another site. */
  url: z.string().regex(/^\/([^/]|$)/),
  is_read: z.boolean(),
  created_at: timestamp,
});

export const notificationsListSchema = z.object({
  /** Newest first. */
  items: z.array(notificationItemSchema),
  /** Over all pages. */
  unread_count: z.number().int().nonnegative(),
  has_more: z.boolean(),
});

/** Both are on until the person changes them. */
export const DEFAULT_NOTIFICATION_PREFERENCES = {
  participation_updates: true,
  topic_reminders: true,
};

export const notificationPreferencesSchema = z.object({
  participation_updates: z.boolean({ error: "ערך לא תקין" }),
  topic_reminders: z.boolean({ error: "ערך לא תקין" }),
});

export const pushConfigSchema = z.object({
  /** False while the server has no VAPID keys. The UI then hides push. */
  supported_by_server: z.boolean(),
  vapid_public_key: z.string().nullable(),
});

const endpointSchema = z.string("ערך לא תקין").min(1).max(2048);

/** PushSubscription.toJSON(), plus the browser's name. */
export const pushSubscriptionSchema = z.object({
  endpoint: endpointSchema,
  keys: z.object({
    // Base64url of an uncompressed P-256 point, and of 16 bytes.
    p256dh: z.string("ערך לא תקין").regex(/^B[\w-]{86}$/, "ערך לא תקין"),
    auth: z.string("ערך לא תקין").regex(/^[\w-]{22}$/, "ערך לא תקין"),
  }),
  user_agent: z.string().max(500).optional(),
});

export const deletePushSubscriptionSchema = z.object({
  endpoint: endpointSchema,
});

export type PushConfig = z.infer<typeof pushConfigSchema>;
export type PushSubscriptionInput = z.infer<typeof pushSubscriptionSchema>;
export type NotificationItem = z.infer<typeof notificationItemSchema>;
export type NotificationsListResponse = z.infer<typeof notificationsListSchema>;
export type NotificationPreferences = z.infer<
  typeof notificationPreferencesSchema
>;
