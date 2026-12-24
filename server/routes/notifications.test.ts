import { notificationsListSchema } from "@shared/schemas/notifications";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, type FakeSupabase } from "../test/fakeSupabase";

/* The notification routes (specs/14-notifications.md), through the real app. */

let fake: FakeSupabase;
vi.mock("../lib/supabase", () => ({ createAdminClient: () => fake }));
vi.mock("../middleware/auth", async (original) => {
  const { createMiddleware } = await import("hono/factory");
  const { fail } = await import("../lib/errors");
  return {
    ...(await original<typeof import("../middleware/auth")>()),
    // "Bearer user:<id>" stands for a verified token of that user.
    requireAuth: createMiddleware(async (c, next) => {
      const id = /^Bearer user:(.+)$/.exec(c.req.header("Authorization") ?? "");
      if (!id) return fail(c, 401, "unauthorized", "");
      c.set("user", { id: id[1], email: "reader@example.com" });
      await next();
    }),
  };
});
const { default: app } = await import("../index");

const uuid = (n: number) =>
  `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const row = (n: number, user_id = "alice", changes = {}) => ({
  id: uuid(n),
  user_id,
  type: "report_locked",
  title: `כותרת ${n}`,
  body: "תוכן",
  url: "/sessions/101/report",
  is_read: false,
  push_status: "skipped",
  created_at: `2026-12-14T10:00:0${n}.000Z`,
  ...changes,
});

let tables: Record<string, Record<string, unknown>[]>;
beforeEach(() => {
  tables = {
    notifications: [
      row(1),
      row(2, "alice", { is_read: true }),
      row(3),
      row(4, "bob"),
    ],
    notification_preferences: [],
    push_subscriptions: [],
  };
  fake = createFakeSupabase(tables);
});

const call = (
  method: string,
  path: string,
  {
    user = "alice" as string | null,
    body = undefined as unknown,
    env = {} as Record<string, string>,
  } = {},
) =>
  app.request(
    `/api/me/${path}`,
    {
      method,
      headers: {
        ...(user ? { Authorization: `Bearer user:${user}` } : {}),
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );
const read = (n: number) =>
  tables.notifications!.find((r) => r.id === uuid(n))!.is_read;
const list = async (search = "", user = "alice") =>
  notificationsListSchema.parse(
    await (await call("GET", `notifications${search}`, { user })).json(),
  );

const DEVICE = {
  endpoint: "https://fcm.googleapis.com/fcm/send/device-1",
  keys: {
    p256dh:
      "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
    auth: "BTBZMqHH6r4Tts7J_aSIgg",
  },
  user_agent: "Browser",
};

const ROUTES: [string, string, unknown?][] = [
  ["GET", "notifications"],
  ["POST", `notifications/${uuid(1)}/read`],
  ["POST", "notifications/read-all"],
  ["GET", "notification-preferences"],
  [
    "PUT",
    "notification-preferences",
    { participation_updates: false, topic_reminders: false },
  ],
  ["GET", "push-config"],
  ["POST", "push-subscriptions", DEVICE],
  ["DELETE", "push-subscriptions", { endpoint: DEVICE.endpoint }],
];

describe("every route", () => {
  it.each(ROUTES)("%s %s needs a login", async (method, path, body) => {
    expect((await call(method, path, { user: null, body })).status).toBe(401);
    expect(read(1)).toBe(false);
    expect(tables.notification_preferences).toEqual([]);
    expect(tables.push_subscriptions).toEqual([]);
  });

  it.each(ROUTES)("%s %s is never cached", async (method, path, body) => {
    const response = await call(method, path, { body });
    expect([200, 204]).toContain(response.status);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });
});

describe("GET /api/me/notifications", () => {
  it("lists only mine, newest first, without internal fields", async () => {
    const body = await (await call("GET", "notifications")).json();
    expect(notificationsListSchema.strict().parse(body)).toEqual(body);
    expect(body).toMatchObject({
      items: [{ id: uuid(3) }, { id: uuid(2) }, { id: uuid(1) }],
      unread_count: 2,
      has_more: false,
    });
    expect(JSON.stringify(body)).not.toMatch(/push_status|user_id/);
  });

  it("pages, and counts the unread on all pages", async () => {
    const first = await list("?limit=2");
    expect(first.items.map((i) => i.id)).toEqual([uuid(3), uuid(2)]);
    expect(first).toMatchObject({ unread_count: 2, has_more: true });
    const second = await list("?limit=2&offset=2");
    expect(second.items.map((i) => i.id)).toEqual([uuid(1)]);
    expect(second).toMatchObject({ unread_count: 2, has_more: false });
  });

  it("is empty for someone without notifications", async () => {
    expect(await list("", "carol")).toEqual({
      items: [],
      unread_count: 0,
      has_more: false,
    });
  });

  it.each(["?limit=0", "?limit=51", "?offset=-1"])(
    "refuses %s",
    async (search) =>
      expect((await call("GET", `notifications${search}`)).status).toBe(400),
  );
});

describe("marking as read", () => {
  it("marks one of mine, also twice", async () => {
    for (let i = 0; i < 2; i++)
      expect((await call("POST", `notifications/${uuid(1)}/read`)).status).toBe(
        204,
      );
    expect([read(1), read(3), read(4)]).toEqual([true, false, false]);
  });

  it("answers the same 404 for someone else's and for a missing one", async () => {
    const other = await call("POST", `notifications/${uuid(4)}/read`);
    const missing = await call("POST", `notifications/${uuid(9)}/read`);
    expect([other.status, missing.status]).toEqual([404, 404]);
    expect(await other.json()).toEqual(await missing.json());
    expect(read(4)).toBe(false);
    expect((await call("POST", "notifications/nope/read")).status).toBe(400);
  });

  it("marks all of mine and nobody else's", async () => {
    expect((await call("POST", "notifications/read-all")).status).toBe(204);
    expect([read(1), read(2), read(3), read(4)]).toEqual([
      true,
      true,
      true,
      false,
    ]);
  });
});

describe("preferences", () => {
  const get = async (user: string) =>
    (await call("GET", "notification-preferences", { user })).json();

  it("are both on by default, and saved per person", async () => {
    const on = { participation_updates: true, topic_reminders: true };
    expect(await get("alice")).toEqual(on);
    const changed = { participation_updates: true, topic_reminders: false };
    for (const body of [
      { participation_updates: false, topic_reminders: false },
      { ...changed, user_id: "bob" },
    ])
      expect(
        (await call("PUT", "notification-preferences", { body })).status,
      ).toBe(200);
    expect(await get("alice")).toEqual(changed);
    expect(await get("bob")).toEqual(on);
    expect(tables.notification_preferences).toHaveLength(1);
  });

  it.each([{}, { participation_updates: true }, { topic_reminders: "yes" }])(
    "refuses %j",
    async (body) => {
      const response = await call("PUT", "notification-preferences", { body });
      expect(response.status).toBe(400);
      expect(tables.notification_preferences).toEqual([]);
    },
  );
});

describe("push", () => {
  const save = (body: unknown, user = "alice") =>
    call("POST", "push-subscriptions", { user, body });
  const remove = (user: string) =>
    call("DELETE", "push-subscriptions", {
      user,
      body: { endpoint: DEVICE.endpoint },
    });

  it("tells the browser the public key only", async () => {
    const config = async (env?: Record<string, string>) =>
      (await call("GET", "push-config", { env })).json();
    expect(await config()).toEqual({
      supported_by_server: false,
      vapid_public_key: null,
    });
    const env = {
      VAPID_PUBLIC_KEY: DEVICE.keys.p256dh,
      VAPID_PRIVATE_KEY: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
      APP_URL: "https://talkback.example",
    };
    expect(await config(env)).toEqual({
      supported_by_server: true,
      vapid_public_key: env.VAPID_PUBLIC_KEY,
    });
  });

  it("saves a device once, and moves it to the next person", async () => {
    for (const user of ["alice", "alice", "bob"])
      expect((await save({ ...DEVICE, user_id: "carol" }, user)).status).toBe(
        204,
      );
    expect(tables.push_subscriptions).toEqual([
      {
        endpoint: DEVICE.endpoint,
        ...DEVICE.keys,
        user_agent: "Browser",
        user_id: "bob",
        updated_at: expect.any(String),
      },
    ]);
  });

  it("removes only my device, also twice", async () => {
    await save(DEVICE);
    expect((await remove("bob")).status).toBe(204);
    expect(tables.push_subscriptions).toHaveLength(1);
    for (let i = 0; i < 2; i++)
      expect((await remove("alice")).status).toBe(204);
    expect(tables.push_subscriptions).toEqual([]);
  });

  it.each([
    { ...DEVICE, endpoint: "https://evil.example/push" },
    { ...DEVICE, endpoint: "http://fcm.googleapis.com/x" },
    { ...DEVICE, endpoint: "https://169.254.169.254/" },
    { ...DEVICE, endpoint: undefined },
    { ...DEVICE, keys: { ...DEVICE.keys, auth: "short" } },
    { ...DEVICE, keys: { ...DEVICE.keys, p256dh: "short" } },
    { endpoint: DEVICE.endpoint },
  ])("refuses %j", async (body) => {
    expect((await save(body)).status).toBe(400);
    expect(tables.push_subscriptions).toEqual([]);
  });
});
