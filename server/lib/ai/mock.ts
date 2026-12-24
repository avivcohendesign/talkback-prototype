import type { AiProvider, SessionExplainInput, TopicOption } from "./types";

/*
 * A deterministic stand-in for a real model: the same input always gives the
 * same output, and it makes NO network calls. Good enough to build and test
 * the whole flow with no keys and no cost (D-7).
 */

/** Hebrew word stems that hint at each curated topic (D-17). */
const KEYWORDS: Record<string, string[]> = {
  economy: [
    "תקציב",
    "כלכל",
    "מס ",
    "מסים",
    "מיסים",
    "כספים",
    "בנק",
    "יוקר המחיה",
  ],
  health: ["בריאות", "רפוא", "חולים", "תרופ"],
  education: [
    "חינוך",
    "בית ספר",
    "בתי ספר",
    "בתי הספר",
    "בית הספר",
    "תלמיד",
    "מורים",
    "גננות",
    "השכלה",
  ],
  security: ["ביטחון", "בטחון", "צבא", "צהל", "מילואים"],
  justice: ["משפט", "חוקה", "חוק יסוד", "שופט"],
  welfare: [
    "רווחה",
    "עבודה",
    "קצבה",
    "קצבאות",
    "קצבת",
    "ביטוח לאומי",
    "עובדים",
  ],
  housing: [
    "דיור",
    "בינוי",
    "דירות",
    "תכנון ובנייה",
    "תכנון ובניה",
    "שכירות",
    "משכנת",
  ],
  environment: ["סביבה", "אנרגיה", "אקלים", "זיהום", "חשמל"],
  transport: ["תחבורה", "כבישים", "רכבת", "אוטובוס", "נהיגה"],
  "local-gov": ["רשויות מקומיות", "שלטון מקומי", "פנים", "עירי"],
  "foreign-affairs": ["חוץ", "תפוצות", "עלייה", "קליטה"],
  "science-tech": ["מדע", "טכנולוג", "סייבר", "בינה מלאכותית", "חדשנות"],
  "culture-sport": ["תרבות", "ספורט", "אמנות", "מורשת"],
};

function normalize(text: string) {
  return text
    .replace(/["'״׳“”’]/gu, "")
    .replace(/[\s\p{P}]+/gu, " ")
    .trim();
}

function matchesKeyword(text: string, word: string) {
  // Allow Hebrew prefixes before the army stem, which also occurs inside קצבאות.
  if (word === "צבא") return /(?:^|\s)[משהוכלב]*צבא/u.test(text);
  return text.includes(word);
}

function describeItems(items: SessionExplainInput["items"]): string {
  if (items.length === 0) return "סדר היום של הישיבה טרם פורסם.";
  const names = items.slice(0, 3).map((item) => `"${item.name}"`);
  const more = items.length > 3 ? ` ועוד ${items.length - 3} נושאים` : "";
  return `על סדר היום: ${names.join(", ")}${more}.`;
}

export class MockAiProvider implements AiProvider {
  readonly name = "mock";

  async explainSession(input: SessionExplainInput) {
    const summaryHe = [
      `ב${input.committeeName} תתקיים ישיבה.`,
      describeItems(input.items),
      "(הסבר לדוגמה, נוצר אוטומטית ללא בינה מלאכותית.)",
    ].join(" ");
    return { summaryHe, model: "mock-1" };
  }

  async classifyTopics(input: SessionExplainInput, topics: TopicOption[]) {
    const agenda = input.items
      .map((item) => normalize(item.name))
      .filter(Boolean);
    if (!agenda.length) return [];
    const text = agenda.join("\n") + " ";
    const committee = normalize(input.committeeName);

    const matches = topics
      .filter((t) => t.id !== "other")
      .map((t) => {
        const words = KEYWORDS[t.id] ?? [];
        const hits = words.filter((word) => matchesKeyword(text, word)).length;
        const tie = Number(
          words.some((word) => matchesKeyword(committee, word)),
        );
        return { topicId: t.id, hits, tie };
      })
      .filter((m) => m.hits > 0)
      .sort(
        (a, b) =>
          b.hits - a.hits ||
          b.tie - a.tie ||
          a.topicId.localeCompare(b.topicId),
      )
      .slice(0, 3)
      .map((m) => ({
        topicId: m.topicId,
        confidence: Math.min(0.5 + 0.2 * m.hits, 0.95),
      }));

    if (matches.length > 0) return matches;
    return topics.some((t) => t.id === "other")
      ? [{ topicId: "other", confidence: 0.3 }]
      : [];
  }
}
