import { fnv1a } from "@shared/text";
import type { EmailMessage, EmailProvider } from "./types";

/*
 * A deterministic stand-in for an email service. It sends nothing and makes
 * NO network calls: it logs the message and returns an id derived from its
 * content, so the same message always gets the same id.
 */
export class MockEmailProvider implements EmailProvider {
  readonly name = "mock";

  async send(message: EmailMessage) {
    const id = `mock-${fnv1a(
      [message.to, message.subject, message.text, message.html].join("\u0000"),
    )}`;
    console.log(
      `[mock email] ${id} to=${message.to} subject=${JSON.stringify(message.subject)}`,
    );
    return { id };
  }
}
