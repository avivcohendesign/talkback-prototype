import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Bindings } from "./env";
import { fakeReportRpc } from "./test/fakeReports";
import { createFakeSupabase, type FakeSupabase } from "./test/fakeSupabase";

/* The Cron Triggers, through the Worker's own export. */

let fake: FakeSupabase;
vi.mock("./lib/supabase", () => ({ createAdminClient: () => fake }));
const { default: worker } = await import("./index");
const { CRON_JOBS } = await import("./scheduled");
// @ts-expect-error Vite gives the file as text. The Worker never imports this.
const { default: wrangler } = await import("../wrangler.jsonc?raw");

const PUSH = "*/5 * * * *";
const LOCKS = "3-59/10 * * * *";
const PROACTIVE = "0,30 * * * *";
const ENV = {
  APP_URL: "https://talkback.example",
  PUSH_DRY_RUN: "true",
  REPORT_MIN_PARTICIPANTS: "1",
} as Bindings;
/** A Monday in winter, 12:00 and 23:00 in Israel. */
const NOON = "2026-12-14T10:00:00Z";
const NIGHT = "2026-12-14T21:00:00Z";
const run = (cron: string, time = NOON, env = ENV) =>
  worker.scheduled({ cron, scheduledTime: Date.parse(time) }, env);

let calls: [string, Record<string, unknown>][];
const answer = (
  rpc: (name: string, args: Record<string, unknown>) => unknown,
) =>
  (fake = createFakeSupabase({}, undefined, undefined, (name, args) => {
    calls.push([name, args]);
    return rpc(name, args);
  }));
let log: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  calls = [];
  log = vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it("has a job for every trigger in wrangler.jsonc, and within the free plan", () => {
  const crons = /"crons": \[([^\]]+)\]/.exec(wrangler as string)![1]!;
  const configured = [...crons.matchAll(/"([^"]+)"/g)].map((m) => m[1]);
  expect(configured).toEqual(Object.keys(CRON_JOBS));
  expect(configured.length).toBeLessThanOrEqual(5);
});

it("sends pushes at night too, but not the proactive ones", async () => {
  answer(() => []);
  await run(PUSH);
  await run(PUSH, NIGHT);
  expect(calls.map(([, args]) => args.p_include_proactive)).toEqual([
    true,
    false,
  ]);
});

it("creates reminders by the planned time, and nothing at night", async () => {
  answer(() => 1);
  await run(PROACTIVE, NIGHT);
  expect(calls).toEqual([]);
  await run(PROACTIVE);
  expect(calls).toEqual([
    ["enqueue_24h_reminder_notifications", { p_israel_date: "2026-12-14" }],
  ]);
});

describe("locking reports", () => {
  it("locks 6 at a time, and goes on after one that fails", async () => {
    vi.useFakeTimers({ now: new Date(NOON) });
    const tables = {
      sessions: Array.from({ length: 8 }, (_, i) => ({
        id: i + 1,
        starts_at: NOON,
        snapshot_public: true,
      })),
      session_reports: [],
    };
    const rpc = fakeReportRpc(tables);
    answer((name, args) => {
      if (name === "lock_session_report" && args.p_session_id === 2)
        throw new Error("down");
      return rpc(name, args);
    });
    await run(LOCKS);
    expect(
      calls.filter(([name]) => name === "lock_session_report"),
    ).toHaveLength(6);
    expect(log).toHaveBeenCalledWith(
      "cron finished",
      expect.objectContaining({
        insufficient_data: 5,
        failed: 1,
        remaining: true,
      }),
    );
  });

  it("needs APP_URL", async () => {
    answer(() => []);
    await expect(run(LOCKS, NOON, {} as Bindings)).rejects.toThrow("APP_URL");
  });
});

it("reports a failed run, and an unknown trigger", async () => {
  answer(() => {
    throw new Error("down");
  });
  for (const cron of [PUSH, LOCKS, PROACTIVE])
    await expect(run(cron)).rejects.toThrow();
  expect(console.error).toHaveBeenCalledTimes(3);
  await expect(run("1 1 1 1 1")).rejects.toThrow("No job");
});
