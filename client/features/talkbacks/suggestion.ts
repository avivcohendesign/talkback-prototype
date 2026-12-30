import { createContext, useContext, type RefObject } from "react";

/*
 * What connects the explanation (Track B's slot) to the form (Track C's slot)
 * on the page of a session: a point of the explanation can start a suggestion.
 * The provider is SuggestionProvider, in SessionDetailPage.
 */

/**
 * Whether there is a form to write in, and if not, why. The order of the checks
 * is the table in specs/10-session-suggestions.md.
 */
export type Writing =
  | { state: "cancelled" }
  | { state: "locked" }
  | { state: "closed" }
  | { state: "switched-off" }
  | { state: "signed-out" }
  | { state: "full" }
  /** `mine`: my own suggestions here are still loading, or failed to load. */
  | { state: "loading"; what: "session" | "list" | "sign-in" | "mine" }
  | { state: "open"; left: number; closesAt: Date };

export type SuggestionForm = {
  /** Moves to the form. With a point, puts an opening about it in the field. */
  start: (point: string | null) => void;
};

export type Suggestion = {
  /** The page's clock. Voting and the form close when participation does. */
  now: Date;
  writing: Writing;
  /** The form sets it while it is on the page. */
  form: RefObject<SuggestionForm | null>;
  /**
   * A tap on a point, or on "משהו אחר" (null). Publishes nothing. Someone who
   * is signed out signs in first and then finds the point in the form.
   */
  suggest: (point: string | null) => void;
};

export const SuggestionContext = createContext<Suggestion | null>(null);

export function useSuggestion(): Suggestion {
  const suggestion = useContext(SuggestionContext);
  if (!suggestion) throw new Error("Wrap this in <SuggestionProvider>.");
  return suggestion;
}

/** Can the person start a suggestion from here? Not while it's still loading. */
export const canSuggest = ({ state }: Writing) =>
  state === "open" || state === "signed-out";

export const openingFor = (point: string) => `חשוב לי שידברו על ${point}`;

/**
 * The draft after a tap on a point. The new opening replaces only `untouched`,
 * the opening of an earlier tap that nobody edited. Otherwise it goes on a new
 * line, so nothing that a person wrote is lost.
 */
export function withOpening(
  draft: string,
  opening: string,
  untouched: string | null,
): string {
  if (!draft.trim() || draft === untouched) return opening;
  return draft.endsWith("\n") ? draft + opening : `${draft}\n${opening}`;
}
