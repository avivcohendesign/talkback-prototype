import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter, type NavigateProps } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider } from "../../components";
import OnboardingPage from "../../pages/onboarding/OnboardingPage";
import { notificationKeys } from "../notifications/hooks";
import type { DevicePush } from "../notifications/push";
import { pushKeys, type useEnablePush } from "../notifications/pushHooks";
import { PUSH_BLOCKED } from "../notifications/text";
import { preferenceKeys, useUpdatePreferences } from "../preferences/hooks";
import { topicKeys } from "../topics/hooks";
import { AfterSignIn } from "./AfterSignIn";
import { onboardingKeys, useCompleteOnboarding, useOnboarding } from "./hooks";
import { InstalledPushOffer } from "./InstalledPushOffer";
import { IntroStep } from "./IntroStep";
import { NotificationsStep } from "./NotificationsStep";
import { OnboardingRedirect } from "./OnboardingRedirect";
import { SituationsStep } from "./SituationsStep";
import { INTRO_SLIDES, SITUATIONS_TITLE, TOPICS_TITLE } from "./text";
import { TopicsStep } from "./TopicsStep";
import VerifyPreviewStep from "./VerifyPreviewStep";

/*
 * The first render of each state of onboarding (specs/15-onboarding.md), from a
 * filled query cache, and what the hooks do. The decisions behind them are in
 * steps.test.ts. Clicking needs a browser.
 */

let auth: { user: { id: string; email: string } | null; loading: boolean };
vi.mock("../../lib/auth", () => ({ useAuth: () => auth }));
const api = vi.hoisted(() => vi.fn());
vi.mock("../../lib/api", () => ({
  api,
  ApiRequestError: class extends Error {},
}));
vi.mock("react-router", async (original) => ({
  ...(await original<typeof import("react-router")>()),
  // A redirect happens in an effect, which a static render doesn't run. This
  // draws it as a mark instead.
  Navigate: ({ to, state, replace }: NavigateProps) => (
    <i
      data-to={String(to)}
      data-from={(state as { from?: string } | undefined)?.from}
      data-replace={String(Boolean(replace))}
    />
  ),
}));

const DONE = { completed_at: "2026-12-21T10:00:00+00:00" };
const NOT_YET = { completed_at: null };
const OFF: DevicePush = { status: "off", publicKey: "key" };
const CATALOG = [
  { id: "economy", name_he: "כלכלה ותקציב", sort_order: 1 },
  { id: "health", name_he: "בריאות", sort_order: 2 },
  { id: "education", name_he: "חינוך", sort_order: 3 },
  { id: "other", name_he: "אחר", sort_order: 14 },
];
const FOLLOWS_TEXT = "נשלח תזכורת יום לפני ישיבה במעקב";
const NOTHING_TEXT = "נעדכן כשדו״ח שהשתתפת בו נחתם, וכשהצעה שלך נכנסת";

let client: QueryClient;
const setState = (state: typeof DONE | typeof NOT_YET) =>
  client.setQueryData(onboardingKeys.user("alice"), state);
const setPreferences = (topic_ids: string[], committee_ids: number[] = []) =>
  client.setQueryData(preferenceKeys.user("alice"), {
    topic_ids,
    committee_ids,
  });
const setDevice = (device: DevicePush) =>
  client.setQueryData(pushKeys.device("alice"), device);

type Entry = string | { pathname: string; search?: string; state?: unknown };
const render = (element: ReactNode, entry: Entry = "/onboarding") =>
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[entry]}>
        <ToastProvider>{element}</ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
/** Renders a hook once and returns its result. */
function hook<T>(useHook: () => T): T {
  const found = {} as { result: T };
  function Probe() {
    Object.assign(found, { result: useHook() });
    return null;
  }
  render(<Probe />);
  return found.result;
}
/** Where the render redirects to, or null when it draws a page. */
function redirect(html: string) {
  const mark =
    /<i data-to="([^"]*)"(?: data-from="([^"]*)")? data-replace="(true|false)"><\/i>/.exec(
      html,
    );
  return mark && { to: mark[1], from: mark[2], replace: mark[3] === "true" };
}
const buttons = (html: string) =>
  [
    ...html.matchAll(/<button[^>]*>(?:<span[^>]*><\/span>)?([^<]*)<\/button>/g),
  ].map((match) => match[1]);
const disabledButtons = (html: string) =>
  [...html.matchAll(/<button[^>]* disabled=""[^>]*>([^<]*)<\/button>/g)].map(
    (match) => match[1],
  );
const count = (html: string, text: string) => html.split(text).length - 1;

beforeEach(() => {
  auth = { user: { id: "alice", email: "alice@example.com" }, loading: false };
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(notificationKeys.preferences("alice"), {
    topic_reminders: true,
    participation_updates: true,
  });
  api.mockReset();
});
afterEach(() => {
  client.clear();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("the hooks", () => {
  it("keeps the state under the account's private key", () => {
    expect(onboardingKeys.user("alice")).toEqual([
      "private",
      "onboarding",
      "alice",
    ]);
  });

  it("asks once per page load, as this person", async () => {
    api.mockResolvedValue(NOT_YET);
    expect((await hook(useOnboarding).refetch()).data).toEqual(NOT_YET);
    expect(api).toHaveBeenCalledExactlyOnceWith(
      "/api/me/onboarding",
      expect.objectContaining({ expectedUserId: "alice" }),
    );
    // Never stale: another page that reads it doesn't ask again.
    expect(hook(useOnboarding)).toMatchObject({
      data: NOT_YET,
      isStale: false,
      fetchStatus: "idle",
    });
    expect(api).toHaveBeenCalledOnce();
  });

  it("12: asks nothing for a guest", () => {
    auth = { user: null, loading: false };
    expect(hook(useOnboarding)).toMatchObject({
      data: undefined,
      fetchStatus: "idle",
    });
    expect(api).not.toHaveBeenCalled();
  });

  it("writes the answer into the cache when finishing, also after a failed read", async () => {
    api.mockResolvedValue(DONE);
    for (const before of [NOT_YET, undefined]) {
      client.clear();
      if (before) setState(before);
      expect(await hook(useCompleteOnboarding).mutateAsync()).toEqual(DONE);
      expect(api).toHaveBeenLastCalledWith("/api/me/onboarding/complete", {
        method: "POST",
        expectedUserId: "alice",
      });
      expect(client.getQueryData(onboardingKeys.user("alice"))).toEqual(DONE);
    }
  });

  it("leaves the cache alone when finishing fails", async () => {
    setState(NOT_YET);
    api.mockRejectedValue(new Error("down"));
    await expect(hook(useCompleteOnboarding).mutateAsync()).rejects.toThrow();
    expect(client.getQueryData(onboardingKeys.user("alice"))).toEqual(NOT_YET);
  });
});

describe("after signing in", () => {
  const html = () => render(<AfterSignIn returnPath="/sessions/5" />);

  it("7: shows only that signing in is being completed while the state loads", () => {
    expect(html()).toBe('<main role="status">משלים את ההתחברות…</main>');
  });

  it("7: sends a person without a row to the flow, and the return path goes along", () => {
    setState(NOT_YET);
    expect(redirect(html())).toEqual({
      to: "/onboarding",
      from: "/sessions/5",
      replace: true,
    });
  });

  it("9: sends a person with a row to the return path, as before", () => {
    setState(DONE);
    expect(redirect(html())).toEqual({
      to: "/sessions/5",
      from: undefined,
      replace: true,
    });
  });
});

describe("what a page of the app draws", () => {
  it("nothing, for a guest and for a person in either state", () => {
    for (const state of [undefined, NOT_YET, DONE]) {
      if (state) setState(state);
      expect(render(<OnboardingRedirect />, "/")).toBe("");
      expect(render(<InstalledPushOffer />, "/")).toBe("");
    }
    auth = { user: null, loading: false };
    expect(render(<OnboardingRedirect />, "/")).toBe("");
    expect(render(<InstalledPushOffer />, "/")).toBe("");
    expect(api).not.toHaveBeenCalled();
  });
});

describe("the intro", () => {
  it("starts at the first slide, with a way on and a way past", () => {
    const html = render(<IntroStep onDone={() => {}} />);
    expect(html).toContain(`<h1>${INTRO_SLIDES[0].title}</h1>`);
    expect(html).toContain(INTRO_SLIDES[0].text);
    expect(html).toContain(">1/3</p>");
    expect(buttons(html)).toEqual(["הבא", "דילוג"]);
    expect(api).not.toHaveBeenCalled();
  });

  it("says what the app does, and not what the wireframe said", () => {
    const text = INTRO_SLIDES.map((slide) => slide.title + slide.text).join();
    expect(INTRO_SLIDES).toHaveLength(3);
    expect(text).toContain("5 המובילות");
    // The Top 5, not three. No character limit. Nothing reached a committee.
    for (const wrong of [
      "3 המובילות",
      "280",
      "מגיעות לוועדה",
      "נשלחות",
      "גם אני",
    ])
      expect(text).not.toContain(wrong);
  });
});

describe("the topics step", () => {
  const html = () => render(<TopicsStep onDone={() => {}} />);
  const tiles = (markup: string) =>
    [...markup.matchAll(/<label[^>]*>.*?<\/label>/g)].map(([label]) => ({
      name: />([^<>]+)<\/span><\/label>$/.exec(label)?.[1],
      checked: label.includes('aria-checked="true"'),
    }));

  beforeEach(() => client.setQueryData(topicKeys.all, CATALOG));

  it("14: offers every topic except other, in order, with none selected for a new person", () => {
    setPreferences([]);
    const markup = html();
    expect(markup).toContain(`>${TOPICS_TITLE}</h1>`);
    expect(tiles(markup)).toEqual([
      { name: "כלכלה ותקציב", checked: false },
      { name: "בריאות", checked: false },
      { name: "חינוך", checked: false },
    ]);
    expect(markup).not.toContain("אחר");
    for (const icon of ["economy", "health", "reading"])
      expect(markup).toContain("/art/glyph/" + icon + ".svg");
    expect(buttons(markup)).toEqual(["בחרו נושא אחד לפחות", "דילוג"]);
    // There is nothing to save, and skipping always works.
    expect(disabledButtons(markup)).toEqual(["בחרו נושא אחד לפחות"]);
  });

  it("20: starts from the saved topics", () => {
    setPreferences(["education", "other", "economy"], [42]);
    const markup = html();
    expect(tiles(markup).filter((tile) => tile.checked)).toEqual([
      { name: "כלכלה ותקציב", checked: true },
      { name: "חינוך", checked: true },
    ]);
    expect(buttons(markup)).toEqual(["המשך", "דילוג"]);
    expect(disabledButtons(markup)).toEqual([]);
    // `other` is followed, but it isn't offered, so it doesn't count.
    setPreferences(["other"]);
    expect(disabledButtons(html())).toEqual(["בחרו נושא אחד לפחות"]);
  });

  it("13: lets nobody continue before the preferences loaded, and skipping works", () => {
    const loading = html();
    expect(loading).toContain("טוען את ההעדפות שלך");
    expect(tiles(loading)).toEqual([]);
    expect(buttons(loading)).toEqual(["המשך", "דילוג"]);
    expect(disabledButtons(loading)).toEqual(["המשך"]);

    client.removeQueries({ queryKey: topicKeys.all });
    setPreferences(["health"]);
    const noCatalog = html();
    expect(noCatalog).toContain("טוען את הנושאים");
    expect(disabledButtons(noCatalog)).toEqual(["המשך"]);
  });
});

describe("the step about the person", () => {
  const save = (ids: string[]) =>
    vi.stubGlobal("localStorage", {
      getItem: () => JSON.stringify({ v: 1, user: "alice", ids }),
      setItem: () => {},
      removeItem: () => {},
    });
  const html = (isLast = false) =>
    render(<SituationsStep isLast={isLast} onDone={() => {}} />);
  afterEach(() => vi.unstubAllGlobals());

  it("asks nothing that has to be answered, and says where the answer stays", () => {
    save([]);
    const markup = html();
    expect(markup).toContain(`>${SITUATIONS_TITLE}</h1>`);
    expect(markup).toContain("לא חובה");
    expect(markup).toContain("נשמרת רק במכשיר הזה ולא נשלחת אלינו");
    expect(markup).not.toContain('aria-checked="true"');
    expect(disabledButtons(markup)).toEqual(["בחרו מה שמתאים לכם"]);
    expect(buttons(markup).at(-1)).toBe("דילוג");
    expect(api).not.toHaveBeenCalled();
  });

  it("starts from what is marked, and ends the flow when no step follows", () => {
    save(["student"]);
    expect(count(html(), 'aria-checked="true"')).toBe(1);
    expect(buttons(html()).slice(-2)).toEqual(["המשך", "דילוג"]);
    expect(buttons(html(true)).slice(-2)).toEqual(["סיום", "דילוג"]);
  });
});

describe("the notifications step", () => {
  const idle = {
    data: undefined,
    isPending: false,
    isIdle: true,
    mutate: () => {},
  } as unknown as ReturnType<typeof useEnablePush>;
  const html = (
    device: DevicePush | undefined,
    enable: Partial<ReturnType<typeof useEnablePush>> = {},
  ) =>
    render(
      <NotificationsStep
        device={device}
        enable={{ ...idle, ...enable } as ReturnType<typeof useEnablePush>}
        onDone={() => {}}
      />,
    );

  it("17: offers push where it's off, and says only what will be sent", () => {
    setPreferences(["health"]);
    const follows = html(OFF);
    expect(follows).toContain("<h1>לקבל התראות במכשיר הזה?</h1>");
    expect(follows).toContain(FOLLOWS_TEXT);
    expect(follows).toContain(NOTHING_TEXT);
    expect(buttons(follows)).toEqual(["כן, לשלוח לי התראות", "אולי אחר כך"]);

    // A committee counts as following something too.
    setPreferences([], [42]);
    expect(html(OFF)).toContain(FOLLOWS_TEXT);

    // Someone who follows nothing gets no reminders, so isn't promised any.
    setPreferences([]);
    const nothing = html(OFF);
    expect(nothing).toContain(NOTHING_TEXT);
    expect(nothing).not.toContain(FOLLOWS_TEXT);
    // Not the wireframe's promises either.
    for (const wrong of ["לא יותר מזה", "נשלח לוועדה", "כשהדו״ח נשלח"])
      expect(follows + nothing).not.toContain(wrong);
  });

  it.each([
    [false, false],
    [true, false],
    [false, true],
    [true, true],
  ])(
    "respects reminder %s and participation %s settings",
    (topic_reminders, participation_updates) => {
      setPreferences(["education"]);
      client.setQueryData(notificationKeys.preferences("alice"), {
        topic_reminders,
        participation_updates,
      });
      const markup = html(OFF);
      expect(markup.includes(FOLLOWS_TEXT)).toBe(topic_reminders);
      expect(markup.includes(NOTHING_TEXT)).toBe(participation_updates);
      expect(markup.includes("כל סוגי ההתראות כבויים")).toBe(
        !topic_reminders && !participation_updates,
      );
      expect(markup).toContain("האישור בדפדפן");
      setPreferences([]);
      expect(html(OFF)).not.toContain(FOLLOWS_TEXT);
    },
  );

  it("17: shows the existing guide on an iPhone", () => {
    setPreferences(["health"]);
    const install = html({ status: "ios-install" });
    expect(install).toContain("<h1>כדי לקבל התראות באייפון</h1>");
    expect(count(install, "<li>")).toBe(3);
    expect(buttons(install)).toEqual(["הבנתי"]);
    const inApp = html({ status: "ios-in-app" });
    expect(inApp).toContain("פותחים קודם ב-Safari</h1>");
    expect(inApp).toContain("הדפדפן הפנימי לא תומך בהתראות.");
    expect(buttons(inApp)).toEqual(["העתקת קישור", "סגירה"]);
  });

  it("17: shows a spinner while the device or the preferences are still loading", () => {
    for (const device of [undefined, OFF]) {
      const loading = html(device);
      expect(loading).toContain('role="status"');
      expect(loading).not.toContain("לקבל התראות במכשיר הזה");
      expect(buttons(loading)).toEqual(["דילוג"]);
    }
  });

  it("offers nothing where the page leaves the step out", () => {
    setPreferences(["health"]);
    for (const status of [
      "on",
      "denied",
      "unsupported",
      "unavailable",
    ] as const)
      expect(html({ status })).not.toContain("כן, לשלוח לי התראות");
  });

  it("says how to unblock after the browser's question was answered with no", () => {
    setPreferences(["health"]);
    // By then the device itself reports that it's blocked.
    for (const device of [OFF, { status: "denied" } as const]) {
      const blocked = html(device, { data: "denied", isIdle: false });
      expect(blocked).toContain(`<p role="alert">${PUSH_BLOCKED}</p>`);
      expect(buttons(blocked)).toEqual(["המשך"]);
    }
  });

  it("keeps the offer after the question was dismissed, and while turning on", () => {
    setPreferences(["health"]);
    const dismissed = html(OFF, { data: "dismissed", isIdle: false });
    expect(buttons(dismissed)).toEqual(["כן, לשלוח לי התראות", "אולי אחר כך"]);
    expect(disabledButtons(dismissed)).toEqual([]);
    const turningOn = html(OFF, { isPending: true, isIdle: false });
    expect(turningOn).toContain("כן, לשלוח לי התראות</button>");
    expect(turningOn).toContain('data-loading="true"');
    expect(disabledButtons(turningOn)).toContain("אולי אחר כך");
  });
});

describe("the verification preview", () => {
  it("19: is marked as a preview, with every field disabled, and makes no request", () => {
    const html = render(<VerifyPreviewStep onDone={() => {}} />);
    expect(html).toContain(
      "תצוגה מקדימה: האימות עדיין לא פעיל. שום דבר לא נשלח ולא נשמר.",
    );
    // The phone number and the six digits of the code.
    expect(count(html, "<input")).toBe(7);
    expect(html.match(/<input[^>]* disabled=""/g)).toHaveLength(7);
    expect(disabledButtons(html)).toEqual(["לשלוח שוב", "לשנות מספר"]);
    expect(buttons(html).at(-1)).toBe("המשך");
    expect(html).not.toContain("<form");
    expect(api).not.toHaveBeenCalled();
  });

  it("19: the flag works in development only, whatever the environment says", async () => {
    const flag = async (dev: boolean, value?: string) => {
      vi.resetModules();
      vi.unstubAllEnvs();
      vi.stubEnv("DEV", dev);
      vi.stubEnv("PROD", !dev);
      if (value !== undefined)
        vi.stubEnv("VITE_ONBOARDING_VERIFY_PREVIEW", value);
      return (await import("../../lib/config")).SHOW_VERIFY_PREVIEW;
    };
    expect(await flag(true, "true")).toBe(true);
    expect(await flag(true, "false")).toBe(false);
    expect(await flag(true)).toBe(false);
    expect(await flag(true, "1")).toBe(false);
    // A production build.
    expect(await flag(false, "true")).toBe(false);
    expect(await flag(false)).toBe(false);
  });
});

describe("the page", () => {
  const page = (entry: Entry = "/onboarding") =>
    render(<OnboardingPage />, entry);
  const at = (step: string, from?: string): Entry => ({
    pathname: "/onboarding",
    search: `?step=${step}`,
    state: from ? { from } : undefined,
  });

  beforeEach(() => {
    setState(NOT_YET);
    client.setQueryData(topicKeys.all, CATALOG);
    setPreferences([]);
    setDevice(OFF);
  });

  it.each(["success", "failure"])(
    "locks navigation only while saving until %s",
    async (result) => {
      const saved = { topic_ids: ["health"], committee_ids: [42] };
      let finish!: () => void;
      api.mockImplementationOnce(
        () =>
          new Promise((resolve, reject) => {
            finish = () =>
              result === "success"
                ? resolve(saved)
                : reject(new Error("offline"));
          }),
      );
      const save = hook(useUpdatePreferences);
      const request = save.mutateAsync(saved).catch(() => null);
      await vi.waitFor(() => expect(api).toHaveBeenCalledTimes(1));
      const pending = page(at("topics"));
      expect(disabledButtons(pending)).toEqual(
        expect.arrayContaining(["חזרה", "דילוג"]),
      );
      expect(pending).toContain('data-loading="true"');
      finish();
      await request;
      const settled = page(at("topics"));
      expect(settled).not.toContain('data-loading="true"');
      expect(disabledButtons(settled)).not.toContain("דילוג");
      expect(settled.includes('aria-checked="true"')).toBe(
        result === "success",
      );
    },
  );

  it("20: starts at the intro, without a way back or a step number", () => {
    const html = page();
    expect(html).toContain(`<h1>${INTRO_SLIDES[0].title}</h1>`);
    expect(buttons(html)).toEqual(["הבא", "דילוג"]);
    expect(html).not.toContain("מתוך");
    expect(redirect(html)).toBeNull();
  });

  it("opens the step in the address, with the way back and its number", () => {
    const topics = page(at("topics"));
    expect(topics).toContain(`>${TOPICS_TITLE}</h1>`);
    expect(topics).toContain("שלב 1 מתוך 2");
    expect(buttons(topics)).toEqual(["חזרה", "בחרו נושא אחד לפחות", "דילוג"]);
    const notifications = page(at("notifications"));
    expect(notifications).toContain("<h1>לקבל התראות במכשיר הזה?</h1>");
    expect(notifications).toContain("שלב 2 מתוך 2");
    expect(buttons(notifications)).toEqual([
      "חזרה",
      "כן, לשלוח לי התראות",
      "אולי אחר כך",
    ]);
  });

  it("17: leaves the notification step out where push is on, blocked or impossible", () => {
    for (const status of [
      "on",
      "denied",
      "unsupported",
      "unavailable",
    ] as const) {
      setDevice({ status });
      // The only step after the intro has no number.
      expect(page(at("topics"))).not.toContain("מתוך");
      const html = page(at("notifications"));
      expect(html).not.toContain("לקבל התראות במכשיר הזה");
      expect(buttons(html)).toEqual([]);
    }
  });

  it("19: shows no verification step without the preview flag", () => {
    for (const step of ["verify", "no-such-step"]) {
      const html = page(at(step));
      // A spinner, until the page opens the first step instead.
      expect(html).toContain('role="status"');
      expect(html).not.toContain("רק לוודא");
      expect(html).not.toContain("מספר טלפון");
      expect(buttons(html)).toEqual([]);
    }
    expect(page(at("topics"))).toContain("שלב 1 מתוך 2");
  });

  it("9: sends a person who has finished on, to the page they came from", () => {
    setState(DONE);
    for (const from of ["/sessions/5", "/mine", "/?view=mine"]) {
      const html = page(at("topics", from));
      expect(redirect(html)).toEqual({
        to: from,
        from: undefined,
        replace: true,
      });
      expect(html).not.toContain(TOPICS_TITLE);
    }
  });

  it("8: or to the feed, on the tab that fits what they follow", () => {
    setState(DONE);
    expect(redirect(page())?.to).toBe("/");
    expect(redirect(page(at("intro", "/committees/5")))?.to).toBe(
      "/committees/5",
    );
    expect(redirect(page(at("intro", "/sessions/5/report")))?.to).toBe(
      "/sessions/5/report",
    );
    setPreferences(["health"]);
    expect(redirect(page())?.to).toBe("/?view=mine");
    setPreferences([], [42]);
    expect(redirect(page(at("intro", "/")))?.to).toBe("/?view=mine");
    // Until the preferences load, a spinner and no guess.
    client.removeQueries({ queryKey: preferenceKeys.user("alice") });
    const waiting = page();
    expect(redirect(waiting)).toBeNull();
    expect(waiting).toContain('role="status"');
    // The page they came from needs no preferences.
    expect(redirect(page(at("intro", "/mine")))?.to).toBe("/mine");
  });

  it("holds the flow back while the state loads", () => {
    client.removeQueries({ queryKey: onboardingKeys.user("alice") });
    const html = page();
    expect(html).toContain('role="status"');
    expect(html).not.toContain(INTRO_SLIDES[0].title);
    expect(buttons(html)).toEqual([]);
  });

  it("draws nothing without a signed-in person", () => {
    // <RequireAuth> in App.tsx sends a guest to /signin before this renders.
    auth = { user: null, loading: false };
    expect(page()).toBe("");
  });
});
