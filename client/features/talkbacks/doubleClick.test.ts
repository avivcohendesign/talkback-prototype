import { describe, expect, it } from "vitest";
import { isDoubleClick } from "./doubleClick";

/** A press as the browser reports it: its click count and its time. */
const press = (detail: number, timeStamp: number) => ({ detail, timeStamp });

describe("isDoubleClick", () => {
  it("accepts a first press, by mouse or keyboard", () => {
    expect(isDoubleClick(press(1, 100), undefined)).toBe(false);
    expect(isDoubleClick(press(0, 100), undefined)).toBe(false);
  });

  it("catches the second click however long the system allows between them", () => {
    expect(isDoubleClick(press(2, 1000), press(1, 100))).toBe(true);
  });

  it("accepts a quick press that the browser counts as a separate click", () => {
    expect(isDoubleClick(press(1, 300), press(1, 100))).toBe(false);
  });

  it("catches a quick second press without a click count, as from a keyboard", () => {
    expect(isDoubleClick(press(0, 300), press(0, 100))).toBe(true);
    expect(isDoubleClick(press(0, 300), press(1, 100))).toBe(true);
  });

  it("accepts a later press, to undo the vote", () => {
    expect(isDoubleClick(press(1, 700), press(1, 100))).toBe(false);
    expect(isDoubleClick(press(0, 700), press(0, 100))).toBe(false);
  });
});
