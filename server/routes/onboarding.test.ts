import { onboardingStateSchema } from "@shared/schemas/onboarding";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, type FakeSupabase } from "../test/fakeSupabase";

/* The onboarding routes (specs/15-onboarding.md), through the real app. */

let fake: Pick<FakeSupabase, "from">;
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

type Row = Record<string, unknown>;
const FIRST = "2026-12-21T10:00:00+00:00";
const LATER = "2026-12-22T10:00:00+00:00";

let rows: Row[];
let queries: FakeSupabase["queries"];
/** The database's clock, for the column's default. */
let now: string;
/** Set to make the next insert fail the way the database would. */
let insertError: { code?: string; message: string } | null;

beforeEach(() => {
  rows = [];
  now = FIRST;
  insertError = null;
  const real = createFakeSupabase({ user_onboarding: rows }, (_table, row) => {
    if (insertError) return { error: insertError };
    // The primary key, and the default of completed_at.
    if (rows.some((stored) => stored.user_id === row.user_id))
      return { error: { code: "23505", message: "duplicate key value" } };
    return { completed_at: now, ...row };
  });
  fake = real;
  queries = real.queries;
});

const call = (
  method: "GET" | "POST",
  path = "",
  { user = "alice" as string | null, body = undefined as unknown } = {},
) =>
  app.request(
    `/api/me/onboarding${path}`,
    {
      method,
      headers: {
        ...(user ? { Authorization: `Bearer user:${user}` } : {}),
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    {},
  );
const state = async (response: Response) =>
  onboardingStateSchema.parse(await response.json());
const expectDatabaseError = async (response: Response) => {
  expect(response.status).toBe(500);
  const text = await response.text();
  expect(JSON.parse(text)).toMatchObject({ error: { code: "database_error" } });
  expect(text).not.toContain("internal detail");
};

describe("GET /api/me/onboarding", () => {
  it("needs a login, like the other route", async () => {
    for (const [method, path] of [
      ["GET", ""],
      ["POST", "/complete"],
    ] as const) {
      const response = await call(method, path, { user: null });
      expect(response.status).toBe(401);
    }
    expect(queries).toEqual([]);
  });

  it("answers null for an account without a row, and is never cached", async () => {
    const response = await call("GET");
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await response.json()).toEqual({ completed_at: null });
    expect(queries).toEqual([
      {
        table: "user_onboarding",
        filters: [["user_id", "alice"]],
        selection: "completed_at",
      },
    ]);
  });

  it("answers the stored time", async () => {
    rows.push({ user_id: "alice", completed_at: FIRST });
    expect(await state(await call("GET"))).toEqual({ completed_at: FIRST });
  });
});

describe("POST /api/me/onboarding/complete", () => {
  it("stores the time once, and a repeat returns the first time", async () => {
    const first = await call("POST", "/complete");
    expect(first.status).toBe(200);
    expect(first.headers.get("Cache-Control")).toBe("private, no-store");
    expect(await state(first)).toEqual({ completed_at: FIRST });
    expect(await state(await call("GET"))).toEqual({ completed_at: FIRST });

    now = LATER;
    for (let i = 0; i < 2; i++) {
      const again = await call("POST", "/complete");
      expect(again.status).toBe(200);
      expect(await state(again)).toEqual({ completed_at: FIRST });
    }
    expect(await state(await call("GET"))).toEqual({ completed_at: FIRST });
    expect(rows).toEqual([{ user_id: "alice", completed_at: FIRST }]);
  });

  it("takes the account from the token only", async () => {
    // A forged owner and a forged time, in the address and in a body.
    const forged = { user_id: "bob", completed_at: "2020-01-01T00:00:00Z" };
    const response = await call(
      "POST",
      "/complete?user_id=bob&completed_at=2020-01-01T00:00:00Z",
      { body: forged },
    );
    expect(await state(response)).toEqual({ completed_at: FIRST });
    expect(rows).toEqual([{ user_id: "alice", completed_at: FIRST }]);

    // One account finishing never changes another account's answer.
    for (const path of ["", "?user_id=alice"])
      expect(await state(await call("GET", path, { user: "bob" }))).toEqual({
        completed_at: null,
      });
    now = LATER;
    expect(
      await state(await call("POST", "/complete", { user: "bob" })),
    ).toEqual({ completed_at: LATER });
    expect(await state(await call("GET"))).toEqual({ completed_at: FIRST });
    for (const query of queries)
      expect(query.filters.every(([column]) => column === "user_id")).toBe(
        true,
      );
  });

  it("accepts a body that isn't JSON, because it reads none", async () => {
    const response = await app.request(
      "/api/me/onboarding/complete",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer user:alice",
          "Content-Type": "application/json",
        },
        body: "{not json",
      },
      {},
    );
    expect(response.status).toBe(200);
    expect(await state(response)).toEqual({ completed_at: FIRST });
  });
});

describe("a database error answers 500 database_error", () => {
  const down = { message: "internal detail" };
  /** A database where every query fails. */
  const broken = () => {
    const builder = {
      select: () => builder,
      insert: () => builder,
      eq: () => builder,
      maybeSingle: async () => ({ data: null, error: down }),
    };
    return { from: () => builder } as unknown as Pick<FakeSupabase, "from">;
  };

  it("when reading", async () => {
    fake = broken();
    await expectDatabaseError(await call("GET"));
  });

  it("when a stored row isn't what the browser expects", async () => {
    rows.push({ user_id: "alice", completed_at: 42 });
    await expectDatabaseError(await call("GET"));
  });

  it("when saving, without retrying and without a row", async () => {
    insertError = { code: "XX000", message: "internal detail" };
    await expectDatabaseError(await call("POST", "/complete"));
    expect(queries).toHaveLength(1);
    expect(rows).toEqual([]);
    fake = broken();
    await expectDatabaseError(await call("POST", "/complete"));
  });

  it("when the row that was in the way can't be read back", async () => {
    // Refused as a repeat, but the account's row is gone by the second query.
    insertError = { code: "23505", message: "internal detail" };
    await expectDatabaseError(await call("POST", "/complete"));
    expect(queries).toHaveLength(2);
  });
});
