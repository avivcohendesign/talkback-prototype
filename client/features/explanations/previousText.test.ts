import { describe, expect, it } from "vitest";
import { parseExplanation } from "./previousText";

describe("parseExplanation", () => {
  it("splits the 3-section briefing into headings, paragraphs and lists", () => {
    const text = [
      "מה על השולחן?",
      "הצעה לשנות את החוק.",
      "",
      "איך זה משפיע בפועל?",
      "פחות זמן המתנה לשירות.",
      "",
      "**הדיון המרכזי:**",
      "• התומכים מדגישים יעילות.",
      "* המבקרים מזהירים מפגיעה בפיקוח.",
    ].join("\n");
    expect(parseExplanation(text)).toEqual([
      { kind: "heading", text: "מה על השולחן?" },
      { kind: "paragraph", text: "הצעה לשנות את החוק." },
      { kind: "heading", text: "איך זה משפיע בפועל?" },
      { kind: "paragraph", text: "פחות זמן המתנה לשירות." },
      { kind: "heading", text: "הדיון המרכזי:" },
      {
        kind: "list",
        items: ["התומכים מדגישים יעילות.", "המבקרים מזהירים מפגיעה בפיקוח."],
      },
    ]);
  });

  it("keeps a single procedural paragraph as one paragraph", () => {
    const text =
      "הוועדה המסדרת קובעת את סדרי הדיון בכנסת עד שיוקמו הוועדות הקבועות. האם זה הליך רגיל?";
    expect(parseExplanation(text)).toEqual([{ kind: "paragraph", text }]);
  });
});
