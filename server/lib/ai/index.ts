import type { Bindings } from "../../env";
import { GeminiAiProvider } from "./gemini";
import { MockAiProvider } from "./mock";
import type { AiProvider } from "./types";

export type { AiProvider } from "./types";

/**
 * The AiProvider chosen explicitly by AI_PROVIDER. Build it inside a
 * request: `const ai = getAiProvider(c.env);`
 *
 * A missing or unknown provider is a configuration error.
 */
export function getAiProvider(
  env: Pick<Bindings, "AI_PROVIDER" | "GEMINI_API_KEY" | "GEMINI_MODEL">,
): AiProvider {
  const name = env.AI_PROVIDER;
  switch (name) {
    case "mock":
      return new MockAiProvider();
    case "gemini":
      return new GeminiAiProvider(
        env.GEMINI_API_KEY ?? "",
        env.GEMINI_MODEL ?? "",
      );
    default:
      throw new Error("Unknown AI_PROVIDER. Expected mock or gemini.");
  }
}
