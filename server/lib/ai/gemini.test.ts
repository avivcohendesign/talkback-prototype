import { describe, expect, it, vi } from "vitest";
import { GeminiAiProvider, MAX_SUMMARY_LENGTH, toPlainText } from "./gemini";

function reply(parts: { text: string }[]) {
  return Response.json({
    candidates: [{ finishReason: "STOP", content: { parts } }],
  });
}

const input = {
  committeeName: "ועדה",
  startsAt: "2026-12-03T10:00:00Z",
  note: "private note",
  items: [{ name: "סדר יום", itemTypeId: 11 }],
};
const model = "gemini-3.1-flash-lite";

describe("Gemini AI provider", () => {
  it("sends only the official agenda without tools and returns plain text", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      reply([
        { text: "**מה על השולחן?**\nדיון בנושא " },
        { text: "שעל סדר היום.\n\n\n## הדיון המרכזי:\n* תומכים.\n- מבקרים." },
      ]),
    );
    const provider = new GeminiAiProvider("test-key", model, fetcher);
    expect(await provider.explainSession(input)).toEqual({
      model,
      summaryHe:
        "מה על השולחן?\nדיון בנושא שעל סדר היום.\n\nהדיון המרכזי:\n• תומכים.\n• מבקרים.",
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
    const [url, init] = fetcher.mock.calls[0];
    expect(url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    );
    expect(new Headers(init?.headers).get("x-goog-api-key")).toBe("test-key");
    expect(init?.body).not.toContain(input.note);
    expect(init?.body).not.toContain(input.startsAt);
    const body = JSON.parse(String(init?.body));
    // Search grounding is off: it needs a billed Gemini API project.
    expect(body).not.toHaveProperty("tools");
    // The briefing is plain text, not JSON mode.
    expect(body.generationConfig).not.toHaveProperty("responseMimeType");
    expect(body.generationConfig).not.toHaveProperty("responseJsonSchema");
  });

  it("keeps JSON mode without tools for topic classification", async () => {
    const fetcher = vi.fn<typeof fetch>(async () =>
      reply([{ text: '{"topics":[{"topicId":"health","confidence":0.8}]}' }]),
    );
    const provider = new GeminiAiProvider("test-key", model, fetcher);
    expect(
      await provider.classifyTopics(input, [
        { id: "health", nameHe: "בריאות" },
      ]),
    ).toEqual([{ topicId: "health", confidence: 0.8 }]);
    const body = JSON.parse(String(fetcher.mock.calls[0][1]?.body));
    expect(body).not.toHaveProperty("tools");
    expect(body.generationConfig.responseMimeType).toBe("application/json");
    expect(JSON.stringify(body)).not.toContain("$schema");
  });

  it("rejects output that is too long or has no Hebrew", async () => {
    for (const text of ["א".repeat(MAX_SUMMARY_LENGTH + 1), "English only."]) {
      const provider = new GeminiAiProvider("test-key", model, async () =>
        reply([{ text }]),
      );
      await expect(provider.explainSession(input)).rejects.toMatchObject({
        kind: "invalid_output",
      });
    }
  });

  it("strips Markdown into plain text", () => {
    expect(
      toPlainText("# כותרת:\r\n**חשוב** ו*נטוי*\n  - פריט  \n\n\n\nסוף"),
    ).toBe("כותרת:\nחשוב ונטוי\n• פריט\n\nסוף");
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
    const provider = new GeminiAiProvider("test-key", model, fetcher);
    await expect(provider.explainSession(input)).rejects.toMatchObject({
      kind: "service",
      upstream: {
        httpStatus: 503,
        code: 503,
        status: "UNAVAILABLE",
        message: "Service unavailable. x-goog-api-key=[redacted]",
      },
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("distinguishes transport failures from an upstream HTTP error", async () => {
    const provider = new GeminiAiProvider("test-key", model, async () => {
      throw new TypeError("fetch failed");
    });
    await expect(provider.explainSession(input)).rejects.toMatchObject({
      kind: "transport",
      upstream: undefined,
    });
  });

  it("handles a missing agenda with no call and reports a quota failure without retry", async () => {
    const fetcher = vi.fn<typeof fetch>(
      async () => new Response(null, { status: 429 }),
    );
    const provider = new GeminiAiProvider("test-key", model, fetcher);
    expect(
      (await provider.explainSession({ ...input, items: [] })).model,
    ).toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
    await expect(provider.explainSession(input)).rejects.toMatchObject({
      kind: "quota",
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("rejects truncated or invalid responses", async () => {
    const provider = new GeminiAiProvider("test-key", model, async () =>
      Response.json({
        candidates: [
          { finishReason: "MAX_TOKENS", content: { parts: [{ text: "{}" }] } },
        ],
      }),
    );
    await expect(provider.explainSession(input)).rejects.toMatchObject({
      kind: "invalid_output",
    });
  });
});
