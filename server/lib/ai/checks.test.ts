import { SITUATIONS } from "@shared/situations";
import { describe, expect, it } from "vitest";
import { checkAnswer, type AnswerSource } from "./checks";

const topicIds = ["transport", "education", "economy", "other"];
const source: AnswerSource = {
  committee: "ועדת המשנה לתחבורה ציבורית",
  titles: ["התאמת התחבורה הציבורית לסטודנטים במוסדות להשכלה גבוהה"],
  topicIds,
};
// Appendix C of the spec.
const answer = {
  id: 2016273,
  terms_explained: ["מוסדות להשכלה גבוהה"],
  on_the_table:
    "הוועדה דנה בהתאמת התחבורה הציבורית לסטודנטים באוניברסיטאות ובמכללות. משרד התחבורה מתכנן את הקווים, וחברות האוטובוסים מפעילות אותם. שעות הפעילות קובעות אם אפשר לחזור הביתה אחרי שיעור ערב.",
  impact:
    "תדירות הקווים יכולה להשפיע על זמן ההמתנה בתחנה, ועל השעה שבה אפשר לחזור הביתה.",
  topics: ["transport", "education"],
  points: [
    "תדירות הקווים",
    "מסלולי הקווים",
    "שעות הפעילות",
    "מחיר הנסיעה",
    "עלות השינויים",
  ],
  situations: [
    {
      id: "student",
      quote: "התאמת התחבורה הציבורית לסטודנטים",
      connection:
        "שעות הפעילות של הקווים לקמפוס יכולות לקבוע אם סטודנטים חוזרים באוטובוס משיעור שנגמר בערב, או צריכים רכב.",
      points: [
        "קווים לקמפוס",
        "נסיעות בשעות הערב",
        "מחיר הנסיעה",
        "זמן ההמתנה",
      ],
    },
    {
      id: "transit-rider",
      quote: "התאמת התחבורה הציבורית",
      connection:
        "שינוי במסלולים ליד אוניברסיטאות ומכללות יכול להשפיע על הזמן שמחכים בתחנות של אותו אזור.",
      points: [
        "תדירות הקווים",
        "מסלולי הקווים",
        "צפיפות בנסיעה",
        "עלות השינויים",
      ],
    },
  ],
};
type Answer = typeof answer;
const [student, rider] = answer.situations;

const check = (change: object = {}, from: Partial<AnswerSource> = {}) =>
  checkAnswer({ ...answer, ...change }, { ...source, ...from });
function saved(change: object = {}, from: Partial<AnswerSource> = {}) {
  const result = check(change, from);
  if ("problem" in result) throw new Error(`Not saved: ${result.problem}`);
  return result.content;
}
const group = (change: Partial<Answer["situations"][number]>) => ({
  situations: [{ ...student, ...change }, rider],
});
const keptGroups = (change: object, from: Partial<AnswerSource> = {}) =>
  saved(change, from).situations.map(({ id }) => id);

describe("a whole answer", () => {
  it("changes nothing in a good answer, and leaves out the returned id", () => {
    expect(check()).toEqual({
      content: {
        on_the_table: answer.on_the_table,
        impact: answer.impact,
        topics: answer.topics,
        points: answer.points,
        facts: [],
        situations: answer.situations.map((entry) => ({
          ...entry,
          proposed: null,
        })),
      },
      terms: answer.terms_explained,
    });
  });

  it.each([
    null,
    "טקסט",
    [],
    {},
    { ...answer, on_the_table: null },
    { ...answer, topics: "transport" },
  ])("doesn't accept something of another shape: %j", (value) => {
    expect(checkAnswer(value, source)).toEqual({ problem: "shape" });
  });

  it("saves an answer about an unclear title, without groups", () => {
    const unclear = {
      on_the_table: " ",
      points: [],
      topics: ["other"],
      situations: answer.situations,
    };
    expect(check(unclear)).toEqual({
      content: {
        on_the_table: "",
        impact: "",
        topics: ["other"],
        points: [],
        facts: [],
        situations: [],
      },
      terms: [],
    });
    // The topics are still checked, and points need a sentence.
    expect(check({ ...unclear, topics: [] })).toEqual({ problem: "topics" });
    expect(check({ ...unclear, points: answer.points })).toEqual({
      problem: "on_the_table",
    });
  });
});

describe("on_the_table", () => {
  it("rejects a number that isn't in the agenda", () => {
    const minimumTax = {
      titles: ['הצעת חוק מס חברות מזערי, התשפ"ז-2026'],
      committee: "ועדת הכספים",
    };
    const sentence = "מס מזערי של 15% לחברות גדולות (מס חברות מזערי).";
    expect(check({ on_the_table: sentence }, minimumTax)).toEqual({
      problem: "on_the_table",
    });
    const kept = saved({ on_the_table: "המס לשנת 2026" }, minimumTax);
    expect(kept.on_the_table).toBe("המס לשנת 2026");
  });

  it("compares numbers without the commas inside them", () => {
    const from = { titles: ["מענק של 1,500 שקלים לפי סעיפים 5,7"] };
    expect(saved({ on_the_table: "מענק של 1500 שקלים" }, from)).toBeTruthy();
    expect(saved({ on_the_table: "סעיף 7" }, from)).toBeTruthy();
    expect(check({ on_the_table: "מענק של 500 שקלים" }, from)).toEqual({
      problem: "on_the_table",
    });
    // A number in the committee's name is in the source too.
    expect(
      saved({ on_the_table: "דיון ב־7" }, { committee: "ועדת 7" }),
    ).toBeTruthy();
  });

  it("needs Hebrew and at most 90 words", () => {
    const words = (count: number) => Array(count).fill("מילה").join(" ");
    expect(saved({ on_the_table: `${words(45)} - ${words(45)}` })).toBeTruthy();
    for (const on_the_table of ["Only English.", words(91)])
      expect(check({ on_the_table })).toEqual({ problem: "on_the_table" });
  });

  it.each([
    "המהלך ישפר את השירות",
    "כדי להקל על הנוסעים",
    "שיפור שיחזק את הפריפריה",
    "הנושא שמבקרים העלו",
    "המתנגדים להצעה",
    "ולהפסיד כסף",
    "סוף  סוף יש דיון",
    "רגע היסטורי!",
  ])("rejects a blocked word: %s", (on_the_table) => {
    expect(check({ on_the_table })).toEqual({ problem: "on_the_table" });
  });

  it("allows a blocked word inside another word, or from the agenda", () => {
    expect(saved({ on_the_table: "היסטוריה של ביקורים" })).toBeTruthy();
    const from = { titles: ["שימור מבנים היסטוריים"] };
    expect(saved({ on_the_table: "טיפול בהיסטוריים" }, from)).toBeTruthy();
    expect(check({ on_the_table: "רגע היסטורי" }, from)).toEqual({
      problem: "on_the_table",
    });
  });
});

describe("impact", () => {
  it("drops a line that is long, loaded, not Hebrew or has a new number", () => {
    for (const impact of [
      Array(46).fill("מילה").join(" "),
      "בתור שיקל על כולם",
      "At the station",
      "ב־50 קווים",
      null,
      undefined,
    ]) {
      const kept = saved({ impact });
      expect(kept.impact, String(impact)).toBe("");
      expect(kept.on_the_table).toBe(answer.on_the_table);
    }
  });
});

it("keeps the Arab society only when the agenda names it", () => {
  const change = group({ id: "arab-society", quote: "הגדרת איום" });
  const titles = ["הצעת חוק העונשין (תיקון - הגדרת איום)"];
  expect(keptGroups(change, { titles })).toEqual([]);
  for (const title of [
    "הגדרת איום ביישובים הבדואיים",
    "הגדרת איום: החברה הערבית",
    "הגדרת איום בכפר אעבלין",
  ])
    expect(keptGroups(change, { titles: [title] })).toEqual(["arab-society"]);
});

it("saves an event that changes nothing without points", () => {
  const event = { impact: "", points: [], situations: [] };
  expect(saved(event)).toMatchObject({ ...event, topics: answer.topics });
  expect(check({ ...event, impact: answer.impact })).toEqual({
    problem: "points",
  });
});

describe("a tour", () => {
  const tour = {
    on_the_table: "הוועדה יוצאת לסיור באוניברסיטה.",
    impact: "הסיור יכול להשפיע על הסטודנטים.",
    topics: ["other"],
    points: [],
  };

  it("is saved without points, an impact or groups", () => {
    expect(saved(tour)).toMatchObject({
      impact: "",
      points: [],
      situations: [],
    });
  });

  it("is the only text that needs no points", () => {
    expect(
      check({ ...tour, on_the_table: "הוועדה דנה בסיור באוניברסיטה." }),
    ).toEqual({ problem: "points" });
  });
});

describe("topics", () => {
  it.each([
    [[]],
    [["other", "transport"]],
    [["transport", "sailing"]],
    [["transport", "transport"]],
    [["transport", "education", "economy", "other"]],
    [["transport", 5]],
  ])("saves nothing with %j", (topics) => {
    expect(check({ topics })).toEqual({ problem: "topics" });
  });

  it("accepts other by itself", () => {
    expect(saved({ topics: ["other"] }).topics).toEqual(["other"]);
  });
});

describe("points", () => {
  const good = answer.points.slice(0, 3);

  it("drops bad points and keeps the first five good ones", () => {
    const points = [
      "זמן ההמתנה בתחנות של כל הקווים", // six words
      "א".repeat(33),
      "השירות שישפר נסיעות",
      "הנחה של 50 אחוז", // a number that isn't in the agenda
      "  ",
      7,
      "תדירות  הקווים",
      "תדירות-הקווים", // the same letters
      ...answer.points.slice(1),
      "זמן ההמתנה",
    ];
    expect(saved({ points }).points).toEqual(answer.points);
  });

  it("saves nothing with fewer than three", () => {
    expect(saved({ points: good }).points).toEqual(good);
    for (const points of [good.slice(0, 2), [], null])
      expect(check({ points })).toEqual({ problem: "points" });
  });
});

describe("groups", () => {
  it("drops a group whose quote isn't in the agenda, and keeps the rest", () => {
    for (const quote of ["סטודנטים מהפריפריה", "", "..."])
      expect(keptGroups(group({ quote })), quote).toEqual(["transit-rider"]);
  });

  it("compares only letters and digits, within one title", () => {
    const from = { titles: ["תקני רכב - אגרות", 'חוק יו״ר, התשפ"ז־2026'] };
    const kept = (quote: string) =>
      keptGroups({ situations: [{ ...student, quote }] }, from).length;
    expect(kept("רכב–אגרות")).toBe(1);
    expect(kept('יו"ר התשפ״ז 2026')).toBe(1);
    expect(kept("אגרות חוק")).toBe(0);
  });

  it("finds a quote whose ה became part of a prefix in the title", () => {
    const from = { titles: ["תוכנית החומש לחברה הערבית", "חופשה בהורים"] };
    const kept = (quote: string) =>
      keptGroups({ situations: [{ ...student, quote }] }, from).length;
    expect(kept("החברה הערבית")).toBe(1);
    // Another first letter is another word.
    expect(kept("מחברה הערבית")).toBe(0);
    expect(kept("המורים")).toBe(0);
  });

  it("drops an unknown group, a repeated one and a fifth one", () => {
    const [a, b, c] = SITUATIONS.map(({ id }) => ({ ...student, id }));
    expect(
      keptGroups({ situations: [{ ...student, id: "sailor" }, a, a, b, c] }),
    ).toEqual([a.id, b.id]);
    expect(keptGroups({ situations: ["student", null, rider] })).toEqual([
      "transit-rider",
    ]);
    expect(keptGroups({ situations: null })).toEqual([]);
  });

  it("drops a connection that is long, loaded, empty or has a new number", () => {
    for (const connection of [
      Array(41).fill("מילה").join(" "),
      "בנסיעה שתשתפר, כדי להקל עליהם",
      "ב־50 קווים",
      "",
    ])
      expect(keptGroups(group({ connection })), connection).toEqual([
        "transit-rider",
      ]);
  });

  it("accepts a quote from the committee's name", () => {
    const from = {
      committee: "הוועדה לקידום מעמד האישה",
      titles: ["דיווח על יישום המסקנות"],
    };
    const women = { ...student, id: "women", quote: "מעמד האישה" };
    expect(keptGroups({ situations: [women] }, from)).toEqual(["women"]);
  });

  it("keeps up to four points, and a connection without enough of them", () => {
    const points = (list: unknown) =>
      saved({ situations: [{ ...student, points: list }] }).situations[0]
        .points;
    expect(points([...student.points, "עוד אחת"])).toEqual(student.points);
    expect(points(student.points.slice(0, 2))).toEqual([]);
    expect(points(undefined)).toEqual([]);
  });
});
