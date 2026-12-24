import type { Bindings } from "../../env";
import { MockEmailProvider } from "./mock";
import type { EmailProvider } from "./types";

export type { EmailMessage, EmailProvider } from "./types";

/**
 * The EmailProvider chosen by EMAIL_PROVIDER (default "mock"). Build it
 * inside a request: `const email = getEmailProvider(c.env);`
 *
 * Throws on an unknown value; app.onError turns that into a 500 and logs it.
 */
export function getEmailProvider(
  env: Pick<Bindings, "EMAIL_PROVIDER">,
): EmailProvider {
  const name = env.EMAIL_PROVIDER || "mock";
  switch (name) {
    case "mock":
      return new MockEmailProvider();
    default:
      throw new Error(
        `Unknown EMAIL_PROVIDER "${name}". Expected one of: "mock".`,
      );
  }
}
