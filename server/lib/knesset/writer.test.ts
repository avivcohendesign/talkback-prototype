import { expect, it, vi } from "vitest";
import { createSyncWriter, SyncRunning } from "./writer";

it("refreshes the topics and groups in one call, and rejects a stale or failed one", async () => {
  const fetcher = vi.fn<typeof fetch>();
  fetcher
    .mockResolvedValueOnce(Response.json(true))
    .mockResolvedValueOnce(Response.json(false))
    .mockResolvedValueOnce(Response.json({}, { status: 400 }));
  const writer = createSyncWriter(
    { SUPABASE_URL: "https://example.test", SUPABASE_SECRET_KEY: "fixture" },
    fetcher,
    fetcher,
  );
  await writer.refreshTags(7);
  const [url, options] = fetcher.mock.calls[0];
  expect(String(url)).toContain("/rpc/refresh_session_tags");
  expect(JSON.parse(String(options?.body))).toEqual({ p_run: 7 });
  await expect(writer.refreshTags(7)).rejects.toThrow("not refreshed");
  await expect(writer.refreshTags(7)).rejects.toThrow("not refreshed");
  expect(fetcher).toHaveBeenCalledTimes(3);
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
