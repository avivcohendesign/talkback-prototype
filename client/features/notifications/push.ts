import type {
  PushConfig,
  PushSubscriptionInput,
} from "@shared/schemas/notifications";
import { api } from "../../lib/api";

/*
 * Push on this device (specs/14-notifications.md): what the browser can do, and
 * turning it on and off. The hooks are in pushHooks.ts.
 */

// Only Safari on iOS has this.
type IosNavigator = Navigator & { standalone?: boolean };

/** Apps whose built-in browser names itself. */
const IN_APP =
  /FBAN|FBAV|Instagram|WhatsApp|Telegram|Line\/|Twitter|TikTok|musical_ly|LinkedInApp|Snapchat|GSA\//i;

export type IosGuide = "ios-install" | "ios-in-app";

/** Opened as an installed app, for example from the Home Screen. */
export function isInstalledApp(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as IosNavigator).standalone === true
  );
}

/**
 * On an iPhone push works only in an app on the Home Screen, and an app's
 * built-in browser can't add one.
 */
export function detectPlatform(): "supported" | "unsupported" | IosGuide {
  const { userAgent, maxTouchPoints } = navigator;
  const isIos =
    /iPhone|iPad|iPod/.test(userAgent) ||
    // An iPad introduces itself as a Mac.
    (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
  if (isIos && !isInstalledApp())
    // Every real browser on iOS has "Safari/" in its name, an app's view hasn't.
    return IN_APP.test(userAgent) || !/Safari\//.test(userAgent)
      ? "ios-in-app"
      : "ios-install";
  return "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
    ? "supported"
    : "unsupported";
}

export type DevicePush =
  /** Push is on, for this person. */
  | { status: "on" }
  | { status: "off"; publicKey: string }
  /** Blocked in the browser's settings. Only the person can change that. */
  | { status: "denied" }
  | { status: "unsupported" | IosGuide }
  /** The server has no keys yet, so nothing about push should show. */
  | { status: "unavailable" };

/* === Which subscription is whose ========================================== */

// The browser keeps one subscription for the site, whoever is signed in. This
// remembers for whom it was made, and which address the server got.
const OWNER_KEY = "talkback:push-device";

function readOwner(): { userId?: string; endpoint?: string } {
  try {
    return JSON.parse(localStorage.getItem(OWNER_KEY) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

function writeOwner(owner: { userId: string; endpoint: string } | null) {
  try {
    if (owner) localStorage.setItem(OWNER_KEY, JSON.stringify(owner));
    else localStorage.removeItem(OWNER_KEY);
  } catch {
    // Without storage the device just looks like it's off after a reload.
  }
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!("serviceWorker" in navigator)) return null;
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager?.getSubscription()) ?? null;
}

function keyBytes(publicKey: string): Uint8Array<ArrayBuffer> {
  const text = atob(publicKey.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(text, (character) => character.charCodeAt(0));
}

function hasKey({ options }: PushSubscription, publicKey: string): boolean {
  if (!options.applicationServerKey) return false;
  const key = new Uint8Array(options.applicationServerKey);
  return keyBytes(publicKey).every((byte, i) => byte === key[i]);
}

/** Never asks for permission. */
export async function readDevicePush(
  userId: string,
  config: PushConfig,
): Promise<DevicePush> {
  const publicKey = config.vapid_public_key;
  if (!config.supported_by_server || !publicKey)
    return { status: "unavailable" };
  const platform = detectPlatform();
  if (platform !== "supported") return { status: platform };
  if (Notification.permission === "denied") return { status: "denied" };

  const subscription = await currentSubscription();
  if (!subscription) return { status: "off", publicKey };
  const owner = readOwner();
  if (
    owner.userId === userId &&
    owner.endpoint === subscription.endpoint &&
    hasKey(subscription, publicKey)
  )
    return { status: "on" };
  // Someone else's, left when signing out couldn't remove it, or one that the
  // server can't use. The push service then tells the server it's gone.
  await subscription.unsubscribe();
  writeOwner(null);
  return { status: "off", publicKey };
}

/* === Turning it on and off ================================================ */

/**
 * Asks for permission and registers this device. Call it only from a click:
 * browsers block sites that ask without one. Throws when something failed.
 */
export async function enablePush(
  userId: string,
  publicKey: string,
): Promise<"enabled" | "denied" | "dismissed"> {
  // First, while the browser still counts this as part of the click.
  const permission = await Notification.requestPermission();
  if (permission === "denied") return "denied";
  if (permission !== "granted") return "dismissed";

  await navigator.serviceWorker.register("/sw.js");
  const { pushManager } = await navigator.serviceWorker.ready;
  const subscription = await pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: keyBytes(publicKey),
  });
  const { endpoint = "", keys } = subscription.toJSON();
  // Before the request: while it runs, a check must not take this for a
  // leftover and remove it.
  writeOwner({ userId, endpoint });
  try {
    await api<void>("/api/me/push-subscriptions", {
      method: "POST",
      body: {
        endpoint,
        keys: { p256dh: keys?.p256dh ?? "", auth: keys?.auth ?? "" },
        user_agent: navigator.userAgent.slice(0, 500),
      } satisfies PushSubscriptionInput,
      expectedUserId: userId,
    });
  } catch (error) {
    writeOwner(null);
    await subscription.unsubscribe().catch(() => false);
    throw error;
  }
  return "enabled";
}

/**
 * Either half is enough to stop the notifications: without the server's row
 * nothing is sent, and without the browser's subscription nothing arrives.
 */
export async function disablePush(userId: string): Promise<void> {
  const subscription = await currentSubscription();
  writeOwner(null);
  if (!subscription) return;
  const [server, browser] = await Promise.allSettled([
    api<void>("/api/me/push-subscriptions", {
      method: "DELETE",
      body: { endpoint: subscription.endpoint },
      expectedUserId: userId,
    }),
    subscription.unsubscribe(),
  ]);
  if (
    server.status === "rejected" &&
    !(browser.status === "fulfilled" && browser.value)
  )
    throw server.reason;
}

/**
 * Before signing out, so that this device doesn't show one person's
 * notifications to the next. Never throws, and never holds up signing out.
 */
export async function releaseDevice(userId: string): Promise<void> {
  await Promise.race([
    disablePush(userId).catch(() => {}),
    new Promise<void>((resolve) => setTimeout(resolve, 3000)),
  ]);
}

/* === When to offer it ===================================================== */

const SNOOZE_KEY = "talkback:push-prompt-dismissed-at";
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;

/** Not within 7 days of saying "not now". */
export function mayPrompt(): boolean {
  try {
    const at = Number(localStorage.getItem(SNOOZE_KEY));
    return !at || Date.now() - at >= SNOOZE_MS;
  } catch {
    // It couldn't be remembered, so it would come back every time.
    return false;
  }
}

export function snoozePrompt() {
  try {
    localStorage.setItem(SNOOZE_KEY, String(Date.now()));
  } catch {
    // See mayPrompt().
  }
}
