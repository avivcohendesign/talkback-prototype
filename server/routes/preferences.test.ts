import { Hono } from "hono";
import { beforeEach, expect, it, vi } from "vitest";
import type { AppEnv } from "../env";
import { createFakeSupabase } from "../test/fakeSupabase";
import { preferences } from "./preferences";

// Authentication itself is covered in index.test.ts and middleware/auth.test.ts.
const alice = "11111111-1111-4111-8111-111111111111";
const bob = "22222222-2222-4222-8222-222222222222";
const rpc = vi.fn();
const fake = createFakeSupabase({
  user_committee_prefs: [
    { user_id: alice, committee_id: 42 },
    { user_id: alice, committee_id: -3 },
    { user_id: bob, committee_id: 51 },
  ],
  user_topic_prefs: [
    { user_id: alice, topic_id: "health", topics: { active: true } },
    // Saved by a tab from before the topic became inactive.
    { user_id: alice, topic_id: "foreign-affairs", topics: { active: false } },
    { user_id: bob, topic_id: "education", topics: { active: true } },
  ],
});
vi.mock("../lib/supabase", () => ({
  createAdminClient: () => ({ from: fake.from, rpc }),
}));

function request(id: string, body?: unknown, demo = false) {
  const app = new Hono<AppEnv>();
  app.use("*", async (c, next) => {
    c.set("user", { id, email: "" });
    await next();
  });
  app.route("/api/me/preferences", preferences);
  return app.request(
    `/api/me/preferences?user_id=${bob}`,
    body === undefined
      ? {}
      : {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
    { SHOW_DEMO_DATA: String(demo) },
  );
}

beforeEach(() => {
  rpc.mockReset().mockResolvedValue({ data: true, error: null });
});

const empty = { committee_ids: [], topic_ids: [] };
const selection = { committee_ids: [42], topic_ids: ["health"] };

it("reads only the caller's rows and active topics, including empty lists and the demo policy", async () => {
  expect(await (await request(alice)).json()).toEqual(selection);
  expect(await (await request(bob)).json()).toEqual({
    committee_ids: [51],
    topic_ids: ["education"],
  });
  expect(
    await (await request("33333333-3333-4333-8333-333333333333")).json(),
  ).toEqual(empty);
  expect(await (await request(alice, undefined, true)).json()).toEqual({
    ...selection,
    committee_ids: [-3, 42],
  });
});

it("still saves an inactive topic, so that an old tab can save the rest", async () => {
  const prefs = { ...empty, topic_ids: ["foreign-affairs", "health"] };
  expect((await request(alice, prefs)).status).toBe(200);
  expect(rpc.mock.calls[0][1].p_topic_ids).toEqual(prefs.topic_ids);
});

it("replaces both lists in one call, supports repeats and clears, ignoring a forged owner", async () => {
  for (const prefs of [selection, selection, empty]) {
    const response = await request(alice, {
      ...prefs,
      user_id: bob,
      p_show_demo: true,
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(prefs);
    expect(rpc).toHaveBeenLastCalledWith("replace_user_preferences", {
      p_user_id: alice,
      p_committee_ids: prefs.committee_ids,
      p_topic_ids: prefs.topic_ids,
      p_show_demo: false,
    });
  }
  expect(rpc).toHaveBeenCalledTimes(3);
});

it("rejects invalid shapes and duplicates before calling the database", async () => {
  for (const body of [
    { committee_ids: [42] },
    { ...empty, committee_ids: [0] },
    { ...empty, topic_ids: ["health", "health"] },
  ]) {
    expect((await request(alice, body)).status).toBe(400);
  }
  expect(rpc).not.toHaveBeenCalled();
});

it("returns 400 when the RPC rejects unknown or hidden selections", async () => {
  rpc.mockResolvedValue({ data: false, error: null });
  for (const prefs of [
    { ...empty, topic_ids: ["missing"] },
    { ...empty, committee_ids: [-3] },
  ]) {
    expect((await request(alice, prefs)).status).toBe(400);
  }
});

it("does not return partial preferences if one list is malformed", async () => {
  const broken = createFakeSupabase({
    user_committee_prefs: [{ user_id: alice, committee_id: 42 }],
    user_topic_prefs: [
      { user_id: alice, topic_id: null, topics: { active: true } },
    ],
  });
  const spy = vi.spyOn(fake, "from").mockImplementation(broken.from);
  try {
    const response = await request(alice);
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({
      error: { code: "database_error" },
    });
  } finally {
    spy.mockRestore();
  }
});

it("reports a failed transaction without leaking database details or retrying", async () => {
  rpc.mockResolvedValue({ data: null, error: { message: "internal detail" } });
  const response = await request(alice, selection);
  expect(response.status).toBe(500);
  expect(await response.json()).toMatchObject({
    error: { code: "database_error" },
  });
  expect(rpc).toHaveBeenCalledOnce();
});
