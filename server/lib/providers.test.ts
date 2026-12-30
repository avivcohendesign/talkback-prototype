import { SITUATIONS } from "@shared/situations";
import { describe, expect, it, vi } from "vitest";
import { getAiProvider } from "./ai";
import { checkAnswer } from "./ai/checks";
import { sessionRequest } from "./ai/prompts";
import { getEmailProvider } from "./email";

/*
 * The Mock providers must be deterministic (same input, same output) and
 * make no network calls, so Tracks B and C can rely on them in tests.
 */

const topics = ["economy", "education", "other"].map((id) => ({
  id,
  name_he: id,
  examples_he: null,
}));
const requestFor = (title: string, id = 1) =>
  sessionRequest(
    id,
    {
      committee_name: "ועדת החינוך, התרבות והספורט",
      items: [{ name: title, itemTypeId: 11 }],
    },
    {},
    topics,
  );

describe("MockAiProvider", () => {
  const ai = getAiProvider({ AI_PROVIDER: "mock" });

  it("gives the same answer for the same agenda, and makes no network calls", async () => {
    const spy = vi.spyOn(globalThis, "fetch");
    const request = requestFor("היערכות בתי הספר לחורף");
    expect(await ai.writeSession(request)).toEqual(
      await getAiProvider({ AI_PROVIDER: "mock" }).writeSession(
        structuredClone(request),
      ),
    );
    expect(ai.name).toBe("mock");
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("answers what the checks accept, from the lists that it was given", async () => {
    const chosen = new Set<string>();
    for (let number = 0; number < 200; number++) {
      // The checks keep one of the groups only when the agenda names it.
      const title = `נושא מספר ${number} בחברה הערבית`;
      const request = requestFor(title);
      const checked = checkAnswer(await ai.writeSession(request), {
        committee: request.committee,
        titles: [title],
        topicIds: request.topics.map(({ id }) => id),
      });
      if ("problem" in checked) throw new Error(`${title}: ${checked.problem}`);
      const [group] = checked.content.situations;
      expect(group.points.length).toBeGreaterThan(2);
      chosen.add(group.id);
    }
    // Every group is reached, so every screen can be tried.
    expect(chosen.size).toBe(SITUATIONS.length);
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
