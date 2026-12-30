import { z } from "zod";
import { timestamp } from "./common";
import { topicIdSchema } from "./topics";

/*
 * The plain-language explanation of a session (Track B).
 * GET /api/sessions/:id/explanation
 *
 * See specs/16-personalization.md. The checks that decide what may be saved
 * are in server/lib/ai/checks.ts.
 */

/** Something that is proposed, with the words of the official text behind it. */
const factSchema = z.object({ says: z.string(), quote: z.string() });

/** The model's answer after the checks (session_explanations.content). */
export const explanationContentSchema = z.object({
  /**
   * Set when the previous prompt wrote the text (EXPLANATION_PROMPT). It is all
   * in `summary_he` then, and here only the topics aren't empty.
   */
  prompt: z.literal("previous").optional(),
  /** "מה על השולחן?". "" when the title doesn't say what the session is about. */
  on_the_table: z.string(),
  /** "איך זה יכול להשפיע?". "" when nothing can be said without a guess. */
  impact: z.string(),
  topics: z.array(topicIdSchema),
  /** Empty for a tour. */
  points: z.array(z.string()),
  /** Empty for a text from a title. */
  facts: z.array(factSchema).default([]),
  /** The groups that the session concerns. IDs are in shared/situations.ts. */
  situations: z.array(
    z.object({
      id: z.string(),
      quote: z.string(),
      connection: z.string(),
      points: z.array(z.string()),
      proposed: factSchema.nullable().default(null),
    }),
  ),
});

/** Texts that the team wrote (server/lib/ai/fixed.ts). */
export const fixedIdSchema = z.enum(["chair-election", "budget-transfer"]);

/** The official text that an explanation was made from. */
export const explanationDocumentSchema = z.object({
  id: z.number().int(),
  kind: z.string(),
  url: z.url(),
  date: timestamp,
});

export const sessionExplanationSchema = z.object({
  session_id: z.number().int(),
  /**
   * The same text as plain lines, for tabs that were opened before `content`.
   * Also the whole text when it is fixed, or when the title is unclear.
   */
  summary_he: z.string(),
  /** "gemini", "mock", or "fixed" for our fixed texts. */
  provider: z.string(),
  model: z.string().nullable(),
  /** Never null, because tabs from before the release expect a time. */
  generated_at: timestamp,
  /** Null only for a fixed text. */
  content: explanationContentSchema.nullable(),
  fixed_id: fixedIdSchema.nullable(),
  /** Null when the text was made from the title. */
  document: explanationDocumentSchema.nullable(),
});

/** POST /api/internal/sessions/:id/explanation/hide */
export const hideExplanationSchema = z.object({
  reason: z.string().trim().min(1).max(500),
});

export type ExplanationContent = z.infer<typeof explanationContentSchema>;
export type FixedId = z.infer<typeof fixedIdSchema>;
export type SessionExplanation = z.infer<typeof sessionExplanationSchema>;
