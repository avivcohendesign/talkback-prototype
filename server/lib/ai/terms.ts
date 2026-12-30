import { normalizeTitle, wholeWords } from "./hebrew";

/*
 * Definitions that keep the model from guessing what a term means. They are
 * sent with the agenda, and aren't shown to users
 * (specs/16-personalization.md, "Definitions of terms").
 *
 * A person approves each one: read it, fix it, and set `approved: true`. Until
 * then it isn't sent. Approving or fixing a definition makes the texts of the
 * sessions that use it be written again.
 */

export type Term = {
  term: string;
  definition: string;
  approved: boolean;
  /** Longer expressions that mean something else. */
  not?: string[];
};

// All 25 are drafts from Appendix D of the spec. Before approving "מס רכוש",
// check whether the tax on vacant land, proposed in 2026, has passed.
export const TERMS: readonly Term[] = [
  {
    term: "חוק יסוד",
    definition:
      'חוק שעוסק ביסודות המשטר או בזכויות יסוד, למשל "חוק־יסוד: הכנסת".',
    approved: false,
  },
  {
    term: "תיקוני חקיקה",
    definition: "שינויים בחוקים קיימים. הצעה אחת יכולה לשנות כמה חוקים.",
    approved: false,
  },
  {
    term: "הוראת שעה",
    definition:
      "כלל שנקבע מראש לתקופה מוגבלת, ולא באופן קבוע. לפעמים מאריכים אותו.",
    approved: false,
  },
  {
    term: "תקנות",
    definition:
      "כללים מפורטים שקובע בדרך כלל שר, מכוח חוק. חלקן דורשות אישור של ועדה בכנסת.",
    approved: false,
  },
  {
    term: "צו",
    definition:
      "החלטה מחייבת של שר או רשות, מכוח חוק. למשל, צו שדוחה מועד שנקבע בחוק.",
    approved: false,
  },
  {
    term: "פקודה",
    definition:
      "חוק שמקורו בתקופת המנדט הבריטי או בראשית המדינה, ועדיין בתוקף.",
    approved: false,
  },
  {
    term: "דיון מהיר",
    definition:
      "דיון בוועדה שחבר או חברת כנסת מציעים. אם נשיאות הכנסת מאשרת, הוועדה דנה בנושא בתוך זמן קצר.",
    approved: false,
  },
  {
    term: "ועדה משותפת",
    definition: "ועדה שחבריה באים מכמה ועדות, כדי לדון בנושא שנוגע לכולן.",
    approved: false,
  },
  {
    term: "תקנון הכנסת",
    definition: "הכללים שלפיהם הכנסת עובדת, למשל איך בוחרים יושבי ראש לוועדות.",
    approved: false,
  },
  {
    term: "פיקוח",
    definition:
      "בדיקה שגופים פועלים לפי הכללים. גם ועדות הכנסת מפקחות על עבודת הממשלה.",
    approved: false,
  },
  {
    term: "מבקר המדינה",
    definition:
      "מוסד עצמאי שבודק את הממשלה וגופים ציבוריים ומפרסם דוחות. הוא גם נציב תלונות הציבור.",
    approved: false,
  },
  {
    term: "שינויים בתקציב",
    definition: "העברת כסף בין סעיפים בתקציב המדינה במהלך השנה.",
    approved: false,
  },
  {
    term: "התוכנית הכלכלית",
    definition:
      'חוק שמוגש לצד תקציב המדינה ומשנה חוקים רבים יחד. מוכר גם כ"חוק ההסדרים".',
    approved: false,
  },
  {
    term: "מס חברות",
    definition:
      "מס שחברות משלמות על הרווחים שלהן. הוא נפרד ממס ההכנסה שאנשים משלמים על המשכורת.",
    approved: false,
  },
  {
    term: "מס רכוש",
    definition:
      "מס על החזקה בקרקע או בנכסים. השם מופיע גם בחוק שמסדיר פיצוי על נזקי מלחמה.",
    approved: false,
  },
  {
    term: "קרן פיצויים",
    definition:
      "קרן של המדינה שמשלמת על נזק לרכוש ממלחמה או מפעולות איבה, ולפעמים גם על נזק עקיף לעסקים.",
    approved: false,
  },
  {
    term: "ארנונה",
    definition:
      "תשלום לעירייה או למועצה ממי שמחזיק בנכס, לפי גודלו, סוגו ומיקומו.",
    approved: false,
  },
  {
    term: "אגרה",
    definition: "תשלום לרשות ציבורית על פעולה מסוימת, כמו הוצאת רישיון.",
    approved: false,
  },
  {
    term: "מצב חירום",
    definition:
      "הכרזה לתקופה מוגבלת, שמאפשרת לממשלה להתקין תקנות מיוחדות. אפשר לחדש אותה.",
    approved: false,
    not: ["מצב חירום כליאתי"],
  },
  {
    term: "מצב מיוחד בעורף",
    definition:
      "הכרזה על אזור שבו יש סכנת התקפה על אזרחים. היא נותנת לצבא ולרשויות סמכויות מיוחדות.",
    approved: false,
  },
  {
    term: "תאגיד",
    definition: "גוף עם מעמד משפטי משלו, נפרד מהאנשים שמנהלים אותו.",
    approved: false,
  },
  {
    term: "חברה ממשלתית",
    definition: "חברה שרובה בשליטת המדינה, כמו רכבת ישראל.",
    approved: false,
  },
  {
    term: "הפרטה",
    definition:
      "העברה של חברה או שירות מהמדינה לידיים פרטיות, באופן מלא או חלקי.",
    approved: false,
  },
  {
    term: "אסדרה",
    definition:
      "הכללים שהמדינה קובעת לתחום מסוים והדרך לאכוף אותם. נקראת גם רגולציה.",
    approved: false,
  },
  {
    term: "עובדים זרים",
    definition:
      "אנשים שאינם אזרחים או תושבים ועובדים בישראל, בדרך כלל באשרה ובהיתר.",
    approved: false,
  },
];

const expression = (text: string) => wholeWords([normalizeTitle(text)]);

/** The approved definitions of the terms in this agenda, by term. */
export function termsIn(
  titles: string[],
  terms: readonly Term[] = TERMS,
): Record<string, string> {
  // One line per title, so that a term is never found across two of them.
  let text = titles.map(normalizeTitle).join("\n");
  const found = new Set<Term>();
  const longestFirst = terms
    .filter((term) => term.approved)
    .sort((a, b) => b.term.length - a.term.length);
  for (const term of longestFirst) {
    const searched = (term.not ?? []).reduce(
      (rest, other) => rest.replace(expression(other), "\n"),
      text,
    );
    if (!expression(term.term).test(searched)) continue;
    found.add(term);
    // A shorter term inside this one doesn't count.
    text = text.replace(expression(term.term), "\n");
  }
  // In the order of the list, so the same agenda always gives the same request.
  return Object.fromEntries(
    terms
      .filter((term) => found.has(term))
      .map(({ term, definition }) => [term, definition]),
  );
}

/**
 * Of the terms that the model says it explained, the ones that nobody has
 * approved a definition for, so that a person can check them.
 */
export function newTermsIn(
  explained: string[],
  sentence: string,
  terms: readonly Term[] = TERMS,
): { term: string; sentence: string }[] {
  const approved = terms.filter((term) => term.approved);
  return [...new Set(explained)]
    .filter(
      (one) =>
        !approved.some(
          ({ term }) =>
            normalizeTitle(one).replace(expression(term), "") === "",
        ),
    )
    .map((term) => ({ term, sentence }));
}
