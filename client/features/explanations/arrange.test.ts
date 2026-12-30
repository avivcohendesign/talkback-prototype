import type { ExplanationContent } from "@shared/schemas/explanations";
import { describe, expect, it } from "vitest";
import { arrange, shuffled, withFullStop } from "./arrange";

/** "From a title" in Appendix C of specs/16-personalization.md. */
const content: ExplanationContent = {
  on_the_table:
    "הוועדה דנה בהתאמת התחבורה הציבורית לסטודנטים באוניברסיטאות ובמכללות.",
  impact: "תדירות הקווים יכולה להשפיע על זמן ההמתנה בתחנה.",
  topics: ["transport", "education"],
  points: [
    "תדירות הקווים",
    "מסלולי הקווים",
    "שעות הפעילות",
    "מחיר הנסיעה",
    "עלות השינויים",
  ],
  facts: [],
  situations: [
    {
      id: "student",
      quote: "התאמת התחבורה הציבורית לסטודנטים",
      connection: "בנסיעה לקמפוס, בחזרה משיעורים בערב ובדרך הביתה בסופי שבוע.",
      points: [
        "קווים לקמפוס",
        "נסיעות בשעות הערב",
        "מחיר הנסיעה",
        "זמן ההמתנה",
      ],
      proposed: null,
    },
    {
      id: "transit-rider",
      quote: "התאמת התחבורה הציבורית",
      connection:
        "בקווים, בתחנות ובלוחות הזמנים באזורים של אוניברסיטאות ומכללות.",
      points: [
        "תדירות הקווים",
        "מסלולי הקווים",
        "צפיפות בנסיעה",
        "עלות השינויים",
      ],
      proposed: null,
    },
  ],
};

describe("arrange", () => {
  const cards = (chosen: string[], changes: Partial<ExplanationContent> = {}) =>
    arrange({ ...content, ...changes }, chosen).personal.map(
      ({ situation, points }) => [situation.id, points],
    );
  const [student, rider] = content.situations;

  it("1: has only the general points for a person without a group here", () => {
    for (const chosen of [[], ["farmer"], ["astronaut"]])
      expect(arrange(content, chosen)).toEqual({
        personal: [],
        general: content.points,
      });
  });

  it("1: has a card for the person's own group, and not for others", () => {
    const { personal, general } = arrange(content, ["student", "farmer"]);
    expect(personal).toEqual([
      {
        situation: expect.objectContaining({ id: "student" }),
        connection: student!.connection,
        points: student!.points,
      },
    ]);
    // "מחיר הנסיעה" is in the card already.
    expect(general).toEqual([
      "תדירות הקווים",
      "מסלולי הקווים",
      "שעות הפעילות",
      "עלות השינויים",
    ]);
  });

  it("10: has a card for each of their groups, and every point once", () => {
    const { general } = arrange(content, ["student", "transit-rider"]);
    expect(cards(["student", "transit-rider"])).toEqual([
      ["transit-rider", rider!.points],
      ["student", student!.points],
    ]);
    expect(general).toEqual(["שעות הפעילות"]);
  });

  it("puts a sensitive group after the regular ones", () => {
    const situations = [{ ...rider!, id: "patient" }, student!];
    expect(
      cards(["patient", "student"], { situations }).map(([id]) => id),
    ).toEqual(["student", "patient"]);
  });

  it("gives the general points to a group without its own", () => {
    const situations = [{ ...student!, points: [] }];
    expect(cards(["student"], { situations })).toEqual([
      ["student", content.points],
    ]);
    expect(arrange({ ...content, situations }, ["student"]).general).toEqual(
      [],
    );
  });

  it("sees the same point behind other spaces, hyphens and quotation marks", () => {
    const points = ["תשלומי מע״מ", "שעות אחר-הצהריים", "מחיר"];
    const situations = [
      { ...student!, points: ['תשלומי מע"מ', "שעות אחר הצהריים"] },
    ];
    expect(
      arrange({ ...content, points, situations }, ["student"]).general,
    ).toEqual(["מחיר"]);
  });
});

describe("shuffled", () => {
  it("keeps one order for a visit, whatever the order it gets", () => {
    const once = shuffled(content.points, 0.25);
    expect(shuffled([...content.points].reverse(), 0.25)).toEqual(once);
    expect([...once].sort()).toEqual([...content.points].sort());
  });

  it("gives every point the same chance to come first", () => {
    const first = new Map<string, number>();
    for (let visit = 0; visit < 5000; visit++) {
      const [point] = shuffled(content.points, visit / 5000);
      first.set(point!, (first.get(point!) ?? 0) + 1);
    }
    expect(first.size).toBe(content.points.length);
    for (const times of first.values()) {
      expect(times).toBeGreaterThan(850);
      expect(times).toBeLessThan(1150);
    }
  });
});

it("adds only a full stop that is missing", () => {
  expect(withFullStop("בחתימה על העסקה (פינוי ובינוי)")).toBe(
    "בחתימה על העסקה (פינוי ובינוי).",
  );
  for (const text of ["בנסיעה לקמפוס.", "מה קורה כשמסרבים?", "כמו שנאמר."])
    expect(withFullStop(text)).toBe(text);
});
