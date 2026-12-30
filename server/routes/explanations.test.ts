import {
  sessionExplanationSchema,
  type ExplanationContent,
} from "@shared/schemas/explanations";
import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AppEnv, Bindings } from "../env";
import { fixedText, UNCLEAR_TITLE_TEXT } from "../lib/ai/fixed";
import { GeminiError } from "../lib/ai/gemini";
import type { AiProvider, SessionRequest } from "../lib/ai/types";
import { sha256 } from "../lib/hash";
import { createFakeSupabase, type FakeSupabase } from "../test/fakeSupabase";

/*
 * Who may see a text, and when one is written. The database functions are
 * small fakes that record what they got. The real ones are covered by
 * supabase/tests/explanation_content_checks.sql.
 */

const MODEL = "gemini-test";
const ID = 101;
const DEMO_ID = -5;
const TITLE = "הצעת חוק מס רכוש";
const AGENDA = {
  committee_name: "ועדת הכספים",
  items: [{ name: TITLE, itemTypeId: 2 }],
};
const CONTENT: ExplanationContent = {
  on_the_table: "הוועדה דנה במס רכוש, מס על החזקה בנכסים.",
  impact: "גובה המס יכול להשפיע על הסכום שמשלמים בכל שנה.",
  topics: ["economy"],
  points: ["גובה המס", "מי ישלם", "מועד התשלום"],
  facts: [],
  situations: [
    {
      id: "homeowner",
      quote: "מס רכוש",
      connection: "בתשלום השנתי על הדירה.",
      points: ["גובה המס", "פטורים", "מועד התשלום"],
      proposed: null,
    },
  ],
};
/** The model's answer that becomes CONTENT. */
const ANSWER = {
  id: ID,
  terms_explained: ["מס רכוש"],
  ...CONTENT,
  facts: undefined,
};

type Row = Record<string, unknown>;
let session: Row;
let texts: Row[];
let attempts: Row[];
let claim: Row;
let publishes: boolean;
let calls: { name: string; args: Row }[];
let db: FakeSupabase;
const writeSession = vi.fn<(request: SessionRequest) => Promise<unknown>>();

vi.mock("../lib/supabase", () => ({ createAdminClient: () => db }));
const writePrevious = vi.fn<AiProvider["writePrevious"]>();
vi.mock("../lib/ai", () => ({
  getAiProvider: () => ({ writeSession, writePrevious }),
}));
const { explanations, generateExplanation } = await import("./explanations");

const app = new Hono<AppEnv>()
  .route("/api/sessions/:id/explanation", explanations)
  .route("/api/internal/sessions/:id/explanation", generateExplanation);
const env: Bindings = {
  SUPABASE_URL: "https://example-project.supabase.co",
  SUPABASE_SECRET_KEY: "sb_secret_test",
  EXPLANATION_SECRET: "explanation-secret",
  EXPLANATION_WRITE: "true",
  AI_PROVIDER: "gemini",
  GEMINI_API_KEY: "fixture",
  GEMINI_MODEL: MODEL,
  EXPLANATION_DAILY_LIMIT: "5",
};

const read = (id = ID, overrides: Partial<Bindings> = {}) =>
  app.request(`/api/sessions/${id}/explanation`, {}, { ...env, ...overrides });
const post = (
  path: string,
  overrides: Partial<Bindings> = {},
  init: RequestInit = {},
) =>
  app.request(
    `/api/internal/sessions/${ID}/explanation${path}`,
    {
      method: "POST",
      headers: {
        Authorization: "Bearer explanation-secret",
        "Content-Type": "application/json",
      },
      ...init,
    },
    { ...env, ...overrides },
  );
const generate = async (query = "", overrides: Partial<Bindings> = {}) => {
  const response = await post(query, overrides);
  const body = (await response.json()) as Row & { error?: { code: string } };
  return [response.status, body.error?.code ?? body.status];
};

const agendaOf = (...titles: string[]) => {
  session.session_items = titles.map((name) => ({ name, item_type_id: 2 }));
};
const called = (name: string) => calls.filter((call) => call.name === name);
/** The hash of the present agenda, as the route computes it. */
async function currentHash() {
  await generate("?force=true");
  const hash = called("claim_explanation").at(-1)?.args.p_hash;
  calls = [];
  attempts.length = 0;
  writeSession.mockClear();
  return hash as string;
}

beforeEach(() => {
  session = {
    id: ID,
    is_demo: false,
    is_classified: false,
    is_cancelled: false,
    snapshot_public: true,
    starts_at: "2026-12-03T07:00:00.000000Z",
    committees: { name: AGENDA.committee_name },
    session_items: [{ name: TITLE, item_type_id: 2 }],
  };
  texts = [
    {
      session_id: ID,
      summary_he: "הטקסט השמור",
      provider: "gemini",
      model: MODEL,
      generated_at: "2026-12-01T07:00:00+00:00",
      input_hash: "a".repeat(64),
      content: CONTENT,
      // The database doesn't keep the order of the keys.
      source: {
        items: [{ itemTypeId: 2, name: TITLE }],
        committee_name: AGENDA.committee_name,
      },
      document: null,
      hidden_at: null,
      hidden_reason: null,
    },
  ];
  attempts = [];
  claim = { status: "claimed", id: 7 };
  publishes = true;
  calls = [];
  db = createFakeSupabase(
    {
      sessions: [session, { ...session, id: DEMO_ID, is_demo: true }],
      topics: [
        {
          id: "economy",
          name_he: "מחירים, מיסים ותקציב",
          examples_he: "מס הכנסה",
          sort_order: 1,
          active: true,
        },
        {
          id: "foreign-affairs",
          name_he: "יחסי חוץ",
          examples_he: null,
          sort_order: 2,
          active: false,
        },
        {
          id: "other",
          name_he: "אחר",
          examples_he: null,
          sort_order: 3,
          active: true,
        },
      ],
      session_explanations: texts,
      explanation_attempts: attempts,
    },
    undefined,
    undefined,
    (name, args) => {
      calls.push({ name, args });
      if (name === "claim_explanation") {
        if (claim.status === "claimed")
          attempts.push({ id: claim.id, invalid_output: false });
        return claim;
      }
      if (name === "publish_session_explanation") return publishes;
      if (name === "hide_session_explanation")
        return texts.some((text) => text.session_id === args.p_session);
      throw new Error(`Unexpected RPC ${name}`);
    },
  );
  writeSession.mockReset().mockResolvedValue(ANSWER);
  writePrevious.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("who may see a text", () => {
  it("shows the text of the present agenda, without what is internal", async () => {
    const response = await read();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body).toEqual({
      session_id: ID,
      summary_he: "הטקסט השמור",
      provider: "gemini",
      model: MODEL,
      generated_at: "2026-12-01T07:00:00+00:00",
      content: CONTENT,
      fixed_id: null,
      document: null,
    });
    expect(sessionExplanationSchema.parse(body)).toEqual(body);
  });

  it("keeps it when the session moves, and when its hash is old", async () => {
    session.starts_at = "2026-12-04T09:30:00.000000Z";
    expect((await read()).status).toBe(200);
    expect((await read(ID, { GEMINI_MODEL: "gemini-next" })).status).toBe(200);
  });

  it.each<[string, () => void]>([
    ["the agenda changed", () => agendaOf(TITLE, "עוד נושא")],
    [
      "the type changed",
      () => (session.session_items = [{ name: TITLE, item_type_id: 4 }]),
    ],
    ["the committee changed", () => (session.committees = { name: "אחרת" })],
    ["the session was cancelled", () => (session.is_cancelled = true)],
    ["it was hidden", () => (texts[0].hidden_at = "2026-12-02T07:00:00Z")],
    ["it is from before `content`", () => (texts[0].content = null)],
    ["its agenda wasn't kept", () => (texts[0].source = null)],
    ["there is none", () => texts.pop()],
  ])("is 404 when %s", async (_label, change) => {
    change();
    const response = await read();
    expect(response.status).toBe(404);
    expect(await response.json()).toMatchObject({
      error: { code: "not_found" },
    });
  });

  it("shows a demo text that has no agenda, unless it is hidden", async () => {
    const demo: Row = { ...texts[0], session_id: DEMO_ID, source: null };
    texts.push(demo);
    const show = { SHOW_DEMO_DATA: "true" };
    expect((await read(DEMO_ID, show)).status).toBe(200);
    expect((await read(DEMO_ID)).status).toBe(404);
    demo.hidden_at = "2026-12-02T07:00:00Z";
    expect((await read(DEMO_ID, show)).status).toBe(404);
  });
});

describe("fixed texts", () => {
  it.each([
    ["chair-election", "בחירת יושב-ראש לוועדת הכספים"],
    ["budget-transfer", "שינויים בתקציב לשנת 2026"],
  ] as const)("shows %s without a row or a request", async (fixedId, title) => {
    agendaOf(title, title);
    texts.pop();
    const body = await (await read()).json();
    expect(body).toMatchObject({
      session_id: ID,
      summary_he: fixedText(fixedId),
      provider: "fixed",
      model: null,
      content: null,
      fixed_id: fixedId,
      document: null,
    });
    // A tab from before the release needs a time.
    expect(sessionExplanationSchema.parse(body)).toEqual(body);

    expect(await generate()).toEqual([200, "fixed"]);
    expect(await generate("?force=true")).toEqual([200, "fixed"]);
    expect(calls).toEqual([]);
    expect(writeSession).not.toHaveBeenCalled();
  });

  it("asks the model when there is anything else in the agenda", async () => {
    agendaOf("בחירת יושב ראש לוועדה", TITLE);
    expect((await read()).status).toBe(404);
    expect(await generate()).toEqual([200, "generated"]);
    expect(writeSession).toHaveBeenCalledOnce();
  });
});

describe("writing a text", () => {
  it("sends the agenda and the active topics, and saves everything at once", async () => {
    texts.pop();
    const response = await post("");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      status: "generated",
      // Nobody has approved a definition for it yet.
      new_terms: [{ term: "מס רכוש", sentence: CONTENT.on_the_table }],
    });

    const [request] = writeSession.mock.calls[0];
    expect(request).toMatchObject({
      id: ID,
      committee: AGENDA.committee_name,
      items: [{ name: TITLE, type: "הצעת חוק" }],
    });
    expect(request.topics).toEqual([
      { id: "economy", name: "מחירים, מיסים ותקציב", examples: "מס הכנסה" },
      { id: "other", name: "אחר", examples: "" },
    ]);

    const source = { ...AGENDA, starts_at: session.starts_at };
    const [{ args: claimed }] = called("claim_explanation");
    expect(claimed).toEqual({
      p_session: ID,
      p_source: source,
      p_hash: expect.stringMatching(/^[a-f0-9]{64}$/),
      p_limit: 5,
      p_force: false,
    });
    expect(called("publish_session_explanation")).toEqual([
      {
        name: "publish_session_explanation",
        args: {
          p_attempt: 7,
          p_session: ID,
          p_source: source,
          p_hash: claimed.p_hash,
          p_model: MODEL,
          p_summary: [
            CONTENT.on_the_table,
            "",
            "איך זה יכול להשפיע?",
            CONTENT.impact,
            "",
            "נקודות לחשיבה:",
            "• גובה המס",
            "• מי ישלם",
            "• מועד התשלום",
          ].join("\n"),
          p_content: CONTENT,
          p_document: null,
        },
      },
    ]);
    expect(attempts).toEqual([{ id: 7, invalid_output: false }]);
  });

  it("saves the fixed text of an unclear title as plain text", async () => {
    writeSession.mockResolvedValue({
      on_the_table: "",
      topics: ["other"],
      points: [],
      situations: [],
    });
    expect(await generate()).toEqual([200, "generated"]);
    expect(called("publish_session_explanation")[0].args).toMatchObject({
      p_summary: UNCLEAR_TITLE_TEXT,
      p_content: { on_the_table: "", points: [], situations: [] },
    });
  });

  it("computes the hash as docs/PRE_RELEASE_REMEDIATION.md says", async () => {
    const input = {
      committee: AGENDA.committee_name,
      items: AGENDA.items,
      terms: {},
      document: null,
    };
    const expected = await sha256(
      JSON.stringify([8, "gemini", MODEL, "personal", input]),
    );
    expect(await currentHash()).toBe(expected);
    // A session that only moved costs no request.
    session.starts_at = "2026-12-04T09:30:00.000000Z";
    expect(await currentHash()).toBe(expected);
    agendaOf(TITLE, "עוד נושא");
    expect(await currentHash()).not.toBe(expected);
  });

  it("answers cached while the text is good enough", async () => {
    const [text] = texts;
    const old = text.input_hash;
    const current = await currentHash();
    const changes: Row[] = [
      { input_hash: current },
      { input_hash: old, hidden_at: "2026-12-02T07:00:00Z" },
      { hidden_at: null, document: { id: 1 } },
    ];
    for (const change of changes) {
      Object.assign(text, change);
      expect(await generate(), JSON.stringify(change)).toEqual([200, "cached"]);
      expect(await generate("?force=false")).toEqual([200, "cached"]);
    }
    expect(calls).toEqual([]);
    expect(writeSession).not.toHaveBeenCalled();
  });

  it.each<[string, Row]>([
    ["has an old hash", {}],
    ["is from before `content`", { content: null, source: null }],
    ["is hidden and of another agenda", { hidden_at: "2026", source: {} }],
  ])("writes again when the text %s", async (_label, change) => {
    Object.assign(texts[0], change);
    expect(await generate()).toEqual([200, "generated"]);
  });

  it("writes again with ?force=true, also a hidden text, and deletes nothing", async () => {
    Object.assign(texts[0], {
      input_hash: await currentHash(),
      hidden_at: "2026-12-02T07:00:00Z",
    });
    const before = structuredClone(texts);
    writeSession.mockRejectedValueOnce(new GeminiError("timeout"));
    expect(await generate("?force=true")).toEqual([504, "ai_timeout"]);
    expect(texts).toEqual(before);
    expect(await generate("?force=true")).toEqual([200, "generated"]);
    for (const { args } of called("claim_explanation"))
      expect(args.p_force).toBe(true);
  });

  it("doesn't save when the agenda changed meanwhile", async () => {
    publishes = false;
    expect(await generate()).toEqual([409, "agenda_changed"]);
  });

  it.each([
    ["attempts", 409, "too_many_attempts"],
    ["busy", 409, "agenda_unavailable"],
    ["changed", 409, "agenda_unavailable"],
    ["quota", 429, "ai_quota"],
  ])("sends nothing when the claim is %s", async (status, code, error) => {
    claim = { status };
    expect(await generate()).toEqual([code, error]);
    expect(writeSession).not.toHaveBeenCalled();
  });

  it("has nothing to write without an agenda", async () => {
    agendaOf();
    expect(await generate()).toEqual([409, "agenda_unavailable"]);
    session.is_classified = true;
    expect(await generate()).toEqual([404, "not_found"]);
    expect(calls).toEqual([]);
  });
});

describe("the previous prompt", () => {
  const previous = { EXPLANATION_PROMPT: "previous" };
  const text = "מה על השולחן?\nמס רכוש.\n\nהדיון המרכזי:\n• דעה אחת.";

  it("saves its text and topics, without groups and points", async () => {
    writePrevious.mockResolvedValue({ text, topics: ["economy"] });
    expect(await generate("", previous)).toEqual([200, "generated"]);
    expect(writeSession).not.toHaveBeenCalled();
    expect(writePrevious).toHaveBeenCalledWith({
      committeeName: AGENDA.committee_name,
      items: AGENDA.items,
      topics: [
        { id: "economy", nameHe: "מחירים, מיסים ותקציב" },
        { id: "other", nameHe: "אחר" },
      ],
    });
    const [{ args }] = called("publish_session_explanation");
    expect(args.p_summary).toBe(text);
    expect(args.p_content).toEqual({
      prompt: "previous",
      on_the_table: "",
      impact: "",
      topics: ["economy"],
      points: [],
      facts: [],
      situations: [],
    });
    // The page gets both, because it shows the text and not our own one.
    Object.assign(texts[0], {
      summary_he: args.p_summary,
      content: args.p_content,
    });
    expect(await (await read()).json()).toMatchObject({
      summary_he: text,
      content: { prompt: "previous" },
    });
  });

  it("writes the texts again when the setting changes, and only then", async () => {
    texts[0].input_hash = await currentHash();
    writePrevious.mockResolvedValue({ text, topics: ["economy"] });
    for (const value of [undefined, "", "personal"])
      expect(await generate("", { EXPLANATION_PROMPT: value })).toEqual([
        200,
        "cached",
      ]);
    expect(await generate("", previous)).toEqual([200, "generated"]);
  });

  it("fails closed on a name that doesn't exist", async () => {
    expect(await generate("", { EXPLANATION_PROMPT: "old" })).toEqual([
      503,
      "explanation_not_configured",
    ]);
    expect(calls).toEqual([]);
  });
});

describe("a failure of the model", () => {
  it("saves nothing and marks an answer that failed the checks", async () => {
    for (const answer of [
      { ...ANSWER, on_the_table: "הוועדה דנה במס של 15% על נכסים." },
      { ...ANSWER, topics: ["foreign-affairs"] },
      { ...ANSWER, points: ["אחת", "שתיים"] },
      "לא JSON",
    ]) {
      attempts.length = 0;
      writeSession.mockResolvedValue(answer);
      expect(await generate()).toEqual([502, "ai_unavailable"]);
      expect(attempts).toEqual([{ id: 7, invalid_output: true }]);
    }
    expect(called("publish_session_explanation")).toEqual([]);
  });

  it.each([
    [new GeminiError("invalid_output"), 502, "ai_unavailable", true],
    [new GeminiError("timeout"), 504, "ai_timeout", false],
    [new GeminiError("quota", { httpStatus: 429 }), 429, "ai_quota", false],
    [
      new GeminiError("service", { httpStatus: 503 }),
      503,
      "ai_unavailable",
      false,
    ],
    [
      new GeminiError("service", { httpStatus: 400 }),
      502,
      "ai_unavailable",
      false,
    ],
    [new GeminiError("transport"), 502, "ai_unavailable", false],
    [new Error("anything"), 502, "ai_unavailable", false],
  ])(
    "counts only answers that can't be used: %s",
    async (error, status, code, invalid) => {
      writeSession.mockRejectedValue(error);
      expect(await generate()).toEqual([status, code]);
      expect(attempts).toEqual([{ id: 7, invalid_output: invalid }]);
    },
  );
});

describe("the allowlist", () => {
  const other = "a".repeat(64);
  const withAllowlist = (value: string | undefined) =>
    generate("", { EXPLANATION_APPROVED_HASHES: value });

  it("lets an agenda through when it is empty or has its hash", async () => {
    const hash = await currentHash();
    for (const value of [undefined, "", "  \n", hash, ` ${other} , ${hash} `])
      expect(await withAllowlist(value)).toEqual([200, "generated"]);
  });

  it("rejects an agenda that isn't on it", async () => {
    expect(await withAllowlist(other)).toEqual([403, "agenda_not_approved"]);
    expect(calls).toEqual([]);
  });

  it("fails closed on a bad entry", async () => {
    const hash = await currentHash();
    for (const value of [
      "abc",
      "A".repeat(64),
      `${hash},`,
      ",",
      `${hash},typo`,
    ])
      expect(await withAllowlist(value)).toEqual([
        503,
        "explanation_not_configured",
      ]);
    expect(calls).toEqual([]);
  });
});

describe("hiding a text", () => {
  const hide = async (
    body: unknown,
    overrides: Partial<Bindings> = {},
    headers?: HeadersInit,
  ) => {
    const init: RequestInit = { body: JSON.stringify(body) };
    if (headers) init.headers = headers;
    return post("/hide", overrides, init);
  };

  it("keeps the reason, also when writing is turned off", async () => {
    const response = await hide(
      { reason: "  המספר לא נכון " },
      { EXPLANATION_WRITE: "false" },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "hidden" });
    expect(calls).toEqual([
      {
        name: "hide_session_explanation",
        args: { p_session: ID, p_reason: "המספר לא נכון" },
      },
    ]);
  });

  it("is 404 when there is no text", async () => {
    texts.pop();
    expect((await hide({ reason: "סיבה" })).status).toBe(404);
  });

  it("needs a reason and the secret", async () => {
    for (const body of [{}, { reason: " " }, { reason: "א".repeat(501) }])
      expect((await hide(body)).status).toBe(400);
    const json = { "Content-Type": "application/json" };
    expect((await hide({ reason: "סיבה" }, {}, json)).status).toBe(401);
    expect(calls).toEqual([]);
  });
});
