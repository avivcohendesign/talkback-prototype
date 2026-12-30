import { z } from "zod";
import {
  MAX_PREVIOUS_LENGTH,
  PREVIOUS_PROMPT,
  PREVIOUS_TOPICS_PROMPT,
  previousTopicsSchema,
  toPlainText,
} from "./previousPrompt";
import { TITLE_PROMPT } from "./prompts";
import type { AiProvider, PreviousRequest, SessionRequest } from "./types";

// The two lists take about 3,000 characters, and a long agenda about 1,500.
const MAX_INPUT_LENGTH = 12_000;
// The workflow that asks for a text waits 60 seconds for it.
const TIMEOUT_MS = 45_000;

/**
 * The shape we ask for, in the order that the prompt gives, because the model
 * writes in the order of the schema. If the API ever answers that it is too
 * complex, send the IDs as plain strings: checks.ts is what decides.
 */
function answerSchema({ topics, situations }: SessionRequest) {
  return jsonSchema(
    z.object({
      id: z.number(),
      // Which hard terms it explained. A person goes over them (terms.ts).
      terms_explained: z.array(z.string()).max(4),
      on_the_table: z.string(),
      impact: z.string(),
      topics: z.array(z.enum(topics.map((topic) => topic.id))).max(3),
      points: z.array(z.string()).max(5),
      situations: z
        .array(
          z.object({
            id: z.enum(situations.map((situation) => situation.id)),
            quote: z.string(),
            connection: z.string(),
            points: z.array(z.string()).max(4),
          }),
        )
        .max(4),
    }),
  );
}

function jsonSchema(shape: z.ZodType) {
  const schema = z.toJSONSchema(shape);
  delete schema.$schema;
  return schema;
}

const envelope = z.object({
  candidates: z.tuple([
    z.object({
      finishReason: z.literal("STOP"),
      content: z.object({
        parts: z
          .array(
            z.object({ text: z.string(), thought: z.boolean().optional() }),
          )
          .min(1),
      }),
    }),
  ]),
});

const errorEnvelope = z.object({
  error: z.object({
    code: z.number().int().optional(),
    status: z
      .string()
      .regex(/^[A-Z_]{1,64}$/)
      .optional(),
    message: z.string().optional(),
  }),
});

type GeminiHttpError = {
  httpStatus: number;
  code?: number;
  status?: string;
  message?: string;
};

export class GeminiError extends Error {
  constructor(
    readonly kind:
      | "timeout"
      | "quota"
      | "service"
      | "transport"
      | "invalid_output"
      | "input",
    readonly upstream?: GeminiHttpError,
  ) {
    super(`Gemini ${kind}`);
  }
}

export class GeminiAiProvider implements AiProvider {
  readonly name = "gemini";

  constructor(
    private readonly key: string,
    readonly model: string,
    private readonly fetcher: typeof fetch = fetch,
  ) {
    if (!key.trim() || !/^gemini-[a-z0-9.-]+$/.test(model)) {
      throw new Error("Gemini Worker bindings are incomplete");
    }
  }

  /**
   * One request, in JSON mode. No tools and no web search, so that articles
   * with an opinion can't get in. The model ignores `temperature`, and
   * `candidateCount` isn't supported since Gemini 3, so neither is sent.
   */
  async writeSession(request: SessionRequest): Promise<unknown> {
    return parseJson(
      await this.ask(TITLE_PROMPT, request, {
        // Thinking tokens count too.
        maxOutputTokens: 8192,
        // The level that the prompt was tested with. With "low" the texts
        // were weaker.
        thinkingConfig: { thinkingLevel: "medium" },
        responseMimeType: "application/json",
        responseJsonSchema: answerSchema(request),
      }),
    );
  }

  /** Two requests, with the settings that the site used before. */
  async writePrevious({ committeeName, items, topics }: PreviousRequest) {
    // Only the limit is higher than before, because a stronger model thinks.
    const settings = {
      candidateCount: 1,
      temperature: 0.2,
      maxOutputTokens: 8192,
    };
    const [answer, labels] = await Promise.all([
      this.ask(PREVIOUS_PROMPT, { committeeName, items }, settings),
      this.ask(
        PREVIOUS_TOPICS_PROMPT,
        { committeeName, items, topics },
        {
          ...settings,
          responseMimeType: "application/json",
          responseJsonSchema: jsonSchema(previousTopicsSchema),
        },
      ),
    ]);
    const text = toPlainText(answer);
    if (
      !text ||
      text.length > MAX_PREVIOUS_LENGTH ||
      !/\p{Script=Hebrew}/u.test(text)
    )
      throw new GeminiError("invalid_output");

    const chosen = previousTopicsSchema.safeParse(parseJson(labels)).data;
    const ids = (chosen?.topics ?? [])
      .sort((a, b) => b.confidence - a.confidence)
      .map((topic) => topic.topicId);
    if (
      !ids.length ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !topics.some((topic) => topic.id === id)) ||
      (ids.includes("other") && ids.length > 1)
    )
      throw new GeminiError("invalid_output");
    return { text, topics: ids.slice(0, 3) };
  }

  /** Sends one request and returns the text of the answer. */
  private async ask(
    prompt: string,
    input: unknown,
    generationConfig: Record<string, unknown>,
  ): Promise<string> {
    const text = JSON.stringify(input);
    if (text.length > MAX_INPUT_LENGTH) throw new GeminiError("input");
    const signal = AbortSignal.timeout(TIMEOUT_MS);
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${this.model}:generateContent`;
    let response: Response;
    try {
      const fetcher = this.fetcher;
      response = await fetcher(endpoint, {
        method: "POST",
        redirect: "manual",
        signal,
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": this.key,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: prompt }] },
          contents: [{ role: "user", parts: [{ text }] }],
          generationConfig,
        }),
      });
    } catch {
      throw new GeminiError(signal.aborted ? "timeout" : "transport");
    }
    if (!response.ok) {
      const parsed = errorEnvelope.safeParse(
        await response.json().catch(() => null),
      );
      const error = parsed.success ? parsed.data.error : undefined;
      throw new GeminiError(response.status === 429 ? "quota" : "service", {
        httpStatus: response.status,
        code: error?.code,
        status: error?.status,
        message: error?.message
          ?.replaceAll(this.key, "[redacted]")
          .replace(/AIza[\w-]{20,}/g, "[redacted]")
          .replace(/(?:https?:\/\/\S+|\bBearer\s+\S+)/gi, "[redacted]")
          .replace(/\s+/g, " ")
          .slice(0, 500),
      });
    }
    let body: string;
    try {
      body = await response.text();
    } catch {
      // The connection dropped. That says nothing about the answer.
      throw new GeminiError(signal.aborted ? "timeout" : "transport");
    }
    try {
      // Anything but STOP means that the answer was blocked or cut.
      const result = envelope.parse(JSON.parse(body));
      return result.candidates[0].content.parts
        .filter((part) => !part.thought)
        .map((part) => part.text)
        .join("");
    } catch {
      throw new GeminiError("invalid_output");
    }
  }
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    throw new GeminiError("invalid_output");
  }
}
