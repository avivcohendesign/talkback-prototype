import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import type { AppEnv, Bindings } from "../env";
import { requireSecret, timingSafeEqualStrings } from "./secret";

/*
 * The internal endpoints (sync, probe, report sending) are protected only by
 * these secrets. Each must open ONLY its own route, and an unset secret must
 * close the route (503), never open it.
 */

const app = new Hono<AppEnv>()
  .use("/sync", requireSecret("SYNC_SECRET"))
  .get("/sync", (c) => c.text("sync ok"))
  .use("/reports", requireSecret("REPORT_SECRET"))
  .get("/reports", (c) => c.text("reports ok"));

const env: Partial<Bindings> = {
  SYNC_SECRET: "sync-secret-value",
  REPORT_SECRET: "report-secret-value",
};

function call(path: string, auth?: string, bindings = env) {
  return app.request(
    path,
    auth ? { headers: { Authorization: auth } } : {},
    bindings,
  );
}

async function code(response: Response) {
  return ((await response.json()) as { error: { code: string } }).error.code;
}

describe.each([
  ["SYNC_SECRET", "/sync", "sync-secret-value", "sync_not_configured"],
  ["REPORT_SECRET", "/reports", "report-secret-value", "report_not_configured"],
] as const)("requireSecret(%s)", (name, path, secret, notConfigured) => {
  it("lets the right secret through", async () => {
    const response = await call(path, `Bearer ${secret}`);
    expect(response.status).toBe(200);
  });

  it("rejects a missing Authorization header with 401", async () => {
    const response = await call(path);
    expect(response.status).toBe(401);
    expect(await code(response)).toBe("unauthorized");
  });

  it("rejects a wrong secret with 401", async () => {
    expect((await call(path, `Bearer ${secret}x`)).status).toBe(401);
    expect((await call(path, "Bearer ")).status).toBe(401);
    expect((await call(path, secret)).status).toBe(401); // no "Bearer "
  });

  it("fails closed with 503 when the secret is unset on the server", async () => {
    const response = await call(path, "Bearer anything", {
      ...env,
      [name]: undefined,
    });
    expect(response.status).toBe(503);
    expect(await code(response)).toBe(notConfigured);
  });

  it("does not treat an empty configured secret as open", async () => {
    const response = await call(path, "Bearer ", { ...env, [name]: "" });
    expect(response.status).toBe(503);
  });
});

describe("secret separation", () => {
  it("a SYNC_SECRET does not open the reports route", async () => {
    const response = await call("/reports", "Bearer sync-secret-value");
    expect(response.status).toBe(401);
  });

  it("a REPORT_SECRET does not open the sync route", async () => {
    const response = await call("/sync", "Bearer report-secret-value");
    expect(response.status).toBe(401);
  });
});

describe("timingSafeEqualStrings", () => {
  it("compares by value, whatever the lengths", async () => {
    expect(await timingSafeEqualStrings("abc", "abc")).toBe(true);
    expect(await timingSafeEqualStrings("abc", "abd")).toBe(false);
    expect(await timingSafeEqualStrings("abc", "abcd")).toBe(false);
    expect(await timingSafeEqualStrings("", "")).toBe(true);
  });
});
