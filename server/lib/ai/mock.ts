import { fnv1a } from "@shared/text";
import type { AiProvider, PreviousRequest, SessionRequest } from "./types";

/*
 * A deterministic stand-in for a real model: the same agenda always gives the
 * same answer, and it makes NO network calls. Good enough to build and test
 * the whole flow with no keys and no cost (D-7).
 *
 * Its topic and its group are arbitrary. It doesn't read the agenda, so its
 * answers must never be saved for a real session.
 */
export class MockAiProvider implements AiProvider {
  readonly name = "mock";

  async writeSession({
    id,
    committee,
    items,
    topics,
    situations,
  }: SessionRequest) {
    const seed = parseInt(fnv1a(JSON.stringify([committee, items])), 16);
    const pick = <T>(list: T[]): T | undefined => list[seed % list.length];
    const topic = pick(topics.filter((option) => option.id !== "other"));
    const group = pick(situations);
    return {
      id,
      terms_explained: [],
      on_the_table: "הוועדה דנה בנושא לדוגמה. הטקסט נכתב בלי בינה מלאכותית.",
      impact: "הנושא לדוגמה יכול להשפיע על השעות שבהן מקבלים שירות.",
      topics: [topic?.id ?? "other"],
      points: ["נקודה ראשונה", "נקודה שנייה", "נקודה שלישית", "עלות"],
      situations: group
        ? [
            {
              id: group.id,
              quote: items[0]?.name ?? "",
              connection:
                "הנושא לדוגמה יכול לקבוע אילו שירותים הקבוצה הזאת מקבלת.",
              points: ["נקודה לקבוצה", "עוד נקודה לקבוצה", "עלות"],
            },
          ]
        : [],
    };
  }

  async writePrevious({ topics }: PreviousRequest) {
    return {
      text: "מה על השולחן?\nנושא לדוגמה. הטקסט נכתב בלי בינה מלאכותית.",
      topics: [topics.find((topic) => topic.id !== "other")?.id ?? "other"],
    };
  }
}
