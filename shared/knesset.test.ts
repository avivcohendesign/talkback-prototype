import { describe, expect, it } from "vitest";
import {
  addDays,
  isDemoId,
  israelDayRange,
  israelToday,
  parseKnessetId,
  sessionSourceUrl,
} from "./knesset";

describe("parseKnessetId", () => {
  it("accepts non-zero ints, including negative demo ids", () => {
    expect(parseKnessetId("2247765")).toBe(2247765);
    expect(parseKnessetId("-5")).toBe(-5);
  });

  it.each([undefined, "", "0", "-0", "abc", "1.5", "1e3", "99999999999"])(
    "rejects %j",
    (value) => expect(parseKnessetId(value)).toBeUndefined(),
  );
});

describe("sessionSourceUrl", () => {
  it("builds the public Knesset page for a real session", () => {
    expect(sessionSourceUrl(4288, 2247765)).toBe(
      "https://main.knesset.gov.il/apps/committees/4288/sessions/2247765",
    );
  });

  it("returns null for demo (negative id) sessions", () => {
    expect(sessionSourceUrl(-1, -101)).toBeNull();
    expect(sessionSourceUrl(4288, -101)).toBeNull();
    expect(sessionSourceUrl(-1, 2247765)).toBeNull();
  });

  it("isDemoId is true only for negative ids", () => {
    expect(isDemoId(-5)).toBe(true);
    expect(isDemoId(5)).toBe(false);
  });
});

describe("israelToday", () => {
  it("is the Israel date, not the UTC date", () => {
    // 23:30 UTC on Dec 1 is already 01:30 on Dec 2 in Israel (+02:00).
    expect(israelToday(new Date("2026-12-01T23:30:00Z"))).toBe("2026-12-02");
    expect(israelToday(new Date("2026-12-01T21:59:59Z"))).toBe("2026-12-01");
    expect(israelToday(new Date("2026-12-01T22:00:00Z"))).toBe("2026-12-02");
  });

  it("follows summer time (+03:00)", () => {
    expect(israelToday(new Date("2026-07-15T20:59:59Z"))).toBe("2026-07-15");
    expect(israelToday(new Date("2026-07-15T21:00:00Z"))).toBe("2026-07-16");
  });

  it("is right on both sides of the spring DST change (2026-03-27)", () => {
    // Midnight before the change is still winter time (+02:00).
    expect(israelToday(new Date("2026-03-26T21:59:59Z"))).toBe("2026-03-26");
    expect(israelToday(new Date("2026-03-26T22:00:00Z"))).toBe("2026-03-27");
    // The next midnight is summer time (+03:00).
    expect(israelToday(new Date("2026-03-27T20:59:59Z"))).toBe("2026-03-27");
    expect(israelToday(new Date("2026-03-27T21:00:00Z"))).toBe("2026-03-28");
  });

  it("is right on both sides of the autumn DST change (2026-10-25)", () => {
    expect(israelToday(new Date("2026-10-24T20:59:59Z"))).toBe("2026-10-24");
    expect(israelToday(new Date("2026-10-24T21:00:00Z"))).toBe("2026-10-25");
    expect(israelToday(new Date("2026-10-25T21:59:59Z"))).toBe("2026-10-25");
    expect(israelToday(new Date("2026-10-25T22:00:00Z"))).toBe("2026-10-26");
  });
});

describe("israelDayRange", () => {
  const hours = (r: { start: Date; end: Date }) =>
    (r.end.getTime() - r.start.getTime()) / 3_600_000;

  it("is midnight-to-midnight Israel time, as UTC", () => {
    const winter = israelDayRange("2026-12-01");
    expect(winter.start.toISOString()).toBe("2026-11-30T22:00:00.000Z");
    expect(winter.end.toISOString()).toBe("2026-12-01T22:00:00.000Z");
    expect(israelDayRange("2026-07-15").start.toISOString()).toBe(
      "2026-07-14T21:00:00.000Z",
    );
  });

  it("is 23 hours on the spring DST day and 25 on the autumn one", () => {
    const spring = israelDayRange("2026-03-27");
    expect(spring.start.toISOString()).toBe("2026-03-26T22:00:00.000Z");
    expect(spring.end.toISOString()).toBe("2026-03-27T21:00:00.000Z");
    expect(hours(spring)).toBe(23);

    const autumn = israelDayRange("2026-10-25");
    expect(autumn.start.toISOString()).toBe("2026-10-24T21:00:00.000Z");
    expect(autumn.end.toISOString()).toBe("2026-10-25T22:00:00.000Z");
    expect(hours(autumn)).toBe(25);

    expect(hours(israelDayRange("2026-12-01"))).toBe(24);
  });

  it("round-trips with israelToday", () => {
    for (const day of ["2026-03-27", "2026-10-25", "2026-12-31"]) {
      const { start, end } = israelDayRange(day);
      expect(israelToday(start)).toBe(day);
      expect(israelToday(new Date(end.getTime() - 1))).toBe(day);
    }
  });

  it("rejects a malformed date", () => {
    expect(() => israelDayRange("1/12/2026")).toThrow();
  });
});

describe("addDays", () => {
  it("crosses month and year ends", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-11-30", -7)).toBe("2026-11-23");
  });
});
