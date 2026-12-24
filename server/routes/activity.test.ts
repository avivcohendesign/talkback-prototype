import { activitySchema } from "@shared/schemas/activity";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, type FakeSupabase } from "../test/fakeSupabase";

/*
 * GET /api/me/activity through the real app. The database functions are played
 * here; supabase/tests/activity_checks.sql covers the real ones.
 */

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

const session = (session_id: number) => ({
  session_id,
  committee_id: 42,
  committee_name: "ועדת הכספים",
  title: "תקציב 2027",
  starts_at: "2026-12-21T10:00:00+00:00",
});
const open = (session_id: number) => ({
  ...session(session_id),
  lock_at: "2026-12-21T08:00:00+00:00",
  has_authored: true,
  has_supported: false,
  has_voted: false,
  participants_count: 3,
  qualifying_talkbacks_count: 1,
  is_live_draft: true,
  is_locking_pending: false,
});
const closed = (session_id: number) => ({
  ...session(session_id),
  entry_type: "locked",
  role_tier: "authored_in_top5",
  participants_count: 12,
  locked_at: "2026-12-10T08:00:00+00:00",
  is_cancelled: false,
  rescheduled_after_lock: false,
  has_page: true,
});

let calls: Record<string, Record<string, unknown>>;
let answers: Record<string, () => unknown>;

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  calls = {};
  answers = {
    get_user_open_sessions: () => [open(1), open(2)],
    get_user_report_history: () => ({
      locked_count: 1,
      in_top5_count: 1,
      items: [closed(3)],
      has_more: true,
    }),
  };
  fake = createFakeSupabase({}, undefined, undefined, (name, args) => {
    calls[name] = args;
    return answers[name]!();
  });
});

const get = (search = "", user: string | null = "alice", env = {}) =>
  app.request(
    `/api/me/activity${search}`,
    { headers: user ? { Authorization: `Bearer user:${user}` } : {} },
    env,
  );

describe("GET /api/me/activity", () => {
  it("needs a login, and reads nothing without one", async () => {
    expect((await get("", null)).status).toBe(401);
    expect(calls).toEqual({});
  });

  it("returns the caller's activity, and is never cached", async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    const body = await response.json();
    expect(activitySchema.strict().parse(body)).toEqual(body);
    expect(body).toMatchObject({
      summary: { locked_count: 1, in_top5_count: 1 },
      open_sessions: [{ session_id: 1 }, { session_id: 2 }],
      history: { items: [{ session_id: 3 }], has_more: true },
    });
  });

  it("asks only about the caller, whatever the URL says", async () => {
    await get("?user_id=bob&p_user_id=bob");
    expect(calls).toEqual({
      get_user_open_sessions: {
        p_user_id: "alice",
        p_show_demo: false,
        p_min_participants: 5,
      },
      get_user_report_history: {
        p_user_id: "alice",
        p_show_demo: false,
        p_limit: 20,
        p_offset: 0,
      },
    });
  });

  it("uses the configured minimum, the demo setting and the page", async () => {
    await get("?limit=50&offset=40", "alice", {
      REPORT_MIN_PARTICIPANTS: "2",
      SHOW_DEMO_DATA: "true",
    });
    expect(calls.get_user_open_sessions).toMatchObject({
      p_min_participants: 2,
      p_show_demo: true,
    });
    expect(calls.get_user_report_history).toMatchObject({
      p_limit: 50,
      p_offset: 40,
      p_show_demo: true,
    });
  });

  it.each(["?limit=0", "?limit=51", "?limit=x", "?offset=-1", "?offset=1.5"])(
    "refuses %s",
    async (search) => {
      expect((await get(search)).status).toBe(400);
      expect(calls).toEqual({});
    },
  );

  it("drops a field that the database shouldn't have sent", async () => {
    answers.get_user_open_sessions = () => [{ ...open(1), author_id: "bob" }];
    expect(await (await get()).text()).not.toContain("bob");
  });

  it("shows a session once when it's locked between the two calls", async () => {
    answers.get_user_open_sessions = () => [open(3), open(4)];
    const body = activitySchema.parse(await (await get()).json());
    expect(body.open_sessions.map((s) => s.session_id)).toEqual([4]);
    expect(body.history.items.map((s) => s.session_id)).toEqual([3]);
  });

  it.each(["get_user_open_sessions", "get_user_report_history"])(
    "answers 500 when %s fails",
    async (name) => {
      answers[name] = () => {
        throw new Error("secret detail");
      };
      const response = await get();
      expect(response.status).toBe(500);
      expect(await response.text()).not.toContain("secret detail");
    },
  );
});
