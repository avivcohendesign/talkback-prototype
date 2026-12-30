import { SITUATIONS } from "@shared/situations";
import { fnv1a } from "@shared/text";
import { expect, it } from "vitest";
import { EXPLANATION_VERSION } from "../../routes/explanations";
import { checkAnswer } from "./checks";
import { sessionRequest, TITLE_PROMPT } from "./prompts";

it("sends the committee, the items in words, and the two lists", () => {
  const agenda = {
    committee_name: "ועדת הכספים",
    starts_at: "2026-12-03T07:00:00Z",
    items: [2, 4, 11, 6000, 1].map((itemTypeId) => ({
      name: `פריט ${itemTypeId}`,
      itemTypeId,
    })),
  };
  const request = sessionRequest(5, agenda, { "מס רכוש": "מס" }, [
    { id: "transport", name_he: "תחבורה", examples_he: "כבישים" },
    { id: "other", name_he: "אחר", examples_he: null },
  ]);
  expect(request).toEqual({
    id: 5,
    committee: "ועדת הכספים",
    items: [
      { name: "פריט 2", type: "הצעת חוק" },
      { name: "פריט 4", type: "הצעה לסדר היום" },
      { name: "פריט 11", type: "נושא כללי" },
      { name: "פריט 6000", type: "פעולה על פי חוק" },
      { name: "פריט 1", type: "נושא" },
    ],
    terms: { "מס רכוש": "מס" },
    topics: [
      { id: "transport", name: "תחבורה", examples: "כבישים" },
      { id: "other", name: "אחר", examples: "" },
    ],
    situations: SITUATIONS.map(({ id, audience_he }) => ({
      id,
      name: audience_he,
    })),
  });
});

it("gives only examples that pass our own checks", () => {
  const examples = [...TITLE_PROMPT.matchAll(/^Agenda: (.+)\n(\{.+\})$/gm)];
  expect(examples).toHaveLength(5);
  for (const [, agenda, json] of examples) {
    const answer = JSON.parse(json);
    const result = checkAnswer(answer, {
      committee: "",
      titles: [agenda],
      topicIds: answer.topics,
    });
    expect(result, agenda).toHaveProperty("content");
    if (!("content" in result)) continue;
    expect(result.content.on_the_table).toBe(answer.on_the_table);
    expect(result.content.impact).toBe(answer.impact);
    expect(result.content.points).toEqual(answer.points);
    expect(result.content.situations).toHaveLength(answer.situations.length);
  }
});

/*
 * The saved texts are written again only when the version is raised. If this
 * fails, you changed a prompt, or the id or audience of a situation: raise
 * EXPLANATION_VERSION in server/routes/explanations.ts, update the spec, and
 * then these two values. Do the same after changing a topic, which this can't
 * see: the topics are in the database.
 */
it("raises the version with every change to what the model is told", () => {
  const groups = SITUATIONS.map(({ id, audience_he }) => [id, audience_he]);
  const told = fnv1a(JSON.stringify([TITLE_PROMPT, groups]));
  expect([EXPLANATION_VERSION, told]).toEqual([8, "5b9f7ee5"]);
});
