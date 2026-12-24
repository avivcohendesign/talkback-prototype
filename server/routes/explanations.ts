import { sessionExplanationSchema } from "@shared/schemas/explanations";
import { sessionIdParamSchema } from "@shared/schemas/sessions";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { getAiProvider } from "../lib/ai";
import { GeminiError } from "../lib/ai/gemini";
import { fail, validate } from "../lib/errors";
import { sha256 } from "../lib/hash";
import { createAdminClient } from "../lib/supabase";
import { ensurePublicSession } from "../lib/visibility";
import { requireSecret } from "../middleware/secret";

const columns = "session_id,summary_he,provider,model,generated_at";
const sourceSchema = z.object({
  committee_name: z.string(),
  starts_at: z.iso.datetime(),
  items: z.array(z.object({ name: z.string(), itemTypeId: z.number() })),
});
const claimSchema = z.union([
  z.object({ status: z.enum(["busy", "cached", "changed", "quota"]) }),
  z.object({ status: z.literal("claimed"), id: z.number().int().positive() }),
]);
const missingExplanation = "No current explanation is available.";

function inputFor(source: z.infer<typeof sourceSchema>) {
  return {
    committeeName: source.committee_name,
    startsAt: source.starts_at,
    note: null,
    items: source.items.map(({ name, itemTypeId }) => ({ name, itemTypeId })),
  };
}

function explanationHash(model: string, input: ReturnType<typeof inputFor>) {
  // Bump the version when the input schema or generation instructions change.
  return sha256(JSON.stringify([2, "gemini", model, input]));
}

export const explanations = new Hono<AppEnv>().get(
  "/",
  validate("param", sessionIdParamSchema),
  async (c) => {
    const { id } = c.req.valid("param");
    const db = createAdminClient(c.env);
    if (id < 0) {
      const hidden = await ensurePublicSession(c, id);
      if (hidden) return hidden;
    }
    const { data, error } = await db
      .from("session_explanations")
      .select(`${columns},input_hash`)
      .eq("session_id", id)
      .maybeSingle();
    if (error)
      return fail(c, 500, "database_error", "Could not read explanation.");
    if (!data) return fail(c, 404, "not_found", missingExplanation);
    const parsed = sessionExplanationSchema.safeParse(data);
    if (!parsed.success)
      return fail(c, 500, "database_error", "Could not read explanation.");

    if (id > 0) {
      const model = c.env.GEMINI_MODEL;
      if (
        !model ||
        parsed.data.provider !== "gemini" ||
        parsed.data.model !== model
      )
        return fail(c, 404, "not_found", missingExplanation);
      const current = await db.rpc("explanation_source", { p_session: id });
      if (current.error)
        return fail(c, 500, "database_error", "Could not read agenda.");
      const source = sourceSchema.safeParse(current.data);
      if (
        !source.success ||
        data.input_hash !==
          (await explanationHash(model, inputFor(source.data)))
      )
        return fail(c, 404, "not_found", missingExplanation);
    }
    return c.json(parsed.data);
  },
);

export const generateExplanation = new Hono<AppEnv>()
  .use(requireSecret("EXPLANATION_SECRET"))
  .post("/", validate("param", sessionIdParamSchema), async (c) => {
    const env = c.env;
    if (env.EXPLANATION_WRITE !== "true")
      return fail(
        c,
        503,
        "explanation_write_disabled",
        "Explanation writes are disabled.",
      );
    const model = env.GEMINI_MODEL;
    const limit = Number(env.EXPLANATION_DAILY_LIMIT);
    // Optional allowlist. Unset or blank means every public agenda may be
    // explained. Once populated, a malformed entry fails closed below.
    const allowlist = env.EXPLANATION_APPROVED_HASHES?.trim();
    const approvals = allowlist
      ? allowlist.split(",").map((hash) => hash.trim())
      : null;
    if (
      env.AI_PROVIDER !== "gemini" ||
      !model ||
      !/^gemini-[a-z0-9.-]+$/.test(model) ||
      !env.GEMINI_API_KEY ||
      !Number.isInteger(limit) ||
      limit < 1 ||
      limit > 100 ||
      approvals?.some((hash) => !/^[a-f0-9]{64}$/.test(hash))
    ) {
      return fail(
        c,
        503,
        "explanation_not_configured",
        "Explanation generation is not configured.",
      );
    }
    const { id } = c.req.valid("param");
    if (id < 0) return fail(c, 404, "not_found", "Session not found.");
    const db = createAdminClient(env);
    const current = await db.rpc("explanation_source", { p_session: id });
    if (current.error)
      return fail(c, 500, "database_error", "Could not read agenda.");
    const parsed = sourceSchema.safeParse(current.data);
    if (!parsed.success) return fail(c, 404, "not_found", "Session not found.");
    const input = inputFor(parsed.data);
    if (!input.items.length)
      return fail(c, 409, "agenda_unavailable", "No agenda is available.");
    const hash = await explanationHash(model, input);
    if (approvals && !approvals.includes(hash))
      return fail(
        c,
        403,
        "agenda_not_approved",
        "This agenda is not approved for generation.",
      );

    const claimGeneration = async () => {
      const attempt = await db.rpc("claim_explanation", {
        p_session: id,
        p_source: parsed.data,
        p_hash: hash,
        p_limit: limit,
      });
      const result = claimSchema.safeParse(attempt.data);
      return attempt.error || !result.success ? null : result.data;
    };
    let claim = await claimGeneration();
    // ?force=true replaces a cached explanation for the same agenda. The claim
    // RPC reports "cached" while that row exists, so remove it and claim again.
    // If generation then fails, the session has no explanation until a retry.
    if (claim?.status === "cached" && c.req.query("force") === "true") {
      const removed = await db
        .from("session_explanations")
        .delete()
        .eq("session_id", id)
        .eq("input_hash", hash);
      if (removed.error)
        return fail(c, 500, "database_error", "Could not reset explanation.");
      claim = await claimGeneration();
    }
    if (!claim)
      return fail(c, 500, "database_error", "Could not reserve generation.");
    if (claim.status === "cached") return c.json({ status: "cached" });
    if (claim.status === "quota")
      return fail(c, 429, "ai_quota", "The generation limit was reached.");
    if (claim.status !== "claimed")
      return fail(
        c,
        409,
        "agenda_unavailable",
        "The agenda changed or generation is in progress.",
      );

    try {
      const result = await getAiProvider(env).explainSession(input);
      if (result.model !== model)
        return fail(
          c,
          502,
          "ai_unavailable",
          "Could not generate an explanation.",
        );
      const saved = await db.rpc("publish_explanation", {
        p_attempt: claim.id,
        p_session: id,
        p_source: parsed.data,
        p_hash: hash,
        p_model: model,
        p_summary: result.summaryHe,
      });
      if (saved.error || typeof saved.data !== "boolean")
        return fail(c, 500, "database_error", "Could not save explanation.");
      if (!saved.data)
        return fail(
          c,
          409,
          "agenda_changed",
          "The agenda changed during generation.",
        );
      return c.json({ status: "generated" });
    } catch (error) {
      if (error instanceof GeminiError) {
        console.warn("Gemini explanation failed", {
          kind: error.kind,
          httpStatus: error.upstream?.httpStatus,
        });
        if (error.kind === "quota")
          return fail(c, 429, "ai_quota", "Gemini quota was reached.");
        if (error.kind === "timeout")
          return fail(c, 504, "ai_timeout", "Gemini did not respond in time.");
        if (error.upstream?.httpStatus === 503)
          return fail(
            c,
            503,
            "ai_unavailable",
            "Gemini is temporarily unavailable.",
          );
      }
      return fail(
        c,
        502,
        "ai_unavailable",
        "Could not generate an explanation.",
      );
    }
  });
