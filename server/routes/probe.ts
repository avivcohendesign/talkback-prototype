import {
  israelDayRange,
  israelToday,
  KNESSET_ODATA_BASE,
} from "@shared/knesset";
import { Hono } from "hono";
import type { AppEnv } from "../env";
import { requireSecret } from "../middleware/secret";

/*
 * GET /api/internal/probe-knesset - TEMPORARY egress probe (§2.6, D-23).
 *
 * Answers Risk R1: does the Knesset's WAF let Cloudflare's own IPs reach the
 * OData API? Only a deploy can tell, so this runs in production.
 *
 *   curl -H "Authorization: Bearer $DIAGNOSTICS_SECRET" \
 *     http://localhost:3000/api/internal/probe-knesset
 *
 * Safety:
 *   - Behind DIAGNOSTICS_SECRET, so nobody can drive our traffic to the Knesset.
 *   - Only fixed, hard-coded requests. No user input reaches a URL, so it
 *     can't be used as an open proxy.
 *   - Returns diagnostics only, never the Knesset payload. Writes nothing.
 *
 * After R1 is resolved, Track A removes it or keeps it as the sync
 * pre-flight check. Either way it stays secret-protected.
 */

const TIMEOUT_MS = 10_000;

export type ProbeCheck = {
  name: string;
  status: number | null;
  ms: number;
  content_type: string | null;
  is_json: boolean;
  /** HTTP 247 (Reblaze) or an HTML body instead of JSON. */
  waf_challenge: boolean;
  count?: number;
  error?: string;
};

/** OData wants DateTimeOffset literals without milliseconds. */
function odataInstant(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}

function checks(now: Date) {
  const todayStart = odataInstant(israelDayRange(israelToday(now)).start);
  return [
    {
      name: "knesset_dates_current",
      url: `${KNESSET_ODATA_BASE}KNS_KnessetDates?$filter=${encodeURIComponent("IsCurrent eq true")}`,
    },
    {
      name: "upcoming_sessions_count",
      url:
        `${KNESSET_ODATA_BASE}KNS_CommitteeSession` +
        `?$filter=${encodeURIComponent(`StartDate ge ${todayStart}`)}` +
        `&$count=true&$top=1&$select=Id,StartDate`,
    },
  ];
}

async function runCheck(name: string, url: string): Promise<ProbeCheck> {
  const started = Date.now();
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const contentType = response.headers.get("Content-Type");
    const text = await response.text();
    const ms = Date.now() - started;

    let body: unknown = null;
    try {
      body = JSON.parse(text);
    } catch {
      // not JSON - reported below
    }
    const isJson = body !== null && typeof body === "object";
    const looksLikeHtml =
      (contentType ?? "").includes("text/html") ||
      /^\s*</.test(text.slice(0, 100));

    const check: ProbeCheck = {
      name,
      status: response.status,
      ms,
      content_type: contentType,
      is_json: isJson,
      waf_challenge: response.status === 247 || (!isJson && looksLikeHtml),
    };
    const count = isJson
      ? (body as Record<string, unknown>)["@odata.count"]
      : undefined;
    if (typeof count === "number") check.count = count;
    return check;
  } catch (error) {
    return {
      name,
      status: null,
      ms: Date.now() - started,
      content_type: null,
      is_json: false,
      waf_challenge: false,
      error:
        error instanceof Error
          ? `${error.name}: ${error.message}`
          : String(error),
    };
  }
}

export const probe = new Hono<AppEnv>()
  .use(requireSecret("DIAGNOSTICS_SECRET"))
  .get("/", async (c) => {
    const now = new Date();
    const results = await Promise.all(
      checks(now).map(({ name, url }) => runCheck(name, url)),
    );
    const ok = results.every((r) => r.status === 200 && r.is_json);
    // Always 200: the probe reports a problem, it doesn't fail itself.
    return c.json({ ok, checked_at: now.toISOString(), results });
  });
