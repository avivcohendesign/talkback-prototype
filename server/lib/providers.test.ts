import { describe, expect, it, vi } from "vitest";
import { getAiProvider } from "./ai";
import type { SessionExplainInput } from "./ai/types";
import { getEmailProvider } from "./email";

/*
 * The Mock providers must be deterministic (same input, same output) and
 * make no network calls, so Tracks B and C can rely on them in tests.
 */

const input: SessionExplainInput = {
  committeeName: "ועדת החינוך, התרבות והספורט",
  startsAt: "2026-12-02T09:00:00+02:00",
  items: [
    { name: 'הצעת חוק חינוך חובה (תיקון), התשפ"ז-2026', itemTypeId: 2 },
    { name: "היערכות בתי הספר לחורף", itemTypeId: 11 },
  ],
  note: null,
};

const topics = [
  { id: "economy", nameHe: "כלכלה ותקציב" },
  { id: "education", nameHe: "חינוך" },
  { id: "culture-sport", nameHe: "תרבות וספורט" },
  { id: "other", nameHe: "אחר" },
];

describe("MockAiProvider", () => {
  it("explains deterministically, in Hebrew", async () => {
    const ai = getAiProvider({ AI_PROVIDER: "mock" });
    const first = await ai.explainSession(input);
    const second = await getAiProvider({ AI_PROVIDER: "mock" }).explainSession(
      structuredClone(input),
    );
    expect(first).toEqual(second);
    expect(first.summaryHe).toMatch(/[א-ת]/);
    expect(ai.name).toBe("mock");
  });

  it("classifies deterministically, only into the given topics", async () => {
    const ai = getAiProvider({ AI_PROVIDER: "mock" });
    const first = await ai.classifyTopics(input, topics);
    const second = await ai.classifyTopics(input, topics);
    expect(first).toEqual(second);
    expect(first.map((t) => t.topicId)).toContain("education");
    const allowed = new Set(topics.map((t) => t.id));
    for (const t of first) {
      expect(allowed.has(t.topicId)).toBe(true);
      expect(t.confidence).toBeGreaterThanOrEqual(0);
      expect(t.confidence).toBeLessThanOrEqual(1);
    }
  });

  it('falls back to "other" when nothing matches', async () => {
    const result = await getAiProvider({ AI_PROVIDER: "mock" }).classifyTopics(
      { ...input, items: [{ name: "אישור פרוטוקול", itemTypeId: 11 }] },
      topics,
    );
    expect(result).toEqual([{ topicId: "other", confidence: 0.3 }]);
  });

  it.each([
    ["קצבאות הביטוח הלאומי", "welfare"],
    ["שירות בצבא", "security"],
    ["גיוס לצבא", "security"],
    ["השירות הצבאי", "security"],
    ["היערכות לביטחון", "security"],
    ["בטחון", "security"],
    ["צה״ל ובטחון", "security"],
    ["חוק־יסוד", "justice"],
    ["משכנתאות", "housing"],
    ["קצב הגעת האוטובוסים", "transport"],
    ["גננות בבתי הספר", "education"],
  ])("matches Hebrew agenda variants: %s", async (name, expected) => {
    const options = [
      "security",
      "justice",
      "housing",
      "transport",
      "welfare",
      "education",
      "other",
    ];
    const result = await getAiProvider({ AI_PROVIDER: "mock" }).classifyTopics(
      { ...input, items: [{ name, itemTypeId: 11 }] },
      options.map((id) => ({ id, nameHe: id })),
    );
    expect(result.map((row) => row.topicId)).toEqual([expected]);
  });

  it("requires an agenda and uses committee matches only to break ties", async () => {
    const ai = getAiProvider({ AI_PROVIDER: "mock" });
    expect(await ai.classifyTopics({ ...input, items: [] }, topics)).toEqual(
      [],
    );
    const result = await ai.classifyTopics(
      {
        ...input,
        committeeName: "ועדת החינוך",
        items: [{ name: "תקציב חינוך בריאות ותרבות", itemTypeId: 11 }],
      },
      [...topics, { id: "health", nameHe: "בריאות" }],
    );
    expect(result.map((row) => row.topicId)).toEqual([
      "education",
      "culture-sport",
      "economy",
    ]);
  });

  it("makes no network calls", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    await getAiProvider({ AI_PROVIDER: "mock" }).explainSession(input);
    await getAiProvider({ AI_PROVIDER: "mock" }).classifyTopics(input, topics);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("throws a clear error for an unknown AI_PROVIDER", () => {
    expect(() => getAiProvider({ AI_PROVIDER: "gpt" })).toThrow(
      /Unknown AI_PROVIDER/,
    );
  });
});

describe("MockEmailProvider", () => {
  const message = {
    to: "staff@example.org",
    subject: "דוח 5 התגובות המובילות",
    html: "<p>שלום</p>",
    text: "שלום",
  };

  it("returns the same id for the same message, and sends nothing", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const email = getEmailProvider({});
    const first = await email.send(message);
    const second = await getEmailProvider({ EMAIL_PROVIDER: "mock" }).send({
      ...message,
    });
    const other = await email.send({ ...message, text: "אחר" });
    expect(first).toEqual(second);
    expect(first.id).toMatch(/^mock-[0-9a-f]{8}$/);
    expect(other.id).not.toBe(first.id);
    expect(fetchSpy).not.toHaveBeenCalled();
    log.mockRestore();
    fetchSpy.mockRestore();
  });

  it("throws a clear error for an unknown EMAIL_PROVIDER", () => {
    expect(() => getEmailProvider({ EMAIL_PROVIDER: "smtp" })).toThrow(
      /Unknown EMAIL_PROVIDER "smtp"/,
    );
  });
});
