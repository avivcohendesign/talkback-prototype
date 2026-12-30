import {
  hideExplanationSchema,
  sessionExplanationSchema,
  type ExplanationContent,
  type FixedId,
  type SessionExplanation,
} from "@shared/schemas/explanations";
import { sessionIdParamSchema } from "@shared/schemas/sessions";
import { Hono } from "hono";
import { z } from "zod";
import type { AppEnv } from "../env";
import { getAiProvider } from "../lib/ai";
import { checkAnswer } from "../lib/ai/checks";
import {
  FIXED_TEXTS_DATE,
  fixedIdFor,
  fixedText,
  UNCLEAR_TITLE_TEXT,
} from "../lib/ai/fixed";
import { GeminiError } from "../lib/ai/gemini";
import { sessionRequest } from "../lib/ai/prompts";
import { newTermsIn, termsIn } from "../lib/ai/terms";
import { fail, validate } from "../lib/errors";
import { sha256 } from "../lib/hash";
import { createAdminClient } from "../lib/supabase";
import { ensurePublicSession } from "../lib/visibility";
import { requireSecret } from "../middleware/secret";
import { readTopics } from "./topics";

/*
 * The explanation of a session (specs/16-personalization.md).
 *
 * Two questions, with two different answers:
 *   - May people see this text? Yes, as long as the agenda is the one that it
 *     was written for, and nobody hid it.
 *   - Should it be written again? Yes, when its hash is old.
 * So a text stays on the page until the new one is ready.
 */

/**
 * Raise it with every change to a prompt, to the topics or to the situations
 * (shared/situations.ts). Every upcoming text is then written again.
 */
export const EXPLANATION_VERSION = 8;

/** The values of EXPLANATION_PROMPT. A change writes the texts again. */
const promptNameSchema = z.enum(["personal", "previous"]);
type PromptName = z.infer<typeof promptNameSchema>;

/** What a text is about. `source` in session_explanations has this shape. */
const agendaSchema = z.object({
  committee_name: z.string(),
  items: z.array(z.object({ name: z.string(), itemTypeId: z.number() })),
});
type Agenda = z.infer<typeof agendaSchema>;
/** explanation_source() also gives the start time, for claim_explanation(). */
const sourceSchema = agendaSchema.extend({ starts_at: z.iso.datetime() });

const claimSchema = z.union([
  z.object({
    status: z.enum(["attempts", "busy", "cached", "changed", "quota"]),
  }),
  z.object({ status: z.literal("claimed"), id: z.number().int().positive() }),
]);
const missingExplanation = "No current explanation is available.";

const titlesOf = (agenda: Agenda) => agenda.items.map((item) => item.name);

/** `saved` comes from the database, where JSON doesn't keep its key order. */
function isSameAgenda(saved: unknown, agenda: Agenda) {
  const parsed = agendaSchema.safeParse(saved);
  return (
    parsed.success &&
    JSON.stringify(parsed.data) === JSON.stringify(agendaSchema.parse(agenda))
  );
}

/** Not the start time: a session that only moved keeps its text. */
function explanationHash(
  model: string,
  prompt: PromptName,
  { committee_name, items }: Agenda,
  terms: Record<string, string>,
) {
  return sha256(
    JSON.stringify([
      EXPLANATION_VERSION,
      "gemini",
      model,
      prompt,
      {
        committee: committee_name,
        items: items.map(({ name, itemTypeId }) => ({ name, itemTypeId })),
        terms,
        // The ID and the date of an official text, in part 3 of the spec.
        document: null,
      },
    ]),
  );
}

/** The same text as plain lines, for tabs that were opened before `content`. */
function plainText({ on_the_table, impact, points }: ExplanationContent) {
  if (!on_the_table) return UNCLEAR_TITLE_TEXT;
  const lines = [on_the_table];
  if (impact) lines.push("", "איך זה יכול להשפיע?", impact);
  if (points.length)
    lines.push("", "נקודות לחשיבה:", ...points.map((point) => `• ${point}`));
  return lines.join("\n");
}

/** A text of the previous prompt is only plain text, with topics. */
const previousContent = (topics: string[]): ExplanationContent => ({
  prompt: "previous",
  on_the_table: "",
  impact: "",
  topics,
  points: [],
  facts: [],
  situations: [],
});

function fixedExplanation(id: number, fixedId: FixedId): SessionExplanation {
  return {
    session_id: id,
    summary_he: fixedText(fixedId),
    provider: "fixed",
    model: null,
    generated_at: FIXED_TEXTS_DATE,
    content: null,
    fixed_id: fixedId,
    document: null,
  };
}

export const explanations = new Hono<AppEnv>().get(
  "/",
  validate("param", sessionIdParamSchema),
  async (c) => {
    const { id } = c.req.valid("param");
    const isDemo = id < 0;
    if (isDemo) {
      const hidden = await ensurePublicSession(c, id);
      if (hidden) return hidden;
    }
    const db = createAdminClient(c.env);
    const [current, saved] = await Promise.all([
      db.rpc("explanation_source", { p_session: id }),
      db
        .from("session_explanations")
        .select(
          "session_id,summary_he,provider,model,generated_at,content,source,document,hidden_at",
        )
        .eq("session_id", id)
        .maybeSingle(),
    ]);
    if (current.error)
      return fail(c, 500, "database_error", "Could not read agenda.");
    if (saved.error)
      return fail(c, 500, "database_error", "Could not read explanation.");

    const agenda = agendaSchema.safeParse(current.data).data;
    const fixedId = agenda && fixedIdFor(titlesOf(agenda));
    if (fixedId) return c.json(fixedExplanation(id, fixedId));

    const text = saved.data;
    // A demo session has no agenda to compare with, so only its text counts.
    const isCurrent =
      isDemo || (agenda !== undefined && isSameAgenda(text?.source, agenda));
    if (!text?.content || text.hidden_at || !isCurrent)
      return fail(c, 404, "not_found", missingExplanation);
    const parsed = sessionExplanationSchema.safeParse({
      ...text,
      fixed_id: null,
    });
    if (!parsed.success)
      return fail(c, 500, "database_error", "Could not read explanation.");
    return c.json(parsed.data);
  },
);

export const generateExplanation = new Hono<AppEnv>()
  .use(requireSecret("EXPLANATION_SECRET"))

  // Writes the text of one session. `?force=true` writes it again also when it
  // is up to date or hidden. The old text stays until the new one is saved.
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
    const prompt = promptNameSchema.safeParse(
      env.EXPLANATION_PROMPT?.trim() || "personal",
    ).data;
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
      !prompt ||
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
    const force = c.req.query("force") === "true";
    const db = createAdminClient(env);
    const [current, saved] = await Promise.all([
      db.rpc("explanation_source", { p_session: id }),
      db
        .from("session_explanations")
        .select("input_hash,content,source,document,hidden_at")
        .eq("session_id", id)
        .maybeSingle(),
    ]);
    if (current.error)
      return fail(c, 500, "database_error", "Could not read agenda.");
    if (saved.error)
      return fail(c, 500, "database_error", "Could not read explanation.");
    const source = sourceSchema.safeParse(current.data);
    if (!source.success) return fail(c, 404, "not_found", "Session not found.");
    const agenda = source.data;
    const titles = titlesOf(agenda);
    if (!titles.length)
      return fail(c, 409, "agenda_unavailable", "No agenda is available.");
    if (fixedIdFor(titles)) return c.json({ status: "fixed" });

    const terms = prompt === "previous" ? {} : termsIn(titles);
    const hash = await explanationHash(model, prompt, agenda, terms);
    const text = saved.data;
    if (
      !force &&
      text?.content &&
      isSameAgenda(text.source, agenda) &&
      // Nobody asked to replace a text that was hidden by hand, or one that was
      // made from an official text, which says more than the title.
      (text.hidden_at || text.document || text.input_hash === hash)
    )
      return c.json({ status: "cached" });
    if (approvals && !approvals.includes(hash))
      return fail(
        c,
        403,
        "agenda_not_approved",
        "This agenda is not approved for generation.",
      );

    // Before the claim, because a claim counts and holds the session.
    const topics = await readTopics(db);
    if (!topics)
      return fail(c, 500, "database_error", "Could not load topics.");
    const claimed = await db.rpc("claim_explanation", {
      p_session: id,
      p_source: agenda,
      p_hash: hash,
      p_limit: limit,
      p_force: force,
    });
    const claim = claimSchema.safeParse(claimed.data).data;
    if (claimed.error || !claim)
      return fail(c, 500, "database_error", "Could not reserve generation.");
    if (claim.status === "cached") return c.json({ status: "cached" });
    if (claim.status === "quota")
      return fail(c, 429, "ai_quota", "The generation limit was reached.");
    if (claim.status === "attempts")
      return fail(
        c,
        409,
        "too_many_attempts",
        "This agenda had too many unusable answers today.",
      );
    if (claim.status !== "claimed")
      return fail(
        c,
        409,
        "agenda_unavailable",
        "The agenda changed or generation is in progress.",
      );

    try {
      const ai = getAiProvider(env);
      let written: { summary: string; content: ExplanationContent };
      let newTerms: ReturnType<typeof newTermsIn> = [];
      if (prompt === "previous") {
        const answer = await ai.writePrevious({
          committeeName: agenda.committee_name,
          items: agenda.items,
          topics: topics.map(({ id, name_he }) => ({ id, nameHe: name_he })),
        });
        written = {
          summary: answer.text,
          content: previousContent(answer.topics),
        };
      } else {
        const checked = checkAnswer(
          await ai.writeSession(sessionRequest(id, agenda, terms, topics)),
          {
            committee: agenda.committee_name,
            titles,
            topicIds: topics.map((topic) => topic.id),
          },
        );
        if ("problem" in checked) {
          console.warn("Explanation answer was not usable", {
            session: id,
            problem: checked.problem,
          });
          throw new GeminiError("invalid_output");
        }
        const { content } = checked;
        written = { summary: plainText(content), content };
        newTerms = newTermsIn(checked.terms, content.on_the_table);
      }
      const published = await db.rpc("publish_session_explanation", {
        p_attempt: claim.id,
        p_session: id,
        p_source: agenda,
        p_hash: hash,
        p_model: model,
        p_summary: written.summary,
        p_content: written.content,
        p_document: null,
      });
      if (published.error || typeof published.data !== "boolean")
        return fail(c, 500, "database_error", "Could not save explanation.");
      if (!published.data)
        return fail(
          c,
          409,
          "agenda_changed",
          "The agenda changed during generation.",
        );
      return c.json({ status: "generated", new_terms: newTerms });
    } catch (error) {
      if (error instanceof GeminiError) {
        console.warn("Gemini explanation failed", {
          kind: error.kind,
          httpStatus: error.upstream?.httpStatus,
          // Already redacted. It says, for example, that the schema is refused.
          message: error.upstream?.message,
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
        if (error.kind === "invalid_output") {
          // claim_explanation() stops after three of these in a day.
          const marked = await db
            .from("explanation_attempts")
            .update({ invalid_output: true })
            .eq("id", claim.id);
          if (marked.error)
            console.warn("Could not mark an unusable answer", { session: id });
        }
      }
      return fail(
        c,
        502,
        "ai_unavailable",
        "Could not generate an explanation.",
      );
    }
  })

  // Takes a wrong text off the page. It works also when writing is turned off.
  .post(
    "/hide",
    validate("param", sessionIdParamSchema),
    validate("json", hideExplanationSchema),
    async (c) => {
      const { data, error } = await createAdminClient(c.env).rpc(
        "hide_session_explanation",
        {
          p_session: c.req.valid("param").id,
          p_reason: c.req.valid("json").reason,
        },
      );
      if (error || typeof data !== "boolean")
        return fail(c, 500, "database_error", "Could not hide explanation.");
      if (!data) return fail(c, 404, "not_found", missingExplanation);
      return c.json({ status: "hidden" });
    },
  );
