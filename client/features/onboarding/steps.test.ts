import type { Preferences } from "@shared/schemas/preferences";
import type { Topic } from "@shared/schemas/topics";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { DevicePush } from "../notifications/push";
import {
  changedChoices,
  claimRedirect,
  followsSomething,
  installedOfferView,
  offeredTopics,
  onboardingDestination,
  onboardingSteps,
  pushStepStatus,
  selectedTopics,
  signInTarget,
  stepAfter,
  stepBefore,
  stepPath,
  stepPosition,
  STEPS,
  topicsUpdate,
  wantsInstalledOffer,
  type OnboardingStep,
  type PushStepStatus,
} from "./steps";
import { markShown, wasShown } from "./shown";

/*
 * The decisions of onboarding (specs/15-onboarding.md). The numbers in the
 * test names are the spec's acceptance criteria.
 */

afterEach(() => vi.unstubAllGlobals());

const topic = (id: string, sort_order: number): Topic => ({
  id,
  name_he: id,
  examples_he: null,
  sort_order,
});
// Out of order on purpose, with `other` in the middle.
const CATALOG = [
  topic("education", 3),
  topic("other", 14),
  topic("economy", 1),
  topic("health", 2),
];
const OFFERED = offeredTopics(CATALOG);
const DONE = { completed_at: "2026-12-21T10:00:00+00:00" };
const NOT_YET = { completed_at: null };
const OFF: DevicePush = { status: "off", publicKey: "key" };

describe("the steps", () => {
  const list = (changes: Partial<Parameters<typeof onboardingSteps>[0]> = {}) =>
    onboardingSteps({
      catalog: CATALOG,
      canStore: false,
      verifyPreview: false,
      push: "off",
      ...changes,
    });

  it("17: has the notification step only where push can be offered", () => {
    for (const push of ["off", "ios-install", "ios-in-app"] as const)
      expect(list({ push })).toEqual(["intro", "topics", "notifications"]);
    for (const push of [
      "on",
      "denied",
      "unsupported",
      "unavailable",
      "failed",
    ] as const)
      expect(list({ push })).toEqual(["intro", "topics"]);
  });

  it("14: has the topics step when the catalog has a topic besides other", () => {
    for (const catalog of [[], [topic("other", 14)]])
      expect(list({ catalog })).toEqual(["intro", "notifications"]);
    expect(list({ catalog: [topic("other", 14), topic("health", 2)] })).toEqual(
      ["intro", "topics", "notifications"],
    );
  });

  it("counts a step that is still loading, or whose data failed to load", () => {
    // The topics step then shows a spinner or the error, and "דילוג" works.
    expect(list({ catalog: undefined, push: "loading" })).toEqual([
      "intro",
      "topics",
      "notifications",
    ]);
  });

  it("19: has the verification step only with the preview flag, between topics and notifications", () => {
    expect(list()).not.toContain("verify");
    expect(list({ verifyPreview: true })).toEqual([
      "intro",
      "topics",
      "verify",
      "notifications",
    ]);
  });

  it("asks what describes the person after the topics, where the device can keep the answer", () => {
    expect(list({ canStore: true })).toEqual([
      "intro",
      "topics",
      "situations",
      "notifications",
    ]);
    expect(list({ canStore: false })).not.toContain("situations");
  });

  it("always has the intro, also when it's the only step", () => {
    expect(list({ catalog: [], push: "on" })).toEqual(["intro"]);
  });

  it("13: skipping from each step reaches the next one that is shown, and the end after the last", () => {
    const all = [...STEPS];
    expect(all.map((step) => stepAfter(all, step))).toEqual([
      "topics",
      "situations",
      "verify",
      "notifications",
      null,
    ]);
    // A step that is left out is passed over, in both directions.
    const short: OnboardingStep[] = ["intro", "notifications"];
    expect(stepAfter(short, "intro")).toBe("notifications");
    expect(stepAfter(short, "topics")).toBe("notifications");
    expect(stepAfter(short, "notifications")).toBeNull();
    expect(stepAfter(["intro"], "intro")).toBeNull();
    expect(all.map((step) => stepBefore(all, step))).toEqual([
      null,
      "intro",
      "topics",
      "situations",
      "verify",
    ]);
    expect(stepBefore(short, "notifications")).toBe("intro");
    expect(stepBefore(short, "verify")).toBe("intro");
  });

  it("numbers the steps after the intro, and hides the number when there is one", () => {
    const all: OnboardingStep[] = [...STEPS];
    expect(stepPosition(all, "intro")).toBeNull();
    expect(stepPosition(all, "topics")).toEqual({ current: 1, total: 4 });
    expect(stepPosition(all, "notifications")).toEqual({
      current: 4,
      total: 4,
    });
    expect(
      stepPosition(["intro", "topics", "notifications"], "topics"),
    ).toEqual({ current: 1, total: 2 });
    expect(stepPosition(["intro", "topics"], "topics")).toBeNull();
    // Not in the list, for the moment before the page moves on.
    expect(stepPosition(["intro", "topics"], "notifications")).toBeNull();
  });

  it("keeps the step in the address", () => {
    expect(STEPS.map(stepPath)).toEqual([
      "/onboarding",
      "/onboarding?step=topics",
      "/onboarding?step=situations",
      "/onboarding?step=verify",
      "/onboarding?step=notifications",
    ]);
  });

  it("reads push from the device, until the person answers the offer", () => {
    const status = (
      device: { isPending: boolean; data: DevicePush | undefined },
      answered = false,
    ) => pushStepStatus(device, answered);
    expect(status({ isPending: true, data: undefined })).toBe("loading");
    expect(status({ isPending: false, data: undefined })).toBe("failed");
    for (const name of ["on", "denied", "unsupported", "ios-install"] as const)
      expect(status({ isPending: false, data: { status: name } })).toBe(name);
    expect(status({ isPending: false, data: OFF })).toBe("off");
    // Turning push on, or blocking it, changes the device under the step.
    for (const name of ["on", "denied"] as const) {
      const now = status({ isPending: false, data: { status: name } }, true);
      expect(now).toBe<PushStepStatus>("off");
      expect(
        onboardingSteps({
          catalog: [],
          canStore: false,
          verifyPreview: false,
          push: now,
        }),
      ).toContain("notifications");
    }
  });
});

describe("what describes the person", () => {
  it("writes only what was changed on the screen", () => {
    expect(
      changedChoices(["student", "patient"], ["patient", "women"]),
    ).toEqual([
      { id: "women", isChosen: true },
      { id: "student", isChosen: false },
    ]);
    expect(changedChoices(["patient"], ["patient"])).toEqual([]);
  });
});

describe("the topics", () => {
  const prefs = (
    topic_ids: string[],
    committee_ids = [42, 7],
  ): Preferences => ({
    topic_ids,
    committee_ids,
  });

  it("14: offers the catalog without other, in sort_order", () => {
    expect(OFFERED.map((row) => row.id)).toEqual([
      "economy",
      "health",
      "education",
    ]);
    // The catalog itself is left as it was.
    expect(CATALOG.map((row) => row.id)).toContain("other");
    expect(CATALOG[0].id).toBe("education");
  });

  it("14, 20: selects the saved topics, and none for a new person", () => {
    expect(selectedTopics(prefs([]), OFFERED)).toEqual([]);
    expect(selectedTopics(prefs(["other"]), OFFERED)).toEqual([]);
    expect(
      selectedTopics(prefs(["health", "other", "economy"]), OFFERED),
    ).toEqual(["health", "economy"]);
  });

  it("15: saves the selection, with the committees and a followed other as they were", () => {
    expect(
      topicsUpdate(prefs(["health", "other"]), OFFERED, ["economy", "health"]),
    ).toEqual({
      committee_ids: [42, 7],
      topic_ids: ["economy", "health", "other"],
    });
    // A first choice, and clearing every choice.
    expect(topicsUpdate(prefs([], []), OFFERED, ["education"])).toEqual({
      committee_ids: [],
      topic_ids: ["education"],
    });
    expect(topicsUpdate(prefs(["health", "other"]), OFFERED, [])).toEqual({
      committee_ids: [42, 7],
      topic_ids: ["other"],
    });
  });

  it("15: sends nothing when the selection didn't change", () => {
    expect(topicsUpdate(prefs([]), OFFERED, [])).toBeNull();
    expect(topicsUpdate(prefs(["other"]), OFFERED, [])).toBeNull();
    // Ticked off and on again, in another order.
    expect(
      topicsUpdate(prefs(["health", "other", "economy"]), OFFERED, [
        "economy",
        "health",
      ]),
    ).toBeNull();
    expect(
      topicsUpdate(prefs(["health", "economy"]), OFFERED, ["health"]),
    ).not.toBeNull();
  });
});

describe("where the flow ends", () => {
  it("8: on the page the person came from", () => {
    for (const from of [
      "/sessions/2247765",
      "/mine",
      "/?view=mine",
      "/committees",
      "/committees/5",
      "/sessions/5/report",
      "/mine#notifications",
    ])
      for (const follows of [true, false, undefined])
        expect(onboardingDestination(from, follows)).toBe(from);
  });

  it("8: otherwise on the feed, on the tab that fits what they follow", () => {
    for (const from of [
      "/",
      undefined,
      null,
      "/committees/0",
      "/sessions/bad/report",
      "/onboarding",
      "https://evil.example",
      "//evil.example",
    ]) {
      expect(onboardingDestination(from, true)).toBe("/?view=mine");
      expect(onboardingDestination(from, false)).toBe("/");
      // Not known yet: the page waits rather than guess.
      expect(onboardingDestination(from, undefined)).toBeNull();
    }
  });

  it("follows something with one topic or one committee", () => {
    const follows = (data: Preferences | undefined, isPending = false) =>
      followsSomething({ isPending, data });
    expect(follows({ topic_ids: ["health"], committee_ids: [] })).toBe(true);
    expect(follows({ topic_ids: [], committee_ids: [42] })).toBe(true);
    expect(follows({ topic_ids: [], committee_ids: [] })).toBe(false);
    expect(follows(undefined, true)).toBeUndefined();
    // The preferences failed to load: the plain feed.
    expect(follows(undefined)).toBe(false);
  });
});

describe("after signing in", () => {
  const target = (data: typeof DONE | typeof NOT_YET | undefined) =>
    signInTarget({ isPending: false, data }, "/sessions/5");

  it("7: a person without a row goes to the flow, with the return path along", () => {
    expect(target(NOT_YET)).toEqual({
      to: "/onboarding",
      state: { from: "/sessions/5" },
    });
  });

  it("7: shows no page while the state is loading", () => {
    expect(
      signInTarget({ isPending: true, data: undefined }, "/sessions/5"),
    ).toBeNull();
  });

  it("9: a person with a row goes to the return path", () => {
    expect(target(DONE)).toEqual({ to: "/sessions/5" });
  });

  it("11: when the state can't be read, signing in ends on the return path", () => {
    expect(target(undefined)).toEqual({ to: "/sessions/5" });
  });
});

describe("on a page of the app", () => {
  /** A tab's storage. `read` and `write` false stand for a blocked one. */
  function tab({ read = true, write = true } = {}) {
    const items = new Map<string, string>();
    const blocked = () => {
      throw new Error("SecurityError");
    };
    vi.stubGlobal("sessionStorage", {
      getItem: read ? (key: string) => items.get(key) ?? null : blocked,
      setItem: write
        ? (key: string, value: string) => items.set(key, value)
        : blocked,
    });
    return items;
  }

  it("10: sends a signed-in person without a row to the flow once per tab", () => {
    tab();
    expect(claimRedirect("alice", NOT_YET)).toBe(true);
    // After Back the page asks again, and the person stays where they are.
    expect(claimRedirect("alice", NOT_YET)).toBe(false);
    expect(claimRedirect("alice", NOT_YET)).toBe(false);
    // Per person: another account in the same tab has its own turn.
    expect(claimRedirect("bob", NOT_YET)).toBe(true);
    expect(claimRedirect("bob", NOT_YET)).toBe(false);
    // A new tab starts over.
    tab();
    expect(claimRedirect("alice", NOT_YET)).toBe(true);
  });

  it("10: doesn't send someone who already saw the flow in this tab", () => {
    // The flow marks the tab itself, for a person who came from signing in.
    tab();
    expect(wasShown("alice")).toBe(false);
    expect(markShown("alice")).toBe(true);
    expect(wasShown("alice")).toBe(true);
    expect(claimRedirect("alice", NOT_YET)).toBe(false);
  });

  it("9, 11, 12: never sends a person with a row, a guest, or anyone whose state is unknown", () => {
    const items = tab();
    expect(claimRedirect("alice", DONE)).toBe(false);
    expect(claimRedirect(undefined, undefined)).toBe(false);
    expect(claimRedirect(undefined, NOT_YET)).toBe(false);
    // Loading, or GET /api/me/onboarding failed.
    expect(claimRedirect("alice", undefined)).toBe(false);
    // None of them used up the tab's one time.
    expect(items.size).toBe(0);
    expect(claimRedirect("alice", NOT_YET)).toBe(true);
  });

  it("doesn't apply at all when storage is blocked", () => {
    tab({ read: false, write: false });
    expect(claimRedirect("alice", NOT_YET)).toBe(false);
    expect(wasShown("alice")).toBe(true);
    expect(markShown("alice")).toBe(false);
    // Readable but full: nothing would stop the next redirect, so not this one.
    tab({ write: false });
    expect(claimRedirect("alice", NOT_YET)).toBe(false);
    expect(claimRedirect("alice", NOT_YET)).toBe(false);
  });
});

describe("push in the installed app", () => {
  type Visit = {
    installed: boolean;
    mayPrompt: boolean;
    onboarding: typeof DONE | typeof NOT_YET | undefined;
    device: DevicePush | undefined;
    follows: boolean | undefined;
  };
  /** Both questions, as the component asks them. */
  function offer(changes: Partial<Visit> = {}) {
    const { device, follows, ...visit }: Visit = {
      installed: true,
      mayPrompt: true,
      onboarding: DONE,
      device: OFF,
      follows: true,
      ...changes,
    };
    return wantsInstalledOffer(visit)
      ? installedOfferView(device, follows, {
          isPending: false,
          data: { topic_reminders: true, participation_updates: true },
        })
      : null;
  }

  it("21: opens when the app is installed, onboarding is finished, push is off and it isn't snoozed", () => {
    expect(offer()).toEqual({
      kind: "offer",
      title: "להפעיל התראות במכשיר הזה?",
      body: expect.stringContaining("נשלח תזכורת יום לפני ישיבה במעקב"),
      publicKey: "key",
    });
    expect(offer({ follows: false })).toMatchObject({
      body: expect.stringContaining("נעדכן כשדו״ח שהשתתפת בו נחתם"),
    });
  });

  it("21: doesn't open when any of these is missing", () => {
    // In a browser tab, and within 7 days of "not now".
    expect(offer({ installed: false })).toBeNull();
    expect(offer({ mayPrompt: false })).toBeNull();
    // Not finished, and a guest or a state that isn't known.
    expect(offer({ onboarding: NOT_YET })).toBeNull();
    expect(offer({ onboarding: undefined })).toBeNull();
    for (const status of [
      "on",
      "denied",
      "unsupported",
      "unavailable",
      "ios-install",
      "ios-in-app",
    ] as const)
      expect(offer({ device: { status } })).toBeNull();
    // The device's status is still loading, or failed.
    expect(offer({ device: undefined })).toBeNull();
  });

  it("waits for the preferences, so the text doesn't change while it's read", () => {
    expect(offer({ follows: undefined })).toBeNull();
  });
});

it("waits for installed-app settings and promises nothing on error or opt-out", () => {
  const device = { status: "off", publicKey: "key" } as const;
  expect(
    installedOfferView(device, true, { isPending: true, data: undefined }),
  ).toBeNull();
  for (const data of [
    undefined,
    { topic_reminders: false, participation_updates: false },
  ]) {
    const view = installedOfferView(device, true, { isPending: false, data });
    expect(view?.kind === "offer" && view.body).toContain("האישור בדפדפן");
    expect(view?.kind === "offer" && view.body).not.toMatch(/נשלח|נעדכן/);
  }
});
