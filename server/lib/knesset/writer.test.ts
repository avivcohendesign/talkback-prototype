import { expect, it, vi } from "vitest";
import { createSyncWriter, SyncRunning } from "./writer";
import type { SyncSnapshot } from "./types";

it("sends one batch for multiple sessions and rejects stale or failed saves", async () => {
  const fetcher = vi.fn<typeof fetch>();
  const catalog = [
    { id: "health", name_he: "בריאות", sort_order: 2 },
    { id: "other", name_he: "אחר", sort_order: 14 },
  ];
  for (const response of [
    Response.json(true),
    Response.json(false),
    Response.json({}, { status: 400 }),
  ]) {
    fetcher
      .mockResolvedValueOnce(Response.json(catalog))
      .mockResolvedValueOnce(response);
  }
  const writer = createSyncWriter(
    { SUPABASE_URL: "https://example.test", SUPABASE_SECRET_KEY: "fixture" },
    fetcher,
    fetcher,
  );
  const snapshot: SyncSnapshot = {
    knesset_num: 26,
    committees: [],
    sessions: [1, 2].map((id) => ({
      id,
      committee_id: 1,
      knesset_num: 26,
      number: null,
      starts_at: "2026-12-03T12:00:00Z",
      finished_at: null,
      location: null,
      note: null,
      knesset_status_id: 192,
      is_classified: false,
      snapshot_public: true,
      source_updated_at: null,
    })),
    items: [
      {
        id: 3,
        session_id: 1,
        item_id: 4,
        ordinal: 1,
        name: "שירותי בריאות",
        item_type_id: 11,
        item_status_id: null,
        removed_at: null,
        source_updated_at: null,
      },
    ],
  };
  await writer.assignTopics(7, snapshot);
  expect(fetcher).toHaveBeenCalledTimes(2);
  const [url, options] = fetcher.mock.calls[1];
  expect(String(url)).toContain("/rpc/assign_knesset_topics");
  expect(JSON.parse(String(options?.body))).toEqual({
    p_run: 7,
    p_assignments: [
      { session_id: 1, topics: [{ topicId: "health", confidence: 0.7 }] },
      { session_id: 2, topics: [] },
    ],
  });
  await expect(writer.assignTopics(7, snapshot)).rejects.toThrow("not saved");
  await expect(writer.assignTopics(7, snapshot)).rejects.toThrow("not saved");
  fetcher.mockResolvedValueOnce(Response.json([]));
  await expect(writer.assignTopics(7, snapshot)).rejects.toThrow(
    "Missing fallback",
  );
  expect(fetcher).toHaveBeenCalledTimes(7);
});

it("uses one publish RPC, and treats a null claim as busy", async () => {
  const fetcher = vi.fn<typeof fetch>();
  fetcher.mockResolvedValueOnce(Response.json(7));
  fetcher.mockResolvedValueOnce(Response.json({ sessions_changed: 2 }));
  fetcher.mockResolvedValueOnce(Response.json(null));
  const finalFetch = vi.fn<typeof fetch>(async () => Response.json(true));
  const writer = createSyncWriter(
    {
      SUPABASE_URL: "https://example.test",
      SUPABASE_SECRET_KEY: "fixture",
    },
    fetcher,
    finalFetch,
  );
  expect(await writer.startRun()).toBe(7);
  expect(
    await writer.publish(7, {
      knesset_num: 26,
      committees: [],
      sessions: [],
      items: [],
    }),
  ).toBe(2);
  expect(String(fetcher.mock.calls[1][0])).toContain(
    "/rpc/publish_knesset_snapshot",
  );
  expect(JSON.parse(String(fetcher.mock.calls[1][1]?.body))).toMatchObject({
    p_run: 7,
  });
  await expect(writer.startRun()).rejects.toBeInstanceOf(SyncRunning);
  expect(await writer.fail(7, "Failed during publication")).toBe(true);
  expect(String(finalFetch.mock.calls[0][0])).toContain(
    "/rpc/fail_knesset_sync",
  );
});
