import { expect, it } from "vitest";
import { newTermsIn, TERMS, termsIn } from "./terms";

const approved = TERMS.map((term) => ({ ...term, approved: true }));
const found = (...titles: string[]) => Object.keys(termsIn(titles, approved));

it("finds whole terms, also after prefix letters and with hyphens", () => {
  expect(found("הצעת חוק־יסוד: השפיטה")).toEqual(["חוק יסוד"]);
  expect(found('ולקרן פיצויים (הוראת-שעה), התשפ"ז-2026')).toEqual([
    "הוראת שעה",
    "קרן פיצויים",
  ]);
  // Not inside a word, not after three letters, and not across two titles.
  expect(found("צוות הפרטיות", "שבהצו", "מס", "רכוש")).toEqual([]);
});

it("doesn't take a longer expression for the term inside it", () => {
  expect(found("מצב חירום כליאתי")).toEqual([]);
  expect(found("מצב חירום כליאתי", "הכרזה על מצב חירום")).toEqual([
    "מצב חירום",
  ]);
  const nested = [
    { term: "מס", definition: "א", approved: true },
    { term: "מס רכוש", definition: "ב", approved: true },
  ];
  expect(termsIn(["מס רכוש"], nested)).toEqual({ "מס רכוש": "ב" });
  expect(termsIn(["מס רכוש ומס אחר"], nested)).toEqual({
    מס: "א",
    "מס רכוש": "ב",
  });
});

it("sends only approved definitions", () => {
  const [first, second] = TERMS;
  const list = [
    { ...first, approved: true },
    { ...second, approved: false },
  ];
  expect(termsIn([first.term, second.term], list)).toEqual({
    [first.term]: first.definition,
  });
});

it("reports an explained term that has no approved definition, once", () => {
  const sentence = "מס חברות הוא מס על רווחים. אסדרה היא כללים.";
  const explained = ["מס חברות", "אסדרה", "אסדרה"];
  const list = approved.filter(({ term }) => term !== "אסדרה");
  expect(newTermsIn(explained, sentence, list)).toEqual([
    { term: "אסדרה", sentence },
  ]);
  expect(newTermsIn([], sentence, list)).toEqual([]);
  // A draft that nobody approved still needs a person.
  const drafts = TERMS.map((term) => ({ ...term, approved: false }));
  expect(newTermsIn(explained, sentence, drafts)).toHaveLength(2);
});

it("has a definition for every term, and each term once", () => {
  expect(new Set(TERMS.map(({ term }) => term)).size).toBe(TERMS.length);
  for (const { term, definition } of TERMS)
    expect(definition, term).toMatch(/\.$/);
});
