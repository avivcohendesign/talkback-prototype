import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  detectPlatform,
  disablePush,
  enablePush,
  mayPrompt,
  readDevicePush,
  releaseDevice,
  snoozePrompt,
} from "./push";

/* Push on this device, with a stand-in for the browser's own parts. */

const api = vi.hoisted(() => vi.fn());
vi.mock("../../lib/api", () => ({ api }));

const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)";
const SAFARI = `${IPHONE} Version/18.0 Mobile/15E148 Safari/604.1`;
const ANDROID = "Mozilla/5.0 (Linux; Android 15) Chrome/140.0 Safari/537.36";

const KEY = `B${"A".repeat(86)}`;
const CONFIG = { supported_by_server: true, vapid_public_key: KEY };
const keyBuffer = (key: string) =>
  Uint8Array.from(atob(key.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0),
  ).buffer;

let permission: NotificationPermission;
let answer: NotificationPermission;
let subscription: ReturnType<typeof createSubscription> | null;
let events: string[];

function createSubscription(endpoint = "https://push.example/1", key = KEY) {
  return {
    endpoint,
    options: { applicationServerKey: keyBuffer(key) },
    toJSON: () => ({ endpoint, keys: { p256dh: "p", auth: "a" } }),
    unsubscribe: vi.fn(async () => {
      events.push("unsubscribe");
      subscription = null;
      return true;
    }),
  };
}

function setBrowser(
  userAgent: string,
  { standalone = false, push = true, maxTouchPoints = 5 } = {},
) {
  const registration = {
    pushManager: {
      getSubscription: async () => subscription,
      subscribe: vi.fn(async () => (subscription ??= createSubscription())),
    },
  };
  vi.stubGlobal("navigator", {
    userAgent,
    maxTouchPoints,
    ...(push && {
      serviceWorker: {
        getRegistration: async () => (subscription ? registration : undefined),
        register: async (path: string) => {
          events.push(`register ${path}`);
          return registration;
        },
        ready: Promise.resolve(registration),
      },
    }),
  });
  vi.stubGlobal("window", {
    matchMedia: () => ({ matches: standalone }),
    ...(push && { PushManager: class {}, Notification: class {} }),
  });
}

beforeEach(() => {
  permission = "default";
  answer = "granted";
  subscription = null;
  events = [];
  api.mockReset();
  api.mockImplementation(async (_path, { method }) => {
    events.push(method);
  });
  const stored = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (key: string) => stored.get(key) ?? null,
    setItem: (key: string, value: string) => stored.set(key, value),
    removeItem: (key: string) => stored.delete(key),
  });
  vi.stubGlobal("Notification", {
    get permission() {
      return permission;
    },
    requestPermission: async () => {
      events.push("ask");
      return (permission = answer);
    },
  });
  setBrowser(ANDROID);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("detectPlatform", () => {
  it.each([
    ["Android", ANDROID, {}, "supported"],
    ["an old browser", ANDROID, { push: false }, "unsupported"],
    ["Safari on iPhone", SAFARI, { push: false }, "ios-install"],
    [
      "Safari on iPad",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15",
      { push: false },
      "ios-install",
    ],
    [
      "Safari on a Mac",
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Version/18.0 Safari/605.1.15",
      { maxTouchPoints: 0 },
      "supported",
    ],
    ["the installed app", IPHONE, { standalone: true }, "supported"],
    ["WhatsApp", `${SAFARI} WhatsApp/2`, { push: false }, "ios-in-app"],
    ["Instagram", `${IPHONE} Instagram 300`, { push: false }, "ios-in-app"],
    ["Facebook", `${IPHONE} [FBAN/FBIOS;FBAV/400]`, {}, "ios-in-app"],
    ["an app without a name", IPHONE, { push: false }, "ios-in-app"],
  ])("%s", (_name, userAgent, options, platform) => {
    setBrowser(userAgent, options);
    expect(detectPlatform()).toBe(platform);
  });
});

describe("readDevicePush", () => {
  const read = (userId = "alice", config = CONFIG) =>
    readDevicePush(userId, config).then(({ status }) => status);

  it("never asks for permission", async () => {
    expect(await read()).toBe("off");
    expect(events).toEqual([]);
  });

  it("hides push while the server has no keys", async () => {
    const config = { supported_by_server: false, vapid_public_key: null };
    expect(await readDevicePush("alice", config)).toEqual({
      status: "unavailable",
    });
  });

  it("knows when it's blocked, not possible, or on", async () => {
    await enablePush("alice", KEY);
    expect(await read()).toBe("on");
    permission = "denied";
    expect(await read()).toBe("denied");
    setBrowser(SAFARI, { push: false });
    expect(await read()).toBe("ios-install");
  });

  it("removes what another person left on this device", async () => {
    await enablePush("alice", KEY);
    expect(await read("bob")).toBe("off");
    expect(subscription).toBeNull();
    expect(await read("alice")).toBe("off");
  });

  it("removes one that the server can't use any more", async () => {
    await enablePush("alice", KEY);
    const newKey = `B${"B".repeat(86)}`;
    expect(await read("alice", { ...CONFIG, vapid_public_key: newKey })).toBe(
      "off",
    );
    await enablePush("alice", KEY);
    // The browser replaced it, and the server has the old address.
    subscription = createSubscription("https://push.example/2");
    expect(await read()).toBe("off");
  });
});

describe("enablePush", () => {
  it("asks first, and then registers and saves this device", async () => {
    expect(await enablePush("alice", KEY)).toBe("enabled");
    expect(events).toEqual(["ask", "register /sw.js", "POST"]);
    expect(api).toHaveBeenCalledExactlyOnceWith("/api/me/push-subscriptions", {
      method: "POST",
      body: {
        endpoint: "https://push.example/1",
        keys: { p256dh: "p", auth: "a" },
        user_agent: ANDROID,
      },
      expectedUserId: "alice",
    });
  });

  it.each([
    ["denied", "denied"],
    ["default", "dismissed"],
  ] as const)("does nothing more after %s", async (choice, result) => {
    answer = choice;
    expect(await enablePush("alice", KEY)).toBe(result);
    expect(events).toEqual(["ask"]);
  });

  it("is off again when the server didn't save it", async () => {
    api.mockRejectedValueOnce(new Error("down"));
    await expect(enablePush("alice", KEY)).rejects.toThrow("down");
    expect(subscription).toBeNull();
  });
});

describe("turning it off", () => {
  beforeEach(async () => {
    await enablePush("alice", KEY);
    events = [];
    api.mockClear();
  });

  it("removes it from the server and from the browser", async () => {
    await disablePush("alice");
    expect(events.sort()).toEqual(["DELETE", "unsubscribe"]);
    expect(api).toHaveBeenCalledWith("/api/me/push-subscriptions", {
      method: "DELETE",
      body: { endpoint: "https://push.example/1" },
      expectedUserId: "alice",
    });
    await disablePush("alice");
    expect(events).toHaveLength(2);
  });

  it("fails only when both halves failed", async () => {
    api.mockRejectedValue(new Error("down"));
    const current = subscription!;
    current.unsubscribe.mockResolvedValueOnce(false);
    await expect(disablePush("alice")).rejects.toThrow("down");
    await disablePush("alice");
    expect(subscription).toBeNull();
  });

  it("never fails signing out, or holds it up for long", async () => {
    vi.useFakeTimers();
    subscription!.unsubscribe.mockRejectedValue(new Error("down"));
    api.mockRejectedValueOnce(new Error("down"));
    await releaseDevice("alice");
    api.mockReturnValueOnce(new Promise(() => {}));
    const done = vi.fn();
    void releaseDevice("alice").then(done);
    await vi.advanceTimersByTimeAsync(2_900);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(200);
    expect(done).toHaveBeenCalled();
  });
});

it("waits 7 days after 'not now'", () => {
  vi.useFakeTimers({ now: new Date("2026-12-14T10:00:00Z") });
  expect(mayPrompt()).toBe(true);
  snoozePrompt();
  expect(mayPrompt()).toBe(false);
  vi.setSystemTime(new Date("2026-12-21T09:59:00Z"));
  expect(mayPrompt()).toBe(false);
  vi.setSystemTime(new Date("2026-12-21T10:00:00Z"));
  expect(mayPrompt()).toBe(true);
  // Without storage it would come back every time, so it never comes.
  vi.stubGlobal("localStorage", undefined);
  expect(mayPrompt()).toBe(false);
});

const publicFile = (path: string) =>
  readFileSync(new URL(`../../public/${path}`, import.meta.url));

describe("the service worker", () => {
  type Handler = (event: object) => void;
  const code = publicFile("sw.js").toString();
  const handlers: Record<string, Handler> = {};
  const showNotification = vi.fn(async () => {});
  const openWindow = vi.fn(async () => {});
  let windows: object[];
  new Function("self", code)({
    location: { origin: "https://app.example" },
    addEventListener: (name: string, handler: Handler) =>
      (handlers[name] = handler),
    registration: { showNotification },
    clients: { matchAll: async () => windows, openWindow },
  });

  async function dispatch(name: string, event: object) {
    let done: Promise<unknown> | undefined;
    handlers[name]!({
      ...event,
      waitUntil: (promise: Promise<unknown>) => (done = promise),
    });
    await done;
  }
  const push = (json: () => unknown) => dispatch("push", { data: { json } });
  const click = (url: unknown) =>
    dispatch("notificationclick", {
      notification: { close: () => {}, data: { url } },
    });

  beforeEach(() => {
    windows = [];
    showNotification.mockClear();
    openWindow.mockClear();
  });

  it("handles push and clicks, and never a page or a file", () => {
    expect(Object.keys(handlers)).toEqual(["push", "notificationclick"]);
  });

  it("shows the message", async () => {
    await push(() => ({
      title: "כותרת",
      body: "תוכן",
      url: "/mine",
      tag: "1",
    }));
    expect(showNotification).toHaveBeenCalledWith("כותרת", {
      body: "תוכן",
      icon: "/icons/icon-192.png?v=3",
      badge: "/icons/badge-72.png?v=3",
      tag: "1",
      dir: "rtl",
      lang: "he",
      data: { url: "/mine" },
    });
  });

  it("still shows something for a broken message", async () => {
    await push(() => {
      throw new Error("not JSON");
    });
    expect(showNotification).toHaveBeenCalledWith(
      "טוקבק",
      expect.objectContaining({ data: { url: "/" } }),
    );
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    undefined,
    5,
  ])("opens the home page instead of %j", async (url) => {
    await click(url);
    expect(openWindow).toHaveBeenCalledWith("/");
  });

  it("uses an open window, or a new one when it can't", async () => {
    const focus = vi.fn(async () => {});
    const navigate = vi.fn(async (): Promise<object | null> => ({}));
    windows = [{ focus, navigate }];
    await click("/sessions/5?a=1#b");
    expect(navigate).toHaveBeenCalledWith("/sessions/5?a=1#b");
    expect(openWindow).not.toHaveBeenCalled();
    navigate.mockRejectedValueOnce(new TypeError());
    await click("/mine");
    expect(openWindow).toHaveBeenCalledWith("/mine");
  });
});

it("has a complete manifest, with the icons it names", () => {
  const manifest = JSON.parse(publicFile("manifest.json").toString());
  expect(manifest).toMatchObject({
    id: "/",
    start_url: "/",
    display: "standalone",
    dir: "rtl",
    lang: "he",
  });
  const icons: { src: string; sizes: string; purpose: string }[] =
    manifest.icons;
  expect(icons.map((i) => `${i.sizes} ${i.purpose}`)).toEqual([
    "192x192 any",
    "192x192 maskable",
    "512x512 any",
  ]);
  const width = (path: string) => publicFile(path).readUInt32BE(16);
  for (const { src, sizes } of icons)
    expect(`${width(src)}x${width(src)}`).toBe(sizes);
  expect(width("/icons/badge-72.png")).toBe(72);
});
