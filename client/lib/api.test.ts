import { afterEach, describe, expect, it, vi } from "vitest";
import { abortPrivateRequests, api } from "./api";

const { getSession } = vi.hoisted(() => ({ getSession: vi.fn() }));
vi.mock("./supabase", () => ({ supabase: { auth: { getSession } } }));

afterEach(() => {
  vi.unstubAllGlobals();
  getSession.mockReset();
});

describe("API authentication", () => {
  it("rejects a token belonging to a new account before sending an old query", async () => {
    const fetcher = vi.fn();
    vi.stubGlobal("fetch", fetcher);
    getSession.mockResolvedValue({
      data: { session: { access_token: "new-token", user: { id: "next" } } },
    });
    await expect(
      api("/api/me", { expectedUserId: "previous" }),
    ).rejects.toMatchObject({ status: 401 });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("discards a pending response when an auth event switches accounts", async () => {
    let respond: (value: Response) => void = () => {};
    const response = new Promise<Response>((resolve) => {
      respond = resolve;
    });
    const fetcher = vi.fn<typeof fetch>(async () => response);
    vi.stubGlobal("fetch", fetcher);
    getSession.mockResolvedValue({
      data: {
        session: { access_token: "old-token", user: { id: "previous" } },
      },
    });
    const request = api("/api/me", { expectedUserId: "previous" });
    await vi.waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1));
    abortPrivateRequests();
    expect(fetcher.mock.calls[0][1]?.signal?.aborted).toBe(true);
    respond(Response.json({ id: "previous" }));
    await expect(request).rejects.toMatchObject({ name: "AbortError" });
  });
  it("reads the current token on each request and stops sending it after logout", async () => {
    const fetcher = vi.fn<typeof fetch>(async () => Response.json({}));
    vi.stubGlobal("fetch", fetcher);
    getSession
      .mockResolvedValueOnce({
        data: { session: { access_token: "old-test-token" } },
      })
      .mockResolvedValueOnce({
        data: { session: { access_token: "refreshed-test-token" } },
      })
      .mockResolvedValueOnce({ data: { session: null } });
    await api("/api/me");
    await api("/api/me");
    await api("/api/me");
    const tokens = fetcher.mock.calls.map(([, options]) =>
      new Headers(options?.headers).get("authorization"),
    );
    expect(tokens).toEqual([
      "Bearer old-test-token",
      "Bearer refreshed-test-token",
      null,
    ]);
  });
});
