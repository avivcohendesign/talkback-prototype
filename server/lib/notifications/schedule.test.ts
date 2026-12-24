import { beforeEach, describe, expect, it } from "vitest";
import { createFakeSupabase } from "../../test/fakeSupabase";
import type { Db } from "../reports/session";
import { isQuietTime, israelTime, runProactiveNotifications } from "./schedule";

/** A moment by the clock in Israel. `offset` is 2 in winter and 3 in summer. */
const israel = (day: string, time: string, offset: 2 | 3) =>
  new Date(`${day}T${time}:00+0${offset}:00`);

/** Sunday to Saturday in one winter week and one summer week. */
const WEEKS = [
  { offset: 2 as const, days: [13, 14, 15, 16, 17, 18, 19], month: "2026-12" },
  { offset: 3 as const, days: [12, 13, 14, 15, 16, 17, 18], month: "2026-07" },
];

describe.each(WEEKS)("UTC+$offset", ({ offset, days, month }) => {
  const when = (weekday: number, time: string) =>
    israel(`${month}-${days[weekday]}`, time, offset);

  it("reads the clock in Israel", () => {
    expect(israelTime(when(0, "09:00"))).toEqual({
      weekday: "Sun",
      minute: 540,
      date: `${month}-${days[0]}`,
    });
    // Still the day before in UTC.
    expect(israelTime(when(1, "00:30"))).toEqual({
      weekday: "Mon",
      minute: 30,
      date: `${month}-${days[1]}`,
    });
  });

  it.each([
    [1, "08:29", true],
    [1, "08:30", false],
    [1, "20:59", false],
    [1, "21:00", true],
    [1, "00:00", true],
    [5, "08:30", false],
    [5, "15:59", false],
    [5, "16:00", true],
    [6, "12:00", true],
    [0, "08:30", true],
    [0, "08:59", true],
    [0, "09:00", false],
    [0, "20:30", false],
  ])("day %i at %s: quiet is %s", (weekday, time, quiet) =>
    expect(isQuietTime(when(weekday, time))).toBe(quiet),
  );
});

it("follows the change of clocks", () => {
  // Clocks move on Friday 2026-03-27 at 02:00.
  expect(isQuietTime(new Date("2026-03-26T06:30:00Z"))).toBe(false);
  expect(isQuietTime(new Date("2026-03-27T05:29:00Z"))).toBe(true);
  expect(isQuietTime(new Date("2026-03-27T05:30:00Z"))).toBe(false);
});

describe("runProactiveNotifications", () => {
  let calls: string[];
  let failing: string | undefined;
  beforeEach(() => {
    calls = [];
    failing = undefined;
  });
  const run = (day: string, time: string) => {
    const fake = createFakeSupabase({}, undefined, undefined, (name, args) => {
      calls.push(`${name.split("_")[1]} ${String(args.p_israel_date)}`);
      if (name === failing) throw new Error("down");
      return 2;
    });
    return runProactiveNotifications(
      fake as unknown as Db,
      israel(day, time, 2),
    );
  };

  it("does nothing in the quiet hours", async () => {
    // Friday evening, Saturday, and Sunday before the digest.
    for (const [day, time] of [
      ["2026-12-18", "16:00"],
      ["2026-12-19", "12:00"],
      ["2026-12-20", "08:30"],
      ["2026-12-21", "08:00"],
      ["2026-12-21", "21:00"],
    ] as const)
      expect(await run(day, time)).toMatchObject({ quiet: true });
    expect(calls).toEqual([]);
  });

  it("sends the digest before reminders on Sunday at 09", async () => {
    for (const time of ["09:00", "09:30"])
      expect(await run("2026-12-20", time)).toEqual({
        quiet: false,
        digests: 2,
        reminders: 2,
      });
    expect(calls).toEqual([
      "weekly 2026-12-20",
      "24h 2026-12-20",
      "weekly 2026-12-20",
      "24h 2026-12-20",
    ]);
  });

  it("sends only reminders at any other time", async () => {
    await run("2026-12-20", "10:00");
    await run("2026-12-21", "09:00");
    expect(calls).toEqual(["24h 2026-12-20", "24h 2026-12-21"]);
  });

  it("sends no reminder when the digest failed", async () => {
    failing = "enqueue_weekly_digest_notifications";
    await expect(run("2026-12-20", "09:00")).rejects.toThrow();
    expect(calls).toEqual(["weekly 2026-12-20"]);
  });
});
