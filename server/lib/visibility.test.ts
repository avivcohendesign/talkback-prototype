import { describe, expect, it } from "vitest";
import { applyPublicSessionFilter, showDemoData } from "./visibility";

function recorder() {
  const filters: [string, boolean][] = [];
  const alternatives: string[] = [];
  const query = {
    filters,
    alternatives,
    eq(column: string, value: boolean) {
      filters.push([column, value]);
      return query;
    },
    or(filter: string) {
      alternatives.push(filter);
      return query;
    },
  };
  return query;
}

describe("applyPublicSessionFilter", () => {
  it.each([undefined, "false", "TRUE", "yes"])(
    "fails closed with demo flag %s",
    (value) => {
      const query = applyPublicSessionFilter(recorder(), {
        SHOW_DEMO_DATA: value,
      });
      expect(query.filters).toEqual([
        ["is_classified", false],
        ["is_demo", false],
        ["snapshot_public", true],
      ]);
      expect(showDemoData({ SHOW_DEMO_DATA: value })).toBe(false);
    },
  );

  it("permits only the explicit demo exception", () => {
    const query = applyPublicSessionFilter(recorder(), {
      SHOW_DEMO_DATA: "true",
    });
    expect(query.filters).toEqual([["is_classified", false]]);
    expect(query.alternatives).toEqual([
      "is_demo.eq.true,snapshot_public.eq.true",
    ]);
  });
});
