import { expect, it } from "vitest";
import { committeeXHandle } from "./committeeHandles";

it.each([
  ["@example", "@example"],
  [" example_1 ", "@example_1"],
  ["@", null],
  ["", null],
  ["two words", null],
  ["longer_than_15_characters", null],
])("never gives a broken handle: %j", (stored, expected) => {
  expect(committeeXHandle(1, { 1: stored })).toBe(expected);
});

it("gives null for a committee that isn't listed", () => {
  expect(committeeXHandle(-1)).toBeNull();
});
