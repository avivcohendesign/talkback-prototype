import type {
  NotificationItem,
  NotificationPreferences,
  NotificationsListResponse,
} from "@shared/schemas/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Layout } from "../../pages/Layout";
import { preferenceKeys } from "../preferences/hooks";
import {
  notificationKeys,
  useMarkRead,
  useNotifications,
  useUpdateNotificationPreferences,
} from "./hooks";
import { NotificationPanel } from "./NotificationPanel";
import { NotificationSettingsCard } from "./NotificationSettingsCard";
import { relativeTime } from "./text";

/*
 * The first render of each state in specs/14-notifications.md, from a filled
 * query cache, and what the mutations do to that cache. Opening and closing the
 * panel needs a browser.
 */

let auth: { user: { id: string; email: string } | null; loading: boolean };
const api = vi.hoisted(() => vi.fn());
vi.mock("../../lib/auth", () => ({ useAuth: () => auth }));
vi.mock("../../lib/api", () => ({
  api,
  ApiRequestError: class extends Error {},
}));
const toast = vi.hoisted(() => vi.fn());
vi.mock("../../components", async (original) => ({
  ...(await original<typeof import("../../components")>()),
  useToast: () => ({ add: toast }),
}));

const NOW = new Date("2026-12-14T10:00:00Z");
const minutesAgo = (n: number) =>
  new Date(NOW.getTime() - n * 60_000).toISOString();
const item = (n: number, changes: Partial<NotificationItem> = {}) => ({
  id: `a0000000-0000-4000-8000-00000000000${n}`,
  type: "report_locked" as const,
  title: `כותרת ${n}`,
  body: `תוכן ${n}`,
  url: `/sessions/10${n}/report`,
  is_read: false,
  created_at: minutesAgo(5 * n),
  ...changes,
});

let client: QueryClient;
const key = notificationKeys.list("alice");
const setList = (...pages: Partial<NotificationsListResponse>[]) =>
  client.setQueryData(key, {
    pages: pages.map((page) => ({
      items: [],
      unread_count: 0,
      has_more: false,
      ...page,
    })),
    pageParams: pages.map((_, i) => i * 20),
  });
const pages = () =>
  client.getQueryData<{ pages: NotificationsListResponse[] }>(key)?.pages;

const render = (element: ReactNode) =>
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter>{element}</MemoryRouter>
    </QueryClientProvider>,
  );
function Panel() {
  const query = useNotifications();
  return (
    <NotificationPanel
      query={query}
      onRead={() => {}}
      onClose={() => {}}
      push={{ isEnabling: false, onEnable: () => {}, onGuide: () => {} }}
    />
  );
}
async function failLoading() {
  client.setDefaultOptions({ queries: { retryOnMount: false } });
  await client
    .fetchInfiniteQuery({
      queryKey: key,
      queryFn: () => Promise.reject(new Error("down")),
      initialPageParam: 0,
      retry: false,
    })
    .catch(() => {});
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  auth = { user: { id: "alice", email: "alice@example.com" }, loading: false };
  client = new QueryClient();
  api.mockReset();
  toast.mockReset();
});
afterEach(() => {
  client.clear();
  vi.useRealTimers();
});

describe("the bell", () => {
  const bell = () =>
    /<button[^>]*aria-label="התראות[^>]*>/.exec(render(<Layout />));

  it("is next to the logo and outside the nav, and a guest gets it too", () => {
    const html = render(<Layout />);
    const at = html.indexOf('aria-label="התראות"');
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(html.indexOf("<nav"));
    expect(bell()![0]).toContain('aria-expanded="false"');
    expect(bell()![0]).toContain('aria-haspopup="dialog"');
    auth = { user: null, loading: false };
    expect(bell()![0]).toContain('aria-haspopup="dialog"');
    auth = { user: null, loading: true };
    expect(bell()).toBeNull();
  });

  it.each([
    [0, 'aria-label="התראות"', null],
    [3, 'aria-label="התראות (3 שלא נקראו)"', ">3</span>"],
    [9, 'aria-label="התראות (9 שלא נקראו)"', ">9</span>"],
    [12, 'aria-label="התראות (12 שלא נקראו)"', ">9+</span>"],
  ])("with %i unread", (unread_count, label, badge) => {
    setList({ unread_count });
    const html = render(<Layout />);
    expect(html).toContain(label);
    if (badge) expect(html).toContain(badge);
    else expect(html).not.toContain("_badge_");
  });
});

describe("the panel", () => {
  it("lists notifications, and marks the unread ones", () => {
    setList({
      items: [item(1), item(2, { is_read: true })],
      unread_count: 1,
      has_more: true,
    });
    const html = render(<Panel />);
    expect(html).toContain("<strong>כותרת 1</strong><span>תוכן 1</span>");
    expect(html).toContain('href="/sessions/101/report"');
    expect(html).toContain("לפני 5 דק׳");
    expect(html.match(/לא נקראה/g)).toHaveLength(1);
    expect(html).toContain("סימון הכול כנקרא");
    expect(html).toContain("הצגת התראות קודמות");
    // The settings open inside the panel, so this is a button, not a link.
    expect(html).toMatch(/<button[^>]*>הגדרות התראות<\/button>/);
  });

  it("offers neither button when there is nothing to do", () => {
    setList({ items: [item(1, { is_read: true })] });
    const html = render(<Panel />);
    expect(html).not.toContain("סימון הכול כנקרא");
    expect(html).not.toContain("הצגת התראות קודמות");
    expect(html).not.toMatch(/<button[^>]*>(?!הגדרות התראות)/);
  });

  it("shows an item once when a new one moved the pages", () => {
    setList(
      { items: [item(1), item(2)], has_more: true },
      { items: [item(2)] },
    );
    expect(render(<Panel />).match(/כותרת 2/g)).toHaveLength(1);
  });

  it("loads, is empty, and fails", async () => {
    expect(render(<Panel />)).toContain("טוען את ההתראות");
    setList({});
    expect(render(<Panel />)).toContain("אין התראות עדיין");
    expect(render(<Panel />)).toContain("כאן יופיעו עדכונים כשדו״ח שהשתתפת בו");
    client.clear();
    await failLoading();
    const html = render(<Panel />);
    expect(html).toContain("לא הצלחנו לטעון את ההתראות כרגע.");
    expect(html).toContain("ניסיון נוסף");
    expect(html).not.toContain("אין התראות עדיין");
  });
});

it.each([
  [minutesAgo(-3), "עכשיו"],
  [minutesAgo(0.9), "עכשיו"],
  [minutesAgo(1), "לפני 1 דק׳"],
  [minutesAgo(59), "לפני 59 דק׳"],
  [minutesAgo(60), "לפני 1 שע׳"],
  [minutesAgo(23 * 60), "לפני 23 שע׳"],
  // NOW is 12:00 in Israel, so yesterday there starts 36 hours ago.
  [minutesAgo(24 * 60), "אתמול"],
  [minutesAgo(36 * 60), "אתמול"],
  [minutesAgo(36 * 60 + 1), "12 בדצמבר 2026"],
])("%s is %s", (iso, text) => expect(relativeTime(iso, NOW)).toBe(text));

/** Renders a hook once and returns its mutateAsync. */
function mutation<T>(useHook: () => { mutateAsync: T }): T {
  const found = {} as { run: T };
  function Probe() {
    Object.assign(found, { run: useHook().mutateAsync });
    return null;
  }
  render(<Probe />);
  return found.run;
}

describe("marking as read", () => {
  beforeEach(() =>
    setList(
      {
        items: [item(1), item(2, { is_read: true })],
        unread_count: 2,
        has_more: true,
      },
      { items: [item(3)], unread_count: 2 },
    ),
  );
  const read = () => pages()!.flatMap((p) => p.items.map((i) => i.is_read));

  it("shows at once, and asks the server again afterwards", async () => {
    let answer!: () => void;
    api.mockReturnValueOnce(new Promise<void>((resolve) => (answer = resolve)));
    const done = mutation(useMarkRead)(item(1));
    await vi.waitFor(() => expect(read()).toEqual([true, true, false]));
    expect(pages()!.map((p) => p.unread_count)).toEqual([1, 1]);
    expect(api).toHaveBeenCalledExactlyOnceWith(
      `/api/me/notifications/${item(1).id}/read`,
      { method: "POST", expectedUserId: "alice" },
    );
    answer();
    await done;
    expect(client.getQueryState(key)?.isInvalidated).toBe(true);
    expect(toast).not.toHaveBeenCalled();
  });

  it("marks all", async () => {
    api.mockResolvedValueOnce(undefined);
    await mutation(useMarkRead)("all");
    expect(api.mock.calls[0]![0]).toBe("/api/me/notifications/read-all");
    expect(read()).toEqual([true, true, true]);
    expect(pages()![0]!.unread_count).toBe(0);
  });

  it("goes back and says so when it fails", async () => {
    const before = pages();
    api.mockRejectedValueOnce(new Error("down"));
    await expect(mutation(useMarkRead)("all")).rejects.toThrow("down");
    expect(pages()).toEqual(before);
    expect(toast).toHaveBeenCalledExactlyOnceWith({
      title: "לא הצלחנו לסמן כנקרא, נסו שוב",
      type: "error",
    });
  });

  it("never brings back the list of someone who signed out", async () => {
    api.mockImplementationOnce(async () => {
      client.removeQueries({ queryKey: ["private"] });
      throw new Error("signed out");
    });
    await expect(mutation(useMarkRead)("all")).rejects.toThrow();
    expect(pages()).toBeUndefined();
  });
});

describe("the settings card", () => {
  const settingsKey = notificationKeys.preferences("alice");
  const on = { participation_updates: true, topic_reminders: true };
  const setSettings = (changes: Partial<NotificationPreferences> = {}) =>
    client.setQueryData(settingsKey, { ...on, ...changes });
  const follow = (...topic_ids: string[]) =>
    client.setQueryData(preferenceKeys.user("alice"), {
      topic_ids,
      committee_ids: [],
    });
  const HINT = "כדי לקבל תזכורות, יש לבחור לפחות נושא או ועדה אחת";
  const card = () => render(<NotificationSettingsCard />);
  const switches = () =>
    [
      ...card().matchAll(
        /role="switch"[^>]*aria-checked="(\w+)"|aria-checked="(\w+)"[^>]*role="switch"/g,
      ),
    ].map((m) => m[1] ?? m[2]);

  it("shows both switches as saved", () => {
    setSettings({ topic_reminders: false });
    expect(switches()).toEqual(["true", "false"]);
    const html = card();
    expect(html).toContain('id="notification-settings"');
    expect(html).toContain("הגדרות התראות");
    expect(html).toContain("עדכונים על ישיבות שהשתתפתי בהן");
    // Reports aren't really sent yet, so nothing may say so.
    expect(html).not.toContain("נשלח");
    expect(html).toContain("תזכורות לישיבות בנושאים שלי");
    expect(html).not.toContain("<button");
  });

  it("hints only when reminders are on and nothing is followed", () => {
    setSettings();
    expect(card()).not.toContain(HINT); // Not loaded yet.
    follow();
    expect(card()).toContain(HINT);
    follow("education");
    expect(card()).not.toContain(HINT);
    follow();
    setSettings({ topic_reminders: false });
    expect(card()).not.toContain(HINT);
  });

  it("saves at once and confirms", async () => {
    setSettings();
    const off = { ...on, topic_reminders: false };
    api.mockResolvedValueOnce(off);
    await mutation(useUpdateNotificationPreferences)(off);
    expect(api).toHaveBeenCalledExactlyOnceWith(
      "/api/me/notification-preferences",
      { method: "PUT", body: off, expectedUserId: "alice" },
    );
    expect(client.getQueryData(settingsKey)).toEqual(off);
    expect(toast).toHaveBeenCalledExactlyOnceWith({
      title: "הגדרות ההתראות עודכנו",
      type: "success",
    });
  });

  it("switches back when saving failed", async () => {
    setSettings();
    api.mockRejectedValueOnce(new Error("down"));
    await expect(
      mutation(useUpdateNotificationPreferences)({
        ...on,
        participation_updates: false,
      }),
    ).rejects.toThrow();
    expect(client.getQueryData(settingsKey)).toEqual(on);
    expect(toast).toHaveBeenCalledExactlyOnceWith({
      title: "לא הצלחנו לשמור את השינוי, נסו שוב",
      type: "error",
    });
  });
});
