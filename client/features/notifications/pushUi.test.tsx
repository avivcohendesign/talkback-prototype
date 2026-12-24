import type { PushConfig } from "@shared/schemas/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useSignOut } from "../../lib/useSignOut";
import { DevicePushRow } from "./DevicePushRow";
import { useNotifications } from "./hooks";
import { NotificationPanel } from "./NotificationPanel";
import type { DevicePush } from "./push";
import {
  pushKeys,
  useDevicePush,
  useDisablePush,
  useEnablePush,
} from "./pushHooks";
import { PushSheetContent } from "./PushSheet";
import { promptView } from "./usePushPrompt";

/*
 * What each state of push on this device looks like, and what the hooks do. The
 * browser's part is in push.test.ts. Opening the sheet needs a real browser.
 */

const events = vi.hoisted(() => [] as string[]);
const push = vi.hoisted(() => ({
  enablePush: vi.fn(),
  disablePush: vi.fn(),
  readDevicePush: vi.fn(),
  releaseDevice: vi.fn(),
}));
vi.mock("./push", async (original) => ({
  ...(await original<typeof import("./push")>()),
  ...push,
}));
const api = vi.hoisted(() => vi.fn());
vi.mock("../../lib/api", () => ({
  api,
  ApiRequestError: class extends Error {},
}));
vi.mock("../../lib/auth", () => ({
  useAuth: () => ({
    user: { id: "alice", email: "" },
    signOut: async () => {
      events.push("sign out");
    },
  }),
}));
const toast = vi.hoisted(() => vi.fn());
vi.mock("../../components", async (original) => ({
  ...(await original<typeof import("../../components")>()),
  useToast: () => ({ add: toast }),
}));

let client: QueryClient;
const deviceKey = pushKeys.device("alice");
const setDevice = (device: DevicePush) =>
  client.setQueryData(deviceKey, device);
const OFF: DevicePush = { status: "off", publicKey: "key" };

const render = (element: ReactNode) =>
  renderToStaticMarkup(
    <QueryClientProvider client={client}>
      <MemoryRouter>{element}</MemoryRouter>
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

beforeEach(() => {
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  events.length = 0;
  for (const mock of [api, toast, ...Object.values(push)]) mock.mockReset();
});

describe("the device in /mine", () => {
  const row = () => render(<DevicePushRow />);

  it.each<[DevicePush, string, string | null]>([
    [{ status: "on" }, "התראות Push פעילות במכשיר זה", "כיבוי במכשיר זה"],
    [OFF, "התראות Push כבויות במכשיר זה", "הפעלה במכשיר זה"],
    [{ status: "denied" }, "ההתראות חסומות בהגדרות הדפדפן במכשיר זה.", null],
    [
      { status: "ios-install" },
      "לקבלת התראות באייפון יש להוסיף את טוקבק למסך הבית.",
      "להוראות הקצרות",
    ],
    [
      { status: "ios-in-app" },
      "לקבלת התראות באייפון יש להוסיף את טוקבק למסך הבית.",
      "להוראות הקצרות",
    ],
    [
      { status: "unsupported" },
      "הדפדפן הנוכחי לא תומך בהתראות Push — כל העדכונים עדיין זמינים בפעמון שבאפליקציה.",
      null,
    ],
  ])("$status", (device, text, button) => {
    setDevice(device);
    const html = row();
    expect(html).toContain(text);
    if (button) expect(html).toContain(`${button}</button>`);
    else expect(html).not.toContain("<button");
  });

  it("shows nothing while the server can't send", () => {
    setDevice({ status: "unavailable" });
    expect(row()).toBe("");
  });
});

describe("the banner in the panel", () => {
  function Panel() {
    return (
      <NotificationPanel
        query={useNotifications()}
        onRead={() => {}}
        onClose={() => {}}
        push={{ isEnabling: false, onEnable: () => {}, onGuide: () => {} }}
      />
    );
  }
  const OFFER = "רוצה לקבל עדכונים גם כשהאפליקציה סגורה?";
  const IPHONE = "כדי לקבל התראות באייפון, מוסיפים את טוקבק למסך הבית.";

  it("offers push where it can be turned on", () => {
    setDevice(OFF);
    expect(render(<Panel />)).toContain(OFFER);
    expect(render(<Panel />)).toContain("הפעלת התראות</button>");
    for (const status of ["ios-install", "ios-in-app"] as const) {
      setDevice({ status });
      expect(render(<Panel />)).toContain(IPHONE);
      expect(render(<Panel />)).toContain("איך עושים את זה?</button>");
    }
  });

  it("is quiet otherwise, also while checking", () => {
    const expectQuiet = () => {
      const html = render(<Panel />);
      expect(html).not.toContain(OFFER);
      expect(html).not.toContain(IPHONE);
    };
    expectQuiet();
    for (const status of [
      "on",
      "denied",
      "unsupported",
      "unavailable",
    ] as const) {
      setDevice({ status });
      expectQuiet();
    }
  });
});

describe("the sheet after taking part", () => {
  const view = (reason: "posted" | "voted", device: DevicePush) =>
    promptView(reason, "ועדת הכספים", device);

  it("has a text for each trigger", () => {
    expect(view("posted", OFF)).toEqual({
      kind: "offer",
      publicKey: "key",
      title: "הנקודה שלך באוויר!",
      body: "רוצה שנקפיץ לך עדכון כשהיא תיכנס ל-5 המובילות וכשהדו״ח יישלח לוועדה?",
    });
    expect(view("voted", OFF)).toMatchObject({
      title: "הקול שלך נקלט",
      body: "הצבעת לנקודה בוועדת הכספים. רוצה עדכון כשהדו״ח לוועדה ייחתם?",
    });
  });

  it("is a guide on an iPhone, and nothing when there is nothing to offer", () => {
    for (const status of ["ios-install", "ios-in-app"] as const)
      expect(view("voted", { status })).toEqual({ kind: status });
    for (const status of [
      "on",
      "denied",
      "unsupported",
      "unavailable",
    ] as const)
      expect(view("posted", { status })).toBeNull();
  });

  const content = (device: DevicePush) =>
    render(
      <PushSheetContent view={view("voted", device)!} onClose={() => {}} />,
    );

  it("has the right buttons and steps", () => {
    const offer = content(OFF);
    expect(offer).toContain("כן, עדכנו אותי</button>");
    expect(offer).toContain("לא עכשיו</button>");
    const install = content({ status: "ios-install" });
    expect(install.match(/<li>/g)).toHaveLength(3);
    expect(install).toContain("לוחצים על כפתור השיתוף");
    expect(install.match(/<svg/g)).toHaveLength(2);
    expect(install).toContain("הבנתי</button>");
    const inApp = content({ status: "ios-in-app" });
    expect(inApp).toContain("הדפדפן הפנימי לא תומך בהתראות.");
    expect(inApp).toContain("העתקת קישור</button>");
  });
});

describe("the hooks", () => {
  it("asks the server once, and the browser every time", async () => {
    const config: PushConfig = {
      supported_by_server: true,
      vapid_public_key: "key",
    };
    api.mockResolvedValue(config);
    push.readDevicePush.mockResolvedValue(OFF);
    for (let i = 0; i < 2; i++)
      expect((await hook(useDevicePush).refetch()).data).toEqual(OFF);
    expect(api).toHaveBeenCalledExactlyOnceWith("/api/me/push-config", {
      expectedUserId: "alice",
    });
    expect(push.readDevicePush).toHaveBeenCalledTimes(2);
    expect(push.readDevicePush).toHaveBeenCalledWith("alice", config);
  });

  it.each([
    ["enabled", 1],
    ["denied", 0],
    ["dismissed", 0],
  ])("turning it on: %s", async (result, toasts) => {
    setDevice(OFF);
    push.enablePush.mockResolvedValueOnce(result);
    await hook(useEnablePush).mutateAsync("key");
    expect(push.enablePush).toHaveBeenCalledWith("alice", "key");
    expect(toast).toHaveBeenCalledTimes(toasts);
    if (toasts)
      expect(toast).toHaveBeenCalledWith({
        title: "ההתראות הופעלו במכשיר זה",
        type: "success",
      });
    expect(client.getQueryState(deviceKey)?.isInvalidated).toBe(true);
  });

  it("turning it off, and failing", async () => {
    push.disablePush.mockResolvedValueOnce(undefined);
    await hook(useDisablePush).mutateAsync();
    expect(toast).toHaveBeenLastCalledWith({
      title: "ההתראות כובו במכשיר זה",
      type: "success",
    });
    const failed = {
      title: "לא הצלחנו לשמור את השינוי, נסו שוב",
      type: "error",
    };
    push.disablePush.mockRejectedValueOnce(new Error("down"));
    await expect(hook(useDisablePush).mutateAsync()).rejects.toThrow();
    expect(toast).toHaveBeenLastCalledWith(failed);
    push.enablePush.mockRejectedValueOnce(new Error("down"));
    await expect(hook(useEnablePush).mutateAsync("key")).rejects.toThrow();
    expect(toast).toHaveBeenLastCalledWith(failed);
  });

  it("removes this device before signing out", async () => {
    push.releaseDevice.mockImplementationOnce(async (userId: string) => {
      events.push(`release ${userId}`);
    });
    await hook(useSignOut).run();
    expect(events).toEqual(["release alice", "sign out"]);
  });
});
