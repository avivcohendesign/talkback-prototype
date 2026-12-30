import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Bindings } from "./env";
import * as auth from "./middleware/auth";
import { fakeReportRpc } from "./test/fakeReports";
import { createFakeSupabase, type FakeSupabase } from "./test/fakeSupabase";

/*
 * The route skeleton (§2.3): every MVP route is registered, on the correct
 * side of requireAuth, and the public session routes respect visibility.
 *
 * No real database: createAdminClient is replaced by a small fake.
 */

let fake: FakeSupabase;
vi.mock("./lib/supabase", () => ({ createAdminClient: () => fake }));

const { default: app } = await import("./index");

const SESSION = {
  committee_id: 42,
  knesset_num: 26,
  number: null,
  starts_at: "2026-12-03T07:00:00Z",
  finished_at: null,
  location: null,
  note: null,
  knesset_status_id: 192,
  is_cancelled: false,
  snapshot_public: true,
  change_state: "none",
  changed_fields: [],
  changed_at: null,
  committees: { name: "Committee" },
  session_items: [],
  session_topics: [],
};

const SESSIONS = [
  { id: 101, is_classified: false, is_demo: false },
  { id: 102, is_classified: true, is_demo: false }, // classified
  { id: -5, is_classified: false, is_demo: true }, // demo
].map((row) => ({ ...SESSION, ...row }));

const env: Bindings = {
  SUPABASE_URL: "https://example-project.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_test",
  SYNC_SECRET: "sync-secret",
  DIAGNOSTICS_SECRET: "diagnostics-secret",
  EXPLANATION_SECRET: "explanation-secret",
  GEMINI_MODEL: "gemini-test",
  REPORT_SECRET: "report-secret",
};

const UUID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  const tables = {
    sessions: SESSIONS,
    committees: [
      {
        id: 42,
        knesset_num: 26,
        name: "Committee",
        type_id: null,
        type_desc: null,
        category_desc: null,
        parent_committee_id: null,
        start_date: null,
        finish_date: null,
        is_demo: false,
      },
    ],
    topics: [
      {
        id: "other",
        name_he: "אחר",
        examples_he: null,
        sort_order: 0,
        active: true,
      },
      {
        id: "foreign-affairs",
        name_he: "יחסי חוץ",
        examples_he: null,
        sort_order: 1,
        active: false,
      },
    ],
    session_explanations: [
      {
        session_id: 101,
        summary_he: "הסבר",
        provider: "gemini",
        model: "gemini-test",
        generated_at: "2026-12-03T07:00:00Z",
        input_hash: "a".repeat(64),
        content: {
          on_the_table: "הסבר",
          impact: "",
          topics: ["other"],
          points: ["עלות", "לוח זמנים", "מי יפעיל"],
          situations: [],
        },
        source: { committee_name: SESSION.committees.name, items: [] },
        document: null,
        hidden_at: null,
      },
    ],
  };
  fake = createFakeSupabase(
    tables,
    undefined,
    undefined,
    fakeReportRpc(tables),
  );
});

function call(
  method: string,
  path: string,
  options: { auth?: string; body?: unknown; env?: Partial<Bindings> } = {},
) {
  const headers: Record<string, string> = {};
  if (options.auth) headers.Authorization = options.auth;
  const hasBody = options.body !== undefined && method !== "GET";
  if (hasBody) headers["Content-Type"] = "application/json";
  return app.request(
    path,
    {
      method,
      headers,
      body: hasBody ? JSON.stringify(options.body) : undefined,
    },
    { ...env, ...options.env },
  );
}

async function errorOf(response: Response) {
  return (
    (await response.json()) as { error: { code: string; message: string } }
  ).error;
}

// [method, path, expected status without a login]
const PUBLIC_ROUTES: [string, string, number][] = [
  ["GET", "/api/health", 200],
  ["GET", "/api/committees", 200],
  ["GET", "/api/committees/42", 200],
  ["GET", "/api/topics", 200],
  ["GET", "/api/sessions", 200],
  ["GET", "/api/sessions/101", 200],
  ["GET", "/api/sessions/101/explanation", 200],
  ["GET", "/api/sessions/101/talkbacks", 200],
  ["GET", "/api/sessions/101/report", 200],
  ["GET", "/api/sessions/-5", 404],
  ["GET", "/api/freshness", 200],
];

const AUTH_ROUTES: [string, string][] = [
  ["GET", "/api/me"],
  ["GET", "/api/me/preferences"],
  ["PUT", "/api/me/preferences"],
  ["GET", "/api/me/activity"],
  ["GET", "/api/me/notifications"],
  ["POST", `/api/me/notifications/${UUID}/read`],
  ["POST", "/api/me/notifications/read-all"],
  ["GET", "/api/me/notification-preferences"],
  ["PUT", "/api/me/notification-preferences"],
  ["GET", "/api/me/push-config"],
  ["POST", "/api/me/push-subscriptions"],
  ["DELETE", "/api/me/push-subscriptions"],
  ["GET", "/api/me/onboarding"],
  ["POST", "/api/me/onboarding/complete"],
  ["POST", "/api/talkbacks"],
  ["GET", "/api/talkbacks/mine?session_id=101"],
  ["DELETE", `/api/talkbacks/${UUID}`],
  ["PUT", `/api/talkbacks/${UUID}/vote`],
  ["DELETE", `/api/talkbacks/${UUID}/vote`],
];

describe("public routes", () => {
  it.each(PUBLIC_ROUTES)(
    "%s %s works without a login (%i, never 401)",
    async (method, path, expected) => {
      const response = await call(method, path);
      expect(response.status).toBe(expected);
      if (expected === 501) {
        expect((await errorOf(response)).code).toBe("not_implemented");
      }
    },
  );

  it("health queries committees, and an empty table is ok", async () => {
    const response = await call("GET", "/api/health");
    expect(await response.json()).toEqual({ ok: true, database: "ok" });
    expect(fake.queries.map((q) => q.table)).toEqual(["committees"]);
  });

  it("routes /api/sessions/:id/* to the sub-route, not /api/sessions/:id", async () => {
    const talkbacks = await call("GET", "/api/sessions/101/talkbacks");
    expect(await talkbacks.json()).toEqual({
      posting_enabled: false,
      talkbacks: [],
    });
    const report = await call("GET", "/api/sessions/101/report");
    expect(await report.json()).toMatchObject({ session: { id: 101 } });
    const detail = await call("GET", "/api/sessions/101");
    expect(await detail.json()).toMatchObject({ id: 101, items: [] });
  });

  it("offers only active topics", async () => {
    expect(await (await call("GET", "/api/topics")).json()).toEqual([
      { id: "other", name_he: "אחר", examples_he: null, sort_order: 0 },
    ]);
  });

  it("returns a saved explanation without calling Gemini or exposing the cache hash", async () => {
    const external = vi
      .spyOn(globalThis, "fetch")
      .mockRejectedValue(new Error("Unexpected network request"));
    try {
      for (let i = 0; i < 2; i++) {
        const response = await call("GET", "/api/sessions/101/explanation", {
          env: { AI_PROVIDER: "gemini" },
        });
        const explanation = await response.json();
        expect(explanation).toMatchObject({
          session_id: 101,
          summary_he: "הסבר",
        });
        for (const internal of ["input_hash", "source", "hidden_at"])
          expect(explanation).not.toHaveProperty(internal);
      }
      expect(external).not.toHaveBeenCalled();
    } finally {
      external.mockRestore();
    }
  });

  it("suppresses a stored explanation after an agenda or committee change", async () => {
    const row = SESSIONS[0];
    const original = {
      committees: row.committees,
      session_items: row.session_items,
    };
    try {
      row.committees = { name: "Renamed committee" };
      expect((await call("GET", "/api/sessions/101/explanation")).status).toBe(
        404,
      );
      Object.assign(row, original, {
        session_items: [
          { id: 1, ordinal: 1, name: "New agenda", item_type_id: 11 },
        ],
      });
      expect((await call("GET", "/api/sessions/101/explanation")).status).toBe(
        404,
      );
    } finally {
      Object.assign(row, original);
    }
  });

  it("does not generate an explanation for a classified session", async () => {
    const result = await call(
      "POST",
      "/api/internal/sessions/102/explanation",
      {
        auth: "Bearer explanation-secret",
        env: {
          EXPLANATION_WRITE: "true",
          AI_PROVIDER: "gemini",
          GEMINI_API_KEY: "fixture",
          EXPLANATION_DAILY_LIMIT: "1",
          EXPLANATION_APPROVED_HASHES: "a".repeat(64),
        },
      },
    );
    expect(result.status).toBe(404);
  });

  it("includes untagged sessions and returns only IDs from topic assignments", async () => {
    fake = createFakeSupabase({
      sessions: [
        SESSIONS[0],
        {
          ...SESSIONS[0],
          id: 103,
          session_topics: [{ topic_id: "health", source: "manual" }],
        },
      ],
    });
    const response = await call("GET", "/api/sessions");
    const rows = await response.json();
    expect(rows).toMatchObject([
      { id: 101, topic_ids: [] },
      { id: 103, topic_ids: ["health"] },
    ]);
    expect(rows).not.toContainEqual(
      expect.objectContaining({ session_topics: expect.anything() }),
    );
  });

  it("matches any selected topic once, preserves all labels and applies the other filters", async () => {
    const tagged = {
      ...SESSIONS[0],
      session_topics: [
        { topic_id: "health" },
        { topic_id: "education" },
        { topic_id: "economy" },
      ],
    };
    fake = createFakeSupabase({
      sessions: [
        tagged,
        { ...tagged, id: 103, session_topics: [{ topic_id: "education" }] },
        { ...tagged, id: 104, session_topics: [{ topic_id: "economy" }] },
        { ...tagged, id: 105, committee_id: 43 },
        { ...tagged, id: 106, starts_at: "2026-12-04T07:00:00Z" },
        { ...tagged, id: 107, session_topics: [] },
        { ...tagged, id: 108, snapshot_public: false },
        { ...tagged, id: 109, is_classified: true },
        { ...tagged, id: 110, session_topics: [{ topic_id: "health" }] },
      ],
    });
    const response = await call(
      "GET",
      "/api/sessions?topic_id=health&topic_id=education&committee_id=42&from=2026-12-03&to=2026-12-03",
      { env: { SHOW_DEMO_DATA: "false" } },
    );
    expect(await response.json()).toMatchObject([
      { id: 101, topic_ids: ["health", "education", "economy"] },
      { id: 103, topic_ids: ["education"] },
      { id: 110, topic_ids: ["health"] },
    ]);
  });

  it("filters the feed by Israel calendar date and excludes classified and hidden demos", async () => {
    const options = { env: { SHOW_DEMO_DATA: "false" } };
    const response = await call(
      "GET",
      "/api/sessions?from=2026-12-03&to=2026-12-03&committee_id=42",
      options,
    );
    expect(await response.json()).toMatchObject([{ id: 101, agenda: [] }]);
    const nextDay = await call("GET", "/api/sessions?from=2026-12-04", options);
    expect(await nextDay.json()).toEqual([]);
    expect((await call("GET", "/api/dev/status")).status).toBe(404);
  });

  it("requires authentication only for Mine", async () => {
    for (const mine of ["true", "1"]) {
      const response = await call("GET", "/api/sessions?mine=" + mine);
      expect(response.status).toBe(401);
      expect(response.headers.get("Cache-Control")).toContain("no-store");
    }
    expect((await call("GET", "/api/sessions?mine=false")).status).toBe(200);
  });

  it("intersects explicit filters with the caller's union of visible interests", async () => {
    const login = vi
      .spyOn(auth, "requireAuth")
      .mockImplementation(async (c, next) => {
        c.set("user", { id: "alice", email: "" });
        await next();
      });
    try {
      const tagged = {
        ...SESSIONS[0],
        session_topics: [{ topic_id: "health" }, { topic_id: "education" }],
      };
      const rows = [
        ...SESSIONS,
        { ...tagged, id: 103, committee_id: 43 },
        { ...tagged, id: 104 },
        { ...tagged, id: 105, snapshot_public: false },
        {
          ...tagged,
          id: 106,
          committee_id: 43,
          session_topics: [{ topic_id: "education" }],
        },
        { ...tagged, id: 107, starts_at: "2026-12-04T07:00:00Z" },
      ];
      const options = { env: { SHOW_DEMO_DATA: "false" } };
      const path = "/api/sessions?mine=true&user_id=bob";
      const topics = { active: true };
      const other = [{ user_id: "bob", topic_id: "education", topics }];
      fake = createFakeSupabase({
        sessions: rows,
        user_topic_prefs: other,
        user_committee_prefs: [],
      });
      expect(await (await call("GET", path, options)).json()).toEqual([]);
      fake = createFakeSupabase({
        sessions: rows,
        user_topic_prefs: [
          ...other,
          { user_id: "alice", topic_id: "health", topics },
        ],
        user_committee_prefs: [{ user_id: "alice", committee_id: 42 }],
      });
      expect(await (await call("GET", path, options)).json()).toMatchObject([
        { id: 101, topic_ids: [] },
        { id: 103 },
        { id: 104 },
        { id: 107 },
      ]);
      const filtered = await call(
        "GET",
        path + "&topic_id=education&committee_id=43&to=2026-12-03",
        options,
      );
      expect(await filtered.json()).toMatchObject([
        { id: 103, topic_ids: ["health", "education"] },
      ]);
    } finally {
      login.mockRestore();
    }
  });
});

describe("session visibility on public routes (D-10, D-21)", () => {
  const paths = (id: number) => [
    `/api/sessions/${id}`,
    `/api/sessions/${id}/explanation`,
    `/api/sessions/${id}/talkbacks`,
    `/api/sessions/${id}/report`,
  ];

  it.each(paths(102))("a classified session is 404 on %s", async (path) => {
    const response = await call("GET", path);
    expect(response.status).toBe(404);
    expect((await errorOf(response)).code).toBe("not_found");
  });

  it.each(paths(999))(
    "a missing session is the same 404 on %s",
    async (path) => {
      expect((await call("GET", path)).status).toBe(404);
    },
  );

  it.each(paths(-5))(
    'a demo session is 404 on %s when SHOW_DEMO_DATA="false"',
    async (path) => {
      const hidden = await call("GET", path, {
        env: { SHOW_DEMO_DATA: "false" },
      });
      expect(hidden.status).toBe(404);
      const shown = await call("GET", path, {
        env: { SHOW_DEMO_DATA: "true" },
      });
      expect(shown.status).toBe(path.endsWith("explanation") ? 404 : 200);
    },
  );

  it.each([
    ["abc", 400],
    ["0", 400],
    ["1.5", 400],
  ])("session id %s is rejected with %i invalid_input", async (id, status) => {
    const response = await call("GET", `/api/sessions/${id}/talkbacks`);
    expect(response.status).toBe(status);
    expect((await errorOf(response)).code).toBe("invalid_input");
  });
});

describe("auth routes", () => {
  it.each(AUTH_ROUTES)("%s %s needs a login (401)", async (method, path) => {
    const response = await call(method, path, { body: {} });
    expect(response.status).toBe(401);
    expect((await errorOf(response)).code).toBe("unauthorized");
  });
});

describe("internal routes", () => {
  it.each([
    ["GET", "/api/dev/status"],
    ["GET", "/api/internal/probe-knesset"],
    ["POST", "/api/internal/sync/dry-run"],
  ])(
    "blocks diagnostics in production even with a secret: %s %s",
    async (method, path) => {
      const result = await call(method, path, {
        auth: "Bearer diagnostics-secret",
      });
      expect(result.status).toBe(404);
    },
  );

  it("does not accept the sync secret for AI and defaults to AI writes disabled", async () => {
    const path = "/api/internal/sessions/101/explanation";
    expect(
      (await call("POST", path, { auth: "Bearer sync-secret" })).status,
    ).toBe(401);
    expect(
      (await call("POST", path, { auth: "Bearer explanation-secret" })).status,
    ).toBe(503);
    expect(
      (
        await call("POST", path, {
          auth: "Bearer sync-secret",
          env: { EXPLANATION_SECRET: "sync-secret", EXPLANATION_WRITE: "true" },
        })
      ).status,
    ).toBe(503);
  });
  it.each([
    ["POST", "/api/internal/sync"],
    ["POST", "/api/internal/reports/101/send"],
  ])("%s %s rejects a request with no secret (401)", async (method, path) => {
    const response = await call(method, path, { body: {} });
    expect(response.status).toBe(401);
  });

  it("sync requires the secret and an explicit write setting", async () => {
    const ok = await call("POST", "/api/internal/sync", {
      auth: "Bearer sync-secret",
    });
    expect(ok.status).toBe(503);
    expect((await errorOf(ok)).code).toBe("sync_write_disabled");
    const unset = await call("POST", "/api/internal/sync", {
      auth: "Bearer sync-secret",
      env: { SYNC_SECRET: undefined },
    });
    expect(unset.status).toBe(503);
    expect((await errorOf(unset)).code).toBe("sync_not_configured");
  });

  it("reports need REPORT_SECRET, and don't accept SYNC_SECRET", async () => {
    const ok = await call("POST", "/api/internal/reports/101/send", {
      auth: "Bearer report-secret",
      body: {},
    });
    // Past the secret, and stopped by the missing REPORT_RECIPIENT.
    expect((await errorOf(ok)).code).toBe("report_not_configured");
    const wrong = await call("POST", "/api/internal/reports/101/send", {
      auth: "Bearer sync-secret",
      body: {},
    });
    expect(wrong.status).toBe(401);
  });

  it("a user JWT is not a secret", async () => {
    const response = await call("POST", "/api/internal/sync", {
      auth: "Bearer eyJhbGciOiJFUzI1NiJ9.e30.sig",
    });
    expect(response.status).toBe(401);
  });
});

describe("catch-all", () => {
  it("an unknown /api path never returns the HTML page", async () => {
    const response = await call("GET", "/api/nope");
    expect(response.headers.get("Content-Type")).toContain("application/json");
  });
});
