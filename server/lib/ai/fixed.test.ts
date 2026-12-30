import { expect, it } from "vitest";
import { fixedIdFor } from "./fixed";

it.each([
  "בחירת יושב ראש לוועדת הכספים",
  "בחירת יושב-ראש הוועדה",
  "בחירת  יושבת־ראש לוועדת החינוך",
  'בחירת יו"ר',
  "בחירת יו״ר ועדת הכנסת",
  "בחירת יו''ר הוועדה",
  "הצעת בחירת יושב ראש לוועדה",
])("knows the election of a committee chair: %s", (title) => {
  expect(fixedIdFor([title])).toBe("chair-election");
});

it.each(["שינויים בתקציב לשנת 2026", "שינויים בתקציב  שנת 2026 - פניות 5-9"])(
  "knows a change in the budget: %s",
  (title) => {
    expect(fixedIdFor([title])).toBe("budget-transfer");
  },
);

it.each([
  "בחירת יושב ראש הכנסת",
  "בחירת יושב ראשון",
  "דיון על בחירת יושב ראש לוועדה",
  "בחירת סגן ליושב ראש הוועדה",
  "שינויים בתקציב הביטחון",
  "שינויים בתקציב לשנת הלימודים",
  "הצעת שינויים בתקציב לשנת 2026",
])("leaves anything else to the model: %s", (title) => {
  expect(fixedIdFor([title])).toBeNull();
});

it("needs every item to be of the same kind", () => {
  const chair = "בחירת יושב ראש לוועדה";
  const budget = "שינויים בתקציב לשנת 2026";
  expect(fixedIdFor([chair, chair])).toBe("chair-election");
  expect(fixedIdFor([budget, budget])).toBe("budget-transfer");
  expect(fixedIdFor([chair, budget])).toBeNull();
  expect(fixedIdFor([budget, "חוק התקציב"])).toBeNull();
  expect(fixedIdFor([])).toBeNull();
});
