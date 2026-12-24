import {
  sessionReportSchema,
  type SessionReport,
} from "@shared/schemas/report";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { describe, expect, it } from "vitest";
import { ToastProvider } from "../../components";
import { ReportView } from "./ReportView";
import { inCommittee, countdownText, postOnXUrl, toCommittee } from "./text";

/*
 * The first render of each state of a report (specs/12-committee-report.md).
 * Sharing, printing and the running countdown need a browser.
 */

const uuid = (n: number) => `a0000000-0000-4000-8000-00000000000${n}`;
const point = (rank: number): SessionReport["top"][number] => ({
  rank,
  talkback_id: uuid(rank),
  text: `נקודה מספר ${rank}`,
  support_count: 10 - rank,
  oppose_count: 0,
  unsure_count: 0,
  score: 10 - rank,
  support_pct: 50 - rank,
  source_talkback_ids: [uuid(rank)],
});

type Changes = Omit<Partial<SessionReport>, "session"> & {
  session?: Partial<SessionReport["session"]>;
};
const report = ({ session, ...changes }: Changes = {}): SessionReport =>
  sessionReportSchema.parse({
    state: "locked",
    session: {
      id: 101,
      committee_id: 42,
      committee_name: "ועדת הכספים",
      title: "תקציב 2027",
      note: null,
      starts_at: "2999-01-01T07:00:00Z",
      lock_at: "2999-01-01T05:00:00Z",
      is_cancelled: false,
      source_url: "https://main.knesset.gov.il/session/101",
      rescheduled_after_lock: false,
      locked_session_starts_at: "2999-01-01T07:00:00Z",
      ...session,
    },
    participants_count: 20,
    talkbacks_count: 8,
    qualifying_talkbacks_count: 3,
    locked_at: "2998-12-31T05:00:00Z",
    top: [point(1), point(2), point(3)],
    delivery: null,
    committee_x_handle: null,
    viewer: null,
    ...changes,
  });

const viewer = (
  role_tier: NonNullable<SessionReport["viewer"]>["role_tier"],
  ids: Partial<SessionReport["viewer"]> = {},
) => ({
  role_tier,
  authored_top5_ids: [],
  supported_top5_ids: [],
  live_top5_match_ids: [],
  ...ids,
});

const render = (changes?: Changes) =>
  renderToStaticMarkup(
    <MemoryRouter>
      <ToastProvider>
        <ReportView report={report(changes)} onLockDue={() => {}} />
      </ToastProvider>
    </MemoryRouter>,
  );

const MINE = "הקול שלך כאן";
const PRINT = "הדפסה / שמירה כ-PDF";
const SHARE = "שיתוף הדו״ח";
const X = "https://x.com/intent/tweet";
const SENT = "נשלח לוועדה ✓";
const PARTNERSHIP = "החלק שלך בדו״ח";
const OFFICIAL = [PRINT, SHARE, X, SENT, PARTNERSHIP];

describe("drafts", () => {
  it("an early draft invites, and shows no empty report", () => {
    const html = render({ state: "early_draft", top: [], locked_at: null });
    expect(html).toContain("הדו״ח לוועדת הכספים רק מתחיל להיבנות");
    expect(html).toContain('href="/sessions/101"');
    expect(html).not.toContain("<ol");
    for (const part of OFFICIAL) expect(html).not.toContain(part);
  });

  it("a live draft is labelled, marks the reader's points, and can't be shared", () => {
    const html = render({
      state: "live_draft",
      locked_at: null,
      viewer: viewer("supported_in_top5", { live_top5_match_ids: [uuid(2)] }),
    });
    expect(html).toContain("טיוטה חיה • נחתם בעוד");
    expect(html).toContain("חזרה להצבעה ולהשפעה");
    const points = html.split("<li").filter((li) => li.includes("נקודה מספר"));
    expect(points.map((li) => li.includes(MINE))).toEqual([false, true, false]);
    for (const part of OFFICIAL) expect(html).not.toContain(part);
  });
});

describe("a locked report", () => {
  it("shows the official document and only the points there are", () => {
    const html = render();
    expect(html).toContain("נחתם לקראת הדיון");
    expect(html).toContain("ועדת הכספים");
    expect(html).toContain("תקציב 2027");
    expect(html).toContain("20 משתתפים");
    expect(html).toContain("8 הצעות");
    expect(html).toContain("https://main.knesset.gov.il/session/101");
    expect(html).toContain(
      "הדו״ח משקף את דעתם של 20 משתתפים בפלטפורמת טוקבק לפני הדיון, ואינו סקר סטטיסטי מייצג.",
    );
    expect(html.match(/נקודה מספר/g)).toHaveLength(3);
    expect(html).toContain("9 תומכים • 49% מהמשתתפים");
    for (const part of [PRINT, SHARE, X]) expect(html).toContain(part);
    for (const part of [PARTNERSHIP, MINE, SENT, "תגובות"])
      expect(html).not.toContain(part);
  });

  it("says it was sent only when it was", () => {
    const sent_at = "2998-12-31T06:00:00Z";
    expect(render({ delivery: { status: "sent", sent_at } })).toContain(SENT);
    expect(
      render({ delivery: { status: "failed", sent_at: null } }),
    ).not.toContain(SENT);
  });

  it.each([
    [
      viewer("authored_in_top5", { authored_top5_ids: [uuid(1)] }),
      "הנקודה שכתבת נכנסה לדו״ח לוועדת הכספים — יחד עם עוד 19 אזרחים ✓",
      1,
      2,
    ],
    [
      viewer("supported_in_top5", { supported_top5_ids: [uuid(1), uuid(3)] }),
      "נקודה שתמכת בה נכנסה ל-5 המובילות בדו״ח לוועדת הכספים — יחד עם 20 אזרחים ✓",
      2,
      2,
    ],
    [
      viewer("participated_only"),
      "היית חלק מקביעת סדר היום לוועדת הכספים — 20 אזרחים השתתפו בדו״ח לוועדה",
      0,
      1,
    ],
  ])("tells someone who took part: %o", (mine, text, marks, shares) => {
    const html = render({ viewer: mine });
    expect(html).toContain(text);
    expect(html.split(MINE)).toHaveLength(marks + 1);
    expect(html.split(SHARE)).toHaveLength(shares + 1);
  });

  it("keeps everything personal and interactive off paper", () => {
    const html = render({
      viewer: viewer("authored_in_top5", { authored_top5_ids: [uuid(1)] }),
    });
    // The tag that opens the part around `text` is marked.
    const isHidden = (text: string, tag: string) =>
      html
        .slice(0, html.indexOf(text))
        .split(`<${tag}`)
        .at(-1)!
        .includes('data-print="hide"');
    expect(isHidden("הנקודה שכתבת", "section")).toBe(true);
    expect(isHidden(MINE, "p")).toBe(true);
    expect(html).toMatch(/role="group"[^>]*data-print="hide"/);
    expect(isHidden("נקודה מספר 1", "p")).toBe(false);
  });

  it("explains a cancellation and drops the X button", () => {
    const html = render({
      session: { is_cancelled: true, rescheduled_after_lock: true },
    });
    expect(html).toContain("הישיבה בוטלה ע״י הכנסת לאחר חתימת הדו״ח.");
    expect(html).not.toContain("מועד הישיבה");
    expect(html).not.toContain(X);
    expect(html).toContain(PRINT);
  });

  it("gives the new date, later or earlier", () => {
    const moved = (starts_at: string) =>
      render({ session: { rescheduled_after_lock: true, starts_at } });
    expect(moved("2999-01-08T07:00:00Z")).toContain("מועד הישיבה נדחה ל-");
    expect(moved("2998-12-31T12:00:00Z")).toContain("מועד הישיבה הוקדם ל-");
  });
});

it("says when there wasn't enough, and when the session was cancelled first", () => {
  const changes: Changes = { state: "insufficient_data", top: [] };
  const html = render(changes);
  expect(html).toContain("לא הצטברו מספיק הצעות להפקת דו״ח לישיבה זו");
  expect(html).toContain("https://main.knesset.gov.il/session/101");
  expect(html).toContain('href="/"');
  for (const part of OFFICIAL) expect(html).not.toContain(part);
  expect(
    render({ ...changes, locked_at: null, session: { is_cancelled: true } }),
  ).toContain("הישיבה בוטלה לפני חתימת הדו״ח");
});

describe("wording", () => {
  it.each([
    ["ועדת הכספים", "לוועדת הכספים"],
    ["הוועדה לביטחון לאומי", "לוועדה לביטחון לאומי"],
    ["הועדה לביטחון לאומי", "לוועדה לביטחון לאומי"],
    ["הכנסת", "לוועדת הכנסת"],
  ])("to the committee: %s", (name, expected) =>
    expect(toCommittee(name)).toBe(expected),
  );

  it("in the committee", () =>
    expect(inCommittee("ועדת הכספים")).toBe("בוועדת הכספים"));

  it.each([
    [-5, "00:00:00"],
    [(5 * 3600 + 12 * 60 + 9) * 1000, "05:12:09"],
    [86_400_000, "יום"],
    [2 * 86_400_000 + 3_600_000, "יומיים ושעה"],
    [(3 * 24 + 5) * 3_600_000, "3 ימים ו-5 שעות"],
  ])("countdown of %i", (milliseconds, expected) =>
    expect(countdownText(milliseconds)).toBe(expected),
  );

  it("mentions an X account only when there is one", () => {
    const url = (changes?: Changes) =>
      new URL(postOnXUrl(report(changes), "https://a.test/r")).searchParams;
    expect(url().get("text")).toBe(
      'הנקודה המובילה בדו״ח האזרחים לוועדת הכספים: "נקודה מספר 1"',
    );
    expect(url().get("url")).toBe("https://a.test/r");
    expect(url({ committee_x_handle: "@example" }).get("text")).toMatch(
      / @example$/,
    );
  });
});
