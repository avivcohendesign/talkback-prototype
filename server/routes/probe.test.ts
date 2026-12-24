import { afterEach, describe, expect, it, vi } from "vitest";
import type { Bindings } from "../env";
import { probe } from "./probe";

/*
 * The egress probe (§2.6) never touches the real Knesset in tests: fetch is
 * replaced. It must only call the two fixed OData URLs, and report problems
 * as ok:false with a 200, not fail.
 */

const env: Partial<Bindings> = { DIAGNOSTICS_SECRET: "diagnostics-secret" };
const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

function stubFetch(respond: (url: string) => Response | Promise<Response>) {
  const calls: string[] = [];
  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input.toString();
    calls.push(url);
    return respond(url);
  }) as typeof fetch;
  return calls;
}

type ProbeBody = {
  ok: boolean;
  checked_at: string;
  results: {
    name: string;
    status: number | null;
    is_json: boolean;
    waf_challenge: boolean;
    count?: number;
    error?: string;
  }[];
};

async function run(auth = "Bearer diagnostics-secret") {
  const response = await probe.request(
    "/",
    { headers: { Authorization: auth } },
    env,
  );
  return { response, body: (await response.json()) as ProbeBody };
}

describe("GET /api/internal/probe-knesset", () => {
  it("needs DIAGNOSTICS_SECRET", async () => {
    const calls = stubFetch(() => Response.json({}));
    const { response } = await run("Bearer wrong");
    expect(response.status).toBe(401);
    expect(calls).toHaveLength(0);
  });

  it("is ok when both checks return JSON 200, and only calls fixed OData URLs", async () => {
    const calls = stubFetch((url) =>
      Response.json(
        url.includes("KNS_CommitteeSession")
          ? { "@odata.count": 30, value: [{ Id: 1 }] }
          : { value: [{ KnessetNum: 26 }] },
      ),
    );
    const { response, body } = await run();
    expect(response.status).toBe(200);
    expect(body.ok).toBe(true);
    expect(body.results.map((r) => r.name)).toEqual([
      "knesset_dates_current",
      "upcoming_sessions_count",
    ]);
    expect(body.results[1]?.count).toBe(30);
    expect(calls).toHaveLength(2);
    for (const url of calls) {
      expect(
        url.startsWith("https://knesset.gov.il/OdataV4/ParliamentInfo/"),
      ).toBe(true);
    }
    // StartDate ge <Israel midnight as UTC, no milliseconds>
    expect(decodeURIComponent(calls[1] ?? "")).toMatch(
      /StartDate ge \d{4}-\d{2}-\d{2}T(21|22):00:00Z/,
    );
    // No Knesset payload is passed through.
    expect(JSON.stringify(body)).not.toContain("KnessetNum");
  });

  it("reports a WAF challenge as ok:false, still 200", async () => {
    stubFetch(
      () =>
        new Response("<html><script>window.rbzns={}</script></html>", {
          status: 247,
          headers: { "Content-Type": "text/html" },
        }),
    );
    const { response, body } = await run();
    expect(response.status).toBe(200);
    expect(body.ok).toBe(false);
    expect(body.results.every((r) => r.waf_challenge)).toBe(true);
  });

  it("reports a network error or timeout as ok:false, still 200", async () => {
    stubFetch(() => {
      throw new DOMException("The operation timed out.", "TimeoutError");
    });
    const { response, body } = await run();
    expect(response.status).toBe(200);
    expect(body.ok).toBe(false);
    expect(body.results[0]?.error).toContain("TimeoutError");
  });

  it("sets a timeout on every request", async () => {
    const signals: (AbortSignal | null | undefined)[] = [];
    globalThis.fetch = vi.fn(
      async (_input: RequestInfo | URL, init?: RequestInit) => {
        signals.push(init?.signal);
        return Response.json({ value: [] });
      },
    ) as typeof fetch;
    await run();
    expect(signals).toHaveLength(2);
    expect(signals.every((s) => s instanceof AbortSignal)).toBe(true);
  });
});
