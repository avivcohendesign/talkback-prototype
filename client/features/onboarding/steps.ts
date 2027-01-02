import type { NotificationPreferences } from "@shared/schemas/notifications";
import type { OnboardingState } from "@shared/schemas/onboarding";
import type {
  Preferences,
  UpdatePreferencesInput,
} from "@shared/schemas/preferences";
import type { Topic } from "@shared/schemas/topics";
import { safeReturnPath } from "../../lib/returnPath";
import type { DevicePush } from "../notifications/push";
import type { PushSheetView } from "../notifications/PushSheet";
import { markShown, wasShown } from "./shown";
import { PERMISSION_HINT, INSTALLED_OFFER_TITLE, pushOfferText } from "./text";

/*
 * Every decision of onboarding (specs/15-onboarding.md), as functions of what
 * is known: which steps there are, where the flow ends, what the topics step
 * saves, and when the flow or the push offer opens. The components only draw
 * the answers.
 */

/* === The steps ============================================================ */

/** In the order they are shown. The name is also `?step=` in the address. */
export const STEPS = [
  "intro",
  "topics",
  "situations",
  "verify",
  "notifications",
] as const;
export type OnboardingStep = (typeof STEPS)[number];

/** Push on this device, as far as the flow knows it. */
export type PushStepStatus = DevicePush["status"] | "loading" | "failed";

type Loaded<T> = { isPending: boolean; data: T | undefined };

/**
 * What the step list reads. Once the person answered the offer in the flow,
 * the step stays until they leave it, whatever the device says by then:
 * turning push on, or blocking it, must not take the screen away.
 */
export function pushStepStatus(
  device: Loaded<DevicePush>,
  answered: boolean,
): PushStepStatus {
  if (answered) return "off";
  if (device.isPending) return "loading";
  return device.data?.status ?? "failed";
}

/** The topic for sessions that fit no other. Nobody is asked to follow it. */
const OTHER_TOPIC = "other";

/** The catalog as the flow offers it: without `other`, in `sort_order`. */
export function offeredTopics(catalog: Topic[]): Topic[] {
  return catalog
    .filter((topic) => topic.id !== OTHER_TOPIC)
    .sort((a, b) => a.sort_order - b.sort_order);
}

/**
 * The steps that will be shown. A step whose data is still loading counts: it
 * shows a spinner, and drops out if there turns out to be nothing to show.
 */
export function onboardingSteps({
  catalog,
  canStore,
  verifyPreview,
  push,
}: {
  /** The topics, once they have loaded. */
  catalog: Topic[] | undefined;
  /** Whether the device can keep what a person says about themselves. */
  canStore: boolean;
  verifyPreview: boolean;
  push: PushStepStatus;
}): OnboardingStep[] {
  return STEPS.filter((step) => {
    switch (step) {
      case "intro":
        return true;
      case "topics":
        return !catalog || offeredTopics(catalog).length > 0;
      case "situations":
        return canStore;
      case "verify":
        return verifyPreview;
      case "notifications":
        // Where push can be offered, or the iPhone guide shown.
        return (
          push === "loading" ||
          push === "off" ||
          push === "ios-install" ||
          push === "ios-in-app"
        );
    }
  });
}

/** The next step that will be shown, or null after the last one. */
export function stepAfter(
  steps: OnboardingStep[],
  current: OnboardingStep,
): OnboardingStep | null {
  const at = STEPS.indexOf(current);
  return steps.find((step) => STEPS.indexOf(step) > at) ?? null;
}

/** The previous step that will be shown, or null on the first one. */
export function stepBefore(
  steps: OnboardingStep[],
  current: OnboardingStep,
): OnboardingStep | null {
  const at = STEPS.indexOf(current);
  return steps.filter((step) => STEPS.indexOf(step) < at).at(-1) ?? null;
}

/**
 * "שלב X מתוך N" counts the steps after the intro. Null on the intro, and when
 * there is only one such step.
 */
export function stepPosition(
  steps: OnboardingStep[],
  current: OnboardingStep,
): { current: number; total: number } | null {
  const counted: OnboardingStep[] = steps.filter((step) => step !== "intro");
  const at = counted.indexOf(current);
  return at < 0 || counted.length < 2
    ? null
    : { current: at + 1, total: counted.length };
}

export const stepPath = (step: OnboardingStep) =>
  step === "intro" ? "/onboarding" : `/onboarding?step=${step}`;

/* === Topics =============================================================== */

/** The saved topics that are offered. */
export function selectedTopics(saved: Preferences, offered: Topic[]): string[] {
  return saved.topic_ids.filter((id) =>
    offered.some((topic) => topic.id === id),
  );
}

/**
 * What "המשך" saves, or null when the selection didn't change. Saving replaces
 * both lists, so the committees and a followed topic that isn't offered (`other`)
 * go along as they were.
 */
export function topicsUpdate(
  saved: Preferences,
  offered: Topic[],
  selected: string[],
): UpdatePreferencesInput | null {
  const before = selectedTopics(saved, offered);
  if (
    before.length === selected.length &&
    selected.every((id) => before.includes(id))
  )
    return null;
  const hidden = saved.topic_ids.filter((id) => !before.includes(id));
  return {
    committee_ids: saved.committee_ids,
    topic_ids: [...selected, ...hidden],
  };
}

/* === What describes the person ============================================ */

/**
 * What "המשך" writes on the device: only what was changed on the screen. So a
 * mark that the person didn't see stays as it was.
 */
export function changedChoices(
  saved: string[],
  selected: string[],
): { id: string; isChosen: boolean }[] {
  return [
    ...selected
      .filter((id) => !saved.includes(id))
      .map((id) => ({ id, isChosen: true })),
    ...saved
      .filter((id) => !selected.includes(id))
      .map((id) => ({ id, isChosen: false })),
  ];
}

/* === Where the flow ends ================================================== */

/** Undefined while the preferences are loading, and false when they failed. */
export function followsSomething(
  preferences: Loaded<Preferences>,
): boolean | undefined {
  if (preferences.isPending) return undefined;
  const { topic_ids = [], committee_ids = [] } = preferences.data ?? {};
  return topic_ids.length + committee_ids.length > 0;
}

/**
 * The page that opens after the flow: the one the person was heading to, or
 * the feed, on the "שלי" tab when they follow something. Null while that
 * depends on preferences that are still loading.
 */
export function onboardingDestination(
  from: unknown,
  follows: boolean | undefined,
): string | null {
  const path = safeReturnPath(from);
  if (path !== "/") return path;
  if (follows === undefined) return null;
  // Demo (Jan 2): the home screen has no "שלי" tab, so always all sessions.
  void follows;
  return "/";
}

/* === When the flow opens ================================================== */

/**
 * Where signing in ends: the flow for a person who hasn't finished it, with
 * the return path along, and the return path for anyone else. Null while the
 * state is loading. Failing open: when it can't be read, it's the return path.
 */
export function signInTarget(
  onboarding: Loaded<OnboardingState>,
  returnPath: string,
): { to: string; state?: { from: string } } | null {
  if (onboarding.isPending) return null;
  return onboarding.data?.completed_at === null
    ? { to: "/onboarding", state: { from: returnPath } }
    : { to: returnPath };
}

/**
 * On a page of the app: true when a signed-in person who hasn't finished should
 * be sent to the flow now. That happens once per tab, so answering true also
 * remembers it. Never for a guest, while the state loads, or when it failed.
 */
export function claimRedirect(
  userId: string | undefined,
  onboarding: OnboardingState | undefined,
): boolean {
  if (!userId || onboarding?.completed_at !== null) return false;
  // Remembered before leaving the page: otherwise Back would lead here again.
  return !wasShown(userId) && markShown(userId);
}

/* === Push in the installed app ============================================ */

/*
 * On an iPhone the flow can only explain how to add Talkback to the Home
 * Screen, so push is offered again inside the installed app. Two questions:
 * the one that costs nothing comes first, and only then is the device asked.
 */

/** Whether this visit may be offered push at all. */
export function wantsInstalledOffer({
  installed,
  mayPrompt,
  onboarding,
}: {
  /** Runs as an installed app, see isInstalledApp(). */
  installed: boolean;
  /** Not within 7 days of "not now", see mayPrompt(). */
  mayPrompt: boolean;
  /** Undefined for a guest, while it loads, and when it failed. */
  onboarding: OnboardingState | undefined;
}): boolean {
  return installed && mayPrompt && Boolean(onboarding?.completed_at);
}

/**
 * The sheet to open, or null: when push isn't just off on this device, and
 * while follows or notification settings are loading.
 */
export function installedOfferView(
  device: DevicePush | undefined,
  follows: boolean | undefined,
  settings: Loaded<NotificationPreferences>,
): PushSheetView | null {
  if (device?.status !== "off" || follows === undefined || settings.isPending)
    return null;
  return {
    kind: "offer",
    title: INSTALLED_OFFER_TITLE,
    body: pushOfferText(follows, settings.data) + " " + PERMISSION_HINT,
    publicKey: device.publicKey,
  };
}
