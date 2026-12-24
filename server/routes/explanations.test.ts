import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv, Bindings } from "../env";
import { sha256 } from "../lib/hash";

/*
 * POST /api/internal/sessions/:id/explanation: ?force=true and the optional
 * EXPLANATION_APPROVED_HASHES allowlist. The database
 * and the AI provider are small fakes: the claim RPC reports "cached" while a
 * row with the same hash exists, like the real claim_explanation().
 */

const MODEL = "gemini-test";
const source = {
  committee_name: "ועדה",
  starts_at: "2026-12-03T07:00:00.000000Z",
  items: [{ name: "הצעת חוק", itemTypeId: 2 }],
};
const hash = await sha256(
  JSON.stringify([
    2,
    "gemini",
    MODEL,
    {
      committeeName: source.committee_name,
      startsAt: source.starts_at,
      note: null,
      items: source.items,
    },
  ]),
);

let rows: { session_id: number; input_hash: string; summary_he: string }[];
const db = {
  rpc: async (name: string, args: Record<string, unknown>) => {
    if (name === "explanation_source") return { data: source, error: null };
    if (name === "claim_explanation") {
      const cached = rows.some((row) => row.input_hash === args.p_hash);
      return {
        data: cached ? { status: "cached" } : { status: "claimed", id: 1 },
        error: null,
      };
    }
    if (name === "publish_explanation") {
      rows.push({
        session_id: args.p_session as number,
        input_hash: args.p_hash as string,
        summary_he: args.p_summary as string,
      });
      return { data: true, error: null };
    }
    throw new Error(`Unexpected RPC ${name}`);
  },
  from: (table: string) => {
    if (table !== "session_explanations") throw new Error("Unexpected table");
    const filters: [string, unknown][] = [];
    const builder = {
      delete: () => builder,
      eq: (column: string, value: unknown) => {
        filters.push([column, value]);
        return builder;
      },
      then: <T>(resolve: (value: { error: null }) => T) => {
        rows = rows.filter(
          (row) =>
            !filters.every(
              ([column, value]) => row[column as keyof typeof row] === value,
            ),
        );
        return Promise.resolve({ error: null }).then(resolve);
      },
    };
    return builder;
  },
};
vi.mock("../lib/supabase", () => ({ createAdminClient: () => db }));
vi.mock("../lib/ai", () => ({
  getAiProvider: () => ({
    explainSession: async () => ({ summaryHe: "הסבר חדש", model: MODEL }),
  }),
}));

const { generateExplanation } = await import("./explanations");
const app = new Hono<AppEnv>().route(
  "/api/internal/sessions/:id/explanation",
  generateExplanation,
);
const env: Bindings = {
  SUPABASE_URL: "https://example-project.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_test",
  EXPLANATION_SECRET: "explanation-secret",
  EXPLANATION_WRITE: "true",
  AI_PROVIDER: "gemini",
  GEMINI_API_KEY: "fixture",
  GEMINI_MODEL: MODEL,
  EXPLANATION_DAILY_LIMIT: "5",
  EXPLANATION_APPROVED_HASHES: hash,
};

function generate(query = "", overrides: Partial<Bindings> = {}) {
  return app.request(
    `/api/internal/sessions/101/explanation${query}`,
    { method: "POST", headers: { Authorization: "Bearer explanation-secret" } },
    { ...env, ...overrides },
  );
}

beforeEach(() => {
  rows = [{ session_id: 101, input_hash: hash, summary_he: "הסבר ישן" }];
});

describe("generateExplanation force", () => {
  it("returns cached without force and leaves the row alone", async () => {
    expect(await (await generate()).json()).toEqual({ status: "cached" });
    expect(await (await generate("?force=false")).json()).toEqual({
      status: "cached",
    });
    expect(rows).toEqual([
      { session_id: 101, input_hash: hash, summary_he: "הסבר ישן" },
    ]);
  });

  it("replaces the cached explanation with ?force=true", async () => {
    const response = await generate("?force=true");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "generated" });
    expect(rows).toEqual([
      { session_id: 101, input_hash: hash, summary_he: "הסבר חדש" },
    ]);
  });
});

describe("generateExplanation allowlist", () => {
  const other = "a".repeat(64);
  const withAllowlist = (value: string | undefined) =>
    generate("", { EXPLANATION_APPROVED_HASHES: value });

  beforeEach(() => {
    rows = [];
  });

  it.each([
    ["unset", undefined],
    ["empty", ""],
    ["whitespace", "  \n"],
    ["a matching hash", hash],
    ["a matching hash in a spaced list", ` ${other} , ${hash} `],
  ])("generates when the allowlist is %s", async (_label, value) => {
    const response = await withAllowlist(value);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "generated" });
    expect(rows).toHaveLength(1);
  });

  it("rejects an agenda that is not on a populated allowlist", async () => {
    const response = await withAllowlist(other);
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({
      error: { code: "agenda_not_approved" },
    });
    expect(rows).toEqual([]);
  });

  it.each([
    ["a short value", "abc"],
    ["an uppercase hash", "A".repeat(64)],
    ["a trailing comma", `${hash},`],
    ["only a comma", ","],
    ["one bad entry beside a match", `${hash},typo`],
  ])("fails closed on %s", async (_label, value) => {
    const response = await withAllowlist(value);
    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      error: { code: "explanation_not_configured" },
    });
    expect(rows).toEqual([]);
  });
});
