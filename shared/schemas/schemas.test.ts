import { describe, expect, it } from "vitest";
import type { ZodType } from "zod";
import {
  committeeIdParamSchema,
  committeeListQuerySchema,
  committeeSchema,
} from "./committees";
import { sessionExplanationSchema } from "./explanations";
import { preferencesSchema, updatePreferencesSchema } from "./preferences";
import {
  reportSessionParamSchema,
  sendReportBodySchema,
  sessionReportSchema,
} from "./report";
import {
  sessionDetailSchema,
  sessionIdParamSchema,
  sessionListQuerySchema,
  sessionSchema,
} from "./sessions";
import {
  createTalkbackSchema,
  myParticipationQuerySchema,
  myParticipationSchema,
  talkbackIdParamSchema,
  talkbackSchema,
} from "./talkbacks";
import { topicIdSchema, topicSchema } from "./topics";
import { castVoteSchema, voteValueSchema } from "./votes";

/*
 * Every shared schema: a valid input, an invalid one, and (for the ones
 * users can trip) a Hebrew error message on the right field.
 */

const HEBREW = /[֐-׿]/;
const UUID = "11111111-1111-4111-8111-111111111111";

/** The first issue's path and message, or null if it parsed. */
function firstIssue(schema: ZodType, value: unknown) {
  const result = schema.safeParse(value);
  if (result.success) return null;
  const issue = result.error.issues[0]!;
  return { path: issue.path, message: issue.message };
}

function expectHebrewError(
  schema: ZodType,
  value: unknown,
  path: PropertyKey[],
) {
  const issue = firstIssue(schema, value);
  expect(issue, `expected ${JSON.stringify(value)} to fail`).not.toBeNull();
  expect(issue!.path).toEqual(path);
  expect(issue!.message).toMatch(HEBREW);
}

const session = {
  id: 2247765,
  committee_id: 4288,
  committee_name: "הוועדה המסדרת",
  knesset_num: 26,
  number: 8,
  starts_at: "2026-11-30T09:00:00+02:00",
  finished_at: null,
  location: "אולם ועדת הכנסת",
  note: "שורה 1\nשורה 2",
  knesset_status_id: 192,
  is_cancelled: false,
  is_demo: false,
  change_state: "updated",
  changed_fields: ["starts_at"],
  changed_at: "2026-11-29T10:00:00+02:00",
  source_url:
    "https://main.knesset.gov.il/apps/committees/4288/sessions/2247765",
};

const talkback = {
  id: UUID,
  session_id: -101,
  body: "תגובה ארוכה מספיק",
  support_count: 3,
  oppose_count: 1,
  unsure_count: 0,
  score: 2,
  created_at: "2026-11-30T09:00:00+02:00",
};

describe("sessionIdParamSchema (D-21)", () => {
  it("accepts positive and negative (demo) ids, as strings from the URL", () => {
    expect(sessionIdParamSchema.parse({ id: "2247765" })).toEqual({
      id: 2247765,
    });
    expect(sessionIdParamSchema.parse({ id: "-5" })).toEqual({ id: -5 });
  });

  it.each(["0", "abc", "1.5", "", "99999999999"])(
    "rejects %j with a Hebrew message",
    (id) => expectHebrewError(sessionIdParamSchema, { id }, ["id"]),
  );
});

describe("sessionSchema / sessionDetailSchema", () => {
  it("accepts a session, including a null source_url for demo data", () => {
    expect(sessionSchema.safeParse(session).success).toBe(true);
    expect(
      sessionSchema.safeParse({ ...session, source_url: null, is_demo: true })
        .success,
    ).toBe(true);
  });

  it("rejects an unknown changed field", () => {
    expect(
      sessionSchema.safeParse({ ...session, changed_fields: ["note"] }).success,
    ).toBe(false);
  });

  it("carries items, with removed_at", () => {
    const item = {
      id: -1,
      item_id: -11,
      ordinal: 1,
      name: "הצעת חוק",
      item_type_id: 2,
      item_status_id: null,
      removed_at: "2026-11-29T10:00:00+02:00",
    };
    expect(
      sessionDetailSchema.safeParse({ ...session, items: [item] }).success,
    ).toBe(true);
    expect(
      sessionDetailSchema.safeParse({ ...session, items: [{ id: 1 }] }).success,
    ).toBe(false);
  });
});

describe("sessionListQuerySchema", () => {
  it("accepts an empty query", () => {
    expect(sessionListQuerySchema.parse({})).toEqual({});
  });

  it("turns single and repeated params into arrays", () => {
    expect(
      sessionListQuerySchema.parse({
        from: "2026-12-01",
        to: "2026-12-07",
        committee_id: "4288",
        topic_id: ["health", "education"],
        mine: "true",
      }),
    ).toEqual({
      from: "2026-12-01",
      to: "2026-12-07",
      committee_id: [4288],
      topic_id: ["health", "education"],
      mine: true,
    });
  });

  it("rejects a bad date, a bad topic and a reversed range in Hebrew", () => {
    expectHebrewError(sessionListQuerySchema, { from: "1/12/2026" }, ["from"]);
    expectHebrewError(sessionListQuerySchema, { topic_id: "Health!" }, [
      "topic_id",
      0,
    ]);
    expectHebrewError(sessionListQuerySchema, { committee_id: "0" }, [
      "committee_id",
      0,
    ]);
    expectHebrewError(
      sessionListQuerySchema,
      { from: "2026-12-07", to: "2026-12-01" },
      ["to"],
    );
  });
});

describe("committees", () => {
  it("committeeSchema accepts a committee and rejects a missing name", () => {
    const committee = {
      id: -1,
      knesset_num: 26,
      name: "ועדת הכספים",
      type_id: 70,
      type_desc: "ועדה ראשית",
      category_desc: null,
      parent_committee_id: null,
      start_date: null,
      finish_date: null,
      is_demo: true,
    };
    expect(committeeSchema.safeParse(committee).success).toBe(true);
    expect(
      committeeSchema.safeParse({ ...committee, name: undefined }).success,
    ).toBe(false);
  });

  it("committeeListQuerySchema coerces knesset_num and rejects junk in Hebrew", () => {
    expect(committeeListQuerySchema.parse({ knesset_num: "26" })).toEqual({
      knesset_num: 26,
    });
    expectHebrewError(committeeListQuerySchema, { knesset_num: "x" }, [
      "knesset_num",
    ]);
  });

  it("committeeIdParamSchema accepts negative ids and rejects 0", () => {
    expect(committeeIdParamSchema.parse({ id: "-3" })).toEqual({ id: -3 });
    expectHebrewError(committeeIdParamSchema, { id: "0" }, ["id"]);
  });
});

describe("topics", () => {
  it("accepts a curated slug and rejects anything else in Hebrew", () => {
    expect(topicIdSchema.safeParse("local-gov").success).toBe(true);
    for (const examples_he of ["קופות חולים, בתי חולים, תרופות", null])
      expect(
        topicSchema.safeParse({
          id: "health",
          name_he: "בריאות",
          examples_he,
          sort_order: 2,
        }).success,
      ).toBe(true);
    for (const bad of ["Health", "1abc", "-x", "בריאות", ""]) {
      expectHebrewError(topicIdSchema, bad, []);
    }
  });
});

describe("sessionExplanationSchema", () => {
  const explanation = {
    session_id: -101,
    summary_he: "הסבר",
    provider: "gemini",
    model: "gemini-3.8-flash",
    generated_at: "2026-11-30T09:00:00Z",
    content: {
      on_the_table: "הסבר",
      impact: "",
      topics: ["transport"],
      points: ["תדירות הקווים"],
      situations: [
        {
          id: "student",
          quote: "סטודנטים",
          connection: "בנסיעה לקמפוס",
          points: [],
        },
      ],
    },
    fixed_id: null,
    document: null,
  };

  it("accepts a text from a title, and fills in what came later", () => {
    const { content } = sessionExplanationSchema.parse(explanation);
    expect(content?.facts).toEqual([]);
    expect(content?.situations[0]?.proposed).toBeNull();
  });

  it("accepts a fixed text, and rejects one with no summary", () => {
    const fixed = {
      ...explanation,
      provider: "fixed",
      model: null,
      content: null,
      fixed_id: "chair-election",
    };
    expect(sessionExplanationSchema.safeParse(fixed).success).toBe(true);
    expect(
      sessionExplanationSchema.safeParse({ ...fixed, summary_he: 1 }).success,
    ).toBe(false);
  });
});

describe("talkbacks", () => {
  it("createTalkbackSchema accepts demo (negative) session ids and trims", () => {
    expect(
      createTalkbackSchema.parse({
        session_id: -101,
        body: "   עשרה תווים לפחות  ",
      }),
    ).toEqual({ session_id: -101, body: "עשרה תווים לפחות" });
    expect(
      createTalkbackSchema.safeParse({
        session_id: 2247765,
        body: "x".repeat(1000),
      }).success,
    ).toBe(true);
  });

  it("rejects session_id 0 or a string, in Hebrew", () => {
    expectHebrewError(
      createTalkbackSchema,
      { session_id: 0, body: "x".repeat(20) },
      ["session_id"],
    );
    expectHebrewError(
      createTalkbackSchema,
      { session_id: "5", body: "x".repeat(20) },
      ["session_id"],
    );
  });

  it("rejects a body under 10 or over 1000 characters after trimming, in Hebrew", () => {
    expectHebrewError(
      createTalkbackSchema,
      { session_id: 1, body: "   קצר     " },
      ["body"],
    );
    expectHebrewError(
      createTalkbackSchema,
      { session_id: 1, body: "x".repeat(1001) },
      ["body"],
    );
    expectHebrewError(createTalkbackSchema, { session_id: 1 }, ["body"]);
  });

  it("talkbackSchema is the public shape, with no author identifier", () => {
    expect(talkbackSchema.safeParse(talkback).success).toBe(true);
    const parsed = talkbackSchema.parse({ ...talkback, author_id: UUID });
    expect(parsed).not.toHaveProperty("author_id");
  });

  it("talkbackIdParamSchema wants a uuid", () => {
    expect(talkbackIdParamSchema.safeParse({ id: UUID }).success).toBe(true);
    expectHebrewError(talkbackIdParamSchema, { id: "123" }, ["id"]);
  });

  it("myParticipation query and response", () => {
    expect(myParticipationQuerySchema.parse({ session_id: "-101" })).toEqual({
      session_id: -101,
    });
    expectHebrewError(myParticipationQuerySchema, { session_id: "0" }, [
      "session_id",
    ]);
    expect(
      myParticipationSchema.safeParse({
        talkback_ids: [UUID],
        votes: [{ talkback_id: UUID, vote: "support" }],
      }).success,
    ).toBe(true);
    expect(
      myParticipationSchema.safeParse({
        talkback_ids: [],
        votes: [{ talkback_id: UUID, vote: "maybe" }],
      }).success,
    ).toBe(false);
  });
});

describe("votes", () => {
  it("accepts the three values", () => {
    for (const vote of ["support", "oppose", "unsure"]) {
      expect(castVoteSchema.safeParse({ vote }).success).toBe(true);
    }
  });

  it("rejects anything else in Hebrew", () => {
    expectHebrewError(castVoteSchema, { vote: "like" }, ["vote"]);
    expectHebrewError(castVoteSchema, {}, ["vote"]);
    expectHebrewError(voteValueSchema, "", []);
  });
});

describe("report", () => {
  it("sessionReportSchema accepts 0-5 entries and a delivery", () => {
    const point = {
      rank: 1,
      talkback_id: UUID,
      text: "נקודה לדיון",
      support_count: 4,
      oppose_count: 1,
      unsure_count: 0,
      score: 3,
      support_pct: 40,
      source_talkback_ids: [UUID],
    };
    const report = {
      state: "locked",
      session: {
        id: -101,
        committee_id: -1,
        committee_name: "ועדת הכספים",
        title: null,
        note: null,
        starts_at: "2026-11-30T14:00:00Z",
        lock_at: "2026-11-30T12:00:00Z",
        is_cancelled: false,
        source_url: null,
        rescheduled_after_lock: false,
        locked_session_starts_at: "2026-11-30T14:00:00Z",
      },
      participants_count: 10,
      talkbacks_count: 7,
      qualifying_talkbacks_count: 1,
      locked_at: "2026-11-30T12:00:00Z",
      top: [point],
      delivery: { status: "sent", sent_at: "2026-11-30T12:00:00Z" },
      committee_x_handle: null,
      viewer: null,
    };
    expect(sessionReportSchema.safeParse(report).success).toBe(true);
    expect(
      sessionReportSchema.safeParse({ ...report, top: [], delivery: null })
        .success,
    ).toBe(true);
    expect(
      sessionReportSchema.safeParse({ ...report, top: Array(6).fill(point) })
        .success,
    ).toBe(false);
  });

  it("sendReportBodySchema: resend is an optional boolean", () => {
    expect(sendReportBodySchema.parse({})).toEqual({});
    expect(sendReportBodySchema.parse({ resend: true })).toEqual({
      resend: true,
    });
    expectHebrewError(sendReportBodySchema, { resend: "yes" }, ["resend"]);
  });

  it("reportSessionParamSchema accepts demo ids and rejects 0", () => {
    expect(reportSessionParamSchema.parse({ sessionId: "-101" })).toEqual({
      sessionId: -101,
    });
    expectHebrewError(reportSessionParamSchema, { sessionId: "0" }, [
      "sessionId",
    ]);
  });
});

describe("preferences", () => {
  it("accepts committee and topic lists", () => {
    const prefs = { committee_ids: [4288, -1], topic_ids: ["health"] };
    expect(preferencesSchema.safeParse(prefs).success).toBe(true);
    expect(updatePreferencesSchema.safeParse(prefs).success).toBe(true);
    expect(
      updatePreferencesSchema.safeParse({ committee_ids: [], topic_ids: [] })
        .success,
    ).toBe(true);
  });

  it("rejects duplicates and bad ids in Hebrew", () => {
    expectHebrewError(
      updatePreferencesSchema,
      { committee_ids: [1, 1], topic_ids: [] },
      ["committee_ids"],
    );
    expectHebrewError(
      updatePreferencesSchema,
      { committee_ids: [], topic_ids: ["health", "health"] },
      ["topic_ids"],
    );
    expectHebrewError(
      updatePreferencesSchema,
      { committee_ids: [0], topic_ids: [] },
      ["committee_ids", 0],
    );
  });
});
