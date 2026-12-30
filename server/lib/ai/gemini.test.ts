import { describe, expect, it, vi } from "vitest";
import { GeminiAiProvider } from "./gemini";
import { PREVIOUS_PROMPT, PREVIOUS_TOPICS_PROMPT } from "./previousPrompt";
import { sessionRequest, TITLE_PROMPT } from "./prompts";

const model = "gemini-3.8-flash";
const answer = {
  id: 7,
  on_the_table: "",
  topics: ["other"],
  points: [],
  situations: [],
};
const request = sessionRequest(
  7,
  { committee_name: "ועדה", items: [{ name: "סדר יום", itemTypeId: 11 }] },
  { "מס רכוש": "מס על החזקה בנכסים." },
  [
    { id: "health", name_he: "בריאות", examples_he: "תרופות" },
    { id: "other", name_he: "אחר", examples_he: null },
  ],
);

const reply = (parts: object[], finishReason = "STOP") =>
  Response.json({ candidates: [{ finishReason, content: { parts } }] });
const provider = (fetcher: typeof fetch) =>
  new GeminiAiProvider("test-key", model, fetcher);
const answering = (...args: Parameters<typeof reply>) =>
  provider(async () => reply(...args)).writeSession(request);

describe("Gemini AI provider", () => {
  it("sends only the request, in JSON mode, without tools or temperature", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      reply([{ text: JSON.stringify(answer) }]),
    );
    expect(await provider(fetcher).writeSession(request)).toEqual(answer);
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    );
    expect(new Headers(init?.headers).get("x-goog-api-key")).toBe("test-key");

    // The whole body: whatever isn't here isn't sent.
    const body = JSON.parse(String(init?.body));
    expect(Object.keys(body).sort()).toEqual([
      "contents",
      "generationConfig",
      "systemInstruction",
    ]);
    expect(body.systemInstruction).toEqual({ parts: [{ text: TITLE_PROMPT }] });
    expect(body.contents).toHaveLength(1);
    expect(body.contents[0].role).toBe("user");
    expect(JSON.parse(body.contents[0].parts[0].text)).toEqual(request);
    expect(Object.keys(request).sort()).toEqual([
      "committee",
      "id",
      "items",
      "situations",
      "terms",
      "topics",
    ]);
    const { responseJsonSchema, ...config } = body.generationConfig;
    expect(config).toEqual({
      maxOutputTokens: 8192,
      thinkingConfig: { thinkingLevel: "medium" },
      responseMimeType: "application/json",
    });
    expect(responseJsonSchema).not.toHaveProperty("$schema");
    // The model writes in the order of the schema.
    expect(Object.keys(responseJsonSchema.properties)).toEqual([
      "id",
      "terms_explained",
      "on_the_table",
      "impact",
      "topics",
      "points",
      "situations",
    ]);
    expect(responseJsonSchema.properties.topics.items.enum).toEqual([
      "health",
      "other",
    ]);
    const group = responseJsonSchema.properties.situations.items.properties;
    expect(group.id.enum).toEqual(request.situations.map(({ id }) => id));
  });

  it("joins the parts of the answer and leaves out the model's thoughts", async () => {
    const text = JSON.stringify(answer);
    expect(
      await answering([
        { text: "Let me think", thought: true },
        { text: text.slice(0, 9) },
        { text: text.slice(9) },
      ]),
    ).toEqual(answer);
  });

  it.each([
    ["cut", [{ text: JSON.stringify(answer) }], "MAX_TOKENS"],
    ["blocked", [{ text: JSON.stringify(answer) }], "SAFETY"],
    ["not JSON", [{ text: "{" }], "STOP"],
    ["empty", [], "STOP"],
  ])("rejects an answer that is %s", async (_label, parts, finishReason) => {
    await expect(answering(parts, finishReason)).rejects.toMatchObject({
      kind: "invalid_output",
    });
  });

  it("rejects an answer without candidates", async () => {
    await expect(
      provider(async () =>
        Response.json({ promptFeedback: { blockReason: "OTHER" } }),
      ).writeSession(request),
    ).rejects.toMatchObject({ kind: "invalid_output" });
  });

  it("preserves the upstream status and redacts keys from the diagnostic", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      Response.json(
        {
          error: {
            code: 503,
            status: "UNAVAILABLE",
            message: "Service unavailable. x-goog-api-key=test-key",
          },
        },
        { status: 503 },
      ),
    );
    await expect(provider(fetcher).writeSession(request)).rejects.toMatchObject(
      {
        kind: "service",
        upstream: {
          httpStatus: 503,
          code: 503,
          status: "UNAVAILABLE",
          message: "Service unavailable. x-goog-api-key=[redacted]",
        },
      },
    );
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("tells a network failure, a timeout and a full quota apart, without a retry", async () => {
    const failing = (fetcher: typeof fetch) =>
      expect(provider(fetcher).writeSession(request)).rejects;
    await failing(async () => {
      throw new TypeError("fetch failed");
    }).toMatchObject({ kind: "transport", upstream: undefined });
    // The connection dropped in the middle of the answer.
    await failing(
      async () =>
        new Response(
          new ReadableStream({
            start: (stream) => stream.error(new TypeError("terminated")),
          }),
        ),
    ).toMatchObject({ kind: "transport" });
    const fetcher = vi.fn<typeof fetch>(
      async () => new Response(null, { status: 429 }),
    );
    await failing(fetcher).toMatchObject({ kind: "quota" });
    expect(fetcher).toHaveBeenCalledTimes(1);

    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockReturnValue(AbortSignal.abort());
    await failing(async (_url, init) => {
      init?.signal?.throwIfAborted();
      return reply([]);
    }).toMatchObject({ kind: "timeout" });
    // The workflow waits 60 seconds, so the Worker must give up before that.
    expect(timeout).toHaveBeenCalledWith(45_000);
    timeout.mockRestore();
  });

  describe("with the previous prompt", () => {
    const input = {
      committeeName: "ועדה",
      items: [{ name: "סדר יום", itemTypeId: 11 }],
      topics: ["health", "economy", "work", "housing", "other"].map((id) => ({
        id,
        nameHe: id,
      })),
    };
    /** Answers the text request and the topics request. */
    const both = (text: string, topics: [string, number][]) =>
      vi.fn<typeof fetch>(async (_url, init) =>
        reply([
          {
            text: String(init?.body).includes("responseJsonSchema")
              ? JSON.stringify({
                  topics: topics.map(([topicId, confidence]) => ({
                    topicId,
                    confidence,
                  })),
                })
              : text,
          },
        ]),
      );

    it("sends the agenda twice, with the settings from before", async () => {
      const fetcher = both("**מה על השולחן?**\n* נושא", [
        ["work", 0.5],
        ["health", 0.9],
        ["economy", 0.7],
        ["housing", 0.2],
      ]);
      expect(await provider(fetcher).writePrevious(input)).toEqual({
        text: "מה על השולחן?\n• נושא",
        topics: ["health", "economy", "work"],
      });
      const bodies = fetcher.mock.calls.map(([, init]) =>
        JSON.parse(String(init?.body)),
      );
      expect(
        bodies.map((body) => body.systemInstruction.parts[0].text),
      ).toEqual([PREVIOUS_PROMPT, PREVIOUS_TOPICS_PROMPT]);
      const { topics, ...agenda } = input;
      expect(
        bodies.map((body) => JSON.parse(body.contents[0].parts[0].text)),
      ).toEqual([agenda, { ...agenda, topics }]);
      expect(bodies[0].generationConfig).toEqual({
        candidateCount: 1,
        temperature: 0.2,
        maxOutputTokens: 8192,
      });
    });

    it.each<[string, string, [string, number][]]>([
      ["an empty text", " ", [["health", 1]]],
      ["a text without Hebrew", "No", [["health", 1]]],
      ["no topics", "נושא", []],
      ["an unknown topic", "נושא", [["sport", 1]]],
      [
        "other with a topic",
        "נושא",
        [
          ["other", 1],
          ["health", 1],
        ],
      ],
    ])("rejects %s", async (_label, text, topics) => {
      await expect(
        provider(both(text, topics)).writePrevious(input),
      ).rejects.toMatchObject({ kind: "invalid_output" });
    });
  });

  it("sends nothing when the agenda is too long", async () => {
    const fetcher = vi.fn<typeof fetch>();
    await expect(
      provider(fetcher).writeSession({
        ...request,
        committee: "א".repeat(12_000),
      }),
    ).rejects.toMatchObject({ kind: "input" });
    expect(fetcher).not.toHaveBeenCalled();
  });
});
