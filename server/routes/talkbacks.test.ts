import { PARTICIPATION_ERROR, rankTop5 } from "@shared/participation";
import {
  myParticipationSchema,
  sessionTalkbacksSchema,
  TALKBACK_TOO_SHORT,
  talkbackSchema,
} from "@shared/schemas/talkbacks";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv, Bindings } from "../env";
import { createFakeSupabase, type FakeSupabase } from "../test/fakeSupabase";

/*
 * Suggestions on a session (specs/10-session-suggestions.md) and voting on
 * them (specs/11-session-voting.md). The fake plays the part of the triggers
 * and the length check; the real ones are covered by
 * supabase/tests/participation_checks.sql. That every /api/talkbacks route
 * needs a login is covered in index.test.ts.
 */

let fake: FakeSupabase;
vi.mock("../lib/supabase", () => ({ createAdminClient: () => fake }));
const { sessionTalkbacks, talkbacks } = await import("./talkbacks");

const alice = "11111111-1111-4111-8111-111111111111";
const bob = "22222222-2222-4222-8222-222222222222";
const carol = "33333333-3333-4333-8333-333333333333";
const uuid = (n: number) =>
  `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

const NOW = new Date("2026-12-14T10:00:00Z");
const hoursAgo = (hours: number) =>
  new Date(NOW.getTime() - hours * 3_600_000).toISOString();
const TEXT = "מה התוכנית לטיפול בעומס בבתי החולים?";

const OPEN = 101;
const CLASSIFIED = 102;
const UNVERIFIED = 103;
const CANCELLED = 104;
const CUTOFF = 105;
const OTHER_OPEN = 106;
const LOCKED = 107;
const MISSING = 999;

const session = (id: number, changes = {}) => ({
  id,
  is_classified: false,
  is_demo: false,
  snapshot_public: true,
  is_cancelled: false,
  starts_at: "2026-12-20T07:00:00Z",
  ...changes,
});

const talkback = (n: number, changes = {}) => ({
  id: uuid(n),
  session_id: OPEN,
  author_id: alice,
  body: TEXT,
  support_count: 0,
  oppose_count: 0,
  unsure_count: 0,
  score: 0,
  created_at: hoursAgo(1),
  ...changes,
});
type Row = ReturnType<typeof talkback>;

let rows: Row[];
let tables: Record<string, Record<string, unknown>[]>;
/** Set to make the next insert fail with this database error. */
let insertError: { code?: string; message: string } | null;
/** The same for the next write to talkback_votes. */
let voteError: { code?: string; message: string } | null;

function setRows(next: Row[]) {
  rows = tables.talkbacks = next;
}

const vote = (n: number, value: string, user_id = alice) => ({
  talkback_id: uuid(n),
  user_id,
  vote: value,
});
const setVotes = (...votes: ReturnType<typeof vote>[]) => {
  tables.talkback_votes = votes;
};

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.spyOn(console, "error").mockImplementation(() => {});
  insertError = voteError = null;
  tables = {
    sessions: [
      session(OPEN),
      session(OTHER_OPEN),
      session(CLASSIFIED, { is_classified: true }),
      session(UNVERIFIED, { snapshot_public: false }),
      session(CANCELLED, { is_cancelled: true }),
      // Exactly 2 hours before the start: participation just closed.
      session(CUTOFF, { starts_at: hoursAgo(-2) }),
      // Rescheduled after its report was locked.
      session(LOCKED),
    ],
    session_reports: [{ session_id: LOCKED }],
  };
  setRows([]);
  setVotes();
  const onInsert = (_table: string, row: Record<string, unknown>) => {
    if (insertError) return { error: insertError };
    const mine = tables.talkbacks!.filter(
      (t) => t.session_id === row.session_id && t.author_id === row.author_id,
    );
    if (mine.length >= 3)
      return { error: { code: "P0001", message: "limit_reached" } };
    const length = [...(row.body as string)].length;
    if (length < 10 || length > 1000)
      return { error: { code: "23514", message: "violates check constraint" } };
    return talkback(900, { ...row, created_at: NOW.toISOString() });
  };
  fake = createFakeSupabase(tables, onInsert, (table, { before, after }) => {
    // talkbacks_before_delete
    if (table === "talkbacks")
      return [CUTOFF, LOCKED].includes(before?.session_id as number)
        ? { code: "P0001", message: "participation_closed" }
        : undefined;
    if (table !== "talkback_votes") return undefined;
    if (voteError) return voteError;
    // talkback_votes_count: the counts follow the votes.
    const target = rows.find((t) => t.id === (after ?? before)!.talkback_id)!;
    for (const [changed, by] of [
      [before, -1],
      [after, 1],
    ] as const)
      if (changed)
        target[`${changed.vote as "support" | "oppose" | "unsure"}_count`] +=
          by;
    target.score = target.support_count - target.oppose_count;
    return undefined;
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

async function request(
  method: string,
  path: string,
  {
    user = alice,
    body,
    env = { TALKBACK_WRITE: "true" },
  }: { user?: string; body?: unknown; env?: Partial<Bindings> } = {},
) {
  const app = new Hono<AppEnv>();
  app.route("/api/sessions/:id/talkbacks", sessionTalkbacks);
  app.use("*", async (c, next) => {
    c.set("user", { id: user, email: "alice@example.com" });
    await next();
  });
  app.route("/api/talkbacks", talkbacks);
  const response = await app.request(
    path,
    {
      method,
      headers: { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    env,
  );
  const text = await response.text();
  // D-12/D-13, on every response in this file.
  for (const secret of [
    "author_id",
    "user_id",
    alice,
    bob,
    carol,
    "@example.com",
  ])
    expect(text).not.toContain(secret);
  return {
    status: response.status,
    json: text ? JSON.parse(text) : undefined,
  };
}

const list = (id: number, env?: Partial<Bindings>) =>
  request("GET", `/api/sessions/${id}/talkbacks`, { env });
const post = (
  body: Record<string, unknown> = {},
  options: { user?: string; env?: Partial<Bindings> } = {},
) =>
  request("POST", "/api/talkbacks", {
    body: { session_id: OPEN, body: TEXT, ...body },
    ...options,
  });
const inserts = () => rows.filter((row) => row.id === uuid(900)).length;

describe("GET /api/sessions/:id/talkbacks", () => {
  it("lists the session's suggestions in D-15 order, through every tie", async () => {
    const counted = (
      n: number,
      support_count: number,
      oppose_count: number,
      changes = {},
    ) =>
      talkback(n, {
        support_count,
        oppose_count,
        score: support_count - oppose_count,
        ...changes,
      });
    // Expected order: by score; 2 before 3 by support; 4, 5, 6 by time, then id.
    setRows([
      counted(9, 5, 5, { session_id: OTHER_OPEN }),
      counted(8, 1, 3),
      counted(7, 0, 0, { unsure_count: 9 }),
      counted(6, 2, 0, { created_at: hoursAgo(3) }),
      counted(5, 2, 0, { created_at: hoursAgo(3), author_id: bob }),
      counted(4, 2, 0, { created_at: hoursAgo(5) }),
      counted(3, 4, 0, { created_at: hoursAgo(9) }),
      counted(2, 5, 1, { author_id: bob }),
    ]);
    const { status, json } = await list(OPEN);
    expect(status).toBe(200);
    expect(sessionTalkbacksSchema.parse(json)).toEqual(json);
    const listed: Row[] = json.talkbacks;
    expect(listed.map((t) => t.id)).toEqual([2, 3, 4, 5, 6, 7, 8].map(uuid));
    // The Top 5 is the same order without the unsupported ones.
    const supported = listed.filter((t) => t.support_count >= 1);
    expect(supported.slice(0, 5)).toEqual(rankTop5([...listed].reverse()));
  });

  it("selects explicit public columns", async () => {
    await list(OPEN);
    const query = fake.queries.find((q) => q.table === "talkbacks");
    expect(query?.selection?.split(",").sort()).toEqual(
      Object.keys(talkbackSchema.shape).sort(),
    );
  });

  it.each([
    ["true", true],
    ["false", false],
    ["TRUE", false],
    ["1", false],
    [undefined, false],
  ])("TALKBACK_WRITE=%s gives posting_enabled %s", async (flag, expected) => {
    const { json } = await list(OPEN, { TALKBACK_WRITE: flag });
    expect(json.posting_enabled).toBe(expected);
  });
});

describe("hidden sessions", () => {
  it.each([CLASSIFIED, UNVERIFIED, MISSING, -5])(
    "session %i answers 404 to the list, mine and posting",
    async (id) => {
      for (const { status, json } of [
        await list(id),
        await request("GET", `/api/talkbacks/mine?session_id=${id}`),
        await post({ session_id: id }),
      ]) {
        expect(status).toBe(404);
        expect(json.error.code).toBe("not_found");
      }
      expect(rows).toEqual([]);
    },
  );
});

describe("POST /api/talkbacks", () => {
  it("answers 201, with the author from the token and not from the body", async () => {
    const { status, json } = await post({
      author_id: bob,
      support_count: 50,
      body: `  ${TEXT}  `,
    });
    expect(status).toBe(201);
    expect(talkbackSchema.parse(json)).toEqual(json);
    expect(json).toMatchObject({ session_id: OPEN, body: TEXT });
    expect(rows).toMatchObject([
      { author_id: alice, body: TEXT, support_count: 0 },
    ]);
  });

  it.each([undefined, "false", "TRUE"])(
    "answers 503 and writes nothing when TALKBACK_WRITE is %s, while reading and deleting work",
    async (flag) => {
      setRows([talkback(1)]);
      const env = { TALKBACK_WRITE: flag };
      const { status, json } = await post({}, { env });
      expect(status).toBe(503);
      expect(json.error.code).toBe(PARTICIPATION_ERROR.POSTING_DISABLED);
      expect(inserts()).toBe(0);

      expect((await list(OPEN, env)).json.talkbacks).toHaveLength(1);
      const path = `/api/talkbacks/${uuid(1)}`;
      expect((await request("DELETE", path, { env })).status).toBe(204);
    },
  );

  it.each([
    ["9 characters", "x".repeat(9), 400],
    ["10 characters", "x".repeat(10), 201],
    ["1,000 characters", "x".repeat(1000), 201],
    ["1,001 characters", "x".repeat(1001), 400],
    ["10 UTF-16 units made of 5 emoji", "😀".repeat(5), 400],
  ])(
    "a body of %s answers with the right status",
    async (_, body, expected) => {
      const { status, json } = await post({ body });
      expect(status).toBe(expected);
      expect(inserts()).toBe(expected === 201 ? 1 : 0);
      if (expected === 400) expect(json.error.fields.body).toBeTruthy();
    },
  );

  it("answers a body only the database finds short like any short body", async () => {
    const byDatabase = await post({ body: "😀".repeat(5) });
    expect(byDatabase.json).toEqual((await post({ body: "קצר" })).json);
    expect(byDatabase.json.error).toEqual({
      code: "invalid_input",
      message: TALKBACK_TOO_SHORT,
      fields: { body: TALKBACK_TOO_SHORT },
    });
  });

  it.each([CANCELLED, CUTOFF, LOCKED])(
    "answers 409 participation_closed on closed session %i, without inserting",
    async (id) => {
      const { status, json } = await post({ session_id: id });
      expect(status).toBe(409);
      expect(json.error.code).toBe(PARTICIPATION_ERROR.CLOSED);
      expect(rows).toEqual([]);
    },
  );

  it("answers the same 409 when only the trigger finds the session closed", async () => {
    insertError = { code: "P0001", message: "participation_closed" };
    const { status, json } = await post();
    expect(status).toBe(409);
    expect(json).toEqual((await post({ session_id: CUTOFF })).json);
  });

  it("answers 409 limit_reached to the 4th suggestion on one session", async () => {
    setRows([talkback(1), talkback(2), talkback(3)]);
    const { status, json } = await post();
    expect(status).toBe(409);
    expect(json.error.code).toBe(PARTICIPATION_ERROR.LIMIT_REACHED);
    expect((await post({}, { user: bob })).status).toBe(201);
    expect((await post({ session_id: OTHER_OPEN })).status).toBe(201);
  });

  it("answers 429 after 10 suggestions in 24 hours, across sessions", async () => {
    const ten = Array.from({ length: 10 }, (_, n) =>
      talkback(n, { session_id: 200 + n, created_at: hoursAgo(23.9) }),
    );
    setRows(ten);
    const { status, json } = await post();
    expect(status).toBe(429);
    expect(json.error.code).toBe(PARTICIPATION_ERROR.DAILY_LIMIT);
    expect(inserts()).toBe(0);
    // Someone else isn't limited, and an older suggestion doesn't count.
    expect((await post({}, { user: bob })).status).toBe(201);
    setRows([{ ...ten[0]!, created_at: hoursAgo(24.1) }, ...ten.slice(1)]);
    expect((await post()).status).toBe(201);
  });

  it("rejects offensive text on the field, before any limit, and saves nothing", async () => {
    const { status, json } = await post({ body: "הוועדה הזאת חרא ותו לא" });
    expect(status).toBe(400);
    expect(json.error.code).toBe("invalid_input");
    expect(json.error.fields.body).toContain("מילים פוגעניות");
    expect(rows).toEqual([]);
    expect(fake.queries.map((q) => q.table)).toEqual(["sessions"]);
  });

  it("hides other database errors, and never logs the text", async () => {
    insertError = { code: "XX000", message: `internal: ${TEXT}` };
    const { status, json } = await post();
    expect(status).toBe(500);
    expect(json.error.code).toBe("database_error");
    expect(json.error.message).not.toContain("internal");
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(
      TEXT,
    );
  });
});

describe("GET /api/talkbacks/mine", () => {
  it("returns only the caller's suggestions on that session", async () => {
    setRows([
      talkback(1),
      talkback(2, { author_id: bob }),
      talkback(3, { session_id: OTHER_OPEN }),
    ]);
    const path = `/api/talkbacks/mine?session_id=${OPEN}&user_id=${bob}`;
    const { status, json } = await request("GET", path);
    expect(status).toBe(200);
    expect(myParticipationSchema.parse(json)).toEqual({
      talkback_ids: [uuid(1)],
      votes: [],
    });
    expect(
      (await request("GET", path, { user: bob })).json.talkback_ids,
    ).toEqual([uuid(2)]);
  });

  it.each([
    ["the session is open", OPEN, "true"],
    ["the session started", CUTOFF, "true"],
    ["the switch is off", OPEN, "false"],
  ])(
    "returns only the caller's votes on that session when %s",
    async (_, session_id, flag) => {
      setRows([
        talkback(1, { session_id, author_id: bob }),
        talkback(2, { session_id, author_id: bob }),
        talkback(3, { session_id: OTHER_OPEN, author_id: bob }),
        talkback(4, { session_id }),
      ]);
      setVotes(
        vote(1, "support"),
        vote(2, "oppose", carol),
        vote(3, "unsure"),
        vote(4, "support", bob),
      );
      const { status, json } = await request(
        "GET",
        `/api/talkbacks/mine?session_id=${session_id}`,
        { env: { TALKBACK_WRITE: flag } },
      );
      expect(status).toBe(200);
      expect(json).toEqual({
        talkback_ids: [uuid(4)],
        votes: [{ talkback_id: uuid(1), vote: "support" }],
      });
      const query = fake.queries.find((q) => q.table === "talkback_votes");
      expect(query?.selection).not.toContain("user_id");
    },
  );
});

describe("DELETE /api/talkbacks/:id", () => {
  it("deletes the caller's own while participation is open", async () => {
    setRows([talkback(1)]);
    const path = `/api/talkbacks/${uuid(1)}`;
    expect((await request("DELETE", path)).status).toBe(204);
    expect(tables.talkbacks).toEqual([]);
  });

  it.each([CUTOFF, LOCKED])(
    "answers 409 once participation closed, and keeps it (%i)",
    async (session_id) => {
      setRows([talkback(1, { session_id })]);
      const refused = await request("DELETE", `/api/talkbacks/${uuid(1)}`);
      expect(refused.status).toBe(409);
      expect(refused.json.error.code).toBe(PARTICIPATION_ERROR.CLOSED);
      expect(tables.talkbacks).toHaveLength(1);
    },
  );

  it("answers 403 to someone else's and 404 to a missing one", async () => {
    setRows([talkback(1, { author_id: bob })]);
    const theirs = await request("DELETE", `/api/talkbacks/${uuid(1)}`);
    expect(theirs.status).toBe(403);
    expect(theirs.json.error.code).toBe("forbidden");
    expect(tables.talkbacks).toHaveLength(1);
    const missing = await request("DELETE", `/api/talkbacks/${uuid(2)}`);
    expect(missing.status).toBe(404);
    expect(missing.json.error.code).toBe("not_found");
  });
});

describe("voting", () => {
  type Options = { user?: string; env?: Partial<Bindings> };
  const votePath = (n: number) => `/api/talkbacks/${uuid(n)}/vote`;
  const put = (n: number, value: unknown, options: Options = {}) =>
    request("PUT", votePath(n), { body: { vote: value }, ...options });
  const remove = (n: number, options: Options = {}) =>
    request("DELETE", votePath(n), options);
  const votes = () => tables.talkback_votes;
  const counts = () => {
    const { support_count, oppose_count, unsure_count } = rows[0]!;
    return [support_count, oppose_count, unsure_count];
  };

  beforeEach(() => setRows([talkback(1, { author_id: bob })]));

  it("casts, repeats, changes and removes a vote, each with a 204", async () => {
    for (const [value, expected] of [
      ["support", [1, 0, 0]],
      ["support", [1, 0, 0]],
      ["oppose", [0, 1, 0]],
      ["unsure", [0, 0, 1]],
    ] as const) {
      const { status, json } = await put(1, value);
      expect(status).toBe(204);
      expect(json).toBeUndefined();
      expect(votes()).toEqual([vote(1, value)]);
      expect(counts()).toEqual(expected);
    }
    expect((await put(1, "support", { user: carol })).status).toBe(204);
    expect((await remove(1)).status).toBe(204);
    expect(votes()).toEqual([vote(1, "support", carol)]);
    expect(counts()).toEqual([1, 0, 0]);
  });

  describe("telling the author about the Top 5", () => {
    const calls = () =>
      vi.mocked(fake.rpc).mock.calls.map(([name, args]) => [name, args]);
    beforeEach(() => {
      vi.spyOn(fake, "rpc").mockResolvedValue({ data: true, error: null });
    });

    it("asks the database after a support vote only, with the configured minimum", async () => {
      await put(1, "oppose");
      await put(1, "unsure");
      await remove(1);
      expect(calls()).toEqual([]);
      const env = { TALKBACK_WRITE: "true", REPORT_MIN_PARTICIPANTS: "2" };
      await put(1, "support", { env });
      expect(calls()).toEqual([
        [
          "maybe_enqueue_top5_notification",
          { p_talkback_id: uuid(1), p_min_participants: 2 },
        ],
      ]);
    });

    it("doesn't ask when the vote wasn't saved", async () => {
      voteError = { code: "P0001", message: "participation_closed" };
      expect((await put(1, "support")).status).toBe(409);
      expect(calls()).toEqual([]);
    });

    it("never fails the vote", async () => {
      vi.mocked(fake.rpc).mockRejectedValueOnce(new Error("down"));
      expect((await put(1, "support")).status).toBe(204);
      vi.mocked(fake.rpc).mockResolvedValueOnce({
        data: null,
        error: { message: "the function is missing" },
      });
      expect((await put(1, "support")).status).toBe(204);
    });

    it("answers without waiting for it", async () => {
      vi.mocked(fake.rpc).mockReturnValueOnce(new Promise(() => {}));
      const waitUntil = vi.fn();
      const app = new Hono<AppEnv>()
        .use(async (c, next) => {
          c.set("user", { id: alice, email: "" });
          await next();
        })
        .route("/api/talkbacks", talkbacks);
      const response = await app.request(
        votePath(1),
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: '{"vote":"support"}',
        },
        { TALKBACK_WRITE: "true" },
        { waitUntil, passThroughOnException() {}, props: {} } as never,
      );
      expect(response.status).toBe(204);
      expect(waitUntil).toHaveBeenCalledOnce();
    });
  });

  it("takes the voter from the token and not from the body", async () => {
    const body = { vote: "support", user_id: carol, talkback_id: uuid(2) };
    expect((await request("PUT", votePath(1), { body })).status).toBe(204);
    expect(votes()).toEqual([vote(1, "support")]);
  });

  it("answers 400 to another value and to a malformed id", async () => {
    for (const value of ["SUPPORT", "", null, 1, undefined])
      expect((await put(1, value)).status).toBe(400);
    const path = "/api/talkbacks/not-a-uuid/vote";
    const body = { vote: "support" };
    for (const { status, json } of [
      await request("PUT", path, { body }),
      await request("DELETE", path),
    ]) {
      expect(status).toBe(400);
      expect(json.error.code).toBe("invalid_input");
    }
    expect(votes()).toEqual([]);
  });

  it.each([undefined, "false", "TRUE"])(
    "answers 503 and writes nothing when TALKBACK_WRITE is %s, while removing works",
    async (flag) => {
      setVotes(vote(1, "support"));
      const env = { TALKBACK_WRITE: flag };
      const { status, json } = await put(1, "oppose", { env });
      expect(status).toBe(503);
      expect(json.error).toEqual({
        code: PARTICIPATION_ERROR.POSTING_DISABLED,
        message: "ההצבעה עדיין לא פתוחה.",
      });
      expect(votes()).toEqual([vote(1, "support")]);
      expect((await remove(1, { env })).status).toBe(204);
      expect(votes()).toEqual([]);
    },
  );

  it.each([CLASSIFIED, UNVERIFIED, MISSING])(
    "answers 404 to a suggestion on hidden session %i, even my own",
    async (session_id) => {
      setRows([
        talkback(1, { session_id, author_id: bob }),
        talkback(2, { session_id }),
      ]);
      const missing = await put(3, "support");
      for (const { status, json } of [
        missing,
        await put(1, "support"),
        await put(2, "support"),
        await remove(1),
        await remove(3),
      ]) {
        expect(status).toBe(404);
        // The same answer, so it doesn't reveal that the session exists.
        expect(json).toEqual(missing.json);
      }
      expect(votes()).toEqual([]);
    },
  );

  it("answers 403 own_talkback, before 409, also when only the trigger finds it", async () => {
    setRows([talkback(1), talkback(2, { session_id: CUTOFF })]);
    const own = await put(1, "support");
    expect(own.status).toBe(403);
    expect(own.json.error.code).toBe(PARTICIPATION_ERROR.OWN_TALKBACK);
    expect((await put(2, "support")).json).toEqual(own.json);

    voteError = { code: "P0001", message: "own_talkback" };
    const byTrigger = await put(1, "support", { user: carol });
    expect(byTrigger).toEqual(own);
    expect(votes()).toEqual([]);
  });

  it.each([CANCELLED, CUTOFF, LOCKED])(
    "answers 409 on closed session %i and changes nothing",
    async (session_id) => {
      setRows([
        talkback(1, { session_id, author_id: bob }),
        talkback(2, { session_id, author_id: bob }),
      ]);
      setVotes(vote(1, "support"));
      for (const { status, json } of [
        await put(1, "oppose"),
        await put(2, "support"),
        await remove(1),
        await remove(2), // There was no vote.
      ]) {
        expect(status).toBe(409);
        expect(json.error.code).toBe(PARTICIPATION_ERROR.CLOSED);
      }
      expect(votes()).toEqual([vote(1, "support")]);
    },
  );

  it("answers the same 409 when only the trigger finds the session closed", async () => {
    setVotes(vote(1, "support"));
    voteError = { code: "P0001", message: "participation_closed" };
    const results = [await put(1, "oppose"), await remove(1)];
    for (const { status, json } of results) {
      expect(status).toBe(409);
      expect(json.error.message).toBe(
        "ההשתתפות בישיבה הזו כבר נסגרה, ולכן אי אפשר להצביע או לשנות הצבעה.",
      );
    }
    expect(votes()).toEqual([vote(1, "support")]);
  });

  it("answers 204 to removing a vote that isn't there", async () => {
    setVotes(vote(1, "support", carol));
    expect((await remove(1)).status).toBe(204);
    expect(votes()).toEqual([vote(1, "support", carol)]);
  });

  it("hides other database errors, and logs only their code", async () => {
    setVotes(vote(1, "support"));
    voteError = { code: "XX000", message: `internal: (${alice})` };
    for (const { status, json } of [await put(1, "oppose"), await remove(1)]) {
      expect(status).toBe(500);
      expect(json.error).toEqual({
        code: "database_error",
        message: "לא הצלחנו לשמור את ההצבעה. אפשר לנסות שוב.",
      });
    }
    expect(vi.mocked(console.error).mock.calls).toEqual([
      ["vote write failed", { code: "XX000" }],
      ["vote write failed", { code: "XX000" }],
    ]);
  });
});
