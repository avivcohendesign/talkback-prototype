import { createMiddleware } from "hono/factory";
import type { AppEnv } from "../env";
import { fail } from "../lib/errors";

/*
 * Protects machine and staff endpoints (/api/internal/*) with a shared
 * secret, sent as:
 *
 *     Authorization: Bearer <secret>
 *
 * These callers (the GitHub Action, staff with curl) have no Supabase user,
 * so requireAuth can't protect them. Each purpose has its OWN secret (D-8),
 * so a leaked SYNC_SECRET can't send report emails.
 *
 * It fails CLOSED: if the secret isn't configured on the server, every
 * request gets a 503. An unset secret never means "open".
 */

export type SecretName =
  "SYNC_SECRET" | "DIAGNOSTICS_SECRET" | "EXPLANATION_SECRET" | "REPORT_SECRET";

const NOT_CONFIGURED_CODE: Record<SecretName, string> = {
  SYNC_SECRET: "sync_not_configured",
  DIAGNOSTICS_SECRET: "diagnostics_not_configured",
  EXPLANATION_SECRET: "explanation_not_configured",
  REPORT_SECRET: "report_not_configured",
};

async function sha256(value: string): Promise<Uint8Array> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(value),
  );
  return new Uint8Array(digest);
}

/**
 * Compares two strings in constant time. Both are hashed first, so the
 * comparison always looks at 32 bytes and leaks neither the content nor the
 * length of the secret through timing.
 */
export async function timingSafeEqualStrings(
  a: string,
  b: string,
): Promise<boolean> {
  const [ha, hb] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < ha.length; i++) diff |= ha[i] ^ hb[i];
  return diff === 0;
}

/** Rejects the request unless it carries the named secret as a bearer token. */
export function requireSecret(name: SecretName) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const expected = c.env?.[name];
    const reusesSyncSecret =
      (name === "EXPLANATION_SECRET" || name === "DIAGNOSTICS_SECRET") &&
      expected === c.env?.SYNC_SECRET;
    if (!expected || reusesSyncSecret) {
      console.error(
        `${name} is missing or reused; refusing /api/internal request.`,
      );
      return fail(
        c,
        503,
        NOT_CONFIGURED_CODE[name],
        "This endpoint is not configured on the server.",
      );
    }

    const header = c.req.header("Authorization") ?? "";
    const provided = header.startsWith("Bearer ")
      ? header.slice("Bearer ".length)
      : "";

    if (!provided || !(await timingSafeEqualStrings(provided, expected))) {
      return fail(c, 401, "unauthorized", "Missing or wrong secret.");
    }

    await next();
  });
}
