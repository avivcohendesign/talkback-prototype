import type { FixedId } from "@shared/schemas/explanations";
import { normalizeTitle } from "./hebrew";

/*
 * Texts that the team wrote, for sessions where the model has nothing to add
 * (specs/16-personalization.md, "Which path a session takes").
 */

/** The day these texts were written. Change it together with a text. */
export const FIXED_TEXTS_DATE = "2026-12-28T00:00:00Z";

const FIXED: Record<FixedId, { title: RegExp; text: string }> = {
  "chair-election": {
    // The Speaker of the Knesset is not the chair of a committee.
    title:
      /^(?:הצעת )?בחירת (?:יושב ראש|יושבת ראש|יו"ר)(?![\p{L}\p{N}])(?! הכנסת(?![\p{L}\p{N}]))/u,
    text: "הישיבה עוסקת בבחירת יושב או יושבת ראש לוועדה. יושבי ראש קובעים את סדר היום של הוועדה ומנהלים את הישיבות.",
  },
  "budget-transfer": {
    title: /^שינויים בתקציב (?:לשנת|שנת) \d{4}(?!\d)/,
    text: "הוועדה תדון בבקשות להעביר כסף בין סעיפים בתקציב המדינה. סדר היום לא מפרט אילו סעיפים.",
  },
};

/** The fixed text for this agenda. Null unless every item is of its kind. */
export function fixedIdFor(titles: string[]): FixedId | null {
  if (!titles.length) return null;
  const normalized = titles.map(normalizeTitle);
  const ids = Object.keys(FIXED) as FixedId[];
  return (
    ids.find((id) =>
      normalized.every((title) => FIXED[id].title.test(title)),
    ) ?? null
  );
}

export function fixedText(id: FixedId): string {
  return FIXED[id].text;
}

/** When the title doesn't say what the session is about. */
export const UNCLEAR_TITLE_TEXT =
  "סדר היום מציין נושא כללי בלבד ולא מפרט על מה ידונו. אם יתפרסמו פרטים, הם יופיעו בעמוד הישיבה באתר הכנסת.";
