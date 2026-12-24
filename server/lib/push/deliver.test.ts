import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Bindings } from "../../env";
import { createFakeSupabase } from "../../test/fakeSupabase";
import type { Db } from "../reports/session";
import { deliverPendingPushes } from "./deliver";

const PUBLIC =
  "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
const PRIVATE = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw";
const P256DH =
  "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4";
const AUTH = "BTBZMqHH6r4Tts7J_aSIgg";
const ENV = {
  VAPID_PUBLIC_KEY: PUBLIC,
  VAPID_PRIVATE_KEY: PRIVATE,
  APP_URL: "https://talkback.example",
} as Bindings;

const device = (name: string) => ({
  id: name,
  endpoint: `https://fcm.googleapis.com/fcm/send/${name}`,
  p256dh: P256DH,
  auth: AUTH,
});
const claimed = (
  id: string,
  subscriptions: ReturnType<typeof device>[],
  changes = {},
) => ({
  id,
  type: "report_locked",
  title: "כותרת",
  body: "תוכן",
  url: "/sessions/1/report",
  push_attempts: 1,
  subscriptions,
  ...changes,
});

let claims: ReturnType<typeof claimed>[];
let tables: Record<string, Record<string, unknown>[]>;
let rpcs: unknown[];
/** What the push service answers, by device. Default 201. */
let answers: Record<string, number | Error>;
const fetchMock =
  vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
let logs: ReturnType<typeof vi.spyOn>[];

beforeEach(() => {
  claims = [];
  rpcs = [];
  answers = {};
  fetchMock.mockReset();
  fetchMock.mockImplementation(async (url) => {
    const answer = answers[url.split("/").pop()!] ?? 201;
    if (answer instanceof Error) throw answer;
    return new Response(null, { status: answer });
  });
  vi.stubGlobal("fetch", fetchMock);
  logs = [
    vi.spyOn(console, "error").mockImplementation(() => {}),
    vi.spyOn(console, "log").mockImplementation(() => {}),
  ];
});
afterEach(() => {
  // Whatever happened, no endpoint and no key is ever logged.
  const printed = JSON.stringify(logs.map((log) => log.mock.calls));
  for (const secret of [PRIVATE, AUTH, P256DH, "/fcm/send/"])
    expect(printed).not.toContain(secret);
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

async function run(env: Partial<Bindings> = {}, proactive = true) {
  tables = {
    notifications: claims.map(({ id }) => ({ id, push_status: "pending" })),
    push_subscriptions: claims.flatMap((c) =>
      c.subscriptions.map(({ id }) => ({ id })),
    ),
  };
  const fake = createFakeSupabase(
    tables,
    undefined,
    undefined,
    (name, args) => {
      rpcs.push([name, args]);
      return claims;
    },
  );
  return deliverPendingPushes({ ...ENV, ...env }, fake as unknown as Db, {
    proactive,
  });
}
const statuses = () => tables.notifications!.map((n) => n.push_status);
const devices = () => tables.push_subscriptions!.map((s) => s.id);

describe("deliverPendingPushes", () => {
  it("claims one small batch, without proactive ones when asked", async () => {
    await run({}, false);
    expect(rpcs).toEqual([
      [
        "claim_pending_push_notifications",
        { p_limit: 5, p_include_proactive: false },
      ],
    ]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends an encrypted message to every device", async () => {
    claims = [claimed("n1", [device("a"), device("b")])];
    expect(await run()).toEqual({
      claimed: 1,
      sent: 1,
      skipped: 0,
      failed: 0,
      dry_run: false,
    });
    expect(statuses()).toEqual(["sent"]);
    // Both at the same time, so in any order.
    expect(fetchMock.mock.calls.map(([url]) => url).sort()).toEqual([
      device("a").endpoint,
      device("b").endpoint,
    ]);
    const [, init] = fetchMock.mock.calls[0]!;
    expect(init).toMatchObject({ method: "POST", redirect: "manual" });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(init.headers).toMatchObject({
      "Content-Encoding": "aes128gcm",
      TTL: "86400",
      Authorization: expect.stringMatching(
        new RegExp(`^vapid t=[\\w-]+\\.[\\w-]+\\.[\\w-]+, k=${PUBLIC}$`),
      ),
    });
    expect(new TextDecoder().decode(init.body as Uint8Array)).not.toContain(
      "כותרת",
    );
  });

  it("gives reminders less time", async () => {
    claims = [claimed("n1", [device("a")], { type: "reminder_24h" })];
    await run();
    expect(fetchMock.mock.calls[0]![1].headers).toMatchObject({ TTL: "21600" });
  });

  it.each([404, 410])("deletes a device after %i", async (status) => {
    claims = [claimed("n1", [device("gone"), device("ok")])];
    answers = { gone: status };
    await run();
    expect(devices()).toEqual(["ok"]);
    expect(statuses()).toEqual(["sent"]);
  });

  it("skips when no device is left", async () => {
    claims = [claimed("n1", [device("gone")]), claimed("n2", [])];
    answers = { gone: 410 };
    expect(await run()).toMatchObject({ sent: 0, skipped: 2 });
    expect(statuses()).toEqual(["skipped", "skipped"]);
  });

  it.each([500, 503, 429, 301, new Error("network")])(
    "tries again after %s, 3 times at most, and keeps the device",
    async (answer) => {
      answers = { a: answer };
      claims = [1, 2, 3].map((push_attempts) =>
        claimed(`n${push_attempts}`, [device("a")], { push_attempts }),
      );
      expect(await run()).toMatchObject({ sent: 0, failed: 1 });
      expect(statuses()).toEqual(["pending", "pending", "failed"]);
      expect(devices()).toHaveLength(3);
    },
  );

  it("is done once any device accepted", async () => {
    claims = [claimed("n1", [device("down"), device("ok")])];
    answers = { down: 500 };
    await run();
    expect(statuses()).toEqual(["sent"]);
    expect(devices()).toEqual(["down", "ok"]);
  });

  it("never calls another host, even if one was saved", async () => {
    const endpoint = "https://169.254.169.254/x";
    claims = [claimed("n1", [{ ...device("bad"), endpoint }])];
    await run();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(devices()).toEqual([]);
  });

  it("goes on after a device with broken keys", async () => {
    const broken = { ...device("a"), p256dh: `B${"A".repeat(86)}` };
    claims = [claimed("n1", [broken]), claimed("n2", [device("b")])];
    await run();
    expect(statuses()).toEqual(["pending", "sent"]);
  });

  it.each([
    ["PUSH_DRY_RUN", { PUSH_DRY_RUN: "true" }],
    ["no keys", { VAPID_PUBLIC_KEY: "", VAPID_PRIVATE_KEY: "" }],
  ])("sends nothing with %s, and empties the queue", async (_name, env) => {
    claims = [claimed("n1", [device("a")]), claimed("n2", [device("b")])];
    expect(await run(env)).toMatchObject({ dry_run: true, skipped: 2 });
    expect(fetchMock).not.toHaveBeenCalled();
    expect(statuses()).toEqual(["skipped", "skipped"]);
    expect(devices()).toEqual(["a", "b"]);
  });

  it("stays under the free plan's 50 requests in the worst batch", async () => {
    const five = [1, 2, 3, 4, 5].map((n) => device(`x${n}`));
    claims = [
      ...[1, 2, 3, 4].map((n) => claimed(`n${n}`, [device(`d${n}`)])),
      claimed("n5", five),
    ];
    answers = Object.fromEntries(
      claims.flatMap((c) => c.subscriptions.map((s) => [s.id, 410])),
    );
    await run();
    // The claim, 9 messages, 9 deletions and 5 statuses.
    expect(1 + fetchMock.mock.calls.length * 2 + claims.length).toBe(24);
  });
});
