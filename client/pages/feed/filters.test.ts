import { afterEach, expect, it, vi } from "vitest";
import { defaultFeedFilters } from "./filters";

afterEach(() => vi.useRealTimers());

it("resets to seven Israel dates across midnight and the spring DST change", () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-03-25T21:59:00Z"));
  const initial = defaultFeedFilters();
  expect(initial).toEqual({
    committee: "",
    topicIds: [],
    from: "2026-03-25",
    to: "2026-03-31",
  });
  initial.committee = "42";
  initial.topicIds.push("health", "education");
  vi.setSystemTime(new Date("2026-03-25T22:00:00Z"));
  expect(defaultFeedFilters()).toEqual({
    committee: "",
    topicIds: [],
    from: "2026-03-26",
    to: "2026-04-01",
  });
});
