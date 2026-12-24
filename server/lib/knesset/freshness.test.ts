import { expect, it } from "vitest";
import { snapshotFreshness } from "./freshness";

it.each([
  ["2026-12-06T21:10:00Z", "2026-12-07T06:21:00Z", "2026-12-07T06:22:00Z"],
  ["2026-07-06T20:10:00Z", "2026-07-07T05:21:00Z", "2026-07-07T05:22:00Z"],
])(
  "counts only expected Israeli slots with grace after %s",
  (last, fresh, stale) => {
    expect(snapshotFreshness(last, new Date(fresh)).status).toBe("fresh");
    expect(snapshotFreshness(last, new Date(stale)).status).toBe("stale");
    expect(snapshotFreshness(last, new Date(fresh), "2").status).toBe("stale");
  },
);

it("distinguishes no published snapshot from a DB error handled by the route", () => {
  expect(snapshotFreshness(null, new Date())).toEqual({
    status: "stale",
    last_success_at: null,
    age_minutes: null,
  });
});
