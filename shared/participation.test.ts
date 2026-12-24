import { describe, expect, it } from "vitest";
import {
  compareTalkbacks,
  enteredTop5,
  isParticipationOpen,
  rankTop5,
} from "./participation";

describe("isParticipationOpen (D-16)", () => {
  const now = new Date("2026-12-01T10:00:00Z");
  const future = {
    is_cancelled: false,
    is_classified: false,
    starts_at: "2026-12-02T09:00:00+02:00",
  };

  it("is open until exactly 2 hours before the session", () => {
    expect(isParticipationOpen(future, now)).toBe(true);
    const inTwoHours = { ...future, starts_at: "2026-12-01T12:00:00Z" };
    expect(isParticipationOpen(inTwoHours, now)).toBe(false);
    expect(isParticipationOpen(inTwoHours, new Date(now.getTime() - 1))).toBe(
      true,
    );
  });

  it("stays closed once there is a report, whatever the new date", () => {
    expect(isParticipationOpen({ ...future, has_report: true }, now)).toBe(
      false,
    );
  });

  it("is closed when cancelled or classified", () => {
    expect(isParticipationOpen({ ...future, is_cancelled: true }, now)).toBe(
      false,
    );
    expect(isParticipationOpen({ ...future, is_classified: true }, now)).toBe(
      false,
    );
  });
});

/*
 * The Top 5 (D-15). These cases mirror the tie cases in supabase/seed.sql
 * (session -101): same score broken by support, same score and support
 * broken by age, and the id as the final tie-break.
 */
describe("rankTop5 (D-15)", () => {
  const t = (
    id: string,
    support: number,
    oppose: number,
    created_at: string,
  ) => ({ id, support_count: support, oppose_count: oppose, created_at });

  const talkbacks = [
    t("a0000000-0000-4000-8000-000000000001", 2, 0, "2026-11-20T10:00:00Z"), // score 2
    t("a0000000-0000-4000-8000-000000000002", 3, 1, "2026-11-20T11:00:00Z"), // score 2, more support
    t("a0000000-0000-4000-8000-000000000003", 2, 0, "2026-11-20T09:00:00Z"), // score 2, older
    t("a0000000-0000-4000-8000-000000000004", 1, 3, "2026-11-20T08:00:00Z"), // score -2
    t("a0000000-0000-4000-8000-000000000005", 0, 0, "2026-11-20T07:00:00Z"), // no support: excluded
    t("a0000000-0000-4000-8000-000000000006", 4, 0, "2026-11-20T12:00:00Z"), // score 4
    t("a0000000-0000-4000-8000-000000000008", 1, 0, "2026-11-20T13:00:00Z"), // score 1, same time...
    t("a0000000-0000-4000-8000-000000000007", 1, 0, "2026-11-20T13:00:00Z"), // ...lower id wins
  ];

  it("orders by score, then support, then age, then id; at most 5", () => {
    expect(rankTop5(talkbacks).map((x) => x.id.slice(-1))).toEqual([
      "6", // 4
      "2", // 2, support 3
      "3", // 2, support 2, older
      "1", // 2, support 2, newer
      "7", // 1, same time as 8, lower id
    ]);
  });

  it("is the same order as the whole list, which keeps the unsupported ones", () => {
    const list = [...talkbacks].sort(compareTalkbacks);
    expect(list.map((x) => x.id.slice(-1)).join("")).toBe("62317854");
  });

  it("orders by creation time to the microsecond, as Postgres does", () => {
    const at = (id: string, time: string) =>
      t(id, 1, 0, `2026-11-20T10:00:${time}`);
    // By id alone, the order would be a, b, c, d, e. Postgres drops the zeros
    // at the end of a fraction, and the whole fraction when it's zero.
    const list = [
      at("a", "13.123457+00:00"),
      at("b", "13.1235+00:00"),
      at("c", "13.123456+00:00"),
      at("d", "13+00:00"),
      at("e", "12.999999+00:00"),
    ];
    const ids = (rows: typeof list) => rows.map(({ id }) => id).join("");
    expect(ids([...list].sort(compareTalkbacks))).toBe("edcab");
    expect(ids(rankTop5(list))).toBe("edcab");
  });

  it("needs at least one support to qualify", () => {
    expect(rankTop5([talkbacks[4]!])).toEqual([]);
  });

  it("does not change its input", () => {
    const copy = structuredClone(talkbacks);
    rankTop5(talkbacks);
    expect(talkbacks).toEqual(copy);
  });
});

it("enteredTop5 finds only a move from outside the Top 5 into it", () => {
  const t = (id: string, support_count: number) => ({
    id,
    support_count,
    oppose_count: 0,
    created_at: "2026-11-20T10:00:00Z",
  });
  const list = (...counts: number[]) =>
    counts.map((count, i) => t("abcdefg"[i]!, count));
  const before = list(9, 8, 7, 6, 1, 1);
  expect(enteredTop5(before, list(9, 8, 7, 6, 1, 2), "f")).toBe(true);
  expect(enteredTop5(before, list(9, 8, 7, 6, 2, 1), "e")).toBe(false);
  expect(enteredTop5(list(9, 8, 7, 6, 3, 1), list(9, 8, 7, 6, 3, 2), "f")).toBe(
    false,
  );
  expect(enteredTop5(list(0), list(1), "a")).toBe(true);
});
