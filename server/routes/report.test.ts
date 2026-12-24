import { sessionReportSchema } from "@shared/schemas/report";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Bindings } from "../env";
import type { EmailMessage } from "../lib/email";
import * as emailProviders from "../lib/email";
import { fakeReportRpc } from "../test/fakeReports";
import { createFakeSupabase, type FakeSupabase } from "../test/fakeSupabase";

/*
 * The committee report (specs/12-committee-report.md): the public route, the
 * staff routes and the page's link preview, through the real app. The database
 * functions are played by fakeReportRpc; supabase/tests/report_checks.sql
 * covers the real ones.
 */

let fake: FakeSupabase;
vi.mock("../lib/supabase", () => ({ createAdminClient: () => fake }));
vi.mock("../middleware/auth", async (original) => {
  const real = await original<typeof import("../middleware/auth")>();
  const { createMiddleware } = await import("hono/factory");
  const { fail } = await import("../lib/errors");
  // "Bearer user:<id>" stands for a verified token of that user.
  const requireAuth = createMiddleware(async (c, next) => {
    c.header("Cache-Control", "private, no-store");
    const id = /^Bearer user:(.+)$/.exec(c.req.header("Authorization") ?? "");
    if (!id) return fail(c, 401, "unauthorized", "");
    c.set("user", { id: id[1], email: "reader@example.com" });
    await next();
  });
  return {
    ...real,
    requireAuth,
    optionalAuth: createMiddleware((c, next) =>
      c.req.header("Authorization") ? requireAuth(c, next) : next(),
    ),
  };
});
const { default: app } = await import("../index");

const NOW = new Date("2026-12-14T10:00:00Z");
const hours = (n: number) =>
  new Date(NOW.getTime() + n * 3_600_000).toISOString();
const person = (n: number) =>
  `11111111-1111-4111-8111-${String(n).padStart(12, "0")}`;
const uuid = (n: number) =>
  `a0000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [author, supporter, opposer, unsure, other, stranger] = [
  1, 2, 3, 4, 5, 6,
].map(person) as [string, string, string, string, string, string];
const ID = 101;
const RECIPIENT = "staff@example.com";

let tables: Record<string, Record<string, unknown>[]>;
let sent: EmailMessage[];
let sendEmail: (message: EmailMessage) => Promise<{ id: string }>;

const session = () => tables.sessions![0]!;

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  vi.spyOn(console, "error").mockImplementation(() => {});
  sent = [];
  sendEmail = async (message) => {
    sent.push(message);
    return { id: `message-${sent.length}` };
  };
  vi.spyOn(emailProviders, "getEmailProvider").mockImplementation(() => ({
    name: "real",
    send: (message) => sendEmail(message),
  }));
  tables = {
    sessions: [
      {
        id: ID,
        committee_id: 42,
        knesset_num: 26,
        number: null,
        finished_at: null,
        location: null,
        knesset_status_id: 192,
        change_state: "none",
        changed_fields: [],
        changed_at: null,
        note: null,
        starts_at: hours(5),
        is_cancelled: false,
        is_classified: false,
        is_demo: false,
        snapshot_public: true,
        committees: { name: "ועדת הכספים" },
        session_topics: [],
        session_items: [
          [2, 2, "סעיף שני", null],
          [1, 1, "תקציב 2027", null],
          [3, 0, "סעיף שהוסר", hours(-1)],
        ].map(([id, ordinal, name, removed_at]) => ({
          id,
          item_id: id,
          ordinal,
          name,
          item_type_id: 11,
          item_status_id: null,
          removed_at,
        })),
      },
    ],
    // One point with 2 supporters, and one that nobody supports.
    talkbacks: [
      {
        id: uuid(1),
        session_id: ID,
        author_id: author,
        body: "<b>נקודה</b> ראשונה",
        support_count: 2,
        oppose_count: 1,
        unsure_count: 1,
        score: 1,
        created_at: hours(-2),
      },
      {
        id: uuid(2),
        session_id: ID,
        author_id: other,
        body: "נקודה בלי תמיכה",
        support_count: 0,
        oppose_count: 0,
        unsure_count: 0,
        score: 0,
        created_at: hours(-1),
      },
    ],
    talkback_votes: [
      [supporter, "support"],
      [other, "support"],
      [opposer, "oppose"],
      [unsure, "unsure"],
    ].map(([user_id, vote]) => ({ talkback_id: uuid(1), user_id, vote })),
  };
  fake = createFakeSupabase(
    tables,
    undefined,
    undefined,
    fakeReportRpc(tables),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const request = (
  path: string,
  { env, ...init }: RequestInit & { env?: Partial<Bindings> } = {},
) =>
  app.request(`https://talkback.test${path}`, init, {
    REPORT_SECRET: "report-secret",
    REPORT_RECIPIENT: RECIPIENT,
    ...env,
  } as Bindings);

/** The public report. Checks on every call that nobody is named (D-12, D-13). */
async function getReport(user?: string, env?: Partial<Bindings>) {
  const response = await request(`/api/sessions/${ID}/report`, {
    headers: user ? { Authorization: `Bearer user:${user}` } : {},
    env,
  });
  const text = await response.text();
  for (const secret of ["author_id", "user_id", "@example.com", "11111111-"])
    expect(text).not.toContain(secret);
  expect(response.status).toBe(200);
  return sessionReportSchema.strict().parse(JSON.parse(text));
}
const statusOf = async (env?: Partial<Bindings>) =>
  (await request(`/api/sessions/${ID}/report`, { env })).status;

async function internal(
  path: string,
  body: unknown = {},
  env?: Partial<Bindings>,
) {
  const response = await request(`/api/internal/reports/${path}`, {
    method: "POST",
    headers: {
      Authorization: "Bearer report-secret",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
    env,
  });
  const json = (await response.json()) as Record<string, unknown> & {
    error?: { code: string };
  };
  return { status: response.status, code: json.error?.code, json };
}
const send = (body?: unknown, env?: Partial<Bindings>) =>
  internal(`${ID}/send`, body, env);

describe("before the lock", () => {
  it("is an early draft without points until enough people take part", async () => {
    const report = await getReport(undefined, { REPORT_MIN_PARTICIPANTS: "6" });
    expect(report).toMatchObject({
      state: "early_draft",
      participants_count: 5,
      talkbacks_count: 2,
      qualifying_talkbacks_count: 1,
      top: [],
      viewer: null,
      locked_at: null,
      session: { title: "תקציב 2027", lock_at: hours(3) },
    });
    tables.talkbacks![0]!.support_count = 0;
    expect((await getReport()).state).toBe("early_draft");
  });

  it("is a live draft with the current points at the default of 5 people", async () => {
    const report = await getReport();
    expect(report.state).toBe("live_draft");
    expect(report.top).toEqual([
      expect.objectContaining({
        rank: 1,
        talkback_id: uuid(1),
        support_count: 2,
        support_pct: 40,
        source_talkback_ids: [uuid(1)],
      }),
    ]);
    expect(tables.session_reports).toBeUndefined();
  });

  it.each([
    [author, "authored_in_top5", [uuid(1)]],
    [supporter, "supported_in_top5", [uuid(1)]],
    [opposer, "participated_only", []],
    [unsure, "participated_only", []],
  ])("tells %s only about themselves", async (user, role_tier, matches) => {
    expect((await getReport(user)).viewer).toMatchObject({
      role_tier,
      live_top5_match_ids: matches,
    });
  });

  it("has no viewer for a guest or for someone who took no part", async () => {
    expect((await getReport()).viewer).toBeNull();
    expect((await getReport(stranger)).viewer).toBeNull();
  });

  it("is 401 with a bad token, and never cached when personal", async () => {
    const path = `/api/sessions/${ID}/report`;
    const bad = await request(path, { headers: { Authorization: "Bearer x" } });
    expect(bad.status).toBe(401);
    const good = await request(path, {
      headers: { Authorization: `Bearer user:${author}` },
    });
    expect(good.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("a session cancelled before the lock never gets a report", async () => {
    Object.assign(session(), { is_cancelled: true, starts_at: hours(1) });
    expect(await getReport()).toMatchObject({
      state: "insufficient_data",
      locked_at: null,
      session: { is_cancelled: true },
    });
    expect(tables.session_reports).toBeUndefined();
  });
});

describe("locking", () => {
  it("happens on the first request from exactly 2 hours before, and only once", async () => {
    session().starts_at = new Date(
      NOW.getTime() + 2 * 3_600_000 + 1,
    ).toISOString();
    expect((await getReport()).state).toBe("live_draft");
    session().starts_at = hours(2);
    const first = await getReport();
    expect(first).toMatchObject({
      state: "locked",
      locked_at: NOW.toISOString(),
    });

    // Later votes and requests change nothing.
    tables.talkbacks![0]!.support_count = 50;
    vi.advanceTimersByTime(60_000);
    expect(await getReport()).toEqual(first);
    expect(tables.session_reports).toHaveLength(1);
  });

  it("without enough people it's insufficient_data, with everyone recorded", async () => {
    session().starts_at = hours(1);
    expect(
      await getReport(author, { REPORT_MIN_PARTICIPANTS: "6" }),
    ).toMatchObject({
      state: "insufficient_data",
      participants_count: 5,
      top: [],
      viewer: { role_tier: "participated_only", authored_top5_ids: [] },
    });
    expect(tables.session_report_participants).toHaveLength(5);
  });

  it("falls back to 5 people when the setting makes no sense", async () => {
    for (const value of ["0", "-1", "2.5", "five"])
      expect(
        (await getReport(undefined, { REPORT_MIN_PARTICIPANTS: value })).state,
      ).toBe("live_draft");
  });

  it("gives each reader their own part, and no credit for other votes", async () => {
    session().starts_at = hours(1);
    const viewer = async (user: string) => (await getReport(user)).viewer;
    expect(await viewer(author)).toMatchObject({
      role_tier: "authored_in_top5",
      authored_top5_ids: [uuid(1)],
    });
    expect(await viewer(supporter)).toMatchObject({
      role_tier: "supported_in_top5",
      supported_top5_ids: [uuid(1)],
    });
    for (const user of [opposer, unsure])
      expect(await viewer(user)).toMatchObject({
        role_tier: "participated_only",
        supported_top5_ids: [],
      });
    expect(await viewer(stranger)).toBeNull();
    const reads = fake.queries.filter(
      ({ table }) => table === "session_report_participants",
    );
    for (const { filters } of reads)
      expect(filters.map(([column]) => column)).toEqual([
        "session_id",
        "user_id",
      ]);
  });

  it("stays public after the sync hides the session, unless classified", async () => {
    session().snapshot_public = false;
    session().starts_at = hours(1);
    expect(await statusOf()).toBe(404);
    expect(tables.session_reports).toBeUndefined();

    session().snapshot_public = true;
    expect(await statusOf()).toBe(200);
    vi.setSystemTime(hours(24 * 30));
    session().snapshot_public = false;
    expect((await getReport()).state).toBe("locked");
    expect((await request(`/api/sessions/${ID}`)).status).toBe(404);

    session().is_classified = true;
    expect(await statusOf()).toBe(404);
  });

  it("survives a cancellation and a new date", async () => {
    session().starts_at = hours(1);
    const before = await getReport();
    expect(before.session.rescheduled_after_lock).toBe(false);
    session().is_cancelled = true;
    expect(await getReport()).toMatchObject({
      state: "locked",
      top: before.top,
      session: { is_cancelled: true },
    });
    Object.assign(session(), { is_cancelled: false, starts_at: hours(48) });
    expect(await getReport()).toMatchObject({
      state: "locked",
      top: before.top,
      session: {
        rescheduled_after_lock: true,
        starts_at: hours(48),
        locked_session_starts_at: hours(1),
      },
    });
  });

  it("shows on both session routes", async () => {
    const read = async (path: string) => (await request(path)).json();
    expect(await read("/api/sessions")).toMatchObject([
      { report_status: null },
    ]);
    session().starts_at = hours(1);
    await getReport();
    expect(await read("/api/sessions")).toMatchObject([
      { report_status: "locked" },
    ]);
    expect(await read(`/api/sessions/${ID}`)).toMatchObject({
      report_status: "locked",
    });
  });
});

describe('REPORT_MIN_PARTICIPANTS="2"', () => {
  const env = { REPORT_MIN_PARTICIPANTS: "2" };

  beforeEach(() => {
    // Two people: the author, and one supporter.
    tables.talkbacks!.splice(1);
    tables.talkback_votes!.splice(1);
    Object.assign(tables.talkbacks![0]!, {
      support_count: 1,
      oppose_count: 0,
      unsure_count: 0,
    });
  });

  it("makes a draft live with 2 people, but not with 1", async () => {
    expect((await getReport()).state).toBe("early_draft");
    expect(await getReport(undefined, env)).toMatchObject({
      state: "live_draft",
      participants_count: 2,
      top: [{ support_count: 1, support_pct: 50 }],
    });
    tables.talkback_votes = [];
    expect((await getReport(undefined, env)).state).toBe("early_draft");
  });

  it("locks a full report on the first request", async () => {
    session().starts_at = hours(1);
    expect(await getReport(author, env)).toMatchObject({
      state: "locked",
      viewer: { role_tier: "authored_in_top5" },
    });
  });

  it("locks a full report in the sweep, which needs 5 by default", async () => {
    session().starts_at = hours(1);
    expect((await internal("lock-due", {}, env)).json).toMatchObject({
      locked: 1,
      insufficient_data: 0,
    });
    tables.session_reports = [];
    expect((await internal("lock-due")).json).toMatchObject({
      locked: 0,
      insufficient_data: 1,
    });
  });
});

describe("POST /api/internal/reports/:sessionId/send", () => {
  it("needs a recipient, and a session that exists and isn't classified", async () => {
    expect(await send({}, { REPORT_RECIPIENT: undefined })).toMatchObject({
      status: 503,
      code: "report_not_configured",
    });
    expect((await internal("999/send")).status).toBe(404);
    session().is_classified = true;
    expect((await send()).status).toBe(404);
    expect(sent).toEqual([]);
  });

  it("emails the draft before the cutoff and freezes what it sent", async () => {
    expect(await send()).toMatchObject({
      status: 200,
      json: { status: "sent", provider: "real" },
    });
    expect(sent[0]).toMatchObject({ to: RECIPIENT });
    expect(sent[0]!.subject).toBe("טיוטת דו״ח לקראת הדיון: ועדת הכספים");
    expect(tables.session_reports).toBeUndefined();
    expect(tables.report_deliveries).toMatchObject([
      { status: "sent", top5_snapshot: [{ talkback_id: uuid(1) }] },
    ]);
    // The draft isn't the locked report, so the public page doesn't say "sent".
    session().starts_at = hours(1);
    tables.talkbacks![0]!.support_count = 3;
    expect((await getReport()).delivery).toBeNull();
  });

  it("emails the locked points, escaped, with the numbers and the link", async () => {
    session().starts_at = hours(1);
    await getReport();
    tables.talkbacks![0]!.body = "טקסט אחר";
    expect((await send()).status).toBe(200);
    const { subject, html, text } = sent[0]!;
    expect(subject).toBe("דו״ח לקראת הדיון: ועדת הכספים");
    expect(html).toContain('dir="rtl"');
    expect(html).toContain("&lt;b&gt;נקודה&lt;/b&gt; ראשונה");
    expect(html).not.toContain("<b>");
    for (const body of [html, text]) {
      expect(body).toContain("2 תומכים • 40% מהמשתתפים");
      expect(body).toContain("משקף את דעתם של 5 משתתפים");
      expect(body).toContain(`https://talkback.test/sessions/${ID}/report`);
      expect(body).not.toContain("11111111-");
    }
    expect((await getReport()).delivery).toEqual({
      status: "sent",
      sent_at: NOW.toISOString(),
    });
  });

  it("sends once, unless asked to resend", async () => {
    await send();
    expect(await send()).toMatchObject({ status: 409, code: "already_sent" });
    expect(sent).toHaveLength(1);
    expect((await send({ resend: true })).status).toBe(200);
    expect(sent).toHaveLength(2);
    expect(tables.report_deliveries).toHaveLength(1);
  });

  it("answers 409 with nothing to report, or when cancelled without a report", async () => {
    tables.talkbacks![0]!.support_count = 0;
    expect(await send()).toMatchObject({
      status: 409,
      code: "nothing_to_report",
    });
    session().is_cancelled = true;
    expect(await send()).toMatchObject({
      status: 409,
      code: "session_cancelled",
    });
  });

  it("still sends a locked report of a session that was cancelled later", async () => {
    session().starts_at = hours(1);
    await getReport();
    session().is_cancelled = true;
    expect((await send()).status).toBe(200);
    expect(sent[0]!.text).toContain("הישיבה בוטלה אחרי חתימת הדו״ח.");
  });

  it("records a failure, answers 502 without the details, and can try again", async () => {
    sendEmail = () => Promise.reject(new Error(`rejected ${RECIPIENT}`));
    const failed = await send();
    expect(failed).toMatchObject({ status: 502, code: "email_failed" });
    expect(JSON.stringify(failed.json)).not.toContain(RECIPIENT);
    expect(tables.report_deliveries).toMatchObject([
      { status: "failed", error: "Error", sent_at: null },
    ]);
    sendEmail = async () => ({ id: "ok" });
    expect((await send()).status).toBe(200);
    expect(tables.report_deliveries).toMatchObject([{ status: "sent" }]);
  });

  it("records a failure when the provider doesn't exist", async () => {
    vi.mocked(emailProviders.getEmailProvider).mockRestore();
    expect((await send({}, { EMAIL_PROVIDER: "pigeon" })).status).toBe(502);
    expect(tables.report_deliveries).toMatchObject([
      { status: "failed", provider: "pigeon" },
    ]);
  });

  it("locks a due report first, and doesn't send it twice with auto-send on", async () => {
    session().starts_at = hours(1);
    expect((await send({}, { REPORT_AUTO_SEND: "true" })).status).toBe(200);
    expect(tables.session_reports).toHaveLength(1);
    expect(sent).toHaveLength(1);
  });

  it("never tells the public that a mock email was sent", async () => {
    vi.mocked(emailProviders.getEmailProvider).mockRestore();
    vi.spyOn(console, "log").mockImplementation(() => {});
    session().starts_at = hours(1);
    await send();
    expect(tables.report_deliveries).toMatchObject([{ provider: "mock" }]);
    expect((await getReport()).delivery).toBeNull();
    const demo = await getReport(undefined, { SHOW_DEMO_DATA: "true" });
    expect(demo.delivery?.status).toBe("sent");
  });
});

describe("REPORT_AUTO_SEND", () => {
  beforeEach(() => {
    session().starts_at = hours(1);
  });

  it.each([undefined, "false", "TRUE"])("%s sends nothing", async (value) => {
    await getReport(undefined, { REPORT_AUTO_SEND: value });
    expect(sent).toEqual([]);
  });

  it('"true" sends once, when the report is locked', async () => {
    const env = { REPORT_AUTO_SEND: "true" };
    expect((await getReport(undefined, env)).delivery?.status).toBe("sent");
    await getReport(undefined, env);
    expect(sent).toHaveLength(1);
  });

  it('"true" sends nothing when there was not enough for a report', async () => {
    const env = { REPORT_AUTO_SEND: "true", REPORT_MIN_PARTICIPANTS: "6" };
    expect((await getReport(undefined, env)).state).toBe("insufficient_data");
    expect(sent).toEqual([]);
  });

  it("a failed email is recorded, and the report is still locked", async () => {
    sendEmail = () => Promise.reject(new Error());
    const report = await getReport(undefined, { REPORT_AUTO_SEND: "true" });
    expect(report).toMatchObject({
      state: "locked",
      delivery: { status: "failed" },
    });
  });
});

describe("notifying the participants", () => {
  let notified: unknown[];
  beforeEach(() => {
    notified = [];
    const rpc = fakeReportRpc(tables);
    fake = createFakeSupabase(tables, undefined, undefined, (name, args) => {
      if (name !== "enqueue_report_locked_notifications")
        return rpc(name, args);
      notified.push(args);
      throw new Error("the function is missing");
    });
    session().starts_at = hours(1);
  });

  it("happens once, and a failure stops neither the lock nor the email", async () => {
    const env = { REPORT_AUTO_SEND: "true" };
    expect((await getReport(undefined, env)).state).toBe("locked");
    expect((await getReport(undefined, env)).state).toBe("locked");
    expect(notified).toEqual([{ p_session_id: ID }]);
    expect(sent).toHaveLength(1);
  });

  it("never happens without a report", async () => {
    const env = { REPORT_MIN_PARTICIPANTS: "6" };
    expect((await getReport(undefined, env)).state).toBe("insufficient_data");
    expect(notified).toEqual([]);
  });
});

describe("POST /api/internal/reports/lock-due", () => {
  const add = (id: number, changes: Record<string, unknown> = {}) =>
    tables.sessions!.push({
      ...session(),
      id,
      starts_at: hours(2),
      ...changes,
    });

  it("locks what is due and leaves the rest", async () => {
    session().starts_at = hours(1);
    add(102);
    add(103, { starts_at: hours(3) });
    add(104, { is_cancelled: true });
    add(105, { is_classified: true });
    add(106, { snapshot_public: false });
    const first = await internal("lock-due", {}, { REPORT_AUTO_SEND: "true" });
    expect(first).toMatchObject({ status: 200 });
    expect(first.json).toEqual({
      locked: 1,
      insufficient_data: 1,
      auto_sent: 1,
      failed: 0,
      remaining: false,
    });
    expect(tables.session_reports!.map((r) => r.session_id)).toEqual([
      101, 102,
    ]);
    expect((await internal("lock-due")).json).toMatchObject({
      locked: 0,
      insufficient_data: 0,
    });
  });

  it("works in batches, and one failure doesn't stop the others", async () => {
    tables.sessions = [];
    for (let id = 1; id <= 10; id++)
      tables.sessions.push({
        ...{ is_cancelled: false, is_classified: false, snapshot_public: true },
        id,
        starts_at: hours(1),
      });
    const rpc = fakeReportRpc(tables);
    let broken = true;
    fake = createFakeSupabase(tables, undefined, undefined, (name, args) => {
      if (broken && name === "lock_session_report" && args.p_session_id === 2)
        throw new Error("database is down");
      return rpc(name, args);
    });
    expect((await internal("lock-due")).json).toMatchObject({
      insufficient_data: 5,
      failed: 1,
      remaining: true,
    });
    broken = false;
    expect((await internal("lock-due")).json).toMatchObject({
      insufficient_data: 5,
      failed: 0,
      remaining: false,
    });
  });

  it("needs its own secret", async () => {
    const response = await request("/api/internal/reports/lock-due", {
      method: "POST",
      headers: { Authorization: "Bearer sync-secret" },
    });
    expect(response.status).toBe(401);
  });
});

describe("GET /sessions/:id/report, the page", () => {
  const INDEX = "<html><head><title>טוקבק</title></head><body></body></html>";
  const assets = {
    fetch: async () =>
      new Response(INDEX, {
        headers: { "Content-Type": "text/html", ETag: '"file"' },
      }),
  } as unknown as Fetcher;

  /** Does to INDEX what Cloudflare's parser does: setInnerContent escapes. */
  class FakeRewriter {
    #edits: ((html: string) => string)[] = [];
    on(selector: string, { element }: { element(el: unknown): void }) {
      element({
        setInnerContent: (text: string) =>
          this.#edits.push((html) =>
            html.replace(
              new RegExp(`(<${selector}>).*?(</${selector}>)`),
              (_all, open, close) =>
                open + text.replaceAll("<", "&lt;") + close,
            ),
          ),
        append: (tags: string) =>
          this.#edits.push((html) =>
            html.replace(`</${selector}>`, () => `${tags}</${selector}>`),
          ),
      });
      return this;
    }
    transform(response: Response) {
      const body = response
        .text()
        .then((html) => this.#edits.reduce((all, edit) => edit(all), html));
      return new Response(
        new ReadableStream({
          async start(controller) {
            controller.enqueue(new TextEncoder().encode(await body));
            controller.close();
          },
        }),
        { headers: response.headers },
      );
    }
  }

  const page = (path = `/sessions/${ID}/report`, headers = {}) =>
    request(path, { env: { ASSETS: assets }, headers });

  beforeEach(() => vi.stubGlobal("HTMLRewriter", FakeRewriter));

  it("describes a locked report by its committee, people and first point", async () => {
    session().starts_at = hours(1);
    const response = await page();
    const html = await response.text();
    expect(html).toContain("<title>הדו״ח לקראת הדיון: ועדת הכספים | טוקבק<");
    expect(html).toContain(
      '<meta property="og:description" content="5 אזרחים השתתפו. הנקודה המובילה: &lt;b&gt;נקודה&lt;/b&gt; ראשונה">',
    );
    expect(html).toContain('property="og:type" content="article"');
    expect(html).toContain(
      `property="og:url" content="https://talkback.test/sessions/${ID}/report"`,
    );
    expect(html).toContain(
      'property="og:image" content="https://talkback.test/og-report.jpg"',
    );
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).not.toContain("<b>");
    expect(response.headers.get("ETag")).toBeNull();
  });

  it("describes a live draft, and says nothing about the reader", async () => {
    const guest = await (await page()).text();
    expect(guest).toContain("<title>טיוטה חיה של הדו״ח: ועדת הכספים | טוקבק<");
    const reader = await page(undefined, {
      Authorization: `Bearer user:${author}`,
    });
    expect(await reader.text()).toBe(guest);
    expect(guest).not.toContain("11111111-");
  });

  it("is the plain page for a hidden session, a bad id and a failing database", async () => {
    for (const path of ["/sessions/999/report", "/sessions/abc/report"])
      expect(await (await page(path)).text()).toBe(INDEX);
    fake = createFakeSupabase(tables, undefined, undefined, () => {
      throw new Error("database is down");
    });
    const failing = await page();
    expect(failing.status).toBe(200);
    expect(await failing.text()).toBe(INDEX);
  });
});
