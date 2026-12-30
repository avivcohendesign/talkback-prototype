import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { clearPoint, readPoint, savePoint } from "./pendingPoint";
import { openingFor, withOpening } from "./suggestion";

/* "Points and the suggestion form" in specs/16-personalization.md. */

describe("15: a tap on a point", () => {
  const first = openingFor("תדירות הקווים");
  const second = openingFor("מחיר הנסיעה");

  it("starts an empty field", () => {
    expect(first).toBe("חשוב לי שידברו על תדירות הקווים");
    for (const empty of ["", " \n"])
      expect(withOpening(empty, first, null)).toBe(first);
  });

  it("replaces only an opening that nobody edited", () => {
    expect(withOpening(first, second, first)).toBe(second);
    expect(withOpening(`${first}, כי`, second, first)).toBe(
      `${first}, כי\n${second}`,
    );
    // The same words, typed by the person.
    expect(withOpening(first, second, null)).toBe(`${first}\n${second}`);
  });

  it("never loses what a person wrote", () => {
    expect(withOpening("האוטובוס מאחר", first, null)).toBe(
      `האוטובוס מאחר\n${first}`,
    );
    expect(withOpening("האוטובוס מאחר\n", first, null)).toBe(
      `האוטובוס מאחר\n${first}`,
    );
  });
});

describe("17: a point that was tapped while signed out", () => {
  let stored: Map<string, string>;
  beforeEach(() => {
    stored = new Map();
    vi.stubGlobal("sessionStorage", {
      getItem: (key: string) => stored.get(key) ?? null,
      setItem: (key: string, value: string) => stored.set(key, value),
      removeItem: (key: string) => stored.delete(key),
    });
  });
  afterEach(() => vi.unstubAllGlobals());

  it("waits for its own session until the form took it", () => {
    savePoint({ session_id: 7, point: "מחיר הנסיעה" });
    expect([...stored.keys()]).toEqual(["talkback:point"]);
    expect(readPoint(8)).toBeNull();
    clearPoint(8);
    expect(readPoint(7)).toEqual({ session_id: 7, point: "מחיר הנסיעה" });
    clearPoint(7);
    expect(readPoint(7)).toBeNull();
  });

  it("remembers that something else was chosen, without a point", () => {
    savePoint({ session_id: -101, point: null });
    expect(readPoint(-101)).toEqual({ session_id: -101, point: null });
  });

  it("does nothing when storage is blocked or holds something else", () => {
    for (const other of ["not json", "null", "7", '"text"']) {
      stored.set("talkback:point", other);
      expect(readPoint(7)).toBeNull();
    }
    vi.stubGlobal("sessionStorage", undefined);
    savePoint({ session_id: 7, point: "מחיר הנסיעה" });
    expect(readPoint(7)).toBeNull();
    clearPoint(7);
  });
});
