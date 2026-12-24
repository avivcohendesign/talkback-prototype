import { describe, expect, it, vi } from "vitest";
import { requestBudget, runSync } from "./run";
import { collectKnesset } from "./source";
import { prepareTopics } from "./topicAssignment";
import type { SyncWriter } from "./types";

const now = new Date("2026-12-03T12:00:00Z");
const scheduled = "2026-12-07T09:00:00+02:00";
const committee = {
  Id: 1,
  KnessetNum: 26,
  Name: "ועדה",
  CommitteeTypeID: null,
  CommitteeTypeDesc: null,
  CategoryDesc: null,
  ParentCommitteeID: null,
  StartDate: null,
  FinishDate: null,
  LastUpdatedDate: null,
};
const session = {
  Id: 2,
  CommitteeID: 1,
  KnessetNum: 26,
  Number: null,
  StartDate: scheduled,
  FinishDate: null,
  Location: null as string | null,
  Note: null,
  StatusID: 192,
  TypeID: 161,
  LastUpdatedDate: null,
};
const agenda = {
  Id: 3,
  CommitteeSessionID: 2,
  ItemID: 4,
  Ordinal: 1,
  Name: "סדר יום",
  ItemTypeID: 11,
  StatusID: null,
  LastUpdatedDate: null,
};

function source(
  change: Partial<typeof session> = {},
  includeAgenda = true,
  knesset = 26,
): typeof fetch {
  return async (input) => {
    const url = new URL(String(input));
    switch (url.pathname.split("/").at(-1)) {
      case "KNS_KnessetDates":
        return Response.json({
          value: [{ KnessetNum: knesset }],
          "@odata.count": 1,
        });
      case "KNS_Committee":
        return Response.json(
          url.searchParams.has("$skiptoken")
            ? { value: [{ ...committee, Id: 5, KnessetNum: knesset }] }
            : {
                value: [{ ...committee, KnessetNum: knesset }],
                "@odata.count": 2,
                "@odata.nextLink": "?$skiptoken=2",
              },
        );
      case "KNS_CommitteeSession":
        expect(url.searchParams.get("$filter")).toContain(
          "2026-11-25T22:00:00.000Z",
        );
        expect(url.searchParams.get("$filter")).toContain(
          `KnessetNum eq ${knesset}`,
        );
        return Response.json({
          "@odata.count": 2,
          value: [
            { ...session, KnessetNum: knesset, ...change },
            {
              ...session,
              Id: 6,
              KnessetNum: knesset,
              TypeID: 160,
              StatusID: 193,
            },
          ],
        });
      default: {
        expect(url.searchParams.get("$count")).toBe("true");
        const includesSession =
          includeAgenda && url.searchParams.get("$filter")?.includes("(2");
        return Response.json({
          value: includesSession ? [agenda] : [],
          "@odata.count": includesSession ? 1 : 0,
        });
      }
    }
  };
}

describe("Knesset sync", () => {
  it("tags only public real sessions and recomputes from active agenda items", async () => {
    const snapshot = await collectKnesset(source(), now);
    const [visible] = snapshot.sessions;
    snapshot.sessions.push(
      { ...visible, id: -1 },
      { ...visible, id: 10, snapshot_public: false },
      { ...visible, id: 11, is_classified: true },
    );
    const topics = ["education", "health", "other"].map((id) => ({
      id,
      nameHe: id,
    }));
    const [item] = snapshot.items;
    item.name = "חינוך";
    expect(await prepareTopics(snapshot, topics)).toEqual([
      { session_id: 2, topics: [{ topicId: "education", confidence: 0.7 }] },
    ]);
    item.removed_at = now.toISOString();
    snapshot.items.push({ ...item, id: 9, removed_at: null, name: "בריאות" });
    expect(await prepareTopics(snapshot, topics)).toEqual([
      { session_id: 2, topics: [{ topicId: "health", confidence: 0.7 }] },
    ]);
    snapshot.items.pop();
    expect(await prepareTopics(snapshot, topics)).toEqual([
      { session_id: 2, topics: [] },
    ]);
  });

  it("paginates, counts official classifications, and normalizes source offset", async () => {
    const budget = requestBudget(source());
    const snapshot = await collectKnesset(budget.fetch, now);
    expect(budget.count()).toBe(5);
    expect(snapshot.counts).toMatchObject({
      committees: 2,
      sessions: 2,
      upcoming: 2,
      cancelled: 1,
      classified: 1,
      items: 1,
    });
    expect(snapshot.sessions[0].starts_at).toBe("2026-12-07T07:00:00.000Z");
    expect(snapshot.sessions[1].is_classified).toBe(true);
  });

  it("publishes one verified snapshot and strips classified or unknown data", async () => {
    const publish = vi.fn<SyncWriter["publish"]>(async () => 1);
    const fail = vi.fn(async () => true);
    const fetcher = source({
      TypeID: 160,
      StatusID: 192,
      Location: "Private room",
    });
    await expect(
      runSync(
        {
          fetch: fetcher,
          db: { startRun: async () => 7, publish, fail, assignTopics: vi.fn() },
          log: vi.fn(),
        },
        now,
      ),
    ).resolves.toMatchObject({
      sessions_upserted: 2,
      sessions_changed: 1,
      items_upserted: 0,
    });
    expect(publish).toHaveBeenCalledTimes(1);
    expect(publish.mock.calls[0][1].sessions[0]).toMatchObject({
      is_classified: true,
      snapshot_public: false,
      location: null,
      knesset_status_id: 192,
    });
    const unknown = await collectKnesset(source({ StatusID: 199 }), now);
    expect(unknown.sessions[0]).toMatchObject({
      snapshot_public: false,
      knesset_status_id: 199,
    });
    expect(fail).not.toHaveBeenCalled();
  });

  it("rejects internally valid pages that change between complete reads", async () => {
    let reads = 0;
    const fetcher: typeof fetch = (input, init) => {
      if (String(input).includes("KNS_KnessetDates")) reads++;
      return source({ Location: reads === 1 ? "Old" : "New" })(input, init);
    };
    const publish = vi.fn(async () => 0);
    const fail = vi.fn(async () => true);
    await expect(
      runSync(
        {
          fetch: fetcher,
          db: { startRun: async () => 7, publish, fail, assignTopics: vi.fn() },
          log: vi.fn(),
        },
        now,
      ),
    ).rejects.toThrow("snapshot changed");
    expect(publish).not.toHaveBeenCalled();
    expect(fail).toHaveBeenCalledWith(7, "Failed during source");
  });

  it("records a publication failure via a separate call, never reporting success", async () => {
    const assignTopics = vi.fn();
    const publish = vi.fn(async () => {
      throw new Error("publication failed");
    });
    const fail = vi.fn(async () => true);
    await expect(
      runSync(
        {
          fetch: source(),
          db: { startRun: async () => 7, publish, fail, assignTopics },
          log: vi.fn(),
        },
        now,
      ),
    ).rejects.toThrow("publication failed");
    expect(fail).toHaveBeenCalledWith(7, "Failed during publication");
    expect(assignTopics).not.toHaveBeenCalled();
  });

  it.each([37, 38])(
    "keeps publication successful at %i requests even if topic writes fail",
    async (count) => {
      const publish = vi.fn<SyncWriter["publish"]>(async () => 1);
      const fail = vi.fn();
      const assignTopics = vi.fn().mockRejectedValue(new Error("write failed"));
      const log = vi.fn();
      const result = await runSync(
        {
          fetch: source(),
          db: { startRun: async () => 7, publish, fail, assignTopics },
          subrequests: () => count,
          log,
        },
        now,
      );
      expect(result.run_id).toBe(7);
      expect(fail).not.toHaveBeenCalled();
      expect(log).toHaveBeenCalledOnce();
      if (count === 37) {
        expect(publish).toHaveBeenCalledBefore(assignTopics);
        expect(assignTopics).toHaveBeenCalledWith(7, publish.mock.calls[0][1]);
      } else expect(assignTopics).not.toHaveBeenCalled();
    },
  );

  it("rejects untrusted pagination and caps outbound requests", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json({
        value: [{ KnessetNum: 26 }],
        "@odata.count": 2,
        "@odata.nextLink": "https://example.com/",
      }),
    );
    await expect(collectKnesset(fetcher, now)).rejects.toThrow(
      "Invalid Knesset pagination link",
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
    const budget = requestBudget(fetcher);
    for (let i = 0; i < 40; i++) await budget.fetch("https://example.com");
    expect(() => budget.fetch("https://example.com")).toThrow(
      "budget exhausted",
    );
    const reserved = requestBudget(fetcher, true);
    for (let i = 0; i < 39; i++) await reserved.fetch("https://example.com");
    expect(() => reserved.fetch("https://example.com")).toThrow(
      "budget exhausted",
    );
    await reserved.finishFetch("https://example.com");
    expect(reserved.count()).toBe(40);
  });

  it("rejects oversized pages and result sets", async () => {
    const oversizedPage: typeof fetch = async () =>
      new Response("x".repeat(512 * 1024 + 1));
    await expect(collectKnesset(oversizedPage, now)).rejects.toThrow(
      "page exceeds size limit",
    );
    const oversizedEntity: typeof fetch = async () =>
      Response.json({ value: [], "@odata.count": 3_001 });
    await expect(collectKnesset(oversizedEntity, now)).rejects.toThrow(
      "entity exceeds row limit",
    );
  });

  it.each(["partial", "network"])(
    "fails a %s agenda before writing data or marking items removed",
    async (failure) => {
      const publish = vi.fn(async () => 0);
      const fail = vi.fn(async () => true);
      const complete = source();
      const fetcher: typeof fetch = (input, init) =>
        String(input).includes("KNS_CmtSessionItem")
          ? failure === "partial"
            ? Promise.resolve(Response.json({ value: [], "@odata.count": 1 }))
            : Promise.reject(new Error("Network unavailable"))
          : complete(input, init);
      const message =
        failure === "partial"
          ? "Incomplete Knesset data: KNS_CmtSessionItem"
          : "Network unavailable";
      await expect(
        runSync(
          {
            fetch: fetcher,
            log: vi.fn(),
            db: {
              startRun: async () => 7,
              assignTopics: vi.fn(),
              publish,
              fail,
            },
          },
          now,
        ),
      ).rejects.toThrow(message);
      expect(publish).not.toHaveBeenCalled();
      expect(fail).toHaveBeenCalledWith(7, "Failed during source");
    },
  );

  it("uses the current Knesset for both committees and sessions after a term change", async () => {
    const snapshot = await collectKnesset(source({}, true, 27), now);
    expect(snapshot.knesset_num).toBe(27);
    expect(
      [...snapshot.committees, ...snapshot.sessions].every(
        (row) => row.knesset_num === 27,
      ),
    ).toBe(true);
  });

  it("treats a past active session as past without cancelling it", async () => {
    const snapshot = await collectKnesset(
      source({ StartDate: "2026-12-02T08:00:00+02:00" }),
      now,
    );
    expect(snapshot.counts.upcoming).toBe(1);
    expect(snapshot.counts.cancelled).toBe(1);
    expect(snapshot.sessions[0].knesset_status_id).toBe(192);
  });
});
