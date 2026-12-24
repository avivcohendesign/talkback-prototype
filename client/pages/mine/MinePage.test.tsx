import {
  activitySchema,
  type Activity,
  type HistoryItem,
  type OpenSession,
} from "@shared/schemas/activity";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../components";
import { activityKeys } from "../../features/activity/hooks";
import { committeeKeys } from "../../features/committees/hooks";
import { preferenceKeys } from "../../features/preferences/hooks";
import { topicKeys } from "../../features/topics/hooks";
import { Layout } from "../Layout";
import MinePage from "./MinePage";

/*
 * The first render of each state of /mine (specs/13-personal-area.md), from a
 * filled query cache. Clicking needs a browser.
 */

let auth: { user: { id: string; email: string } | null; loading: boolean };
vi.mock("../../lib/auth", () => ({ useAuth: () => auth }));
vi.mock("../../lib/supabase", () => ({ supabase: {} }));

const NOW = new Date("2026-12-14T10:00:00Z");
const hours = (n: number) =>
  new Date(NOW.getTime() + n * 3_600_000).toISOString();

const session = (session_id: number) => ({
  session_id,
  committee_id: 42,
  committee_name: `ועדה ${session_id}`,
  title: "תקציב 2027",
  starts_at: hours(29),
});
const open = (changes: Partial<OpenSession> = {}): OpenSession => ({
  ...session(101),
  lock_at: hours(27),
  has_authored: false,
  has_supported: false,
  has_voted: true,
  is_live_draft: false,
  is_locking_pending: false,
  ...changes,
});
const closed = (changes: Partial<HistoryItem> = {}): HistoryItem => ({
  ...session(changes.session_id ?? 201),
  entry_type: "locked",
  role_tier: "participated_only",
  participants_count: 12,
  locked_at: hours(-50),
  is_cancelled: false,
  rescheduled_after_lock: false,
  has_page: true,
  ...changes,
});
const cancelled = closed({
  session_id: 203,
  entry_type: "cancelled_before_lock",
  participants_count: null,
  locked_at: null,
  is_cancelled: true,
});

let client: QueryClient;
type Data = {
  open?: OpenSession[];
  items?: HistoryItem[];
  summary?: Activity["summary"];
  has_more?: boolean;
};
const page = ({
  open: open_sessions = [],
  items = [],
  summary = { locked_count: 0, in_top5_count: 0 },
  has_more = false,
}: Data) =>
  activitySchema.parse({
    summary,
    open_sessions,
    history: { items, has_more },
  });
const setActivity = (...pages: Data[]) =>
  client.setQueryData(activityKeys.user("alice"), {
    pages: pages.map(page),
    pageParams: pages.map((_, i) => i * 20),
  });

const render = (element = <MinePage />) =>
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/mine"]}>
        <ToastProvider>{element}</ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
const count = (html: string, text: string) => html.split(text).length - 1;

const SUMMARY = "השתתפת ב";
const OPEN = "פתוחות עכשיו";
const HISTORY = "היסטוריית דו״חות";
const CHIP = "נכנסו לדו״ח</button>";
const EMPTY = "הישיבות שתציע או תצביע בהן יופיעו כאן";
const MORE = "טען עוד";

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  auth = { user: { id: "alice", email: "alice@example.com" }, loading: false };
  client = new QueryClient();
  client.setQueryData(topicKeys.all, [
    { id: "health", name_he: "בריאות" },
    { id: "education", name_he: "חינוך" },
  ]);
  client.setQueryData(committeeKeys.list(), [
    { id: 42, name: "ועדת הכספים" },
    { id: 43, name: "ועדת הכלכלה" },
  ]);
  client.setQueryData(preferenceKeys.user("alice"), {
    topic_ids: ["education"],
    committee_ids: [42],
  });
});
afterEach(() => {
  client.clear();
  vi.useRealTimers();
});

describe("who is looking", () => {
  it("invites a guest to sign in, and shows nothing personal", () => {
    setActivity({ open: [open()] });
    auth = { user: null, loading: false };
    const html = render();
    expect(html).toContain("התחברו כדי לעקוב אחרי הישיבות");
    expect(html).toContain('href="/signin"');
    for (const text of ["התנתקות", OPEN, HISTORY, "הנושאים והוועדות שלי"])
      expect(html).not.toContain(text);
  });

  it("waits for the login check before showing either view", () => {
    auth = { user: null, loading: true };
    expect(render()).toContain("בודק את מצב ההתחברות");
    expect(render()).not.toContain("התחברו כדי");
  });

  it("links to the page from the header, for everyone", () => {
    expect(render(<Layout />)).toContain('href="/mine"');
    auth = { user: null, loading: false };
    expect(render(<Layout />)).toContain('href="/mine"');
  });

  it("never shows another account's activity", () => {
    client.setQueryData(activityKeys.user("bob"), {
      pages: [page({ open: [open()] })],
      pageParams: [0],
    });
    const html = render();
    expect(html).toContain("alice@example.com");
    expect(html).toContain("טוען את הפעילות שלך");
    expect(html).not.toContain(OPEN);
  });
});

describe("dashboard navigation", () => {
  it("links to each signed-in section even before activity loads", () => {
    const html = render();
    for (const id of [
      "preferences",
      "activity",
      "notification-settings",
      "notifications",
    ]) {
      expect(html).toMatch(new RegExp('href="(?:/mine)?#' + id + '"'));
      expect(html).toContain('id="' + id + '"');
    }
    auth = { user: null, loading: false };
    expect(render()).not.toContain("קיצורי דרך באזור האישי");
  });
});

describe("preferences", () => {
  it("shows what the reader follows, with the editor closed", () => {
    const html = render();
    expect(html).toContain("<li>חינוך</li><li>ועדת הכספים</li>");
    expect(html).not.toContain("<li>בריאות</li>");
    expect(html).toMatch(/aria-expanded="false"[^>]*>עריכה/);
    expect(html).toMatch(/<div id="[^"]+" hidden=""/);
  });
});

describe("notification settings", () => {
  it("are between the preferences and the activity, and not for guests", () => {
    setActivity({ items: [closed()] });
    const html = render();
    const at = html.indexOf('id="notification-settings"');
    expect(at).toBeGreaterThan(html.indexOf("הנושאים והוועדות שלי"));
    expect(at).toBeLessThan(html.indexOf(HISTORY));
    expect(html).toContain('id="notifications"');
    auth = { user: null, loading: false };
    expect(render()).not.toContain("notification-settings");
    expect(render()).not.toContain('id="notifications"');
  });
});

describe("summary", () => {
  it.each([
    [0, 0, null],
    [1, 0, "השתתפת בדו״ח אחד שנחתם</p>"],
    [1, 1, "השתתפת בדו״ח אחד שנחתם • הקול שלך נכנס בו ל-5 המובילות</p>"],
    [4, 0, "השתתפת ב-4 דו״חות שנחתמו</p>"],
    [
      4,
      1,
      "השתתפת ב-4 דו״חות שנחתמו • באחד מהם הקול שלך נכנס ל-5 המובילות</p>",
    ],
    [4, 2, "השתתפת ב-4 דו״חות שנחתמו • ב-2 מהם הקול שלך נכנס ל-5 המובילות</p>"],
  ])("%i reports, %i in the Top 5", (locked_count, in_top5_count, text) => {
    setActivity({
      items: [closed({ entry_type: "insufficient_data" })],
      summary: { locked_count, in_top5_count },
    });
    const html = render();
    if (text) expect(html).toContain(text);
    else expect(html).not.toContain(SUMMARY);
    expect(html.replace(/<[^>]*>/g, "")).not.toContain("%");
  });
});

describe("open sessions", () => {
  it.each<[Partial<OpenSession>, string]>([
    [{}, "פתוחה להצבעה"],
    [{ is_live_draft: true }, "טיוטה חיה"],
    [{ is_live_draft: true, is_locking_pending: true }, "בתהליך חתימה..."],
    // The countdown ended while the page was open.
    [{ is_live_draft: true, lock_at: hours(0) }, "בתהליך חתימה..."],
  ])("%j says %s", (changes, badge) => {
    setActivity({ open: [open(changes)] });
    const html = render();
    for (const text of ["פתוחה להצבעה", "טיוטה חיה", "בתהליך חתימה..."])
      expect(html.includes(text)).toBe(text === badge);
    const locking = badge === "בתהליך חתימה...";
    expect(html.includes("נחתם בעוד יום ו-3 שעות")).toBe(!locking);
    expect(html).toContain('href="/sessions/101"');
    expect(html).toContain('href="/sessions/101/report"');
    expect(html).toContain(locking ? "צפייה בדו״ח" : "צפייה בטיוטת הדו״ח");
  });

  it.each<[Partial<OpenSession>, string]>([
    [{ has_authored: true, has_supported: true }, "כתבת הצעה"],
    [{ has_supported: true }, "תמכת בהצעה"],
    [{}, "הצבעת בישיבה"],
  ])("%j is described as %s", (changes, involvement) => {
    setActivity({ open: [open(changes)] });
    const html = render();
    for (const text of ["כתבת הצעה", "תמכת בהצעה", "הצבעת בישיבה"])
      expect(html.includes(text)).toBe(text === involvement);
  });

  it("is hidden when nothing is open, and so is an empty history", () => {
    setActivity({ items: [closed()] });
    expect(render()).not.toContain(OPEN);
    setActivity({ open: [open()] });
    expect(render()).not.toContain(HISTORY);
    expect(render()).not.toContain(EMPTY);
  });
});

describe("report history", () => {
  it.each<[HistoryItem, string]>([
    [closed({ role_tier: "authored_in_top5" }), "הנקודה שכתבת נכנסה לדו״ח ✓"],
    [closed({ role_tier: "supported_in_top5" }), "הקול שלך נכנס לדו״ח ✓"],
    [closed(), "השתתפת בדו״ח"],
  ])("a report card says what the reader did", (item, pill) => {
    setActivity({ items: [item] });
    const html = render();
    expect(html).toContain(`${pill}</p>`);
    expect(html).toContain("12 משתתפים");
    expect(html).toContain('href="/sessions/201/report"');
    expect(html).toContain("2026");
  });

  it("says when a session changed after its report was locked", () => {
    setActivity({ items: [closed({ rescheduled_after_lock: true })] });
    expect(render()).toContain("מועד הישיבה השתנה לאחר חתימת הדו״ח");
    setActivity({
      items: [closed({ rescheduled_after_lock: true, is_cancelled: true })],
    });
    expect(render()).toContain("הישיבה בוטלה לאחר חתימת הדו״ח");
    expect(render()).not.toContain("מועד הישיבה השתנה");
  });

  it("is honest when there is no report", () => {
    setActivity({
      items: [closed({ session_id: 202, entry_type: "insufficient_data" })],
    });
    expect(render()).toContain("לא הופק דו״ח</p>");
    expect(render()).toContain('href="/sessions/202/report"');
    expect(render()).not.toContain("משתתפים");

    setActivity({ items: [cancelled] });
    expect(render()).toContain("הישיבה בוטלה</p>");
    expect(render()).toContain("הישיבה בוטלה לפני חתימת הדו״ח");
    expect(render()).toContain('href="/sessions/203/report"');
  });

  it("doesn't link to a page that no longer exists", () => {
    setActivity({ items: [{ ...cancelled, has_page: false }] });
    expect(render()).toContain("ועדה 203");
    expect(render()).not.toContain("/sessions/203");
  });

  it("offers the filter only when it would change something", () => {
    const top5 = closed({ role_tier: "authored_in_top5" });
    const summary = { locked_count: 1, in_top5_count: 1 };
    setActivity({ items: [top5, cancelled], summary });
    expect(render()).toContain(CHIP);
    expect(render()).toMatch(/aria-pressed="true"[^>]*>הכול/);
    setActivity({ items: [top5], summary });
    expect(render()).not.toContain(CHIP);
    setActivity({ items: [closed(), cancelled] });
    expect(render()).not.toContain(CHIP);
  });

  it("offers more only when there is more, and shows each session once", () => {
    setActivity({ items: [closed()], has_more: true });
    expect(render()).toContain(MORE);
    setActivity(
      { items: [closed()], has_more: true },
      { items: [closed(), cancelled] },
    );
    const html = render();
    expect(html).not.toContain(MORE);
    expect(count(html, "ועדה 201</a>")).toBe(1);
    expect(html).toContain("ועדה 203");
  });
});

describe("empty and failed", () => {
  it("invites someone who hasn't taken part yet", () => {
    setActivity({});
    const html = render();
    expect(html).toContain(EMPTY);
    expect(html).toMatch(/href="\/"[^>]*>לישיבות השבוע בכנסת/);
  });

  it("offers to try again, and keeps the preferences", async () => {
    // Show the stored failure, without the load that a browser would start.
    client.setDefaultOptions({ queries: { retryOnMount: false } });
    await client
      .fetchInfiniteQuery({
        queryKey: activityKeys.user("alice"),
        queryFn: () => Promise.reject(new Error("down")),
        initialPageParam: 0,
        retry: false,
      })
      .catch(() => {});
    const html = render();
    expect(html).toContain("לא הצלחנו לטעון את הפעילות שלך");
    expect(html).toContain("נסו שוב");
    expect(html).toContain("הנושאים והוועדות שלי");
    expect(html).not.toContain(EMPTY);
  });
});
