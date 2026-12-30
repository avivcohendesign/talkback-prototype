/*
 * The AI provider interface (D-7). Track B owns this folder.
 *
 * Route code depends only on this interface, never on a vendor SDK, so
 * switching between the Mock and a real model is an env var (AI_PROVIDER), not
 * a rewrite.
 */

/**
 * What we tell the model about one session (specs/16-personalization.md, "The
 * request"). Built by sessionRequest() in prompts.ts. Nothing about users.
 */
export type SessionRequest = {
  id: number;
  committee: string;
  /** The agenda items that weren't removed, in order. */
  items: { name: string; type: string }[];
  /** Approved definitions of terms that appear in this agenda. */
  terms: Record<string, string>;
  topics: { id: string; name: string; examples: string }[];
  situations: { id: string; name: string }[];
};

/** What the previous prompt was given: the kinds of the items as numbers. */
export type PreviousRequest = {
  committeeName: string;
  items: { name: string; itemTypeId: number }[];
  topics: { id: string; nameHe: string }[];
};

export interface AiProvider {
  /** The name stored in session_explanations.provider, e.g. "mock". */
  readonly name: string;

  /**
   * Writes the text, the topics and the groups of one session, in one request.
   * Returns the model's answer as it came. Nothing in it may be used before
   * checkAnswer() in checks.ts.
   */
  writeSession(request: SessionRequest): Promise<unknown>;

  /**
   * The same with the previous prompt (previousPrompt.ts): one plain text, and
   * up to three topic IDs from the list, the surest first. Already checked.
   */
  writePrevious(
    request: PreviousRequest,
  ): Promise<{ text: string; topics: string[] }>;
}
