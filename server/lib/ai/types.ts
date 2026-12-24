/*
 * The AI provider interface (D-7). Track B owns this folder.
 *
 * Route code depends only on this interface, never on a vendor SDK, so
 * switching from the Mock to a real model (Gemini, later) is an env var
 * (AI_PROVIDER), not a rewrite.
 */

/** What we tell the model about one session. */
export type SessionExplainInput = {
  committeeName: string;
  /** ISO timestamp. */
  startsAt: string;
  items: { name: string; itemTypeId: number }[];
  note: string | null;
};

export type TopicOption = { id: string; nameHe: string };

export interface AiProvider {
  /** The name stored in session_explanations.provider, e.g. "mock". */
  readonly name: string;

  /** A plain-language Hebrew summary of the session. */
  explainSession(
    input: SessionExplainInput,
  ): Promise<{ summaryHe: string; model: string | null }>;

  /**
   * Picks topics for the session. MUST return only ids from `topics` (the
   * DB's FK enforces it anyway). `other` only when nothing else fits.
   */
  classifyTopics(
    input: SessionExplainInput,
    topics: TopicOption[],
  ): Promise<{ topicId: string; confidence: number }[]>;
}
