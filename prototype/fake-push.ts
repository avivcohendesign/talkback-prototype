// Prototype build only: push notifications without a push server, so the
// onboarding step and the settings row can be shown. Everything else comes from
// the real module. See prototype/vite.config.ts.
export * from "../client/features/notifications/push";
import type { DevicePush } from "../client/features/notifications/push";

const KEY = "talkback-prototype-push";
const FAKE_KEY = "prototype";

function isOn(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

function setOn(on: boolean) {
  try {
    if (on) localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // Without storage it just looks off again after a reload.
  }
}

/**
 * Off in onboarding, so its step can be seen; on everywhere else, so the
 * screens look as in the design (no offer banner) unless it was turned off.
 */
export async function readDevicePush(): Promise<DevicePush> {
  const off = location.pathname.includes("/onboarding")
    ? !isOn()
    : localStorage.getItem(KEY) === "0";
  return off ? { status: "off", publicKey: FAKE_KEY } : { status: "on" };
}

export async function enablePush(): Promise<
  "enabled" | "denied" | "dismissed"
> {
  setOn(true);
  return "enabled";
}

export async function disablePush(): Promise<void> {
  try {
    localStorage.setItem(KEY, "0");
  } catch {
    // See setOn().
  }
}
