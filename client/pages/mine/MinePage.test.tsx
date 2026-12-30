import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../components";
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

let client: QueryClient;

const render = (element = <MinePage />) =>
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={["/mine"]}>
        <ToastProvider>{element}</ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

beforeEach(() => {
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
  vi.unstubAllGlobals();
});

describe("what describes me", () => {
  const save = (record: unknown) =>
    vi.stubGlobal("localStorage", {
      getItem: () => JSON.stringify(record),
      setItem: () => {},
      removeItem: () => {},
    });

  it("offers a choice to a guest too, and says that it stays on the device", () => {
    save(null);
    for (const user of [auth.user, null]) {
      auth = { user, loading: false };
      const html = render();
      expect(html.split("הגדרות</h2>")[1]).toContain("מה מתאר אותי</h3>");
      expect(html).toContain("הבחירה נשמרת רק במכשיר הזה.");
      expect(html).toContain("לבחור מה מתאר אותי");
    }
  });

  it("says that something is saved, but not what", () => {
    save({ v: 1, user: "alice", ids: ["student", "patient"] });
    const html = render();
    expect(html).toContain("יש בחירות ששמורות רק במכשיר הזה.");
    for (const text of ["סטודנט", "מצב בריאותי"])
      expect(html).not.toContain(text);
  });

  it("7: says nothing about another account's choices", () => {
    save({ v: 1, user: "bob", ids: ["student"] });
    expect(render()).not.toContain("יש בחירות");
  });

  it("8: says why there is no choice when the browser can't save one", () => {
    vi.stubGlobal("localStorage", undefined);
    expect(render()).toContain("הדפדפן לא מאפשר לשמור בחירות במכשיר הזה.");
  });
});

describe("who is looking", () => {
  it("invites a guest to sign in, and shows nothing personal", () => {
    auth = { user: null, loading: false };
    const html = render();
    expect(html).toContain("התחברו כדי לעקוב אחרי הישיבות");
    expect(html).toContain('href="/signin"');
    for (const text of ["התנתקות", "החשבון שלי", "הנושאים והוועדות שלי"])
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
});

describe("my details", () => {
  it("shows the account's email and the sign-out button", () => {
    const html = render();
    expect(html).toContain("החשבון שלי");
    expect(html).toContain("alice@example.com");
    expect(html).toContain("התנתקות");
  });

  it("links to my talkbacks", () => {
    const html = render();
    expect(html).toContain("הטוקבקים שלי");
    expect(html).toContain('href="/mine/talkbacks"');
  });
});

describe("dashboard navigation", () => {
  it("links to the preferences, for signed-in readers only", () => {
    const html = render();
    expect(html).toMatch(/href="(?:\/mine)?#preferences"/);
    expect(html).toContain('id="preferences"');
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
